import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  COMPLEX_DATASETS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
} from '../data/complexDatasets';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

// ── Visual Tokens (Exact Continuity with Locked 2.2a & 2.2b) ─────────────────

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const SLATE_NODE_STROKE = '#3F3F46';
const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';
const GOOD_TINT = 'rgba(22, 163, 74, 0.085)';
const POOR_TINT = 'rgba(225, 29, 72, 0.045)';
const MISS_OPACITY = '0.32';

const CAPTION_NARRATOR =
  'No matter how I orient a single straight line on our real map, it always hits a ceiling.';

type VariantId = 'afterimage-trails' | 'shutter-ceiling' | 'montage-verdict';

interface NeuronParams {
  w1: number;
  w2: number;
  b: number;
}

interface IndexedPoint {
  pt: FarmPoint;
  u: number; // (T - 26) / 16 ∈ [-1, 1]
  v: number; // (R - 50) / 50 ∈ [-1, 1]
  px: number;
  py: number;
  isGood: boolean;
}

interface OrientationCut {
  index: number;
  label: string;
  deg: number;
  params: NeuronParams;
  correctCount: number;
  total: number;
  pct: number;
  correctFlags: boolean[];
  /** Preferred endpoint ('a' or 'b') for non-overlapping perimeter tag in Variant A */
  tagEnd: 'a' | 'b';
}

// ── Shared Plot & Right Plaque Geometry (Exact 2.2b Lock) ────────────────────

const PLOT = {
  ox: 168,
  oy: 758,
  w: 890,
  h: 580,
  xEnd: 1058,
  yTop: 178,
} as const;

const PLAQUE = {
  x: 1365,
  y: 88,
  w: 480,
  h: 860,
  cx: 1605,
} as const;

const SIDEBAR_X = PLOT.xEnd + 52; // 1110
const ACC_BAR_W = 166;
const ACC_BAR_Y = PLOT.yTop + 88; // 266

// ── Pure Math & Coordinate Helpers ───────────────────────────────────────────

function uToX(u: number): number {
  return PLOT.ox + (u + 1) * 0.5 * PLOT.w;
}

function vToY(v: number): number {
  return PLOT.oy - (v + 1) * 0.5 * PLOT.h;
}

function formatSigned(val: number, decimals = 2): string {
  const rounded = Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
  const absStr = Math.abs(rounded).toFixed(decimals);
  if (rounded < 0) return `−${absStr}`;
  return `+${absStr}`;
}

function setTransform(el: Element, x: number, y: number, scale = 1): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

function setTransformRot(
  el: Element,
  x: number,
  y: number,
  deg: number,
  scale = 1
): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) rotate(${deg.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

function polarToSvg(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToSvg(cx, cy, r, startDeg);
  const end = polarToSvg(cx, cy, r, endDeg);
  const sweep = startDeg - endDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function diamondPath(cx: number, cy: number, r: number): string {
  const k = r * 0.28;
  return [
    `M ${cx} ${cy - r}`,
    `Q ${cx + k} ${cy - r + k} ${cx + r} ${cy}`,
    `Q ${cx + r - k} ${cy + k} ${cx} ${cy + r}`,
    `Q ${cx - k} ${cy + r - k} ${cx - r} ${cy}`,
    `Q ${cx - r + k} ${cy - k} ${cx} ${cy - r}`,
    'Z',
  ].join(' ');
}

function cubicVertPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.48
): string {
  const dy = (y2 - y1) * tension;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function cubicPoint(
  x0: number,
  y0: number,
  cx1: number,
  cy1: number,
  cx2: number,
  cy2: number,
  x3: number,
  y3: number,
  t: number
): { x: number; y: number } {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * x0 + 3 * uu * t * cx1 + 3 * u * tt * cx2 + tt * t * x3,
    y: uu * u * y0 + 3 * uu * t * cy1 + 3 * u * tt * cy2 + tt * t * y3,
  };
}

// ── Exact Sutherland-Hodgman Half-Plane Clip & Liang-Barsky Line Clip ────────

interface Vec2 {
  u: number;
  v: number;
}

const BOX_POLY: Vec2[] = [
  { u: -1, v: -1 },
  { u: 1, v: -1 },
  { u: 1, v: 1 },
  { u: -1, v: 1 },
];

function clipHalfPlanePath(w1: number, w2: number, b: number, sign: 1 | -1): string {
  const evalPt = (p: Vec2) => sign * (w1 * p.u + w2 * p.v + b);

  if (Math.hypot(w1, w2) < 1e-4) {
    if (sign * b >= 0) {
      return `M ${PLOT.ox} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.oy} L ${PLOT.ox} ${PLOT.oy} Z`;
    }
    return '';
  }

  const out: Vec2[] = [];
  const n = BOX_POLY.length;
  for (let i = 0; i < n; i++) {
    const cur = BOX_POLY[i];
    const next = BOX_POLY[(i + 1) % n];
    const dCur = evalPt(cur);
    const dNext = evalPt(next);
    const inCur = dCur >= 0;
    const inNext = dNext >= 0;

    if (inCur && inNext) {
      out.push(next);
    } else if (inCur && !inNext) {
      const t = dCur / (dCur - dNext);
      out.push({ u: cur.u + t * (next.u - cur.u), v: cur.v + t * (next.v - cur.v) });
    } else if (!inCur && inNext) {
      const t = dCur / (dCur - dNext);
      out.push({ u: cur.u + t * (next.u - cur.u), v: cur.v + t * (next.v - cur.v) });
      out.push(next);
    }
  }

  if (out.length < 3) return '';
  return (
    out
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${uToX(p.u).toFixed(2)} ${vToY(p.v).toFixed(2)}`)
      .join(' ') + ' Z'
  );
}

interface ClippedBoundary {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  screenNx: number;
  screenNy: number;
  screenTx: number;
  screenTy: number;
  lenPx: number;
}

function clipBoundarySegment(w1: number, w2: number, b: number): ClippedBoundary | null {
  const mag = Math.hypot(w1, w2);
  if (mag < 0.05) return null;

  const nu = w1 / mag;
  const nv = w2 / mag;
  const p0u = (-b / mag) * nu;
  const p0v = (-b / mag) * nv;
  const tu = -nv;
  const tv = nu;

  let sMin = -Infinity;
  let sMax = Infinity;

  const clipAxis = (p0: number, d: number): boolean => {
    if (Math.abs(d) < 1e-9) return p0 >= -1 && p0 <= 1;
    let t1 = (-1 - p0) / d;
    let t2 = (1 - p0) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    sMin = Math.max(sMin, t1);
    sMax = Math.min(sMax, t2);
    return sMin <= sMax;
  };

  if (!clipAxis(p0u, tu) || !clipAxis(p0v, tv)) return null;
  if (!Number.isFinite(sMin) || !Number.isFinite(sMax) || sMax - sMin < 1e-4) return null;

  const ax = uToX(p0u + sMin * tu);
  const ay = vToY(p0v + sMin * tv);
  const bx = uToX(p0u + sMax * tu);
  const by = vToY(p0v + sMax * tv);

  const dx = bx - ax;
  const dy = by - ay;
  const lenPx = Math.hypot(dx, dy);
  if (lenPx < 1) return null;

  const screenTx = dx / lenPx;
  const screenTy = dy / lenPx;

  const rawNx = w1 / PLOT.w;
  const rawNy = -w2 / PLOT.h;
  const nLen = Math.hypot(rawNx, rawNy) || 1;

  return {
    ax,
    ay,
    bx,
    by,
    screenNx: rawNx / nLen,
    screenNy: rawNy / nLen,
    screenTx,
    screenTy,
    lenPx,
  };
}

function buildNormalTicksPath(seg: ClippedBoundary, spacing = 24, tickLen = 11): string {
  const count = Math.floor(seg.lenPx / spacing);
  const cmds: string[] = [];
  for (let i = 1; i < count; i++) {
    const dist = i * spacing;
    const bx = seg.ax + seg.screenTx * dist;
    const by = seg.ay + seg.screenTy * dist;
    const ex = bx + seg.screenNx * tickLen;
    const ey = by + seg.screenNy * tickLen;
    cmds.push(`M ${bx.toFixed(1)} ${by.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`);
  }
  return cmds.join(' ');
}

// ── Deterministic Real-Data Atoll & Valleys (334 pts) + Best-Cut Solver ──────

const ATOLL_POINTS: IndexedPoint[] = COMPLEX_DATASETS['atoll-valleys'].points.map((pt) => ({
  pt,
  u: (pt.temp - 26) / 16,
  v: (pt.rain - 50) / 50,
  px: PLOT.ox + ((pt.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w,
  py: PLOT.oy - ((pt.rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h,
  isGood: pt.outcome === 'good',
}));

function evaluateAtoll(params: NeuronParams): {
  correctCount: number;
  total: number;
  pct: number;
  correctFlags: boolean[];
} {
  const { w1, w2, b } = params;
  const n = ATOLL_POINTS.length;
  const correctFlags: boolean[] = new Array(n);
  let correctCount = 0;
  for (let i = 0; i < n; i++) {
    const p = ATOLL_POINTS[i];
    const ok = (w1 * p.u + w2 * p.v + b >= 0) === p.isGood;
    correctFlags[i] = ok;
    if (ok) correctCount++;
  }
  return {
    correctCount,
    total: n,
    pct: Math.round((correctCount / n) * 100),
    correctFlags,
  };
}

/**
 * Deterministic 1°-resolution exact sweep over 5 well-separated angular sectors
 * on the 334-point Atoll & Valleys dataset, ending on the true global linear optimum.
 */
function solveFiveDistinctBestCuts(): OrientationCut[] {
  const sectors: Array<{
    label: string;
    minDeg: number;
    maxDeg: number;
    tagEnd: 'a' | 'b';
  }> = [
    { label: 'Cool & wet diagonal', minDeg: 125, maxDeg: 155, tagEnd: 'a' },
    { label: 'High-rainfall horizontal', minDeg: 75, maxDeg: 115, tagEnd: 'a' },
    { label: 'Northeast monsoon cut', minDeg: 15, maxDeg: 55, tagEnd: 'b' },
    { label: 'Southwest coastal cut', minDeg: 248, maxDeg: 285, tagEnd: 'b' },
    { label: 'Best possible single line', minDeg: 185, maxDeg: 225, tagEnd: 'a' },
  ];

  const totalGood = ATOLL_POINTS.reduce((acc, p) => acc + (p.isGood ? 1 : 0), 0);
  const weightScale = 1.25;
  const maxAbsB = 0.78;

  return sectors.map((sec, idx) => {
    let bestDeg = sec.minDeg;
    let bestParams: NeuronParams = { w1: -1, w2: 0.5, b: 0 };
    let bestCount = -1;

    for (let deg = sec.minDeg; deg <= sec.maxDeg; deg++) {
      const rad = (deg * Math.PI) / 180;
      const nu = Math.cos(rad);
      const nv = Math.sin(rad);

      const projs = ATOLL_POINTS.map((p) => ({
        proj: nu * p.u + nv * p.v,
        isGood: p.isGood,
      })).sort((a, b) => a.proj - b.proj);

      let running = totalGood;
      for (let i = 0; i < projs.length; i++) {
        if (projs[i].isGood) running--;
        else running++;
        if (i < projs.length - 1) {
          const bUnit = -0.5 * (projs[i].proj + projs[i + 1].proj);
          if (Math.abs(bUnit) <= maxAbsB && running >= bestCount) {
            const cand: NeuronParams = {
              w1: Math.round(nu * weightScale * 100) / 100,
              w2: Math.round(nv * weightScale * 100) / 100,
              b: Math.round(bUnit * weightScale * 100) / 100,
            };
            const ev = evaluateAtoll(cand);
            if (ev.correctCount > bestCount) {
              bestCount = ev.correctCount;
              bestDeg = deg;
              bestParams = cand;
            }
          }
        }
      }
    }

    const finalEval = evaluateAtoll(bestParams);
    return {
      index: idx,
      label: sec.label,
      deg: bestDeg,
      params: bestParams,
      correctCount: finalEval.correctCount,
      total: finalEval.total,
      pct: finalEval.pct,
      correctFlags: finalEval.correctFlags,
      tagEnd: sec.tagEnd,
    };
  });
}

// ── Shared Vector Marks & Shadow Defs (Exact Match to 2.2a / 2.2b) ───────────

function createSoftShadowDef(defs: SVGDefsElement, id: string): void {
  const filter = svgEl(
    'filter',
    { id, x: '-30%', y: '-30%', width: '160%', height: '160%' },
    defs
  );
  svgEl(
    'feDropShadow',
    {
      dx: 0,
      dy: 5,
      stdDeviation: 8,
      'flood-color': '#111114',
      'flood-opacity': 0.065,
    },
    filter
  );
}

function drawSunMark(parent: Element, scale = 1): { raysGroup: SVGGElement } {
  const g = svgEl('g', { transform: `scale(${scale})` }, parent);
  const raysGroup = svgEl('g', {}, g);
  for (let i = 0; i < 8; i++) {
    const a = i * 45;
    const p1 = polarToSvg(0, 0, 13.5, a);
    const p2 = polarToSvg(0, 0, 19.5, a);
    svgEl(
      'line',
      {
        x1: p1.x.toFixed(1),
        y1: p1.y.toFixed(1),
        x2: p2.x.toFixed(1),
        y2: p2.y.toFixed(1),
        stroke: colors.orange,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
      },
      raysGroup
    );
  }
  svgEl('circle', { cx: 0, cy: 0, r: 9.2, fill: colors.orange }, g);
  return { raysGroup };
}

function drawRainMark(parent: Element, scale = 1): void {
  const g = svgEl('g', { transform: `scale(${scale})` }, parent);
  svgEl(
    'path',
    {
      d: 'M 0 -17 C 0 -17 12.5 -2 12.5 5.5 A 12.5 12.5 0 1 1 -12.5 5.5 C -12.5 -2 0 -17 0 -17 Z',
      fill: colors.cobalt,
    },
    g
  );
  svgEl(
    'path',
    {
      d: 'M -5.5 5 A 6.2 6.2 0 0 0 -1.2 11',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.72,
    },
    g
  );
}

function drawSproutMark(parent: Element, scale = 1): void {
  const g = svgEl('g', { transform: `scale(${scale})` }, parent);
  svgEl(
    'path',
    {
      d: 'M -17 15 Q 0 11 17 15',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
    },
    g
  );
  svgEl(
    'path',
    {
      d: 'M 0 13 L 0 -14',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    g
  );
  svgEl(
    'path',
    {
      d: 'M 0 -2 C -1 -14 -13 -18 -20 -14 C -19 -4 -9 0 0 -2 Z',
      fill: colors.green,
    },
    g
  );
  svgEl(
    'path',
    {
      d: 'M 0 -8 C 1 -22 15 -26 22 -20 C 20 -9 10 -5 0 -8 Z',
      fill: colors.green,
      'fill-opacity': 0.86,
    },
    g
  );
}

// ── Shared Display-Only Right Plaque (Formula Crown + Vertical Single Neuron) ──

interface PlaqueController {
  group: SVGGElement;
  update(params: NeuronParams, pulseFlips?: { w1?: boolean; w2?: boolean; b?: boolean }): void;
  tickCrown(): void;
  destroy(): void;
}

function createReadOnlyRightPlaque(
  parent: Element,
  shadowId: string
): PlaqueController {
  const group = svgEl('g', { class: 's24-right-plaque' }, parent);

  // Ultra-light gallery plaque container (exact 2.2b lock)
  svgEl(
    'rect',
    {
      x: PLAQUE.x,
      y: PLAQUE.y,
      width: PLAQUE.w,
      height: PLAQUE.h,
      rx: 24,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    group
  );

  svgText(
    'SINGLE NEURON',
    {
      x: PLAQUE.cx,
      y: 128,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    group
  );

  // ── Live Formula Crown (Display-Only, Exact 2.2b Proportions) ──
  const crownOuter = svgEl('g', {}, group);
  setTransform(crownOuter, PLAQUE.cx, 186, 0.73);
  const crownInner = svgEl('g', {}, crownOuter);

  svgEl(
    'rect',
    {
      x: -292,
      y: -42,
      width: 584,
      height: 84,
      rx: 20,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.5,
      filter: `url(#${shadowId})`,
    },
    crownInner
  );

  const makeCrownToken = (
    cx: number,
    w: number,
    color: string,
    softBg: string,
    suffix?: string
  ) => {
    const bg = svgEl(
      'rect',
      {
        x: cx - w / 2,
        y: -25,
        width: w,
        height: 46,
        rx: 10,
        fill: softBg,
        stroke: color,
        'stroke-opacity': 0.28,
        'stroke-width': 1.4,
      },
      crownInner
    );
    const valEl = svgText(
      '+0.00',
      {
        x: cx,
        y: 8,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 27,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      crownInner
    );
    svgEl(
      'rect',
      {
        x: cx - w / 2 + 8,
        y: 22,
        width: w - 16,
        height: 3.2,
        rx: 1.6,
        fill: color,
        opacity: 0.55,
      },
      crownInner
    );
    if (suffix) {
      svgText(
        suffix,
        {
          x: cx + w / 2 + 20,
          y: 8,
          'text-anchor': 'middle',
          fill: color,
          'font-family': fonts.mono,
          'font-size': 27,
          'font-weight': 700,
          opacity: 0.78,
        },
        crownInner
      );
    }
    return { bg, valEl };
  };

  const tokW1 = makeCrownToken(-206, 108, colors.orange, colors.orangeSoft, '·T');
  const tokW2 = makeCrownToken(-44, 108, colors.cobalt, colors.cobaltSoft, '·R');
  const tokB = makeCrownToken(106, 106, VIOLET, VIOLET_BG);

  svgText(
    '> 0',
    {
      x: 218,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 27,
      'font-weight': 700,
    },
    crownInner
  );

  // Subtle hairline separator
  svgEl(
    'line',
    {
      x1: 1406,
      y1: 240,
      x2: 1804,
      y2: 240,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    group
  );

  // ── Live Top-to-Bottom Vertical Single Neuron (Centered Symmetrically in Plaque) ──
  const L = {
    tempX: 1495,
    tempY: 368,
    rainX: 1715,
    rainY: 368,
    heroX: 1605,
    heroY: 602,
    heroR: 54,
    yieldX: 1605,
    yieldY: 816,
    inputScale: 0.78,
    yieldScale: 0.8,
  } as const;

  const edgesLayer = svgEl('g', { class: 'v-edges' }, group);
  const nodesLayer = svgEl('g', { class: 'v-nodes' }, group);
  const pillsLayer = svgEl('g', { class: 'v-pills' }, group);

  const inR = 39 * L.inputScale;
  const outR = 48 * L.yieldScale;

  const tStartY = L.tempY + inR;
  const tEndX = L.heroX - 21;
  const tEndY = L.heroY - L.heroR - 2;
  const dTemp = cubicVertPath(L.tempX, tStartY, tEndX, tEndY, 0.48);

  const rStartY = L.rainY + inR;
  const rEndX = L.heroX + 21;
  const rEndY = L.heroY - L.heroR - 2;
  const dRain = cubicVertPath(L.rainX, rStartY, rEndX, rEndY, 0.48);

  const outY1 = L.heroY + L.heroR + 5;
  const outY2 = L.yieldY - outR - 9;
  const dOut = `M ${L.heroX} ${outY1.toFixed(1)} L ${L.yieldX} ${outY2.toFixed(1)}`;

  const tempPath = svgEl(
    'path',
    {
      d: dTemp,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 4.8,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    edgesLayer
  );
  const tempAmbient = svgEl(
    'path',
    {
      d: dTemp,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.0,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.55,
    },
    edgesLayer
  );

  const rainPath = svgEl(
    'path',
    {
      d: dRain,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.8,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    edgesLayer
  );
  const rainAmbient = svgEl(
    'path',
    {
      d: dRain,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.0,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.55,
    },
    edgesLayer
  );

  svgEl(
    'path',
    {
      d: dOut,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    edgesLayer
  );
  const outAmbient = svgEl(
    'path',
    {
      d: dOut,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.8,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.52,
    },
    edgesLayer
  );
  const outHead = svgEl(
    'path',
    {
      d: 'M -10 -7.5 L 2 0 L -10 7.5',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    edgesLayer
  );
  setTransformRot(outHead, L.yieldX, outY2, 90, 1);

  // Temp Node
  const tempNode = svgEl('g', {}, nodesLayer);
  setTransform(tempNode, L.tempX, L.tempY, L.inputScale);
  svgEl('circle', { cx: 0, cy: 0, r: 53, fill: colors.orangeSoft }, tempNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 39,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.6,
      filter: `url(#${shadowId})`,
    },
    tempNode
  );
  const { raysGroup: tempRays } = drawSunMark(tempNode, 1.04);
  svgText(
    'Temperature',
    {
      x: 0,
      y: -86,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  svgText(
    'T',
    {
      x: 0,
      y: -62,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 700,
    },
    tempNode
  );

  // Rain Node
  const rainNode = svgEl('g', {}, nodesLayer);
  setTransform(rainNode, L.rainX, L.rainY, L.inputScale);
  svgEl('circle', { cx: 0, cy: 0, r: 53, fill: colors.cobaltSoft }, rainNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 39,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      filter: `url(#${shadowId})`,
    },
    rainNode
  );
  drawRainMark(rainNode, 1.05);
  svgText(
    'Rainfall',
    {
      x: 0,
      y: -86,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  svgText(
    'R',
    {
      x: 0,
      y: -62,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 700,
    },
    rainNode
  );

  // Hero Σ Neuron
  const heroGroup = svgEl('g', {}, nodesLayer);
  setTransform(heroGroup, L.heroX, L.heroY, 1);
  svgEl('circle', { cx: 0, cy: 0, r: L.heroR + 13, fill: SLATE_HALO }, heroGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: L.heroR,
      fill: '#FFFFFF',
      stroke: SLATE_NODE_STROKE,
      'stroke-width': 2.5,
      filter: `url(#${shadowId})`,
    },
    heroGroup
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: L.heroR - 10,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 6',
    },
    heroGroup
  );
  svgText(
    'Σ',
    {
      x: 0,
      y: L.heroR * 0.25,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': Math.round(L.heroR * 0.68),
      'font-weight': 600,
    },
    heroGroup
  );

  // Yield Output Node
  const yieldNode = svgEl('g', {}, nodesLayer);
  setTransform(yieldNode, L.yieldX, L.yieldY, L.yieldScale);
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: colors.greenSoft }, yieldNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 48,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 3,
      filter: `url(#${shadowId})`,
    },
    yieldNode
  );
  drawSproutMark(yieldNode, 1.1);
  svgText(
    'Yield',
    {
      x: 0,
      y: 82,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldNode
  );

  // Live Ribbon Numeric Pills (w₁ on Temp ribbon, w₂ on Rain ribbon)
  const makeLivePill = (
    cx: number,
    cy: number,
    w: number,
    h: number,
    accent: string,
    softBg: string
  ) => {
    const pg = svgEl('g', {}, pillsLayer);
    setTransform(pg, cx, cy, 1);
    const pulse = svgEl(
      'rect',
      {
        x: -w / 2 - 4,
        y: -h / 2 - 4,
        width: w + 8,
        height: h + 8,
        rx: (h + 8) / 2,
        fill: 'none',
        stroke: accent,
        'stroke-width': 2.2,
        opacity: 0,
      },
      pg
    );
    const rect = svgEl(
      'rect',
      {
        x: -w / 2,
        y: -h / 2,
        width: w,
        height: h,
        rx: h / 2,
        fill: '#FFFFFF',
        stroke: accent,
        'stroke-width': 2.0,
        filter: `url(#${shadowId})`,
      },
      pg
    );
    const label = svgText(
      '+0.00',
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.mono,
        'font-size': 14,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      pg
    );
    return {
      pg,
      rect,
      label,
      pulse,
      softBg,
      accent,
      w,
      h,
    };
  };

  const dyT = (tEndY - tStartY) * 0.48;
  const w1Pos = cubicPoint(
    L.tempX,
    tStartY,
    L.tempX,
    tStartY + dyT,
    tEndX,
    tEndY - dyT,
    tEndX,
    tEndY,
    0.48
  );
  const dyR = (rEndY - rStartY) * 0.48;
  const w2Pos = cubicPoint(
    L.rainX,
    rStartY,
    L.rainX,
    rStartY + dyR,
    rEndX,
    rEndY - dyR,
    rEndX,
    rEndY,
    0.48
  );

  const w1Pill = makeLivePill(w1Pos.x - 4, w1Pos.y, 82, 30, colors.orange, '#FFF7ED');
  const w2Pill = makeLivePill(w2Pos.x + 4, w2Pos.y, 82, 30, colors.cobalt, '#EFF6FF');

  // Violet Bias Pill docked cleanly onto Σ's LEFT rim (facing plot)
  const rimX = L.heroX - L.heroR;
  const biasPillCx = rimX - 66;
  svgEl(
    'line',
    {
      x1: (biasPillCx + 46).toFixed(1),
      y1: L.heroY,
      x2: rimX.toFixed(1),
      y2: L.heroY,
      stroke: VIOLET,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    pillsLayer
  );
  svgEl(
    'circle',
    {
      cx: rimX,
      cy: L.heroY,
      r: 4.5,
      fill: VIOLET_BG,
      stroke: VIOLET,
      'stroke-width': 2.1,
    },
    pillsLayer
  );
  const bPill = makeLivePill(biasPillCx, L.heroY, 96, 30, VIOLET, VIOLET_BG);
  bPill.rect.setAttribute('fill', VIOLET_BG);

  // Green > 0 pill beside output arrow
  const outBadgeG = svgEl('g', {}, pillsLayer);
  setTransform(outBadgeG, L.heroX + 48, (outY1 + outY2) * 0.5, 1);
  svgEl(
    'rect',
    {
      x: -26,
      y: -13.5,
      width: 52,
      height: 27,
      rx: 13.5,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 1.9,
      filter: `url(#${shadowId})`,
    },
    outBadgeG
  );
  svgText(
    '> 0',
    {
      x: 0,
      y: 4.8,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    outBadgeG
  );

  // Calm ambient motion
  const ambientAnims: gsap.core.Animation[] = [];
  const sunAngle = { deg: 0 };
  ambientAnims.push(
    gsap.to(sunAngle, {
      deg: 360,
      duration: 46,
      repeat: -1,
      ease: 'none',
      onUpdate: () => tempRays.setAttribute('transform', `rotate(${sunAngle.deg.toFixed(1)})`),
    })
  );
  ambientAnims.push(
    gsap.to([tempAmbient, rainAmbient, outAmbient], {
      strokeDashoffset: -108,
      duration: 3.4,
      repeat: -1,
      ease: 'none',
    })
  );

  const styleRibbon = (path: SVGPathElement, ambient: SVGPathElement, w: number) => {
    const mag = Math.abs(w);
    const sw = 1.8 + (Math.min(2, mag) / 2) * 6.2;
    const op = mag < 0.06 ? 0.25 : 0.45 + (Math.min(2, mag) / 2) * 0.46;
    path.setAttribute('stroke-width', sw.toFixed(2));
    path.setAttribute('stroke-opacity', op.toFixed(2));
    if (w < -0.005) {
      path.setAttribute('stroke-dasharray', '9 7');
    } else {
      path.removeAttribute('stroke-dasharray');
    }
    ambient.setAttribute('opacity', mag < 0.12 ? '0.12' : '0.52');
  };

  const firePillPulse = (pill: ReturnType<typeof makeLivePill>) => {
    gsap.killTweensOf(pill.pulse);
    gsap.fromTo(
      pill.pulse,
      { opacity: 0.82 },
      { opacity: 0, duration: 0.42, ease: 'power2.out' }
    );
  };

  const crownScale = { s: 1 };

  return {
    group,
    update(params, pulseFlips) {
      tokW1.valEl.textContent = formatSigned(params.w1, 2);
      tokW2.valEl.textContent = formatSigned(params.w2, 2);
      tokB.valEl.textContent = formatSigned(params.b, 2);

      styleRibbon(tempPath, tempAmbient, params.w1);
      styleRibbon(rainPath, rainAmbient, params.w2);

      w1Pill.label.textContent = formatSigned(params.w1, 2);
      w1Pill.rect.setAttribute('fill', params.w1 < 0 ? w1Pill.softBg : '#FFFFFF');
      w2Pill.label.textContent = formatSigned(params.w2, 2);
      w2Pill.rect.setAttribute('fill', params.w2 < 0 ? w2Pill.softBg : '#FFFFFF');
      bPill.label.textContent = `b ${formatSigned(params.b, 2)}`;

      if (pulseFlips?.w1) firePillPulse(w1Pill);
      if (pulseFlips?.w2) firePillPulse(w2Pill);
      if (pulseFlips?.b) firePillPulse(bPill);
    },
    tickCrown() {
      gsap.killTweensOf(crownScale);
      crownScale.s = 1.028;
      crownInner.setAttribute('transform', `scale(${crownScale.s.toFixed(4)})`);
      gsap.to(crownScale, {
        s: 1,
        duration: 0.22,
        ease: 'power2.out',
        onUpdate: () =>
          crownInner.setAttribute('transform', `scale(${crownScale.s.toFixed(4)})`),
      });
    },
    destroy() {
      ambientAnims.forEach((a) => a.kill());
      gsap.killTweensOf([crownScale, w1Pill.pulse, w2Pill.pulse, bPill.pulse]);
      group.remove();
    },
  };
}

// ── Shared Locked D: Rulers + Key Plot Stage (334 Atoll & Valleys Points) ────

interface PlotStageHandle {
  root: SVGGElement;
  defs: SVGDefsElement;
  ghostLayer: SVGGElement;
  liveCutLayer: SVGGElement;
  plotOverlayLayer: SVGGElement;
  hudExtraLayer: SVGGElement;
  goodPoly: SVGPathElement;
  poorPoly: SVGPathElement;
  liveTicks: SVGPathElement;
  liveLine: SVGLineElement;
  liveFlash: SVGLineElement;
  accWrap: SVGGElement;
  accPctText: SVGTextElement;
  accBarFill: SVGRectElement;
  accCountText: SVGTextElement;
  applyCut(cut: OrientationCut): ClippedBoundary | null;
  clearCut(): void;
  schedulePointsPopIn(tl: gsap.core.Timeline, startAt: number, spanDur: number): void;
  setAllPointsFullOpacity(): void;
  destroy(): void;
}

function createAtollPlotStage(parent: Element, clipId: string): PlotStageHandle {
  const root = svgEl('g', { class: 's24-plot' }, parent);

  const defs = svgEl('defs', {}, root);
  const clip = svgEl('clipPath', { id: clipId }, defs);
  svgEl('rect', { x: PLOT.ox, y: PLOT.yTop, width: PLOT.w, height: PLOT.h }, clip);

  // Whisper-light 8×5 dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix', 'pointer-events': 'none' }, root);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (PLOT.ox + (i / 8.5) * PLOT.w).toFixed(1),
          cy: (PLOT.oy - (j / 5.5) * PLOT.h).toFixed(1),
          r: 2.1,
          fill: colors.borderStrong,
          opacity: 0.58,
        },
        dotMatrix
      );
    }
  }

  // Clipped decision half-plane shading
  const regionLayer = svgEl(
    'g',
    { class: 'decision-regions', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );
  const goodPoly = svgEl('path', { fill: GOOD_TINT, d: '' }, regionLayer);
  const poorPoly = svgEl('path', { fill: POOR_TINT, d: '' }, regionLayer);

  // Subtle top & right hairline frame
  svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.oy}`,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.2,
      'pointer-events': 'none',
    },
    root
  );

  // Tactile Ruler Axes (Exact locked D: Rulers + Key)
  const axesGroup = svgEl('g', { class: 'tactile-rulers', 'pointer-events': 'none' }, root);
  svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.oy} L ${PLOT.xEnd} ${PLOT.oy}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesGroup
  );
  svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.oy} L ${PLOT.ox} ${PLOT.yTop}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesGroup
  );
  svgEl(
    'circle',
    {
      cx: PLOT.ox,
      cy: PLOT.oy,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axesGroup
  );

  for (let t = 12; t <= 40; t += 4) {
    const tx = PLOT.ox + ((t - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w;
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx.toFixed(1),
        y1: PLOT.oy,
        x2: tx.toFixed(1),
        y2: PLOT.oy + (major ? 10 : 6),
        stroke: colors.orange,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
    if (major) {
      svgText(
        `${t}°`,
        {
          x: tx.toFixed(1),
          y: PLOT.oy + 31,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14.5,
        },
        axesGroup
      );
    }
  }

  for (let r = 20; r <= 100; r += 20) {
    const ry = PLOT.oy - ((r - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h;
    const major = r === 20 || r === 60 || r === 100;
    svgEl(
      'line',
      {
        x1: PLOT.ox - (major ? 10 : 6),
        y1: ry.toFixed(1),
        x2: PLOT.ox,
        y2: ry.toFixed(1),
        stroke: colors.cobalt,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
    if (major) {
      svgText(
        `${r}`,
        {
          x: PLOT.ox - 18,
          y: (ry + 5).toFixed(1),
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14.5,
        },
        axesGroup
      );
    }
  }

  svgText(
    'Temperature',
    {
      x: PLOT.xEnd,
      y: PLOT.oy + 66,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );
  svgText(
    'Rainfall (mm)',
    {
      x: PLOT.ox + 44,
      y: PLOT.yTop - 40,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );

  // Docked Sun & Rain Emblems
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${PLOT.xEnd + 50}, ${PLOT.oy}) scale(0.41)` },
    axesGroup
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(234, 88, 12, 0.065)' }, sunGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 52,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 2,
      'stroke-dasharray': '4 7',
    },
    sunGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(0, 0, 52, 220, 18),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    sunGroup
  );
  const sunRays = svgEl('g', {}, sunGroup);
  for (let i = 0; i < 8; i++) {
    const inner = polarToSvg(0, 0, 27, i * 45);
    const outer = polarToSvg(0, 0, 37, i * 45);
    svgEl(
      'line',
      {
        x1: inner.x.toFixed(1),
        y1: inner.y.toFixed(1),
        x2: outer.x.toFixed(1),
        y2: outer.y.toFixed(1),
        stroke: colors.orange,
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
      },
      sunRays
    );
  }
  svgEl('circle', { cx: 0, cy: 0, r: 18, fill: colors.orange }, sunGroup);

  const rainGroup = svgEl(
    'g',
    { transform: `translate(${PLOT.ox}, ${PLOT.yTop - 48}) scale(0.41)` },
    axesGroup
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(0, 102, 255, 0.06)' }, rainGroup);
  svgEl(
    'ellipse',
    {
      cx: 0,
      cy: 34,
      rx: 28,
      ry: 7,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-opacity': 0.25,
    },
    rainGroup
  );
  svgEl(
    'path',
    {
      d: 'M 0 -30 C 0 -30 20 -5 20 8 A 20 20 0 1 1 -20 8 C -20 -5 0 -30 0 -30 Z',
      fill: colors.cobalt,
    },
    rainGroup
  );
  svgEl(
    'path',
    {
      d: 'M -9 7 A 10 10 0 0 0 -2 17',
      fill: 'none',
      stroke: colors.stageBg,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    rainGroup
  );

  const sunAngle = { deg: 0 };
  const sunSpin = gsap.to(sunAngle, {
    deg: 360,
    duration: 42,
    repeat: -1,
    ease: 'none',
    onUpdate: () => sunRays.setAttribute('transform', `rotate(${sunAngle.deg.toFixed(1)})`),
  });

  // ── Right Margin Beside Plot: Accuracy Readout + HARVEST Key ──
  const hudGroup = svgEl('g', { class: 'plot-margin-hud', 'pointer-events': 'none' }, root);

  svgText(
    'ACCURACY',
    {
      x: SIDEBAR_X,
      y: PLOT.yTop + 16,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    hudGroup
  );

  const accWrap = svgEl('g', { transform: `translate(${SIDEBAR_X}, ${PLOT.yTop + 72})` }, hudGroup);
  const accPctText = svgText(
    '—',
    {
      x: 0,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 50,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
      style: 'font-variant-numeric: tabular-nums;',
    },
    accWrap
  );

  svgEl(
    'rect',
    {
      x: SIDEBAR_X,
      y: ACC_BAR_Y,
      width: ACC_BAR_W,
      height: 5.5,
      rx: 2.75,
      fill: '#EAEAEF',
    },
    hudGroup
  );
  const accBarFill = svgEl(
    'rect',
    {
      x: SIDEBAR_X,
      y: ACC_BAR_Y,
      width: 0,
      height: 5.5,
      rx: 2.75,
      fill: colors.cobalt,
    },
    hudGroup
  );

  const accCountText = svgText(
    `0 / ${ATOLL_POINTS.length} correct`,
    {
      x: SIDEBAR_X,
      y: PLOT.yTop + 114,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    hudGroup
  );

  // Dedicated variant-specific HUD extra layer (ceiling ticks / best pin / verdict chip)
  const hudExtraLayer = svgEl('g', { class: 'hud-extra-layer' }, hudGroup);

  // Compact HARVEST Key (exact 2.2b placement, pushed slightly lower for clean breathing room)
  const keyY = PLOT.yTop + 256;
  svgText(
    'HARVEST',
    {
      x: SIDEBAR_X,
      y: keyY,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    hudGroup
  );
  svgEl('circle', { cx: SIDEBAR_X + 9, cy: keyY + 31, r: 7.5, fill: colors.green }, hudGroup);
  svgText(
    'Good yield',
    {
      x: SIDEBAR_X + 27,
      y: keyY + 37,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    hudGroup
  );
  svgEl('path', { d: diamondPath(SIDEBAR_X + 9, keyY + 67, 8.5), fill: colors.rose }, hudGroup);
  svgText(
    'Poor yield',
    {
      x: SIDEBAR_X + 27,
      y: keyY + 73,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    hudGroup
  );
  svgText(
    `${ATOLL_POINTS.length} seasons`,
    {
      x: SIDEBAR_X,
      y: keyY + 108,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    hudGroup
  );

  // ── 334 Atoll & Valleys Points (Pure Opacity Feedback: 0.32 Dim / 1.0 Full) ──
  const pointsGroup = svgEl('g', { class: 'dataset-points', 'pointer-events': 'none' }, root);
  const pointNodes: Array<{ introWrap: SVGGElement; shapeEl: SVGElement }> = [];

  for (const item of ATOLL_POINTS) {
    const posG = svgEl(
      'g',
      { transform: `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})` },
      pointsGroup
    );
    const introWrap = svgEl('g', {}, posG);
    const shapeEl: SVGElement = item.isGood
      ? svgEl(
          'circle',
          {
            class: 's24-pt',
            cx: 0,
            cy: 0,
            r: 4.9,
            fill: colors.green,
            stroke: colors.stageBg,
            'stroke-width': 1.6,
          },
          introWrap
        )
      : svgEl(
          'path',
          {
            class: 's24-pt',
            d: diamondPath(0, 0, 5.65),
            fill: colors.rose,
            stroke: colors.stageBg,
            'stroke-width': 1.6,
            'stroke-linejoin': 'round',
          },
          introWrap
        );
    shapeEl.style.opacity = '1';
    pointNodes.push({ introWrap, shapeEl });
  }

  // Deterministic pseudo-random pop-in order (snappy, zero clustering)
  const shuffledPoints = pointNodes
    .map((node, i) => ({
      el: node.introWrap,
      k: ((i * 107 + 31) % ATOLL_POINTS.length) / ATOLL_POINTS.length,
    }))
    .sort((a, b) => a.k - b.k);

  // Clipped ghosted trails layer (beneath live cut)
  const ghostLayer = svgEl(
    'g',
    { class: 'ghost-cuts-layer', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );

  // Clipped live cut layer
  const liveCutLayer = svgEl(
    'g',
    { class: 'live-cut-layer', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );

  const liveFlash = svgEl(
    'line',
    {
      stroke: '#111114',
      'stroke-width': 12,
      'stroke-opacity': 0,
      'stroke-linecap': 'round',
    },
    liveCutLayer
  );
  const liveTicks = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 1.75,
      'stroke-opacity': 0.6,
      'stroke-linecap': 'round',
    },
    liveCutLayer
  );
  const liveLine = svgEl(
    'line',
    {
      stroke: '#111114',
      'stroke-width': 3.0,
      'stroke-linecap': 'round',
    },
    liveCutLayer
  );

  // Unclipped overlay layer for variant chips / perimeter tags / border pivot ticks
  const plotOverlayLayer = svgEl(
    'g',
    { class: 'plot-overlay-layer', 'pointer-events': 'none' },
    root
  );

  let cachedFlags: boolean[] | null = null;

  return {
    root,
    defs,
    ghostLayer,
    liveCutLayer,
    plotOverlayLayer,
    hudExtraLayer,
    goodPoly,
    poorPoly,
    liveTicks,
    liveLine,
    liveFlash,
    accWrap,
    accPctText,
    accBarFill,
    accCountText,
    applyCut(cut: OrientationCut): ClippedBoundary | null {
      const { w1, w2, b } = cut.params;
      goodPoly.setAttribute('d', clipHalfPlanePath(w1, w2, b, 1));
      poorPoly.setAttribute('d', clipHalfPlanePath(w1, w2, b, -1));

      const seg = clipBoundarySegment(w1, w2, b);
      if (seg) {
        liveLine.style.display = '';
        liveTicks.style.display = '';
        liveFlash.style.display = '';
        for (const el of [liveLine, liveFlash]) {
          el.setAttribute('x1', seg.ax.toFixed(2));
          el.setAttribute('y1', seg.ay.toFixed(2));
          el.setAttribute('x2', seg.bx.toFixed(2));
          el.setAttribute('y2', seg.by.toFixed(2));
        }
        liveTicks.setAttribute('d', buildNormalTicksPath(seg, 24, 11));
      } else {
        liveLine.style.display = 'none';
        liveTicks.style.display = 'none';
        liveFlash.style.display = 'none';
      }

      // Pure opacity feedback (1.0 correct / 0.32 misclassified)
      const refreshAll = cachedFlags === null;
      for (let i = 0; i < pointNodes.length; i++) {
        const ok = cut.correctFlags[i];
        if (refreshAll || cachedFlags![i] !== ok) {
          pointNodes[i].shapeEl.style.opacity = ok ? '1' : MISS_OPACITY;
        }
      }
      if (!cachedFlags) {
        cachedFlags = cut.correctFlags.slice();
      } else {
        for (let i = 0; i < cut.correctFlags.length; i++) {
          cachedFlags[i] = cut.correctFlags[i];
        }
      }

      accPctText.textContent = `${cut.pct}%`;
      accBarFill.setAttribute('width', ((cut.correctCount / cut.total) * ACC_BAR_W).toFixed(1));
      accCountText.textContent = `${cut.correctCount} / ${cut.total} correct`;
      return seg;
    },
    clearCut() {
      cachedFlags = null;
      goodPoly.setAttribute('d', '');
      poorPoly.setAttribute('d', '');
      liveLine.style.display = 'none';
      liveTicks.style.display = 'none';
      liveFlash.style.display = 'none';
      accPctText.textContent = '—';
      accBarFill.setAttribute('width', '0');
      accCountText.textContent = `0 / ${ATOLL_POINTS.length} correct`;
    },
    setAllPointsFullOpacity() {
      cachedFlags = null;
      for (let i = 0; i < pointNodes.length; i++) {
        pointNodes[i].shapeEl.style.opacity = '1';
      }
    },
    schedulePointsPopIn(tl: gsap.core.Timeline, startAt: number, spanDur: number) {
      shuffledPoints.forEach(({ el }) => el.setAttribute('transform', 'scale(0)'));
      shuffledPoints.forEach(({ el }, idx) => {
        const s = { v: 0 };
        const at = startAt + (idx / shuffledPoints.length) * spanDur;
        tl.to(
          s,
          {
            v: 1,
            duration: 0.22,
            ease: 'back.out(1.6)',
            onUpdate: () => el.setAttribute('transform', `scale(${s.v.toFixed(3)})`),
          },
          at
        );
      });
    },
    destroy() {
      sunSpin.kill();
      gsap.killTweensOf([liveFlash, liveTicks, liveLine, accWrap]);
      root.remove();
    },
  };
}

// ── Variant Controller Interface ─────────────────────────────────────────────

interface VariantController {
  replay(): void;
  destroy(): void;
}

// ── VARIANT A: Afterimage Archive (Ghosted Trails + Clustered Track Ticks) ───

function mountVariantA(
  stageLayer: SVGGElement,
  cuts: OrientationCut[],
  setCaption: (text: string) => void
): VariantController {
  const root = svgEl('g', { class: 's24-variant-a' }, stageLayer);
  const defs = svgEl('defs', {}, root);
  const shadowId = 's24-a-shadow';
  createSoftShadowDef(defs, shadowId);

  const plot = createAtollPlotStage(root, 's24-a-plot-clip');
  const plaque = createReadOnlyRightPlaque(root, shadowId);

  // Subtle 100% goalpost cap at far right of accuracy bar
  svgEl(
    'line',
    {
      x1: (SIDEBAR_X + ACC_BAR_W).toFixed(1),
      y1: (ACC_BAR_Y - 5).toFixed(1),
      x2: (SIDEBAR_X + ACC_BAR_W).toFixed(1),
      y2: (ACC_BAR_Y + 10.5).toFixed(1),
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
    },
    plot.hudExtraLayer
  );
  svgText(
    '100%',
    {
      x: SIDEBAR_X + ACC_BAR_W,
      y: ACC_BAR_Y - 9,
      'text-anchor': 'end',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 500,
    },
    plot.hudExtraLayer
  );

  // Container for dropped accuracy track ticks (clusters visibly around 59%–65%)
  const trackTicksGroup = svgEl('g', { class: 'track-ticks' }, plot.hudExtraLayer);

  // Final ceiling pill (quiet slate mono badge, fades in when Cut 5 settles)
  const ceilingBadge = svgEl(
    'g',
    { transform: `translate(${SIDEBAR_X}, ${PLOT.yTop + 136})`, opacity: 0 },
    plot.hudExtraLayer
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 158,
      height: 27,
      rx: 13.5,
      fill: '#F4F4F6',
      stroke: '#D4D4DC',
      'stroke-width': 1.25,
    },
    ceilingBadge
  );
  const maxPct = Math.max(...cuts.map((c) => c.pct));
  svgText(
    `CEILING · ${maxPct}% MAX`,
    {
      x: 79,
      y: 18,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 700,
      'letter-spacing': '0.04em',
    },
    ceilingBadge
  );

  let tl: gsap.core.Timeline | null = null;
  let prevCut: OrientationCut | null = null;
  let prevSeg: ClippedBoundary | null = null;

  const leaveAfterimage = (cut: OrientationCut, seg: ClippedBoundary) => {
    const ghostLine = svgEl(
      'line',
      {
        x1: seg.ax.toFixed(2),
        y1: seg.ay.toFixed(2),
        x2: seg.bx.toFixed(2),
        y2: seg.by.toFixed(2),
        stroke: '#71717A',
        'stroke-width': 1.4,
        'stroke-dasharray': '5 5',
        'stroke-linecap': 'round',
        opacity: 0.42,
      },
      plot.ghostLayer
    );
    gsap.to(ghostLine, { opacity: 0.25, duration: 0.45, ease: 'power2.out' });

    // Quiet perimeter % tag inset 28px along the chord from its non-overlapping end
    const fromA = cut.tagEnd === 'a';
    const baseX = fromA ? seg.ax : seg.bx;
    const baseY = fromA ? seg.ay : seg.by;
    const dir = fromA ? 1 : -1;
    const tx = baseX + seg.screenTx * dir * 32;
    const ty = baseY + seg.screenTy * dir * 32;

    const tagG = svgEl('g', { opacity: 0 }, plot.plotOverlayLayer);
    setTransform(tagG, tx, ty, 1);
    svgEl(
      'rect',
      {
        x: -20,
        y: -10.5,
        width: 40,
        height: 21,
        rx: 10.5,
        fill: 'rgba(255, 255, 255, 0.92)',
        stroke: '#D8D8E0',
        'stroke-width': 1.1,
      },
      tagG
    );
    svgText(
      `${cut.pct}%`,
      {
        x: 0,
        y: 4,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 11,
        'font-weight': 600,
      },
      tagG
    );
    gsap.to(tagG, { opacity: 0.92, duration: 0.24, ease: 'power2.out' });
  };

  const dropTrackTick = (cut: OrientationCut, isFinal: boolean) => {
    const xPos = SIDEBAR_X + (cut.correctCount / cut.total) * ACC_BAR_W;
    svgEl(
      'line',
      {
        x1: xPos.toFixed(1),
        y1: (ACC_BAR_Y - (isFinal ? 6 : 4)).toFixed(1),
        x2: xPos.toFixed(1),
        y2: (ACC_BAR_Y + (isFinal ? 11.5 : 9.5)).toFixed(1),
        stroke: isFinal ? '#111114' : '#A1A1AA',
        'stroke-width': isFinal ? 2.2 : 1.3,
        'stroke-linecap': 'round',
      },
      trackTicksGroup
    );
  };

  const snapToCut = (cut: OrientationCut, isFinal: boolean) => {
    if (prevCut && prevSeg) {
      leaveAfterimage(prevCut, prevSeg);
    }

    const seg = plot.applyCut(cut);
    const flips = prevCut
      ? {
          w1: Math.sign(cut.params.w1) !== Math.sign(prevCut.params.w1),
          w2: Math.sign(cut.params.w2) !== Math.sign(prevCut.params.w2),
          b: Math.sign(cut.params.b) !== Math.sign(prevCut.params.b),
        }
      : { w1: true, w2: true, b: true };

    plaque.update(cut.params, flips);
    plaque.tickCrown();
    dropTrackTick(cut, isFinal);

    // Subtle crisp shutter micro-fade on the newly snapped cut line (0.09s)
    gsap.fromTo(
      [plot.liveLine, plot.liveTicks],
      { opacity: 0.2 },
      { opacity: 1, duration: 0.09, ease: 'power2.out', overwrite: 'auto' }
    );

    prevCut = cut;
    prevSeg = seg;
  };

  const play = () => {
    tl?.kill();
    prevCut = null;
    prevSeg = null;
    plot.ghostLayer.replaceChildren();
    plot.plotOverlayLayer.replaceChildren();
    trackTicksGroup.replaceChildren();
    gsap.set(ceilingBadge, { opacity: 0 });

    plot.clearCut();
    plot.setAllPointsFullOpacity();
    plaque.update(cuts[0].params);
    setCaption(CAPTION_NARRATOR);

    tl = gsap.timeline();
    plot.schedulePointsPopIn(tl, 0.08, 0.42);

    // Crisp editorial jump-cuts spaced 1.25s apart
    const times = [0.82, 2.07, 3.32, 4.57, 5.82];
    cuts.forEach((cut, idx) => {
      tl!.call(() => snapToCut(cut, idx === cuts.length - 1), undefined, times[idx]);
    });

    tl.to(ceilingBadge, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 6.32);
  };

  play();

  return {
    replay: play,
    destroy() {
      tl?.kill();
      gsap.killTweensOf(ceilingBadge);
      plot.destroy();
      plaque.destroy();
      root.remove();
    },
  };
}

// ── VARIANT B: Shutter Cadence & Ceiling Gauge (Unobstructed Map + Best Pin) ─

function mountVariantB(
  stageLayer: SVGGElement,
  cuts: OrientationCut[],
  setCaption: (text: string) => void
): VariantController {
  const root = svgEl('g', { class: 's24-variant-b' }, stageLayer);
  const defs = svgEl('defs', {}, root);
  const shadowId = 's24-b-shadow';
  createSoftShadowDef(defs, shadowId);

  const plot = createAtollPlotStage(root, 's24-b-plot-clip');
  const plaque = createReadOnlyRightPlaque(root, shadowId);

  // Top-right Swiss-grid 5-step cut-index strip (aligned with Rainfall baseline & PLOT.xEnd)
  const chipW = 68;
  const chipGap = 8;
  const totalStripW = cuts.length * chipW + (cuts.length - 1) * chipGap;
  const stripX0 = PLOT.xEnd - totalStripW;
  const stripY = PLOT.yTop - 52;

  interface StepChip {
    rect: SVGRectElement;
    idxText: SVGTextElement;
    pctText: SVGTextElement;
  }
  const chips: StepChip[] = cuts.map((_cut, i) => {
    const cx = stripX0 + i * (chipW + chipGap);
    const g = svgEl('g', { transform: `translate(${cx}, ${stripY})` }, plot.plotOverlayLayer);
    const rect = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: chipW,
        height: 36,
        rx: 9,
        fill: '#FAFAFC',
        stroke: colors.border,
        'stroke-width': 1.2,
      },
      g
    );
    const idxText = svgText(
      `#${i + 1}`,
      {
        x: 11,
        y: 22.5,
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 11.5,
        'font-weight': 600,
      },
      g
    );
    const pctText = svgText(
      '—',
      {
        x: chipW - 10,
        y: 22.5,
        'text-anchor': 'end',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      g
    );
    return { rect, idxText, pctText };
  });

  // High-water "BEST SO FAR" pin on accuracy bar + unreachable gap bracket
  const bestPin = svgEl('g', { opacity: 0 }, plot.hudExtraLayer);
  svgEl(
    'line',
    {
      x1: 0,
      y1: -7,
      x2: 0,
      y2: 12,
      stroke: '#111114',
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    bestPin
  );
  const bestLabel = svgText(
    'BEST 59%',
    {
      x: 0,
      y: -12,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 11,
      'font-weight': 700,
      'letter-spacing': '0.03em',
    },
    bestPin
  );

  // Quiet gap bracket from BEST -> 100% (reveals when final cut settles)
  const maxCut = cuts.reduce((a, b) => (b.correctCount > a.correctCount ? b : a));
  const bestEndX = SIDEBAR_X + (maxCut.correctCount / maxCut.total) * ACC_BAR_W;
  const fullEndX = SIDEBAR_X + ACC_BAR_W;
  const missedPct = 100 - maxCut.pct;

  const gapBracket = svgEl('g', { opacity: 0 }, plot.hudExtraLayer);
  svgEl(
    'path',
    {
      d: `M ${(bestEndX + 2).toFixed(1)} ${(ACC_BAR_Y + 18).toFixed(1)} L ${(bestEndX + 2).toFixed(1)} ${(ACC_BAR_Y + 24).toFixed(1)} L ${fullEndX.toFixed(1)} ${(ACC_BAR_Y + 24).toFixed(1)} L ${fullEndX.toFixed(1)} ${(ACC_BAR_Y + 18).toFixed(1)}`,
      fill: 'none',
      stroke: colors.rose,
      'stroke-opacity': 0.55,
      'stroke-width': 1.35,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    gapBracket
  );
  svgText(
    `${missedPct}% unreached`,
    {
      x: ((bestEndX + fullEndX) * 0.5).toFixed(1),
      y: (ACC_BAR_Y + 40).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 600,
    },
    gapBracket
  );

  // Move accCountText slightly down so gap bracket fits cleanly without collision
  plot.accCountText.setAttribute('y', String(PLOT.yTop + 148));

  let tl: gsap.core.Timeline | null = null;
  let prevCut: OrientationCut | null = null;
  let bestCountSoFar = 0;

  const resetChips = () => {
    chips.forEach((c) => {
      c.rect.setAttribute('fill', '#FAFAFC');
      c.rect.setAttribute('stroke', colors.border);
      c.rect.setAttribute('stroke-width', '1.2');
      c.idxText.setAttribute('fill', colors.textSubtle);
      c.pctText.setAttribute('fill', colors.textSubtle);
      c.pctText.textContent = '—';
    });
  };

  const snapShutterCut = (cut: OrientationCut, idx: number) => {
    plot.applyCut(cut);

    const flips = prevCut
      ? {
          w1: Math.sign(cut.params.w1) !== Math.sign(prevCut.params.w1),
          w2: Math.sign(cut.params.w2) !== Math.sign(prevCut.params.w2),
          b: Math.sign(cut.params.b) !== Math.sign(prevCut.params.b),
        }
      : { w1: true, w2: true, b: true };

    plaque.update(cut.params, flips);
    plaque.tickCrown();

    // Crisp aperture flash right along the newly snapped cut line
    gsap.killTweensOf(plot.liveFlash);
    gsap.fromTo(
      plot.liveFlash,
      { attr: { 'stroke-opacity': 0.22, 'stroke-width': 13 } },
      {
        attr: { 'stroke-opacity': 0, 'stroke-width': 3 },
        duration: 0.26,
        ease: 'power2.out',
      }
    );

    // Snappy ticks reveal
    gsap.fromTo(
      plot.liveTicks,
      { opacity: 0 },
      { opacity: 1, duration: 0.14, ease: 'power2.out', overwrite: 'auto' }
    );

    // Update top-right 5-step strip
    chips.forEach((c, i) => {
      if (i === idx) {
        c.rect.setAttribute('fill', '#111114');
        c.rect.setAttribute('stroke', '#111114');
        c.rect.setAttribute('stroke-width', '1.4');
        c.idxText.setAttribute('fill', '#A1A1AA');
        c.pctText.setAttribute('fill', '#FFFFFF');
        c.pctText.textContent = `${cut.pct}%`;
      } else if (i < idx) {
        c.rect.setAttribute('fill', '#FFFFFF');
        c.rect.setAttribute('stroke', colors.borderStrong);
        c.rect.setAttribute('stroke-width', '1.2');
        c.idxText.setAttribute('fill', colors.textSubtle);
        c.pctText.setAttribute('fill', colors.textMuted);
      }
    });

    // Ratchet high-water BEST pin forward cleanly
    if (cut.correctCount >= bestCountSoFar) {
      bestCountSoFar = cut.correctCount;
      const pinX = SIDEBAR_X + (bestCountSoFar / cut.total) * ACC_BAR_W;
      setTransform(bestPin, pinX, ACC_BAR_Y, 1);
      bestLabel.textContent = `BEST ${cut.pct}%`;
      gsap.to(bestPin, { opacity: 1, duration: 0.16, overwrite: 'auto' });
    }

    prevCut = cut;
  };

  const play = () => {
    tl?.kill();
    prevCut = null;
    bestCountSoFar = 0;
    resetChips();
    gsap.set([bestPin, gapBracket], { opacity: 0 });

    plot.clearCut();
    plot.setAllPointsFullOpacity();
    plaque.update(cuts[0].params);
    setCaption(CAPTION_NARRATOR);

    tl = gsap.timeline();
    plot.schedulePointsPopIn(tl, 0.08, 0.42);

    // Crisp rhythmic shutter cadence (1.16s per frame)
    const times = [0.8, 1.96, 3.12, 4.28, 5.44];
    cuts.forEach((cut, idx) => {
      tl!.call(() => snapShutterCut(cut, idx), undefined, times[idx]);
    });

    tl.to(gapBracket, { opacity: 1, duration: 0.34, ease: 'power2.out' }, 5.95);
  };

  play();

  return {
    replay: play,
    destroy() {
      tl?.kill();
      gsap.killTweensOf([bestPin, gapBracket, plot.liveFlash, plot.liveTicks]);
      plot.destroy();
      plaque.destroy();
      root.remove();
    },
  };
}

// ── VARIANT C: Accelerating Snap-Flip Montage → Clean Ceiling Verdict ────────

function mountVariantC(
  stageLayer: SVGGElement,
  cuts: OrientationCut[],
  setCaption: (text: string) => void
): VariantController {
  const root = svgEl('g', { class: 's24-variant-c' }, stageLayer);
  const defs = svgEl('defs', {}, root);
  const shadowId = 's24-c-shadow';
  createSoftShadowDef(defs, shadowId);

  // Whisper-light diagonal hatch pattern for the unreachable 65%..100% bar zone
  const hatch = svgEl(
    'pattern',
    {
      id: 's24-c-hatch',
      width: 6,
      height: 6,
      patternUnits: 'userSpaceOnUse',
      patternTransform: 'rotate(45)',
    },
    defs
  );
  svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#E11D48', 'stroke-opacity': 0.28, 'stroke-width': 2 }, hatch);

  const plot = createAtollPlotStage(root, 's24-c-plot-clip');
  const plaque = createReadOnlyRightPlaque(root, shadowId);

  // Top-right minimal status counter (aligned with Rainfall baseline & PLOT.xEnd)
  const counterChip = svgEl(
    'g',
    { transform: `translate(${PLOT.xEnd}, ${PLOT.yTop - 40})`, opacity: 0 },
    plot.plotOverlayLayer
  );
  const counterText = svgText(
    'ORIENTATION 1 / 5',
    {
      x: 0,
      y: 0,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    counterChip
  );

  // Crisp endpoint snap-pivot ticks along plot border (flash briefly on each hard cut)
  const pivotA = svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: '#111114', opacity: 0 }, plot.plotOverlayLayer);
  const pivotB = svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: '#111114', opacity: 0 }, plot.plotOverlayLayer);

  // Hard ceiling stopper + unreachable hatched zone on accuracy bar (reveals on brake!)
  const maxCut = cuts[cuts.length - 1];
  const stopX = SIDEBAR_X + (maxCut.correctCount / maxCut.total) * ACC_BAR_W;
  const remW = SIDEBAR_X + ACC_BAR_W - stopX;

  const ceilingWall = svgEl('g', { opacity: 0 }, plot.hudExtraLayer);
  svgEl(
    'rect',
    {
      x: stopX.toFixed(1),
      y: ACC_BAR_Y,
      width: remW.toFixed(1),
      height: 5.5,
      rx: 2,
      fill: 'url(#s24-c-hatch)',
    },
    ceilingWall
  );
  svgEl(
    'line',
    {
      x1: stopX.toFixed(1),
      y1: (ACC_BAR_Y - 7).toFixed(1),
      x2: stopX.toFixed(1),
      y2: (ACC_BAR_Y + 12.5).toFixed(1),
      stroke: '#111114',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    ceilingWall
  );

  // Calm architectural verdict card beneath count (fades in smoothly after the brake)
  const verdictCard = svgEl(
    'g',
    { transform: `translate(${SIDEBAR_X}, ${PLOT.yTop + 136})`, opacity: 0 },
    plot.hudExtraLayer
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 176,
      height: 58,
      rx: 12,
      fill: '#FAFAFC',
      stroke: '#D8D8E0',
      'stroke-width': 1.25,
    },
    verdictCard
  );
  svgText(
    'SINGLE-LINE CEILING',
    {
      x: 13,
      y: 22,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    verdictCard
  );
  const missedCount = maxCut.total - maxCut.correctCount;
  svgText(
    `${missedCount} seasons still missed`,
    {
      x: 13,
      y: 43,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 600,
    },
    verdictCard
  );

  let tl: gsap.core.Timeline | null = null;
  let prevCut: OrientationCut | null = null;
  const recordedSegs: ClippedBoundary[] = [];
  const accScale = { s: 1 };

  const hardCut = (cut: OrientationCut, idx: number, isFinal: boolean) => {
    const seg = plot.applyCut(cut);
    if (seg && !isFinal) {
      recordedSegs.push(seg);
    }

    const flips = prevCut
      ? {
          w1: Math.sign(cut.params.w1) !== Math.sign(prevCut.params.w1),
          w2: Math.sign(cut.params.w2) !== Math.sign(prevCut.params.w2),
          b: Math.sign(cut.params.b) !== Math.sign(prevCut.params.b),
        }
      : { w1: true, w2: true, b: true };

    plaque.update(cut.params, flips);
    plaque.tickCrown();

    // Subtle tactile micro-recoil on the accuracy numeral
    gsap.killTweensOf(accScale);
    accScale.s = isFinal ? 1.06 : 0.96;
    setTransform(plot.accWrap, SIDEBAR_X, PLOT.yTop + 72, accScale.s);
    gsap.to(accScale, {
      s: 1,
      duration: isFinal ? 0.28 : 0.16,
      ease: 'power2.out',
      onUpdate: () => setTransform(plot.accWrap, SIDEBAR_X, PLOT.yTop + 72, accScale.s),
    });

    // Flash crisp border pivot dots at the cut's plot boundary intersections
    if (seg) {
      pivotA.setAttribute('cx', seg.ax.toFixed(1));
      pivotA.setAttribute('cy', seg.ay.toFixed(1));
      pivotB.setAttribute('cx', seg.bx.toFixed(1));
      pivotB.setAttribute('cy', seg.by.toFixed(1));
      gsap.fromTo(
        [pivotA, pivotB],
        { opacity: 0.95, attr: { r: isFinal ? 6.5 : 5 } },
        { opacity: 0, attr: { r: 2.5 }, duration: isFinal ? 0.42 : 0.24, ease: 'power2.out', overwrite: 'auto' }
      );
    }

    counterText.textContent = isFinal
      ? `BEST POSSIBLE · ${cut.pct}%`
      : `TRY ${idx + 1} / ${cuts.length}`;
    counterText.setAttribute('fill', isFinal ? colors.textPrimary : colors.textMuted);

    // On final brake: briefly reveal the 4 prior tries as whisper-faint architectural hairlines
    if (isFinal) {
      plot.ghostLayer.replaceChildren();
      recordedSegs.forEach((s) => {
        const line = svgEl(
          'line',
          {
            x1: s.ax.toFixed(2),
            y1: s.ay.toFixed(2),
            x2: s.bx.toFixed(2),
            y2: s.by.toFixed(2),
            stroke: '#71717A',
            'stroke-width': 1.15,
            'stroke-dasharray': '4 5',
            opacity: 0.26,
          },
          plot.ghostLayer
        );
        gsap.to(line, { opacity: 0.12, duration: 0.75, delay: 0.25, ease: 'power2.out' });
      });
    }

    prevCut = cut;
  };

  const play = () => {
    tl?.kill();
    prevCut = null;
    recordedSegs.length = 0;
    plot.ghostLayer.replaceChildren();
    gsap.set([counterChip, ceilingWall, verdictCard, pivotA, pivotB], { opacity: 0 });

    plot.clearCut();
    plot.setAllPointsFullOpacity();
    plaque.update(cuts[0].params);
    setCaption(CAPTION_NARRATOR);

    tl = gsap.timeline();
    plot.schedulePointsPopIn(tl, 0.08, 0.4);
    tl.to(counterChip, { opacity: 1, duration: 0.22, ease: 'power2.out' }, 0.65);

    // Accelerating film-splice cadence: 1.15s -> 0.82s -> 0.60s -> 0.48s -> hard brake on #5!
    const times = [0.76, 1.91, 2.73, 3.33, 3.81];
    cuts.forEach((cut, idx) => {
      tl!.call(() => hardCut(cut, idx, idx === cuts.length - 1), undefined, times[idx]);
    });

    tl.to(ceilingWall, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 4.02).to(
      verdictCard,
      { opacity: 1, duration: 0.38, ease: 'power2.out' },
      4.22
    );
  };

  play();

  return {
    replay: play,
    destroy() {
      tl?.kill();
      gsap.killTweensOf([counterChip, ceilingWall, verdictCard, pivotA, pivotB, accScale]);
      plot.destroy();
      plaque.destroy();
      root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.4 The Limit of One Line (3-Way Jump-Cut Comparison)
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_4_linear_limit: SliceDefinition = {
  id: '2.4',
  code: '2.4',
  title: 'Slice 2.4 — Limit of One Line',
  narration: CAPTION_NARRATOR,
  defaultVariant: 'afterimage-trails',
  variants: [
    { id: 'afterimage-trails', label: 'A: Afterimage Archive' },
    { id: 'shutter-ceiling', label: 'B: Shutter Cadence & Ceiling' },
    { id: 'montage-verdict', label: 'C: Snap-Flip Montage → Verdict' },
  ],
  mount(container, options): SliceInstance {
    // Deterministically compute the 5 distinct high-scoring linear cuts on Atoll & Valleys (334 pts)
    const bestCuts = solveFiveDistinctBestCuts();

    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Single-neuron linear boundary jumping crisply across best-scoring orientations on the 334-point Atoll and Valleys harvest map, hitting an accuracy ceiling around 65%',
    });

    const svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    svgStyle.textContent = `
      .s24-stage text { user-select: none; -webkit-user-select: none; }
      .s24-stage .s24-pt { transition: opacity 0.08s ease-out; }
    `;
    svg.appendChild(svgStyle);

    const stageLayer = svgEl('g', { class: 's24-stage' }, svg);
    container.replaceChildren(svg);

    let activeVariant: VariantId = (options.variantId as VariantId) || 'afterimage-trails';
    let controller: VariantController | null = null;

    const mountVariant = (id: VariantId) => {
      controller?.destroy();
      stageLayer.replaceChildren();
      activeVariant = id;

      if (id === 'shutter-ceiling') {
        controller = mountVariantB(stageLayer, bestCuts, options.setCaption);
      } else if (id === 'montage-verdict') {
        controller = mountVariantC(stageLayer, bestCuts, options.setCaption);
      } else {
        controller = mountVariantA(stageLayer, bestCuts, options.setCaption);
      }
    };

    mountVariant(activeVariant);

    return {
      replay() {
        controller?.replay();
      },
      setVariant(variantId: string) {
        mountVariant(variantId as VariantId);
      },
      destroy() {
        controller?.destroy();
        svg.remove();
      },
    };
  },
};
