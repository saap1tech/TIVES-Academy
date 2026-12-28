import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import {
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
} from '../data/complexDatasets';
import { RULE_CHALLENGE_STEPS } from '../data/ruleChallengePlots';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ── Visual Tokens (Exact Continuity with 2.2a Variant B Right Plaque & Locked 2.2b C) ──

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const SLATE_NODE_STROKE = '#3F3F46';
const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';
const GOOD_TINT = 'rgba(22, 163, 74, 0.085)';
const POOR_TINT = 'rgba(225, 29, 72, 0.045)';

const MISS_OPACITY = '0.32';

interface NeuronParams {
  w1: number; // Temp weight ∈ [-2.0, 2.0]
  w2: number; // Rain weight ∈ [-2.0, 2.0]
  b: number; // Bias ∈ [-1.5, 1.5]
}

interface ScreenPoint {
  x: number;
  y: number;
}

const LIMITS = {
  w1: { min: -2.0, max: 2.0 },
  w2: { min: -2.0, max: 2.0 },
  b: { min: -1.5, max: 1.5 },
} as const;

// Starts clearly tilted the wrong way (~55% accuracy) so the learner physically trains it to 100%
const INITIAL_PARAMS: NeuronParams = {
  w1: 0.55,
  w2: 0.95,
  b: 0.2,
};

// ── Shared Plot Geometry (Exact 950:620 = 1.532 Isotropic Aspect Ratio in Open ~68% Left Stage) ──

const PLOT = {
  ox: 168,
  oy: 758,
  w: 890,
  h: 580,
  xEnd: 1058,
  yTop: 178,
} as const;

const HANDLE_PAD = 22;
const HANDLE_BOUNDS = {
  minX: PLOT.ox + HANDLE_PAD,
  maxX: PLOT.xEnd - HANDLE_PAD,
  minY: PLOT.yTop + HANDLE_PAD,
  maxY: PLOT.oy - HANDLE_PAD,
} as const;
const MIN_HANDLE_SEP = 64; // Minimum separation in SVG px so handles can never collapse

const PLAQUE = {
  x: 1365,
  w: 480,
  cx: 1605,
} as const;

const CAPTION_START =
  'Drag the line — or nudge w₁, w₂, and b — until this single neuron separates every harvest.';
const CAPTION_SOLVED =
  '100% accuracy — one straight cut tuned by three numbers cleanly splits the whole farm map.';
const CAPTION_CLOSED_SOLVED =
  'Clean separation locked in. One neuron can solve any split a straight line can draw.';
const CAPTION_CLOSED_PARTIAL =
  'Every straight boundary on this map comes straight from those three numbers: w₁, w₂, and b.';

// ── Precomputed Step 2 (Diagonal Split) Dataset ──────────────────────────────

interface IndexedPoint {
  pt: FarmPoint;
  u: number; // (T - 26) / 16 ∈ [-1, 1]
  v: number; // (R - 50) / 50 ∈ [-1, 1]
  px: number;
  py: number;
  isGood: boolean;
}

const DIAGONAL_POINTS: IndexedPoint[] = (() => {
  const step = RULE_CHALLENGE_STEPS.find((s) => s.id === 'diagonal');
  const raw = step ? step.points : [];
  return raw.map((pt) => {
    const u = (pt.temp - 26) / 16;
    const v = (pt.rain - 50) / 50;
    const px = PLOT.ox + ((pt.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w;
    const py = PLOT.oy - ((pt.rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h;
    return { pt, u, v, px, py, isGood: pt.outcome === 'good' };
  });
})();

// ── Pure Math & Coordinate Helpers ───────────────────────────────────────────

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundParam(val: number): number {
  const r = Math.round(val * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

function formatSigned(val: number, decimals = 2): string {
  const rounded = Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
  const absStr = Math.abs(rounded).toFixed(decimals);
  if (rounded < 0) return `−${absStr}`;
  return `+${absStr}`;
}

function uToX(u: number): number {
  return PLOT.ox + (u + 1) * 0.5 * PLOT.w;
}

function vToY(v: number): number {
  return PLOT.oy - (v + 1) * 0.5 * PLOT.h;
}

function xToU(x: number): number {
  return ((x - PLOT.ox) / PLOT.w) * 2 - 1;
}

function yToV(y: number): number {
  return ((PLOT.oy - y) / PLOT.h) * 2 - 1;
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

function clientToSvg(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): ScreenPoint | null {
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const local = pt.matrixTransform(ctm.inverse());
  return { x: local.x, y: local.y };
}

// ── Exact Sutherland-Hodgman Half-Plane Clip & Liang-Barsky Line-Box Intersection ──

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

/** Exact clip of [-1, 1]² against sign * (w1·u + w2·v + b) >= 0 */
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
  au: number;
  av: number;
  bu: number;
  bv: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Screen-space unit vector strictly perpendicular to the drawn line pointing toward Good (f > 0) */
  screenNx: number;
  screenNy: number;
  /** Screen-space unit vector along A -> B */
  screenTx: number;
  screenTy: number;
  lenPx: number;
}

/** Exact Liang-Barsky clip of w1·u + w2·v + b = 0 to [-1, 1]² with consistent directed orientation */
function clipBoundarySegment(w1: number, w2: number, b: number): ClippedBoundary | null {
  const mag = Math.hypot(w1, w2);
  if (mag < 0.05) return null;

  const nu = w1 / mag;
  const nv = w2 / mag;
  const p0u = (-b / mag) * nu;
  const p0v = (-b / mag) * nv;
  // Consistent tangent (90° CCW from normal in math coords): A is -t, B is +t
  const tu = -nv;
  const tv = nu;

  let sMin = -Infinity;
  let sMax = Infinity;

  const clipAxis = (p0: number, d: number): boolean => {
    if (Math.abs(d) < 1e-9) {
      return p0 >= -1 && p0 <= 1;
    }
    let t1 = (-1 - p0) / d;
    let t2 = (1 - p0) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    sMin = Math.max(sMin, t1);
    sMax = Math.min(sMax, t2);
    return sMin <= sMax;
  };

  if (!clipAxis(p0u, tu) || !clipAxis(p0v, tv)) return null;
  if (!Number.isFinite(sMin) || !Number.isFinite(sMax) || sMax - sMin < 1e-4) return null;

  const au = p0u + sMin * tu;
  const av = p0v + sMin * tv;
  const bu = p0u + sMax * tu;
  const bv = p0v + sMax * tv;

  const ax = uToX(au);
  const ay = vToY(av);
  const bx = uToX(bu);
  const by = vToY(bv);

  const dx = bx - ax;
  const dy = by - ay;
  const lenPx = Math.hypot(dx, dy);
  if (lenPx < 1) return null;

  const screenTx = dx / lenPx;
  const screenTy = dy / lenPx;

  // Screen-space perpendicular pointing strictly into f > 0
  const rawNx = w1 / PLOT.w;
  const rawNy = -w2 / PLOT.h;
  const nLen = Math.hypot(rawNx, rawNy) || 1;
  const screenNx = rawNx / nLen;
  const screenNy = rawNy / nLen;

  return {
    au,
    av,
    bu,
    bv,
    ax,
    ay,
    bx,
    by,
    screenNx,
    screenNy,
    screenTx,
    screenTy,
    lenPx,
  };
}

// ── Free 2D Handle Geometry & Safeguards ─────────────────────────────────────

function clampHandleToBounds(x: number, y: number): ScreenPoint {
  return {
    x: clamp(x, HANDLE_BOUNDS.minX, HANDLE_BOUNDS.maxX),
    y: clamp(y, HANDLE_BOUNDS.minY, HANDLE_BOUNDS.maxY),
  };
}

/**
 * Enforce both plot-box clamping AND strict minimum separation (>= MIN_HANDLE_SEP)
 * between the dragged handle and the anchored handle — even in tight plot corners.
 */
function constrainHandleAgainstAnchor(
  rawMoving: ScreenPoint,
  anchor: ScreenPoint,
  fallbackDir: ScreenPoint
): ScreenPoint {
  const target = clampHandleToBounds(rawMoving.x, rawMoving.y);
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const dist = Math.hypot(dx, dy);

  if (dist >= MIN_HANDLE_SEP) {
    return target;
  }

  const ux = dist > 1e-4 ? dx / dist : fallbackDir.x;
  const uy = dist > 1e-4 ? dy / dist : fallbackDir.y;
  const pushedX = anchor.x + ux * MIN_HANDLE_SEP;
  const pushedY = anchor.y + uy * MIN_HANDLE_SEP;

  if (
    pushedX >= HANDLE_BOUNDS.minX &&
    pushedX <= HANDLE_BOUNDS.maxX &&
    pushedY >= HANDLE_BOUNDS.minY &&
    pushedY <= HANDLE_BOUNDS.maxY
  ) {
    return { x: pushedX, y: pushedY };
  }

  // Exact analytical intersection of circle(anchor, MIN_HANDLE_SEP) with the 4 padded edges
  const R2 = MIN_HANDLE_SEP * MIN_HANDLE_SEP;
  const candidates: ScreenPoint[] = [];

  for (const bx of [HANDLE_BOUNDS.minX, HANDLE_BOUNDS.maxX]) {
    const rem = R2 - (bx - anchor.x) * (bx - anchor.x);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const by of [anchor.y - root, anchor.y + root]) {
        if (by >= HANDLE_BOUNDS.minY && by <= HANDLE_BOUNDS.maxY) {
          candidates.push({ x: bx, y: by });
        }
      }
    }
  }
  for (const by of [HANDLE_BOUNDS.minY, HANDLE_BOUNDS.maxY]) {
    const rem = R2 - (by - anchor.y) * (by - anchor.y);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const bx of [anchor.x - root, anchor.x + root]) {
        if (bx >= HANDLE_BOUNDS.minX && bx <= HANDLE_BOUNDS.maxX) {
          candidates.push({ x: bx, y: by });
        }
      }
    }
  }

  if (candidates.length > 0) {
    let best = candidates[0];
    let bestD2 = Infinity;
    for (const c of candidates) {
      const d2 = (c.x - target.x) * (c.x - target.x) + (c.y - target.y) * (c.y - target.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = c;
      }
    }
    return best;
  }

  return clampHandleToBounds(pushedX, pushedY);
}

/**
 * Derive (w1, w2, b) smoothly from directed handles H1 -> H2, preserving targetMag
 * while honoring w1, w2 ∈ [-2, 2] and b ∈ [-1.5, 1.5] so the line stays glued to both handles.
 */
function paramsFromHandles(
  h1: ScreenPoint,
  h2: ScreenPoint,
  targetMag: number
): NeuronParams {
  const u1 = xToU(h1.x);
  const v1 = yToV(h1.y);
  const u2 = xToU(h2.x);
  const v2 = yToV(h2.y);

  const du = u2 - u1;
  const dv = v2 - v1;
  const len = Math.hypot(du, dv);
  if (len < 1e-6) {
    return { ...INITIAL_PARAMS };
  }

  // Directed normal strictly consistent with clipBoundarySegment (t = (-nv, nu) => n = (tv, -tu))
  const nu = dv / len;
  const nv = -du / len;

  const midU = (u1 + u2) * 0.5;
  const midV = (v1 + v2) * 0.5;
  const d = -(nu * midU + nv * midV);

  const maxComp = Math.max(Math.abs(nu), Math.abs(nv), 1e-6);
  const maxMagW = LIMITS.w1.max / maxComp;
  const maxMagB = Math.abs(d) > 1e-6 ? LIMITS.b.max / Math.abs(d) : Infinity;
  const safeMag = Math.min(Math.max(0.35, targetMag), maxMagW, maxMagB);

  return {
    w1: clamp(nu * safeMag, LIMITS.w1.min, LIMITS.w1.max),
    w2: clamp(nv * safeMag, LIMITS.w2.min, LIMITS.w2.max),
    b: clamp(d * safeMag, LIMITS.b.min, LIMITS.b.max),
  };
}

/** Clip visible boundary segment against the padded inner handle box */
function clipSegmentToHandleBounds(seg: ClippedBoundary): { dLo: number; dHi: number } | null {
  let dLo = 0;
  let dHi = seg.lenPx;

  const clipAxis = (origin: number, dir: number, minVal: number, maxVal: number): boolean => {
    if (Math.abs(dir) < 1e-8) {
      return origin >= minVal && origin <= maxVal;
    }
    let t1 = (minVal - origin) / dir;
    let t2 = (maxVal - origin) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    dLo = Math.max(dLo, t1);
    dHi = Math.min(dHi, t2);
    return dLo <= dHi;
  };

  if (
    !clipAxis(seg.ax, seg.screenTx, HANDLE_BOUNDS.minX, HANDLE_BOUNDS.maxX) ||
    !clipAxis(seg.ay, seg.screenTy, HANDLE_BOUNDS.minY, HANDLE_BOUNDS.maxY)
  ) {
    return null;
  }
  return { dLo, dHi };
}

/**
 * Smoothly project existing handles onto a slider-updated boundary (or place cleanly
 * at 30% & 70% of the padded visible segment on fresh init / reset), always respecting
 * both inner bounds and MIN_HANDLE_SEP.
 */
function computeHandlesOnSegment(
  seg: ClippedBoundary,
  prev: { h1: ScreenPoint; h2: ScreenPoint } | null
): { h1: ScreenPoint; h2: ScreenPoint } {
  const span = clipSegmentToHandleBounds(seg);
  if (!span) {
    const midX = (seg.ax + seg.bx) * 0.5;
    const midY = (seg.ay + seg.by) * 0.5;
    const h1 = clampHandleToBounds(
      midX - seg.screenTx * (MIN_HANDLE_SEP * 0.5),
      midY - seg.screenTy * (MIN_HANDLE_SEP * 0.5)
    );
    const h2 = constrainHandleAgainstAnchor(
      {
        x: midX + seg.screenTx * (MIN_HANDLE_SEP * 0.5),
        y: midY + seg.screenTy * (MIN_HANDLE_SEP * 0.5),
      },
      h1,
      { x: seg.screenTx, y: seg.screenTy }
    );
    return { h1, h2 };
  }

  const padLen = span.dHi - span.dLo;
  let d1: number;
  let d2: number;

  if (prev) {
    // Orthogonal projection of previous handles onto the updated line so slider motion glides
    d1 = (prev.h1.x - seg.ax) * seg.screenTx + (prev.h1.y - seg.ay) * seg.screenTy;
    d2 = (prev.h2.x - seg.ax) * seg.screenTx + (prev.h2.y - seg.ay) * seg.screenTy;
    d1 = clamp(d1, span.dLo, span.dHi);
    d2 = clamp(d2, span.dLo, span.dHi);
  } else {
    d1 = span.dLo + padLen * 0.3;
    d2 = span.dLo + padLen * 0.7;
  }

  if (padLen >= MIN_HANDLE_SEP) {
    if (d2 - d1 < MIN_HANDLE_SEP) {
      const mid = clamp(
        (d1 + d2) * 0.5,
        span.dLo + MIN_HANDLE_SEP * 0.5,
        span.dHi - MIN_HANDLE_SEP * 0.5
      );
      d1 = mid - MIN_HANDLE_SEP * 0.5;
      d2 = mid + MIN_HANDLE_SEP * 0.5;
    }
    return {
      h1: clampHandleToBounds(seg.ax + seg.screenTx * d1, seg.ay + seg.screenTy * d1),
      h2: clampHandleToBounds(seg.ax + seg.screenTx * d2, seg.ay + seg.screenTy * d2),
    };
  }

  // Short corner sliver inside padded box: keep handles valid and cleanly separated
  const midD = (span.dLo + span.dHi) * 0.5;
  const anchor = clampHandleToBounds(
    seg.ax + seg.screenTx * span.dLo,
    seg.ay + seg.screenTy * span.dLo
  );
  const far = constrainHandleAgainstAnchor(
    {
      x: seg.ax + seg.screenTx * (midD + MIN_HANDLE_SEP),
      y: seg.ay + seg.screenTy * (midD + MIN_HANDLE_SEP),
    },
    anchor,
    { x: seg.screenTx, y: seg.screenTy }
  );
  return { h1: anchor, h2: far };
}

interface EvalResult {
  correctCount: number;
  total: number;
  pct: number;
  correctFlags: boolean[];
}

function evaluateDataset(params: NeuronParams): EvalResult {
  const { w1, w2, b } = params;
  const isDegenerate = Math.hypot(w1, w2) < 0.05;
  let correctCount = 0;
  const correctFlags: boolean[] = new Array(DIAGONAL_POINTS.length);

  for (let i = 0; i < DIAGONAL_POINTS.length; i++) {
    const pt = DIAGONAL_POINTS[i];
    const score = isDegenerate ? b : w1 * pt.u + w2 * pt.v + b;
    const predGood = score >= 0;
    const ok = predGood === pt.isGood;
    correctFlags[i] = ok;
    if (ok) correctCount++;
  }

  const total = DIAGONAL_POINTS.length;
  const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  return { correctCount, total, pct, correctFlags };
}

// ── Shared Vector Marks & Shadow Defs (Exact Match to 2.2a Sculpted Flow) ────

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

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const aurora = BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim');
  if (aurora) {
    return aurora.create(underlay, overlay, shell);
  }
  return {
    setInteractive() {},
    destroy() {},
  };
}

// ── Reusable Tactile SVG Slider Component (Zero-Drift, Center-Zero Bidirectional Fill) ──

interface SvgSliderOpts {
  svg: SVGSVGElement;
  parent: Element;
  x: number;
  y: number;
  width: number;
  min: number;
  max: number;
  step?: number;
  accent: string;
  softFill: string;
  symbol: string;
  compact?: boolean;
  onChange: (value: number) => void;
}

interface SvgSliderHandle {
  group: SVGGElement;
  setValue(val: number): void;
  setDisabled(disabled: boolean): void;
}

function createSvgSlider(opts: SvgSliderOpts): SvgSliderHandle {
  const { svg, parent, x, y, width, min, max, accent, softFill, symbol, compact } = opts;
  const step = opts.step ?? 0.01;
  const trackY = compact ? 18 : 22;
  const trackH = compact ? 5.5 : 6.5;
  const thumbR = compact ? 9.5 : 10.5;

  const group = svgEl('g', { class: 's22b-slider', transform: `translate(${x}, ${y})` }, parent);

  svgText(
    symbol,
    {
      x: 0,
      y: 0,
      fill: accent,
      'font-family': fonts.mono,
      'font-size': compact ? 14.5 : 16,
      'font-weight': 700,
    },
    group
  );

  const valText = svgText(
    '+0.00',
    {
      x: width,
      y: 0,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': compact ? 14.5 : 16,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    group
  );

  svgEl(
    'rect',
    {
      x: 0,
      y: trackY - trackH / 2,
      width,
      height: trackH,
      rx: trackH / 2,
      fill: '#EAEAEF',
    },
    group
  );

  const zeroFrac = (0 - min) / (max - min);
  const zeroX = zeroFrac * width;
  svgEl(
    'line',
    {
      x1: zeroX.toFixed(1),
      y1: (trackY - trackH / 2 - 4).toFixed(1),
      x2: zeroX.toFixed(1),
      y2: (trackY + trackH / 2 + 4).toFixed(1),
      stroke: '#C8C8D4',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
    },
    group
  );

  const fillBar = svgEl(
    'rect',
    {
      x: zeroX.toFixed(1),
      y: trackY - trackH / 2,
      width: 0,
      height: trackH,
      rx: trackH / 2,
      fill: accent,
      opacity: 0.85,
    },
    group
  );

  const thumbGroup = svgEl('g', { transform: `translate(${zeroX.toFixed(1)}, ${trackY})` }, group);
  const thumbHalo = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: thumbR + 6,
      fill: softFill,
      opacity: 0,
    },
    thumbGroup
  );
  const thumbCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: thumbR,
      fill: '#FFFFFF',
      stroke: accent,
      'stroke-width': 2.6,
    },
    thumbGroup
  );
  const thumbCore = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 2.6,
      fill: accent,
    },
    thumbGroup
  );

  const hitRect = svgEl(
    'rect',
    {
      x: -12,
      y: trackY - 22,
      width: width + 24,
      height: 44,
      fill: 'transparent',
      cursor: 'pointer',
      tabindex: '0',
      role: 'slider',
      'aria-label': symbol,
      'aria-valuemin': String(min),
      'aria-valuemax': String(max),
      'aria-valuenow': '0',
    },
    group
  );

  let currentVal = 0;
  let disabled = false;
  let dragging = false;

  const renderVal = (val: number) => {
    currentVal = clamp(val, min, max);
    const frac = (currentVal - min) / (max - min);
    const tx = frac * width;
    thumbGroup.setAttribute('transform', `translate(${tx.toFixed(2)}, ${trackY})`);

    const barX = Math.min(zeroX, tx);
    const barW = Math.abs(tx - zeroX);
    fillBar.setAttribute('x', barX.toFixed(2));
    fillBar.setAttribute('width', barW.toFixed(2));
    fillBar.setAttribute('opacity', currentVal < 0 ? '0.62' : '0.88');
    thumbCircle.setAttribute('fill', currentVal < 0 ? softFill : '#FFFFFF');
    thumbCore.setAttribute('fill', accent);

    valText.textContent = formatSigned(currentVal, 2);
    valText.setAttribute(
      'fill',
      Math.abs(currentVal) < 0.015 ? colors.textSubtle : colors.textPrimary
    );
    hitRect.setAttribute('aria-valuenow', currentVal.toFixed(2));
  };

  const updateFromClientX = (clientX: number, clientY: number) => {
    const gCtm = group.getScreenCTM();
    let localX: number;
    if (gCtm) {
      const sp = svg.createSVGPoint();
      sp.x = clientX;
      sp.y = clientY;
      localX = sp.matrixTransform(gCtm.inverse()).x;
    } else {
      const pt = clientToSvg(svg, clientX, clientY);
      if (!pt) return;
      localX = pt.x - x;
    }
    const frac = clamp(localX / width, 0, 1);
    const raw = min + frac * (max - min);
    const snapped = Math.round(raw / step) * step;
    const next = roundParam(clamp(snapped, min, max));
    if (Math.abs(next - currentVal) > 1e-6) {
      renderVal(next);
      opts.onChange(next);
    }
  };

  hitRect.addEventListener('pointerenter', () => {
    if (disabled) return;
    gsap.to(thumbHalo, { opacity: 1, duration: 0.16, overwrite: 'auto' });
  });
  hitRect.addEventListener('pointerleave', () => {
    if (!dragging) {
      gsap.to(thumbHalo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    }
  });
  hitRect.addEventListener('pointerdown', (e) => {
    if (disabled) return;
    e.preventDefault();
    dragging = true;
    hitRect.setPointerCapture(e.pointerId);
    hitRect.setAttribute('cursor', 'grabbing');
    gsap.to(thumbHalo, {
      opacity: 1,
      attr: { r: thumbR + 8 },
      duration: 0.14,
      overwrite: 'auto',
    });
    updateFromClientX(e.clientX, e.clientY);
  });
  hitRect.addEventListener('pointermove', (e) => {
    if (!dragging || disabled) return;
    updateFromClientX(e.clientX, e.clientY);
  });
  const endDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    try {
      hitRect.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    hitRect.setAttribute('cursor', disabled ? 'default' : 'pointer');
    gsap.to(thumbHalo, {
      opacity: 0,
      attr: { r: thumbR + 6 },
      duration: 0.18,
      overwrite: 'auto',
    });
  };
  hitRect.addEventListener('pointerup', endDrag);
  hitRect.addEventListener('pointercancel', endDrag);

  hitRect.addEventListener('keydown', (e) => {
    if (disabled) return;
    const delta = e.shiftKey ? 0.01 : 0.05;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = roundParam(clamp(currentVal + delta, min, max));
      renderVal(next);
      opts.onChange(next);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = roundParam(clamp(currentVal - delta, min, max));
      renderVal(next);
      opts.onChange(next);
    }
  });

  return {
    group,
    setValue: renderVal,
    setDisabled(d: boolean) {
      disabled = d;
      hitRect.setAttribute('cursor', d ? 'default' : 'pointer');
      group.setAttribute('opacity', d ? '0.48' : '1');
    },
  };
}

// ── Reusable Crisp SVG Pill Button ───────────────────────────────────────────

type ButtonTone = 'ghost' | 'outline' | 'primary' | 'success';

interface SvgButtonHandle {
  group: SVGGElement;
  setTone(tone: ButtonTone): void;
  setVisible(visible: boolean): void;
}

function createSvgPillButton(
  parent: Element,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
    tone: ButtonTone;
    fontSize?: number;
    onClick: () => void;
  }
): SvgButtonHandle {
  const { x, y, width, height, onClick } = opts;
  const fontSize = opts.fontSize ?? 15;
  const group = svgEl(
    'g',
    {
      class: 's22b-pill-btn',
      transform: `translate(${x}, ${y})`,
      cursor: 'pointer',
      role: 'button',
      tabindex: '0',
    },
    parent
  );

  const rect = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width,
      height,
      rx: height / 2,
      'stroke-width': 1.4,
    },
    group
  );

  const labelEl = svgText(
    opts.label,
    {
      x: width / 2,
      y: height / 2 + fontSize * 0.35,
      'text-anchor': 'middle',
      'font-family': fonts.ui,
      'font-size': fontSize,
      'font-weight': 600,
      'letter-spacing': '-0.01em',
      'pointer-events': 'none',
    },
    group
  );

  let currentTone: ButtonTone = opts.tone;
  let hovered = false;

  const applyTone = () => {
    if (currentTone === 'primary') {
      rect.setAttribute('fill', hovered ? '#27272D' : '#111114');
      rect.setAttribute('stroke', hovered ? '#27272D' : '#111114');
      labelEl.setAttribute('fill', '#FFFFFF');
    } else if (currentTone === 'success') {
      rect.setAttribute('fill', hovered ? '#15803D' : colors.green);
      rect.setAttribute('stroke', hovered ? '#15803D' : colors.green);
      labelEl.setAttribute('fill', '#FFFFFF');
    } else if (currentTone === 'outline') {
      rect.setAttribute('fill', hovered ? '#F5F5F7' : '#FFFFFF');
      rect.setAttribute('stroke', hovered ? '#C8C8D4' : colors.borderStrong);
      labelEl.setAttribute('fill', colors.textPrimary);
    } else {
      rect.setAttribute('fill', hovered ? '#F5F5F7' : 'transparent');
      rect.setAttribute('stroke', 'transparent');
      labelEl.setAttribute('fill', hovered ? colors.textPrimary : colors.textMuted);
    }
  };

  applyTone();

  group.addEventListener('pointerenter', () => {
    hovered = true;
    applyTone();
  });
  group.addEventListener('pointerleave', () => {
    hovered = false;
    applyTone();
  });
  group.addEventListener('click', () => onClick());
  group.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  });

  return {
    group,
    setTone(tone: ButtonTone) {
      currentTone = tone;
      applyTone();
    },
    setVisible(visible: boolean) {
      group.style.display = visible ? '' : 'none';
    },
  };
}

// ── Live Drag-to-Scrub Formula Crown (Locked Variant C) ──────────────────────

interface FormulaCrownHandle {
  group: SVGGElement;
  update(params: NeuronParams): void;
  setDisabled(disabled: boolean): void;
}

function createFormulaCrown(
  parent: Element,
  opts: {
    x: number;
    y: number;
    scale: number;
    shadowId: string;
    onScrub: (key: keyof NeuronParams, next: number) => void;
    getParams: () => NeuronParams;
  }
): FormulaCrownHandle {
  const group = svgEl(
    'g',
    {
      class: 'formula-crown',
      transform: `translate(${opts.x}, ${opts.y}) scale(${opts.scale})`,
    },
    parent
  );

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
      filter: `url(#${opts.shadowId})`,
    },
    group
  );

  const fontSize = 27;

  const makeToken = (
    cx: number,
    w: number,
    color: string,
    softBg: string,
    key: keyof NeuronParams,
    suffix?: string
  ) => {
    const tg = svgEl('g', { cursor: 'ew-resize' }, group);
    const pillBg = svgEl(
      'rect',
      {
        x: cx - w / 2,
        y: -25,
        width: w,
        height: 46,
        rx: 10,
        fill: softBg,
        stroke: color,
        'stroke-opacity': 0.25,
        'stroke-width': 1.4,
      },
      tg
    );
    const valEl = svgText(
      '+0.00',
      {
        x: cx,
        y: 8,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': fontSize,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      tg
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
      tg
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
          'font-size': fontSize,
          'font-weight': 700,
          opacity: 0.78,
        },
        group
      );
    }

    let disabled = false;
    let active = false;
    let startX = 0;
    let startVal = 0;
    const lim = LIMITS[key];

    tg.addEventListener('pointerenter', () => {
      if (disabled) return;
      pillBg.setAttribute('stroke-opacity', '0.68');
    });
    tg.addEventListener('pointerleave', () => {
      if (!active) pillBg.setAttribute('stroke-opacity', '0.25');
    });
    tg.addEventListener('pointerdown', (e) => {
      if (disabled) return;
      e.preventDefault();
      active = true;
      tg.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startVal = opts.getParams()[key];
      pillBg.setAttribute('stroke-opacity', '0.95');
    });
    tg.addEventListener('pointermove', (e) => {
      if (!active || disabled) return;
      const dx = e.clientX - startX;
      const next = roundParam(clamp(startVal + dx * 0.012, lim.min, lim.max));
      opts.onScrub(key, next);
    });
    const end = (e: PointerEvent) => {
      if (!active) return;
      active = false;
      try {
        tg.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      pillBg.setAttribute('stroke-opacity', '0.25');
    };
    tg.addEventListener('pointerup', end);
    tg.addEventListener('pointercancel', end);

    return {
      valEl,
      setDisabled(d: boolean) {
        disabled = d;
        tg.setAttribute('cursor', d ? 'default' : 'ew-resize');
      },
    };
  };

  const tokW1 = makeToken(-206, 108, colors.orange, colors.orangeSoft, 'w1', '·T');
  const tokW2 = makeToken(-44, 108, colors.cobalt, colors.cobaltSoft, 'w2', '·R');
  const tokB = makeToken(106, 106, VIOLET, VIOLET_BG, 'b');

  svgText(
    '> 0',
    {
      x: 218,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    group
  );

  return {
    group,
    update(params: NeuronParams) {
      tokW1.valEl.textContent = formatSigned(params.w1, 2);
      tokW2.valEl.textContent = formatSigned(params.w2, 2);
      tokB.valEl.textContent = formatSigned(params.b, 2);
    },
    setDisabled(d: boolean) {
      tokW1.setDisabled(d);
      tokW2.setDisabled(d);
      tokB.setDisabled(d);
    },
  };
}

// ── Live Top-to-Bottom Vertical Single Neuron (Locked Variant C Proportions) ──

interface VerticalNeuronLayout {
  tempX: number;
  tempY: number;
  rainX: number;
  rainY: number;
  heroX: number;
  heroY: number;
  heroR: number;
  yieldX: number;
  yieldY: number;
  inputScale: number;
  yieldScale: number;
  labelGap: number;
}

interface VerticalNeuronHandle {
  group: SVGGElement;
  update(params: NeuronParams): void;
  pulseSolved(): void;
  destroy(): void;
}

function createVerticalNeuron(
  parent: Element,
  layout: VerticalNeuronLayout,
  shadowId: string
): VerticalNeuronHandle {
  const group = svgEl('g', { class: 'live-vertical-neuron' }, parent);
  const edgesLayer = svgEl('g', { class: 'v-edges' }, group);
  const nodesLayer = svgEl('g', { class: 'v-nodes' }, group);
  const badgesLayer = svgEl('g', { class: 'v-badges' }, group);

  const inR = 39 * layout.inputScale;
  const outR = 48 * layout.yieldScale;
  const labelGap = layout.labelGap;

  const dTemp = cubicVertPath(
    layout.tempX,
    layout.tempY + inR,
    layout.heroX - 20,
    layout.heroY - layout.heroR - 2,
    0.48
  );
  const dRain = cubicVertPath(
    layout.rainX,
    layout.rainY + inR,
    layout.heroX + 20,
    layout.heroY - layout.heroR - 2,
    0.48
  );
  const outY1 = layout.heroY + layout.heroR + 5;
  const outY2 = layout.yieldY - outR - 9;
  const dOut = `M ${layout.heroX} ${outY1.toFixed(1)} L ${layout.yieldX} ${outY2.toFixed(1)}`;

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
  setTransformRot(outHead, layout.yieldX, outY2, 90, 1);

  // Temp input node
  const tempNode = svgEl('g', {}, nodesLayer);
  setTransform(tempNode, layout.tempX, layout.tempY, layout.inputScale);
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
      y: -(labelGap + 24),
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
      y: -labelGap,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 700,
    },
    tempNode
  );

  // Rain input node
  const rainNode = svgEl('g', {}, nodesLayer);
  setTransform(rainNode, layout.rainX, layout.rainY, layout.inputScale);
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
      y: -(labelGap + 24),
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
      y: -labelGap,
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
  setTransform(heroGroup, layout.heroX, layout.heroY, 1);
  svgEl('circle', { cx: 0, cy: 0, r: layout.heroR + 13, fill: SLATE_HALO }, heroGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: layout.heroR,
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
      r: layout.heroR - 10,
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
      y: layout.heroR * 0.24,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': Math.round(layout.heroR * 0.66),
      'font-weight': 600,
    },
    heroGroup
  );

  // Yield Output Neuron
  const yieldNode = svgEl('g', {}, nodesLayer);
  setTransform(yieldNode, layout.yieldX, layout.yieldY, layout.yieldScale);
  const yieldPulseRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 50,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.2,
      opacity: 0,
    },
    yieldNode
  );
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

  // Green > 0 pill beside output arrow
  const outBadgeG = svgEl('g', {}, badgesLayer);
  setTransform(outBadgeG, layout.heroX + 46, (outY1 + outY2) * 0.5, 1);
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

  return {
    group,
    update(params: NeuronParams) {
      styleRibbon(tempPath, tempAmbient, params.w1);
      styleRibbon(rainPath, rainAmbient, params.w2);
    },
    pulseSolved() {
      gsap.fromTo(
        yieldPulseRing,
        { opacity: 0.88, attr: { r: 48 } },
        { opacity: 0, attr: { r: 84 }, duration: 0.72, ease: 'power2.out', overwrite: 'auto' }
      );
    },
    destroy() {
      ambientAnims.forEach((a) => a.kill());
      gsap.killTweensOf(yieldPulseRing);
      group.remove();
    },
  };
}

// ── Point Visual Nodes (Pure Opacity Feedback: 0.32 Dim -> 1.0 Lit) ──────────

interface PointVisualNodes {
  introWrap: SVGGElement;
  shapeEl: SVGElement;
}

// ── Locked D: Rulers + Key Plot Scaffold + Live Shading + Opacity Feedback ───

interface PlotScaffoldHandle {
  root: SVGGElement;
  lineLayer: SVGGElement;
  handlesLayer: SVGGElement;
  update(params: NeuronParams, evalResult: EvalResult, celebrate: boolean): ClippedBoundary | null;
  playEntrance(tl: gsap.core.Timeline): void;
  destroy(): void;
}

function createPlotScaffold(parent: Element, clipId: string): PlotScaffoldHandle {
  const root = svgEl('g', { class: 's22b-plot' }, parent);

  const defs = svgEl('defs', {}, root);
  const clip = svgEl('clipPath', { id: clipId }, defs);
  svgEl('rect', { x: PLOT.ox, y: PLOT.yTop, width: PLOT.w, height: PLOT.h }, clip);

  // Whisper-light dot-matrix field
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

  // Soft predicted half-plane tints (strictly clipped to plot bounds)
  const regionLayer = svgEl(
    'g',
    { class: 'decision-regions', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );
  const goodPoly = svgEl('path', { fill: GOOD_TINT, d: '' }, regionLayer);
  const poorPoly = svgEl('path', { fill: POOR_TINT, d: '' }, regionLayer);

  // Subtle top & right hairline frame edges
  const plotHairlines = svgEl(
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
  const xAxisLine = svgEl(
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
  const yAxisLine = svgEl(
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

  // Right Margin Beside Plot: Live Accuracy Readout + Compact HARVEST Key
  const sidebarX = PLOT.xEnd + 52; // 1110
  const hudGroup = svgEl('g', { class: 'plot-margin-hud', 'pointer-events': 'none' }, root);

  svgText(
    'ACCURACY',
    {
      x: sidebarX,
      y: PLOT.yTop + 16,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    hudGroup
  );

  const accWrap = svgEl('g', { transform: `translate(${sidebarX}, ${PLOT.yTop + 72})` }, hudGroup);
  const accPctText = svgText(
    '55%',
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

  const barW = 166;
  svgEl(
    'rect',
    {
      x: sidebarX,
      y: PLOT.yTop + 88,
      width: barW,
      height: 5.5,
      rx: 2.75,
      fill: '#EAEAEF',
    },
    hudGroup
  );
  const accBarFill = svgEl(
    'rect',
    {
      x: sidebarX,
      y: PLOT.yTop + 88,
      width: 0,
      height: 5.5,
      rx: 2.75,
      fill: colors.cobalt,
    },
    hudGroup
  );

  const accCountText = svgText(
    '0 / 190 correct',
    {
      x: sidebarX,
      y: PLOT.yTop + 114,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    hudGroup
  );

  const solvedChip = svgEl(
    'g',
    { transform: `translate(${sidebarX}, ${PLOT.yTop + 132})`, opacity: 0 },
    hudGroup
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 132,
      height: 26,
      rx: 13,
      fill: 'rgba(22, 163, 74, 0.11)',
      stroke: 'rgba(22, 163, 74, 0.38)',
      'stroke-width': 1.25,
    },
    solvedChip
  );
  svgText(
    '✓ Perfect split',
    {
      x: 66,
      y: 17.5,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 600,
    },
    solvedChip
  );

  // Compact HARVEST Key
  const keyY = PLOT.yTop + 216;
  svgText(
    'HARVEST',
    {
      x: sidebarX,
      y: keyY,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    hudGroup
  );
  svgEl('circle', { cx: sidebarX + 9, cy: keyY + 31, r: 7.5, fill: colors.green }, hudGroup);
  svgText(
    'Good yield',
    {
      x: sidebarX + 27,
      y: keyY + 37,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    hudGroup
  );
  svgEl('path', { d: diamondPath(sidebarX + 9, keyY + 67, 8.5), fill: colors.rose }, hudGroup);
  svgText(
    'Poor yield',
    {
      x: sidebarX + 27,
      y: keyY + 73,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    hudGroup
  );
  svgText(
    `${DIAGONAL_POINTS.length} seasons`,
    {
      x: sidebarX,
      y: keyY + 108,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    hudGroup
  );

  // 190 Blue-Noise Points (Clean opacity-only feedback: 0.32 misclassified -> 1.0 correct)
  const pointsGroup = svgEl('g', { class: 'dataset-points', 'pointer-events': 'none' }, root);
  const pointNodes: PointVisualNodes[] = [];

  for (const item of DIAGONAL_POINTS) {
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
            class: 's22b-pt',
            cx: 0,
            cy: 0,
            r: 5.5,
            fill: colors.green,
            stroke: colors.stageBg,
            'stroke-width': 1.85,
          },
          introWrap
        )
      : svgEl(
          'path',
          {
            class: 's22b-pt',
            d: diamondPath(0, 0, 6.3),
            fill: colors.rose,
            stroke: colors.stageBg,
            'stroke-width': 1.85,
            'stroke-linejoin': 'round',
          },
          introWrap
        );

    shapeEl.style.opacity = MISS_OPACITY;
    pointNodes.push({ introWrap, shapeEl });
  }

  // Clipped line layer & unclipped interactive handles layer
  const lineLayer = svgEl(
    'g',
    { class: 'decision-line-layer', 'clip-path': `url(#${clipId})` },
    root
  );
  const handlesLayer = svgEl('g', { class: 'decision-handles-layer' }, root);

  let isCurrentlyPerfect = false;
  let cachedFlags: boolean[] | null = null;

  const renderAllPoints = (evalResult: EvalResult) => {
    const mustRefreshAll = cachedFlags === null;

    for (let i = 0; i < pointNodes.length; i++) {
      const ok = evalResult.correctFlags[i];
      if (mustRefreshAll || cachedFlags![i] !== ok) {
        pointNodes[i].shapeEl.style.opacity = ok ? '1' : MISS_OPACITY;
      }
    }

    if (!cachedFlags) {
      cachedFlags = evalResult.correctFlags.slice();
    } else {
      for (let i = 0; i < evalResult.correctFlags.length; i++) {
        cachedFlags[i] = evalResult.correctFlags[i];
      }
    }
  };

  return {
    root,
    lineLayer,
    handlesLayer,
    update(params: NeuronParams, evalResult: EvalResult, celebrate: boolean): ClippedBoundary | null {
      goodPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, 1));
      poorPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, -1));

      renderAllPoints(evalResult);

      const perfect = evalResult.correctCount === evalResult.total;
      accPctText.textContent = `${evalResult.pct}%`;
      accPctText.setAttribute('fill', perfect ? colors.green : colors.textPrimary);
      accBarFill.setAttribute(
        'width',
        ((evalResult.correctCount / evalResult.total) * barW).toFixed(1)
      );
      accBarFill.setAttribute('fill', perfect ? colors.green : colors.cobalt);
      accCountText.textContent = `${evalResult.correctCount} / ${evalResult.total} correct`;
      accCountText.setAttribute('fill', perfect ? colors.green : colors.textMuted);

      if (perfect !== isCurrentlyPerfect) {
        isCurrentlyPerfect = perfect;
        gsap.to(solvedChip, {
          opacity: perfect ? 1 : 0,
          duration: 0.28,
          ease: 'power2.out',
          overwrite: 'auto',
        });
        if (perfect && celebrate) {
          const pop = { s: 1 };
          gsap.to(pop, {
            s: 1.09,
            duration: 0.18,
            yoyo: true,
            repeat: 1,
            ease: 'power2.out',
            onUpdate: () => setTransform(accWrap, sidebarX, PLOT.yTop + 72, pop.s),
          });
        }
      }

      return clipBoundarySegment(params.w1, params.w2, params.b);
    },
    playEntrance(tl: gsap.core.Timeline) {
      prepStrokeDraw(xAxisLine);
      prepStrokeDraw(yAxisLine);
      gsap.set([dotMatrix, plotHairlines, hudGroup, regionLayer, lineLayer, handlesLayer], {
        opacity: 0,
      });
      pointNodes.forEach(({ introWrap }) => introWrap.setAttribute('transform', 'scale(0)'));

      tl.to(xAxisLine, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' }, 0.08)
        .to(yAxisLine, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' }, 0.12)
        .to([dotMatrix, plotHairlines], { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.18)
        .to(hudGroup, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.26);

      const shuffled = pointNodes
        .map(({ introWrap }, i) => ({ el: introWrap, k: ((i * 73 + 19) % 190) / 190 }))
        .sort((a, b) => a.k - b.k);

      shuffled.forEach(({ el }, idx) => {
        const s = { v: 0 };
        const at = 0.24 + (idx / shuffled.length) * 0.34;
        tl.to(
          s,
          {
            v: 1,
            duration: 0.26,
            ease: 'back.out(1.6)',
            onUpdate: () => el.setAttribute('transform', `scale(${s.v.toFixed(3)})`),
          },
          at
        );
      });

      tl.to(regionLayer, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.56)
        .to(lineLayer, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.58)
        .to(handlesLayer, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.66);
    },
    destroy() {
      sunSpin.kill();
      gsap.killTweensOf([
        solvedChip,
        xAxisLine,
        yAxisLine,
        dotMatrix,
        plotHairlines,
        hudGroup,
        regionLayer,
        lineLayer,
        handlesLayer,
      ]);
      root.remove();
    },
  };
}

// ── Free-2D Architectural Tick Line Controller (Locked Variant C) ────────────

interface FreeLineController {
  update(seg: ClippedBoundary | null, handles: { h1: ScreenPoint; h2: ScreenPoint } | null): void;
  setDisabled(disabled: boolean): void;
  destroy(): void;
}

function createFree2DTickLineController(
  svg: SVGSVGElement,
  lineLayer: SVGGElement,
  handlesLayer: SVGGElement,
  shadowId: string,
  getParams: () => NeuronParams,
  getHandles: () => { h1: ScreenPoint; h2: ScreenPoint } | null,
  onHandleDrag: (nextParams: NeuronParams, nextHandles: { h1: ScreenPoint; h2: ScreenPoint }) => void
): FreeLineController {
  // Architectural emerald normal ticks along the Good side of the cut line
  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 1.75,
      'stroke-opacity': 0.56,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    lineLayer
  );

  const lineGlow = svgEl(
    'line',
    {
      stroke: colors.cobalt,
      'stroke-width': 9,
      'stroke-opacity': 0,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    lineLayer
  );

  const lineStroke = svgEl(
    'line',
    {
      stroke: '#111114',
      'stroke-width': 3.0,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    lineLayer
  );

  const lineHit = svgEl(
    'line',
    {
      stroke: 'transparent',
      'stroke-width': 28,
      'stroke-linecap': 'round',
      cursor: 'grab',
    },
    handlesLayer
  );

  const makePrecisionHandle = () => {
    const g = svgEl('g', { cursor: 'grab' }, handlesLayer);
    const halo = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 21, fill: 'rgba(17, 17, 20, 0.09)', opacity: 0 },
      g
    );
    svgEl(
      'rect',
      {
        x: -9.5,
        y: -9.5,
        width: 19,
        height: 19,
        rx: 5.5,
        fill: '#FFFFFF',
        stroke: '#111114',
        'stroke-width': 2.6,
        transform: 'rotate(45)',
        filter: `url(#${shadowId})`,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.9, fill: colors.cobalt, 'pointer-events': 'none' }, g);
    svgEl('circle', { cx: 0, cy: 0, r: 26, fill: 'transparent' }, g);
    return { g, halo };
  };

  const handleA = makePrecisionHandle();
  const handleB = makePrecisionHandle();

  let disabled = false;
  let dragMode: 'none' | 'translate' | 'handleA' | 'handleB' = 'none';
  let startPointer: ScreenPoint = { x: 0, y: 0 };
  let startH1: ScreenPoint = { x: 0, y: 0 };
  let startH2: ScreenPoint = { x: 0, y: 0 };
  let startMag = 1;
  let lastValidDir: ScreenPoint = { x: 1, y: 0 };

  const setActive = (on: boolean) => {
    gsap.to(lineGlow, {
      attr: { 'stroke-opacity': on ? 0.16 : 0 },
      duration: 0.15,
      overwrite: 'auto',
    });
  };

  // Drag anywhere on the line body -> translate BOTH handles together (clamped inside plot bounds!)
  lineHit.addEventListener('pointerenter', () => {
    if (!disabled) setActive(true);
  });
  lineHit.addEventListener('pointerleave', () => {
    if (dragMode === 'none') setActive(false);
  });
  lineHit.addEventListener('pointerdown', (e) => {
    if (disabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    const curHandles = getHandles();
    if (!pt || !curHandles) return;
    e.preventDefault();
    dragMode = 'translate';
    lineHit.setPointerCapture(e.pointerId);
    lineHit.setAttribute('cursor', 'grabbing');
    startPointer = pt;
    startH1 = { ...curHandles.h1 };
    startH2 = { ...curHandles.h2 };
    const p = getParams();
    startMag = Math.max(0.45, Math.hypot(p.w1, p.w2));
    setActive(true);
  });
  lineHit.addEventListener('pointermove', (e) => {
    if (dragMode !== 'translate' || disabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;

    const rawDx = pt.x - startPointer.x;
    const rawDy = pt.y - startPointer.y;

    // Clamp translation jointly so NEITHER handle can leave the padded plot bounds
    const minDx = Math.max(HANDLE_BOUNDS.minX - startH1.x, HANDLE_BOUNDS.minX - startH2.x);
    const maxDx = Math.min(HANDLE_BOUNDS.maxX - startH1.x, HANDLE_BOUNDS.maxX - startH2.x);
    const minDy = Math.max(HANDLE_BOUNDS.minY - startH1.y, HANDLE_BOUNDS.minY - startH2.y);
    const maxDy = Math.min(HANDLE_BOUNDS.maxY - startH1.y, HANDLE_BOUNDS.maxY - startH2.y);

    const dx = clamp(rawDx, minDx, maxDx);
    const dy = clamp(rawDy, minDy, maxDy);

    const nextH1 = { x: startH1.x + dx, y: startH1.y + dy };
    const nextH2 = { x: startH2.x + dx, y: startH2.y + dy };
    const nextParams = paramsFromHandles(nextH1, nextH2, startMag);
    onHandleDrag(nextParams, { h1: nextH1, h2: nextH2 });
  });
  const endLine = (e: PointerEvent) => {
    if (dragMode !== 'translate') return;
    dragMode = 'none';
    try {
      lineHit.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    lineHit.setAttribute('cursor', disabled ? 'default' : 'grab');
    setActive(false);
  };
  lineHit.addEventListener('pointerup', endLine);
  lineHit.addEventListener('pointercancel', endLine);

  // Drag either handle freely to ANY 2D (x, y) inside the plot box!
  const wireHandle = (h: ReturnType<typeof makePrecisionHandle>, which: 'handleA' | 'handleB') => {
    h.g.addEventListener('pointerenter', () => {
      if (!disabled) gsap.to(h.halo, { opacity: 1, duration: 0.15, overwrite: 'auto' });
    });
    h.g.addEventListener('pointerleave', () => {
      if (dragMode !== which) gsap.to(h.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    });
    h.g.addEventListener('pointerdown', (e) => {
      if (disabled) return;
      const curHandles = getHandles();
      if (!curHandles) return;
      e.preventDefault();
      dragMode = which;
      h.g.setPointerCapture(e.pointerId);
      h.g.setAttribute('cursor', 'grabbing');
      const p = getParams();
      startMag = Math.max(0.45, Math.hypot(p.w1, p.w2));
      startH1 = { ...curHandles.h1 };
      startH2 = { ...curHandles.h2 };

      const anchor = which === 'handleA' ? startH2 : startH1;
      const moving = which === 'handleA' ? startH1 : startH2;
      const d = Math.hypot(moving.x - anchor.x, moving.y - anchor.y) || 1;
      lastValidDir = { x: (moving.x - anchor.x) / d, y: (moving.y - anchor.y) / d };

      gsap.to(h.halo, { opacity: 1, attr: { r: 24 }, duration: 0.14, overwrite: 'auto' });
      setActive(true);
    });
    h.g.addEventListener('pointermove', (e) => {
      if (dragMode !== which || disabled) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;

      const anchor = which === 'handleA' ? startH2 : startH1;
      const constrained = constrainHandleAgainstAnchor(pt, anchor, lastValidDir);

      const d = Math.hypot(constrained.x - anchor.x, constrained.y - anchor.y);
      if (d > 1e-3) {
        lastValidDir = { x: (constrained.x - anchor.x) / d, y: (constrained.y - anchor.y) / d };
      }

      const nextH1 = which === 'handleA' ? constrained : anchor;
      const nextH2 = which === 'handleB' ? constrained : anchor;
      const nextParams = paramsFromHandles(nextH1, nextH2, startMag);
      onHandleDrag(nextParams, { h1: nextH1, h2: nextH2 });
    });
    const end = (e: PointerEvent) => {
      if (dragMode !== which) return;
      dragMode = 'none';
      try {
        h.g.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      h.g.setAttribute('cursor', disabled ? 'default' : 'grab');
      gsap.to(h.halo, { opacity: 0, attr: { r: 21 }, duration: 0.18, overwrite: 'auto' });
      setActive(false);
    };
    h.g.addEventListener('pointerup', end);
    h.g.addEventListener('pointercancel', end);
  };

  wireHandle(handleA, 'handleA');
  wireHandle(handleB, 'handleB');

  return {
    update(seg, handles) {
      const vis = seg !== null ? '' : 'none';
      ticksPath.style.display = vis;
      lineGlow.style.display = vis;
      lineStroke.style.display = vis;
      lineHit.style.display = vis;
      handleA.g.style.display = seg !== null && handles !== null ? '' : 'none';
      handleB.g.style.display = seg !== null && handles !== null ? '' : 'none';
      if (!seg) return;

      for (const el of [lineGlow, lineStroke, lineHit]) {
        el.setAttribute('x1', seg.ax.toFixed(2));
        el.setAttribute('y1', seg.ay.toFixed(2));
        el.setAttribute('x2', seg.bx.toFixed(2));
        el.setAttribute('y2', seg.by.toFixed(2));
      }

      // Rhythmic perpendicular emerald normal-vector ticks every 24px along the Good side
      const spacing = 24;
      const tickLen = 11;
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
      ticksPath.setAttribute('d', cmds.join(' '));

      if (handles) {
        setTransform(handleA.g, handles.h1.x, handles.h1.y, 1);
        setTransform(handleB.g, handles.h2.x, handles.h2.y, 1);
      }
    },
    setDisabled(d: boolean) {
      disabled = d;
      const c = d ? 'default' : 'grab';
      lineHit.setAttribute('cursor', c);
      handleA.g.setAttribute('cursor', c);
      handleB.g.setAttribute('cursor', c);
      handleA.g.setAttribute('opacity', d ? '0.42' : '1');
      handleB.g.setAttribute('opacity', d ? '0.42' : '1');
    },
    destroy() {
      lineLayer.replaceChildren();
      handlesLayer.replaceChildren();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.2b Training One Neuron (Locked)
 *   • Locked Variant C Layout (Inline Knobs on Ribbons/Rim · Formula Scrub · Ticks)
 *   • Free 2D Handle Placement anywhere inside the plot with bounds & sep guards
 *   • Pure Opacity Feedback (misclassified 0.32 -> correctly classified 1.0)
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_2b_train_neuron: SliceDefinition = {
  id: '2.2b',
  code: '2.2b',
  title: 'Slice 2.2b — Training One Neuron',
  narration: CAPTION_START,
  defaultVariant: 'locked',
  variants: [{ id: 'locked', label: 'Locked: Inline Knobs · Opacity Feedback' }],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Interactive single-neuron boundary training on the Diagonal Split plot with free 2D line handles and inline parameter sliders',
    });

    const svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    svgStyle.textContent = `
      .s22b-stage text { user-select: none; -webkit-user-select: none; }
      .s22b-stage .s22b-pt { transition: opacity 0.16s ease-out; }
      .s22b-slider rect:focus-visible,
      .s22b-pill-btn:focus-visible { outline: none; }
    `;
    svg.appendChild(svgStyle);

    // Layering: Aurora Rim underlay -> main stage -> Aurora Rim overlay
    const cueUnderlay = svgEl('g', { class: 's22b-cue-underlay', 'pointer-events': 'none' }, svg);
    const stageLayer = svgEl('g', { class: 's22b-stage' }, svg);
    const cueOverlay = svgEl('g', { class: 's22b-cue-overlay', 'pointer-events': 'none' }, svg);

    container.replaceChildren(svg);

    const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, options.shell);
    auroraCue.setInteractive(false, true);

    let params: NeuronParams = { ...INITIAL_PARAMS };
    let handles: { h1: ScreenPoint; h2: ScreenPoint } | null = null;
    let interactive = true;
    let wasPerfect = false;
    let introTl: gsap.core.Timeline | null = null;
    let auroraTimer: gsap.core.Tween | null = null;
    let resetTween: gsap.core.Tween | null = null;

    // ── Build Locked Variant C Stage ──

    const root = svgEl('g', { class: 's22b-locked-c' }, stageLayer);
    const defs = svgEl('defs', {}, root);
    const shadowId = 's22b-c-shadow';
    createSoftShadowDef(defs, shadowId);

    const plot = createPlotScaffold(root, 's22b-c-plot-clip');

    // Right Plaque (y: 88..948)
    const plaque = svgEl('g', { class: 'right-plaque-c' }, root);
    svgEl(
      'rect',
      {
        x: PLAQUE.x,
        y: 88,
        width: PLAQUE.w,
        height: 860,
        rx: 24,
        fill: '#FAFAFC',
        stroke: colors.border,
        'stroke-width': 1.4,
      },
      plaque
    );
    svgText(
      'SINGLE NEURON · DRAG ON DIAGRAM',
      {
        x: PLAQUE.cx,
        y: 128,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 600,
        'letter-spacing': '0.12em',
      },
      plaque
    );

    const applyUpdate = (
      next: NeuronParams,
      opts: {
        allowCelebrate: boolean;
        explicitHandles?: { h1: ScreenPoint; h2: ScreenPoint } | null;
        freshHandles?: boolean;
      }
    ) => {
      if (opts.allowCelebrate) {
        resetTween?.kill();
        resetTween = null;
      }
      params = {
        w1: clamp(next.w1, LIMITS.w1.min, LIMITS.w1.max),
        w2: clamp(next.w2, LIMITS.w2.min, LIMITS.w2.max),
        b: clamp(next.b, LIMITS.b.min, LIMITS.b.max),
      };

      const evalResult = evaluateDataset(params);
      const isPerfect = evalResult.correctCount === evalResult.total;
      const justSolved = isPerfect && !wasPerfect && opts.allowCelebrate;
      wasPerfect = isPerfect;

      const seg = plot.update(params, evalResult, justSolved);

      if (!seg) {
        handles = null;
      } else if (opts.explicitHandles) {
        handles = opts.explicitHandles;
      } else {
        handles = computeHandlesOnSegment(seg, opts.freshHandles ? null : handles);
      }

      lineCtrl.update(seg, handles);
      crown.update(params);
      neuron.update(params);
      w1Inline.slider.setValue(params.w1);
      w2Inline.slider.setValue(params.w2);
      bInline.slider.setValue(params.b);

      if (interactive) {
        continueBtn.setTone(isPerfect ? 'success' : 'primary');
        if (isPerfect) {
          options.setCaption(CAPTION_SOLVED);
        } else if (opts.allowCelebrate) {
          options.setCaption(CAPTION_START);
        }
      }
      if (justSolved) {
        neuron.pulseSolved();
      }
    };

    const lineCtrl = createFree2DTickLineController(
      svg,
      plot.lineLayer,
      plot.handlesLayer,
      shadowId,
      () => params,
      () => handles,
      (nextParams, nextHandles) =>
        applyUpdate(nextParams, { allowCelebrate: true, explicitHandles: nextHandles })
    );

    const crown = createFormulaCrown(plaque, {
      x: PLAQUE.cx,
      y: 186,
      scale: 0.73,
      shadowId,
      getParams: () => params,
      onScrub: (key, next) =>
        applyUpdate({ ...params, [key]: next }, { allowCelebrate: true }),
    });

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
      plaque
    );

    const heroX = 1666;
    const heroY = 632;
    const heroR = 48;

    const neuron = createVerticalNeuron(
      plaque,
      {
        tempX: 1484,
        tempY: 344,
        rainX: 1726,
        rainY: 344,
        heroX,
        heroY,
        heroR,
        yieldX: heroX,
        yieldY: 826,
        inputScale: 0.74,
        yieldScale: 0.78,
        labelGap: 60,
      },
      shadowId
    );

    // Direct Inline Slider Cards (on ribbons & docked to Σ's left rim)
    const inlineLayer = svgEl('g', { class: 'inline-slider-cards' }, plaque);

    const makeInlineCard = (
      cx: number,
      cy: number,
      cardW: number,
      accent: string,
      softFill: string,
      symbol: string,
      min: number,
      max: number,
      onChange: (v: number) => void
    ) => {
      const cardH = 66;
      const cardG = svgEl('g', {}, inlineLayer);
      svgEl(
        'rect',
        {
          x: cx - cardW / 2,
          y: cy - cardH / 2,
          width: cardW,
          height: cardH,
          rx: 14,
          fill: '#FFFFFF',
          stroke: accent,
          'stroke-opacity': 0.5,
          'stroke-width': 1.6,
          filter: `url(#${shadowId})`,
        },
        cardG
      );
      const slider = createSvgSlider({
        svg,
        parent: cardG,
        x: cx - cardW / 2 + 16,
        y: cy - 6,
        width: cardW - 32,
        min,
        max,
        accent,
        softFill,
        symbol,
        compact: true,
        onChange,
      });
      return { cardG, slider };
    };

    const w1Inline = makeInlineCard(
      1484,
      468,
      190,
      colors.orange,
      colors.orangeSoft,
      'w₁',
      LIMITS.w1.min,
      LIMITS.w1.max,
      (w1) => applyUpdate({ ...params, w1 }, { allowCelebrate: true })
    );

    const w2Inline = makeInlineCard(
      1726,
      468,
      190,
      colors.cobalt,
      colors.cobaltSoft,
      'w₂',
      LIMITS.w2.min,
      LIMITS.w2.max,
      (w2) => applyUpdate({ ...params, w2 }, { allowCelebrate: true })
    );

    // Violet stem docking the inline b slider card cleanly into Σ's left rim
    svgEl(
      'line',
      {
        x1: 1582,
        y1: heroY,
        x2: heroX - heroR,
        y2: heroY,
        stroke: VIOLET,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
      },
      inlineLayer
    );
    svgEl(
      'circle',
      {
        cx: heroX - heroR,
        cy: heroY,
        r: 5,
        fill: VIOLET_BG,
        stroke: VIOLET,
        'stroke-width': 2.2,
      },
      inlineLayer
    );

    const bInline = makeInlineCard(
      1486,
      heroY,
      192,
      VIOLET,
      'rgba(147, 51, 234, 0.12)',
      'b',
      LIMITS.b.min,
      LIMITS.b.max,
      (b) => applyUpdate({ ...params, b }, { allowCelebrate: true })
    );

    // Quiet bottom action bar beneath plot
    const actionBar = svgEl('g', { class: 'action-bar-c' }, root);

    const syncInteractiveUI = (isPerfect: boolean) => {
      lineCtrl.setDisabled(!interactive);
      crown.setDisabled(!interactive);
      w1Inline.slider.setDisabled(!interactive);
      w2Inline.slider.setDisabled(!interactive);
      bInline.slider.setDisabled(!interactive);
      resetBtn.setVisible(interactive);
      flipBtn.setVisible(interactive);
      reopenBtn.setVisible(!interactive);
      continueBtn.setTone(interactive && isPerfect ? 'success' : 'primary');
    };

    const handleReset = () => {
      if (!interactive) return;
      resetTween?.kill();
      const initSeg = clipBoundarySegment(INITIAL_PARAMS.w1, INITIAL_PARAMS.w2, INITIAL_PARAMS.b);
      const targetHandles = initSeg ? computeHandlesOnSegment(initSeg, null) : null;
      const startHandles = handles
        ? { h1: { ...handles.h1 }, h2: { ...handles.h2 } }
        : targetHandles;
      const tweenState = { ...params, t: 0 };
      resetTween = gsap.to(tweenState, {
        w1: INITIAL_PARAMS.w1,
        w2: INITIAL_PARAMS.w2,
        b: INITIAL_PARAMS.b,
        t: 1,
        duration: 0.36,
        ease: 'power2.out',
        onUpdate: () => {
          if (startHandles && targetHandles) {
            const p = tweenState.t;
            handles = {
              h1: {
                x: startHandles.h1.x + (targetHandles.h1.x - startHandles.h1.x) * p,
                y: startHandles.h1.y + (targetHandles.h1.y - startHandles.h1.y) * p,
              },
              h2: {
                x: startHandles.h2.x + (targetHandles.h2.x - startHandles.h2.x) * p,
                y: startHandles.h2.y + (targetHandles.h2.y - startHandles.h2.y) * p,
              },
            };
          }
          applyUpdate(tweenState, { allowCelebrate: false });
        },
        onComplete: () => {
          resetTween = null;
          wasPerfect = false;
          applyUpdate(INITIAL_PARAMS, { allowCelebrate: false, freshHandles: true });
          options.setCaption(CAPTION_START);
        },
      });
    };

    const handleFlip = () => {
      if (!interactive) return;
      // Swap H1 <-> H2 so handles stay at their exact pixels while the directed normal flips 180°!
      const swapped = handles ? { h1: { ...handles.h2 }, h2: { ...handles.h1 } } : undefined;
      applyUpdate(
        { w1: -params.w1, w2: -params.w2, b: -params.b },
        { allowCelebrate: true, explicitHandles: swapped }
      );
    };

    const handleContinue = () => {
      if (!interactive) return;
      interactive = false;
      auroraTimer?.kill();
      auroraCue.setInteractive(false, false);
      const evalResult = evaluateDataset(params);
      const isPerfect = evalResult.correctCount === evalResult.total;
      syncInteractiveUI(isPerfect);
      options.setCaption(isPerfect ? CAPTION_CLOSED_SOLVED : CAPTION_CLOSED_PARTIAL);
    };

    const handleReopen = () => {
      interactive = true;
      auroraTimer?.kill();
      auroraCue.setInteractive(true, false);
      const evalResult = evaluateDataset(params);
      const isPerfect = evalResult.correctCount === evalResult.total;
      syncInteractiveUI(isPerfect);
      options.setCaption(isPerfect ? CAPTION_SOLVED : CAPTION_START);
    };

    const resetBtn = createSvgPillButton(actionBar, {
      x: PLOT.ox,
      y: 896,
      width: 96,
      height: 40,
      label: 'Reset',
      tone: 'outline',
      onClick: handleReset,
    });
    const flipBtn = createSvgPillButton(actionBar, {
      x: PLOT.ox + 108,
      y: 896,
      width: 118,
      height: 40,
      label: 'Flip sides',
      tone: 'ghost',
      onClick: handleFlip,
    });
    const reopenBtn = createSvgPillButton(actionBar, {
      x: PLOT.xEnd - 270,
      y: 896,
      width: 122,
      height: 40,
      label: 'Re-open ↺',
      tone: 'outline',
      onClick: handleReopen,
    });
    const continueBtn = createSvgPillButton(actionBar, {
      x: PLOT.xEnd - 136,
      y: 896,
      width: 136,
      height: 40,
      label: 'Continue →',
      tone: 'primary',
      onClick: handleContinue,
    });

    const playEntrance = () => {
      introTl?.kill();
      auroraTimer?.kill();
      auroraCue.setInteractive(false, true);

      introTl = gsap.timeline();
      gsap.set([inlineLayer, actionBar], { opacity: 0 });
      plot.playEntrance(introTl);
      introTl
        .to(inlineLayer, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.62)
        .to(actionBar, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.7);

      auroraTimer = gsap.delayedCall(0.72, () => {
        if (interactive) {
          auroraCue.setInteractive(true, false);
        }
      });
    };

    // Initial mount
    options.setCaption(CAPTION_START);
    applyUpdate(INITIAL_PARAMS, { allowCelebrate: false, freshHandles: true });
    syncInteractiveUI(false);
    playEntrance();

    return {
      replay() {
        resetTween?.kill();
        resetTween = null;
        interactive = true;
        wasPerfect = false;
        options.setCaption(CAPTION_START);
        applyUpdate(INITIAL_PARAMS, { allowCelebrate: false, freshHandles: true });
        syncInteractiveUI(false);
        playEntrance();
      },
      setVariant() {
        // Single locked variant
      },
      destroy() {
        resetTween?.kill();
        introTl?.kill();
        auroraTimer?.kill();
        plot.destroy();
        lineCtrl.destroy();
        neuron.destroy();
        auroraCue.destroy();
        svg.remove();
      },
    };
  },
};
