import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import { RAIN_MAX, RAIN_MIN, TEMP_MAX, TEMP_MIN } from '../data/complexDatasets';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

// ── Visual Tokens (Exact Continuity with Locked 2.2a Variant B & 2.2b D) ─────

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const VIOLET_SOFT = 'rgba(147, 51, 234, 0.11)';
const ORANGE_BG = '#FFF7ED';
const COBALT_BG = '#EFF6FF';
const SLATE_NODE_STROKE = '#3F3F46';
const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';

// Half-plane highlight & settled opacities (settled values match 2.2b entry tints exactly)
const POOR_HIGHLIGHT_OPACITY = 0.13;
const GOOD_HIGHLIGHT_OPACITY = 0.14;
const GOOD_SETTLE_OPACITY = 0.085;
const POOR_SETTLE_OPACITY = 0.045;

interface NeuronParams {
  w1: number;
  w2: number;
  b: number;
}

// Settled target parameters — exact match with 2.2b INITIAL_PARAMS so data points drop in seamlessly!
const SETTLED_22B_PARAMS: NeuronParams = {
  w1: 0.55,
  w2: 0.95,
  b: 0.2,
};

// Starting balanced diagonal for Step 2 (line passes cleanly through center at 135°)
const START_LINE_PARAMS: NeuronParams = {
  w1: 0.8,
  w2: 0.8,
  b: 0.0,
};

// ── Shared Plot Geometry (Exact Match to 2.2b Locked D: Rulers + Key) ────────

const PLOT = {
  ox: 168,
  oy: 758,
  w: 890,
  h: 580,
  xEnd: 1058,
  yTop: 178,
  cx: 613, // PLOT.ox + PLOT.w / 2
  cy: 468, // PLOT.oy - PLOT.h / 2
} as const;

// Exact Match to 2.2a Variant B (Right Floating Gallery Plaque + Formula Crown)
const PLAQUE = {
  x: 1365,
  y: 96,
  w: 480,
  h: 816,
  cx: 1605,
  headerY: 140,
  formulaY: 204,
  dividerY: 262,
  tempX: 1502,
  tempY: 392,
  rainX: 1708,
  rainY: 392,
  heroX: 1605,
  heroY: 598,
  heroR: 56,
  yieldX: 1605,
  yieldY: 794,
} as const;

// ── Calm, Deliberate First-Person Narrator Captions (5 Steps) ────────────────

const CAPTION_STEP1_AXES =
  'That equation lives right here — inside temperature and rainfall space.';
const CAPTION_STEP2_LINE =
  'Setting the formula equal to zero traces a single straight line across the plane.';
const CAPTION_STEP3_SLOPE =
  'The weights w₁ and w₂ work together to tilt the line — specifically, their ratio sets the slope.';
const CAPTION_STEP3_RATIO_PROOF =
  'Scale both weights together and their ratio stays unchanged — so the line’s angle doesn’t budge.';
const CAPTION_STEP4_BIAS =
  'The bias b never rotates the line — it simply slides the whole line parallel to itself.';
const CAPTION_STEP5_SPLIT =
  'That line splits the map in two: negative scores predict a poor harvest, positive scores predict a good one.';

// ── Pure Math & Zero-Drift SVG Geometry Helpers ──────────────────────────────

function formatSigned(val: number, decimals = 2): string {
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(val * factor) / factor;
  const absStr = Math.abs(rounded).toFixed(decimals);
  if (rounded < 0) return `−${absStr}`;
  return `+${absStr}`;
}

/** Inclination angle of w1·u + w2·v = 0 in [0°, 180°), invariant under positive scaling of (w1, w2) */
function lineAngleDeg(w1: number, w2: number): number {
  let deg = (Math.atan2(-w1, w2) * 180) / Math.PI;
  if (deg < 0) deg += 180;
  return Math.round(deg) % 180;
}

function uToX(u: number): number {
  return PLOT.ox + (u + 1) * 0.5 * PLOT.w;
}

function vToY(v: number): number {
  return PLOT.oy - (v + 1) * 0.5 * PLOT.h;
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
  midX: number;
  midY: number;
  /** Screen-space unit vector strictly perpendicular to the drawn line pointing toward Good (f > 0) */
  screenNx: number;
  screenNy: number;
  /** Screen-space unit vector along A -> B */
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

  const rawNx = w1 / PLOT.w;
  const rawNy = -w2 / PLOT.h;
  const nLen = Math.hypot(rawNx, rawNy) || 1;
  const screenNx = rawNx / nLen;
  const screenNy = rawNy / nLen;

  return {
    ax,
    ay,
    bx,
    by,
    midX: (ax + bx) * 0.5,
    midY: (ay + by) * 0.5,
    screenNx,
    screenNy,
    screenTx,
    screenTy,
    lenPx,
  };
}

/** Exact screen-space perpendicular foot from plot center (PLOT.cx, PLOT.cy) onto w1·u + w2·v + b = 0 */
function perpendicularFootFromCenter(w1: number, w2: number, b: number): { x: number; y: number } {
  const A = (2 * w1) / PLOT.w;
  const B = (-2 * w2) / PLOT.h;
  const denom = A * A + B * B;
  if (denom < 1e-12) return { x: PLOT.cx, y: PLOT.cy };
  return {
    x: PLOT.cx - (b * A) / denom,
    y: PLOT.cy - (b * B) / denom,
  };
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
      dy: 6,
      stdDeviation: 9,
      'flood-color': '#111114',
      'flood-opacity': 0.06,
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

interface SproutMarkHandle {
  stem: SVGPathElement;
  leafL: SVGPathElement;
  leafR: SVGPathElement;
}

function drawSproutMark(parent: Element, scale = 1): SproutMarkHandle {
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
  const stem = svgEl(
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
  const leafL = svgEl(
    'path',
    {
      d: 'M 0 -2 C -1 -14 -13 -18 -20 -14 C -19 -4 -9 0 0 -2 Z',
      fill: colors.green,
    },
    g
  );
  const leafR = svgEl(
    'path',
    {
      d: 'M 0 -8 C 1 -22 15 -26 22 -20 C 20 -9 10 -5 0 -8 Z',
      fill: colors.green,
      'fill-opacity': 0.86,
    },
    g
  );
  return { stem, leafL, leafR };
}

// ── Shared Docked Right Plaque (Exact Continuity with 2.2a Variant B) ────────

type HighlightTarget =
  | 'none'
  | 'equation'
  | 'weights'
  | 'bias'
  | 'split-neg'
  | 'split-pos'
  | 'split-settle';

type FormulaSignMode = 'eq' | 'lt' | 'gt';

interface RightPlaqueHandle {
  group: SVGGElement;
  updateParams(params: NeuronParams): void;
  setHighlight(target: HighlightTarget): void;
  setSignMode(mode: FormulaSignMode): void;
  pulseWeights(): void;
  pulseBias(): void;
  pulseYield(tone: 'rose' | 'green'): void;
  destroy(): void;
}

function createDockedRightPlaque(
  parent: Element,
  shadowId: string
): RightPlaqueHandle {
  const group = svgEl('g', { class: 's22line-right-plaque' }, parent);

  // Ultra-light floating gallery plaque on the RIGHT (exact 2.2a Variant B geometry)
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
      y: PLAQUE.headerY,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    group
  );

  svgEl(
    'line',
    {
      x1: 1408,
      y1: PLAQUE.dividerY,
      x2: 1802,
      y2: PLAQUE.dividerY,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    group
  );

  // ── Formula Crown (centered at 1605, 204, scale 0.74) ──
  const formulaG = svgEl(
    'g',
    {
      class: 'formula-crown',
      transform: `translate(${PLAQUE.cx}, ${PLAQUE.formulaY}) scale(0.74)`,
    },
    group
  );

  const formulaCard = svgEl(
    'rect',
    {
      x: -286,
      y: -40,
      width: 572,
      height: 80,
      rx: 20,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.6,
      filter: `url(#${shadowId})`,
    },
    formulaG
  );

  // Subtle focus pills behind w₁, w₂, b, and = 0 / < 0 / > 0
  const hlW1 = svgEl(
    'rect',
    {
      x: -245,
      y: -24,
      width: 132,
      height: 48,
      rx: 12,
      fill: colors.orangeSoft,
      stroke: colors.orange,
      'stroke-width': 1.8,
      opacity: 0,
    },
    formulaG
  );
  const hlW2 = svgEl(
    'rect',
    {
      x: -91,
      y: -24,
      width: 132,
      height: 48,
      rx: 12,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      opacity: 0,
    },
    formulaG
  );
  const hlB = svgEl(
    'rect',
    {
      x: 72,
      y: -24,
      width: 48,
      height: 48,
      rx: 12,
      fill: VIOLET_SOFT,
      stroke: VIOLET,
      'stroke-width': 1.8,
      opacity: 0,
    },
    formulaG
  );
  const hlOut = svgEl(
    'rect',
    {
      x: 138,
      y: -24,
      width: 92,
      height: 48,
      rx: 12,
      fill: colors.greenSoft,
      stroke: colors.green,
      'stroke-width': 1.8,
      opacity: 0,
    },
    formulaG
  );

  const fSize = 31;
  svgText(
    'w₁ · T',
    {
      x: -178,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
    },
    formulaG
  );
  svgText(
    '+',
    {
      x: -102,
      y: 10,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
    },
    formulaG
  );
  svgText(
    'w₂ · R',
    {
      x: -24,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
    },
    formulaG
  );
  svgText(
    '+',
    {
      x: 52,
      y: 10,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
    },
    formulaG
  );
  svgText(
    'b',
    {
      x: 96,
      y: 11,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
    },
    formulaG
  );

  const eqZeroText = svgText(
    '= 0',
    {
      x: 184,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
      opacity: 1,
    },
    formulaG
  );
  const ltZeroText = svgText(
    '< 0',
    {
      x: 184,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
      opacity: 0,
    },
    formulaG
  );
  const gtZeroText = svgText(
    '> 0',
    {
      x: 184,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': fSize,
      'font-weight': 700,
      opacity: 0,
    },
    formulaG
  );

  // Crisp parameter underlines beneath w₁, w₂, b (exact 2.2a detail)
  const slots = [
    { x: -232, w: 38, color: colors.orange },
    { x: -78, w: 38, color: colors.cobalt },
    { x: 83, w: 26, color: VIOLET },
  ];
  slots.forEach((s) => {
    svgEl(
      'rect',
      {
        x: s.x,
        y: 22,
        width: s.w,
        height: 3.2,
        rx: 1.6,
        fill: s.color,
        opacity: 0.52,
      },
      formulaG
    );
  });

  // ── Symmetrical Top-to-Bottom Vertical Single Neuron (Exact 2.2a Variant B) ──
  const edgesLayer = svgEl('g', { class: 'v-edges' }, group);
  const nodesLayer = svgEl('g', { class: 'v-nodes' }, group);
  const badgesLayer = svgEl('g', { class: 'v-badges' }, group);

  const inScale = 0.82;
  const outScale = 0.85;
  const inR = 39 * inScale;
  const outR = 48 * outScale;

  const dVertT = cubicVertPath(
    PLAQUE.tempX,
    PLAQUE.tempY + inR,
    PLAQUE.heroX - 21,
    PLAQUE.heroY - PLAQUE.heroR - 2,
    0.48
  );
  const dVertR = cubicVertPath(
    PLAQUE.rainX,
    PLAQUE.rainY + inR,
    PLAQUE.heroX + 21,
    PLAQUE.heroY - PLAQUE.heroR - 2,
    0.48
  );
  const outY1 = PLAQUE.heroY + PLAQUE.heroR + 5;
  const outY2 = PLAQUE.yieldY - outR - 9;
  const dVertOut = `M ${PLAQUE.heroX} ${outY1.toFixed(1)} L ${PLAQUE.yieldX} ${outY2.toFixed(1)}`;

  // Soft ribbon highlight glows (visible when weights are emphasized)
  const tempGlow = svgEl(
    'path',
    {
      d: dVertT,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 16,
      'stroke-opacity': 0,
      'stroke-linecap': 'round',
    },
    edgesLayer
  );
  const rainGlow = svgEl(
    'path',
    {
      d: dVertR,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 16,
      'stroke-opacity': 0,
      'stroke-linecap': 'round',
    },
    edgesLayer
  );

  const tempPath = svgEl(
    'path',
    {
      d: dVertT,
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
      d: dVertT,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.0,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.52,
    },
    edgesLayer
  );

  const rainPath = svgEl(
    'path',
    {
      d: dVertR,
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
      d: dVertR,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.0,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.52,
    },
    edgesLayer
  );

  const outPath = svgEl(
    'path',
    {
      d: dVertOut,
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
      d: dVertOut,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.8,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.5,
    },
    edgesLayer
  );
  const outHead = svgEl(
    'path',
    {
      d: 'M -11 -8 L 2 0 L -11 8',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    edgesLayer
  );
  setTransformRot(outHead, PLAQUE.yieldX, outY2, 90, 1);

  // Temperature Input Node
  const tempNode = svgEl('g', {}, nodesLayer);
  setTransform(tempNode, PLAQUE.tempX, PLAQUE.tempY, inScale);
  const tempPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 40,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      opacity: 0,
    },
    tempNode
  );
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
      y: -92,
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
      y: -66,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 700,
    },
    tempNode
  );

  // Rainfall Input Node
  const rainNode = svgEl('g', {}, nodesLayer);
  setTransform(rainNode, PLAQUE.rainX, PLAQUE.rainY, inScale);
  const rainPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 40,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      opacity: 0,
    },
    rainNode
  );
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
      y: -92,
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
      y: -66,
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
  setTransform(heroGroup, PLAQUE.heroX, PLAQUE.heroY, 1);
  svgEl('circle', { cx: 0, cy: 0, r: PLAQUE.heroR + 14, fill: SLATE_HALO }, heroGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: PLAQUE.heroR,
      fill: '#FFFFFF',
      stroke: SLATE_NODE_STROKE,
      'stroke-width': 2.6,
      filter: `url(#${shadowId})`,
    },
    heroGroup
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: PLAQUE.heroR - 11,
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
      y: 12.6,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
    },
    heroGroup
  );

  // Intrinsic Rim-Docked Violet Bias Pill on Σ's LEFT rim (facing the plot!)
  const biasPillG = svgEl('g', {}, heroGroup);
  setTransform(biasPillG, -PLAQUE.heroR - 10, 0, 1);
  const biasPulseRing = svgEl(
    'rect',
    {
      x: -50,
      y: -18,
      width: 100,
      height: 36,
      rx: 18,
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 2.4,
      opacity: 0,
    },
    biasPillG
  );
  const biasRect = svgEl(
    'rect',
    {
      x: -45,
      y: -14.5,
      width: 90,
      height: 29,
      rx: 14.5,
      fill: VIOLET_BG,
      stroke: VIOLET,
      'stroke-width': 2,
      filter: `url(#${shadowId})`,
    },
    biasPillG
  );
  const biasLabel = svgText(
    'b +0.00',
    {
      x: 0,
      y: 4.8,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
      style: 'font-variant-numeric: tabular-nums;',
    },
    biasPillG
  );

  // Yield Output Node
  const yieldNode = svgEl('g', {}, nodesLayer);
  setTransform(yieldNode, PLAQUE.yieldX, PLAQUE.yieldY, outScale);
  const yieldPulseRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 48,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.4,
      opacity: 0,
    },
    yieldNode
  );
  const yieldHalo = svgEl('circle', { cx: 0, cy: 0, r: 66, fill: colors.greenSoft }, yieldNode);
  const yieldBorder = svgEl(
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
  const yieldSprout = drawSproutMark(yieldNode, 1.1);
  svgText(
    'Yield',
    {
      x: 0,
      y: 88,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldNode
  );

  // Live Upright Weight Pills on Ribbons & Threshold Pill on Output Arrow
  const w1Pt = cubicPoint(
    PLAQUE.tempX,
    PLAQUE.tempY + inR,
    PLAQUE.tempX,
    PLAQUE.tempY + inR + (PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.tempY + inR)) * 0.48,
    PLAQUE.heroX - 21,
    PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.tempY + inR)) * 0.48,
    PLAQUE.heroX - 21,
    PLAQUE.heroY - PLAQUE.heroR - 2,
    0.48
  );
  const w2Pt = cubicPoint(
    PLAQUE.rainX,
    PLAQUE.rainY + inR,
    PLAQUE.rainX,
    PLAQUE.rainY + inR + (PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.rainY + inR)) * 0.48,
    PLAQUE.heroX + 21,
    PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.heroY - PLAQUE.heroR - 2 - (PLAQUE.rainY + inR)) * 0.48,
    PLAQUE.heroX + 21,
    PLAQUE.heroY - PLAQUE.heroR - 2,
    0.48
  );

  const makeRibbonPill = (x: number, y: number, accent: string, restBg: string, initialText: string) => {
    const g = svgEl('g', {}, badgesLayer);
    setTransform(g, x, y, 1);
    const rect = svgEl(
      'rect',
      {
        x: -46,
        y: -14.5,
        width: 92,
        height: 29,
        rx: 14.5,
        fill: restBg,
        stroke: accent,
        'stroke-width': 2,
        filter: `url(#${shadowId})`,
      },
      g
    );
    const text = svgText(
      initialText,
      {
        x: 0,
        y: 4.8,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      g
    );
    return { g, rect, text };
  };

  // Spread slightly outward along horizontal for generous breathing room between w₁ and w₂ pills
  const w1Pill = makeRibbonPill(w1Pt.x - 16, w1Pt.y, colors.orange, ORANGE_BG, 'w₁ +0.80');
  const w2Pill = makeRibbonPill(w2Pt.x + 16, w2Pt.y, colors.cobalt, COBALT_BG, 'w₂ +0.80');

  const outBadgeG = svgEl('g', {}, badgesLayer);
  setTransform(outBadgeG, PLAQUE.cx + 50, (outY1 + outY2) * 0.5, 1);
  const outBadgeRect = svgEl(
    'rect',
    {
      x: -28,
      y: -14,
      width: 56,
      height: 28,
      rx: 14,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2,
      filter: `url(#${shadowId})`,
    },
    outBadgeG
  );
  const outBadgeText = svgText(
    '> 0',
    {
      x: 0,
      y: 4.8,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 700,
    },
    outBadgeG
  );

  // Calm ambient animations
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
    const sw = 2.0 + (Math.min(2, mag) / 2) * 6.0;
    const op = mag < 0.06 ? 0.25 : 0.48 + (Math.min(2, mag) / 2) * 0.44;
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
    updateParams(params: NeuronParams) {
      styleRibbon(tempPath, tempAmbient, params.w1);
      styleRibbon(rainPath, rainAmbient, params.w2);
      w1Pill.text.textContent = `w₁ ${formatSigned(params.w1, 2)}`;
      w2Pill.text.textContent = `w₂ ${formatSigned(params.w2, 2)}`;
      biasLabel.textContent = `b ${formatSigned(params.b, 2)}`;
    },
    setHighlight(target: HighlightTarget) {
      const isSplitNeg = target === 'split-neg';
      const isSplitPos = target === 'split-pos';
      const isSplitActive = isSplitNeg || isSplitPos;
      const outAccent = isSplitNeg ? colors.rose : colors.green;
      const outSoft = isSplitNeg ? colors.roseSoft : colors.greenSoft;

      gsap.to(hlW1, { opacity: target === 'weights' ? 1 : 0, duration: 0.3, overwrite: 'auto' });
      gsap.to(hlW2, { opacity: target === 'weights' ? 1 : 0, duration: 0.3, overwrite: 'auto' });
      gsap.to(hlB, { opacity: target === 'bias' ? 1 : 0, duration: 0.3, overwrite: 'auto' });
      gsap.to(hlOut, {
        opacity: isSplitActive ? 1 : 0,
        attr: { fill: outSoft, stroke: outAccent },
        duration: 0.3,
        overwrite: 'auto',
      });

      gsap.to(tempGlow, {
        attr: { 'stroke-opacity': target === 'weights' ? 0.16 : 0 },
        duration: 0.35,
        overwrite: 'auto',
      });
      gsap.to(rainGlow, {
        attr: { 'stroke-opacity': target === 'weights' ? 0.16 : 0 },
        duration: 0.35,
        overwrite: 'auto',
      });

      gsap.to(formulaCard, {
        attr: { stroke: target === 'equation' ? '#111114' : colors.border },
        duration: 0.32,
        overwrite: 'auto',
      });

      // Active solid-fill emphasis on ribbon/rim badges (w₁ orange, w₂ cobalt, b violet)
      gsap.to(w1Pill.rect, {
        attr: { fill: target === 'weights' ? colors.orange : ORANGE_BG },
        duration: 0.26,
        overwrite: 'auto',
      });
      gsap.to(w1Pill.text, {
        attr: { fill: target === 'weights' ? '#FFFFFF' : colors.orange },
        duration: 0.24,
        overwrite: 'auto',
      });
      gsap.to(w2Pill.rect, {
        attr: { fill: target === 'weights' ? colors.cobalt : COBALT_BG },
        duration: 0.26,
        overwrite: 'auto',
      });
      gsap.to(w2Pill.text, {
        attr: { fill: target === 'weights' ? '#FFFFFF' : colors.cobalt },
        duration: 0.24,
        overwrite: 'auto',
      });
      gsap.to(biasRect, {
        attr: { fill: target === 'bias' ? VIOLET : VIOLET_BG },
        duration: 0.26,
        overwrite: 'auto',
      });
      gsap.to(biasLabel, {
        attr: { fill: target === 'bias' ? '#FFFFFF' : VIOLET },
        duration: 0.24,
        overwrite: 'auto',
      });

      // Output badge, arrow & Yield node tone (rose for < 0 Poor beat, green for > 0 Good / settled)
      outBadgeText.textContent = isSplitNeg ? '< 0' : '> 0';
      gsap.to(outBadgeRect, {
        attr: {
          fill: isSplitActive ? outAccent : '#FFFFFF',
          stroke: outAccent,
        },
        duration: 0.28,
        overwrite: 'auto',
      });
      gsap.to(outBadgeText, {
        attr: { fill: isSplitActive ? '#FFFFFF' : outAccent },
        duration: 0.24,
        overwrite: 'auto',
      });
      gsap.to(outPath, {
        attr: {
          stroke: outAccent,
          'stroke-opacity': isSplitActive || target === 'split-settle' ? 1 : 0.65,
        },
        duration: 0.3,
        overwrite: 'auto',
      });
      gsap.to(outHead, {
        attr: { stroke: outAccent },
        duration: 0.3,
        overwrite: 'auto',
      });
      gsap.to(yieldHalo, {
        attr: { fill: outSoft },
        duration: 0.32,
        overwrite: 'auto',
      });
      gsap.to(yieldBorder, {
        attr: { stroke: outAccent },
        duration: 0.32,
        overwrite: 'auto',
      });
      gsap.to(yieldSprout.stem, {
        attr: { stroke: outAccent },
        duration: 0.3,
        overwrite: 'auto',
      });
      gsap.to([yieldSprout.leafL, yieldSprout.leafR], {
        attr: { fill: outAccent },
        duration: 0.3,
        overwrite: 'auto',
      });
    },
    setSignMode(mode: FormulaSignMode) {
      gsap.to(eqZeroText, { opacity: mode === 'eq' ? 1 : 0, duration: 0.26, overwrite: 'auto' });
      gsap.to(ltZeroText, { opacity: mode === 'lt' ? 1 : 0, duration: 0.28, overwrite: 'auto' });
      gsap.to(gtZeroText, { opacity: mode === 'gt' ? 1 : 0, duration: 0.28, overwrite: 'auto' });
    },
    pulseWeights() {
      gsap.fromTo(
        tempPulse,
        { opacity: 0.85, attr: { r: 40 } },
        { opacity: 0, attr: { r: 68 }, duration: 0.65, ease: 'power2.out', overwrite: 'auto' }
      );
      gsap.fromTo(
        rainPulse,
        { opacity: 0.85, attr: { r: 40 } },
        { opacity: 0, attr: { r: 68 }, duration: 0.65, ease: 'power2.out', overwrite: 'auto' }
      );
    },
    pulseBias() {
      gsap.fromTo(
        biasPulseRing,
        { opacity: 0.85 },
        { opacity: 0, duration: 0.68, ease: 'power2.out', overwrite: 'auto' }
      );
    },
    pulseYield(tone: 'rose' | 'green') {
      const stroke = tone === 'rose' ? colors.rose : colors.green;
      yieldPulseRing.setAttribute('stroke', stroke);
      gsap.fromTo(
        yieldPulseRing,
        { opacity: 0.9, attr: { r: 48 } },
        { opacity: 0, attr: { r: 88 }, duration: 0.8, ease: 'power2.out', overwrite: 'auto' }
      );
    },
    destroy() {
      ambientAnims.forEach((a) => a.kill());
      gsap.killTweensOf([
        hlW1,
        hlW2,
        hlB,
        hlOut,
        tempGlow,
        rainGlow,
        formulaCard,
        w1Pill.rect,
        w1Pill.text,
        w2Pill.rect,
        w2Pill.text,
        biasRect,
        biasLabel,
        biasPulseRing,
        outBadgeRect,
        outBadgeText,
        outPath,
        outHead,
        yieldHalo,
        yieldBorder,
        yieldSprout.stem,
        yieldSprout.leafL,
        yieldSprout.leafR,
        eqZeroText,
        ltZeroText,
        gtZeroText,
        tempPulse,
        rainPulse,
        yieldPulseRing,
      ]);
      group.remove();
    },
  };
}

// ── Shared Bare Plot Scaffold (Exact 2.2b D: Rulers + Key — ZERO Data Points!) ──

interface BarePlotHandle {
  root: SVGGElement;
  clipId: string;
  underLineLayer: SVGGElement;
  overLineLayer: SVGGElement;
  unclippedOverlayLayer: SVGGElement;
  xAxisLine: SVGPathElement;
  yAxisLine: SVGPathElement;
  axisDecor: SVGGElement;
  dotMatrix: SVGGElement;
  plotHairlines: SVGPathElement;
  regionLayer: SVGGElement;
  goodPoly: SVGPathElement;
  poorPoly: SVGPathElement;
  ticksPath: SVGPathElement;
  lineStroke: SVGLineElement;
  lineGlow: SVGLineElement;
  harvestKeyGroup: SVGGElement;
  updateGeometry(params: NeuronParams): ClippedBoundary | null;
  destroy(): void;
}

function createBarePlotScaffold(parent: Element, prefix: string): BarePlotHandle {
  const root = svgEl('g', { class: `s22line-plot-${prefix}` }, parent);
  const clipId = `s22line-clip-${prefix}`;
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

  // Individually controllable half-plane washes (revealed one side at a time in Step 5)
  const regionLayer = svgEl(
    'g',
    { class: 'decision-regions', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );
  const goodPoly = svgEl('path', { fill: colors.green, opacity: 0, d: '' }, regionLayer);
  const poorPoly = svgEl('path', { fill: colors.rose, opacity: 0, d: '' }, regionLayer);

  // Drafting under-line clipped layer (ghost b = 0 reference line)
  const underLineLayer = svgEl(
    'g',
    { class: 'under-line-layer', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );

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

  // Tactile Ruler Axes (Exact 2.2b D: Rulers + Key)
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

  const axisDecor = svgEl('g', { class: 'axis-decor' }, axesGroup);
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
    axisDecor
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
      axisDecor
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
        axisDecor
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
      axisDecor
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
        axisDecor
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
    axisDecor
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
    axisDecor
  );

  // Docked Sun & Rain Emblems (Exact 2.2b match)
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${PLOT.xEnd + 50}, ${PLOT.oy}) scale(0.41)` },
    axisDecor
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
    axisDecor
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

  // Main Decision Boundary Line + Emerald Normal Ticks (clipped to plot bounds)
  const lineLayer = svgEl(
    'g',
    { class: 'boundary-line-layer', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );
  const ticksPath = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
      opacity: 0,
    },
    lineLayer
  );
  const lineGlow = svgEl(
    'line',
    {
      x1: PLOT.ox,
      y1: PLOT.cy,
      x2: PLOT.xEnd,
      y2: PLOT.cy,
      stroke: colors.textPrimary,
      'stroke-width': 12,
      'stroke-opacity': 0,
      'stroke-linecap': 'round',
    },
    lineLayer
  );
  const lineStroke = svgEl(
    'line',
    {
      x1: PLOT.ox,
      y1: PLOT.cy,
      x2: PLOT.xEnd,
      y2: PLOT.cy,
      stroke: colors.textPrimary,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
    },
    lineLayer
  );

  // Drafting over-line clipped & unclipped layers
  const overLineLayer = svgEl(
    'g',
    { class: 'over-line-layer', 'clip-path': `url(#${clipId})`, 'pointer-events': 'none' },
    root
  );
  const unclippedOverlayLayer = svgEl(
    'g',
    { class: 'unclipped-overlay-layer', 'pointer-events': 'none' },
    root
  );

  // Compact HARVEST Key in Right Plot Margin (Exact 2.2b position: sidebarX = 1110, keyY = 394; hidden until Step 5 settle!)
  const sidebarX = PLOT.xEnd + 52; // 1110
  const keyY = PLOT.yTop + 216; // 394
  const harvestKeyGroup = svgEl(
    'g',
    { class: 'harvest-key', opacity: 0, 'pointer-events': 'none' },
    root
  );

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
    harvestKeyGroup
  );
  svgEl('circle', { cx: sidebarX + 9, cy: keyY + 31, r: 7.5, fill: colors.green }, harvestKeyGroup);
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
    harvestKeyGroup
  );
  svgText(
    'score > 0',
    {
      x: sidebarX + 27,
      y: keyY + 55,
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      opacity: 0.88,
    },
    harvestKeyGroup
  );

  svgEl(
    'path',
    { d: diamondPath(sidebarX + 9, keyY + 87, 8.5), fill: colors.rose },
    harvestKeyGroup
  );
  svgText(
    'Poor yield',
    {
      x: sidebarX + 27,
      y: keyY + 93,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    harvestKeyGroup
  );
  svgText(
    'score < 0',
    {
      x: sidebarX + 27,
      y: keyY + 111,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      opacity: 0.85,
    },
    harvestKeyGroup
  );

  const updateGeometry = (params: NeuronParams): ClippedBoundary | null => {
    goodPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, 1));
    poorPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, -1));

    const seg = clipBoundarySegment(params.w1, params.w2, params.b);
    if (!seg) return null;

    for (const el of [lineGlow, lineStroke]) {
      el.setAttribute('x1', seg.ax.toFixed(2));
      el.setAttribute('y1', seg.ay.toFixed(2));
      el.setAttribute('x2', seg.bx.toFixed(2));
      el.setAttribute('y2', seg.by.toFixed(2));
    }

    // Rhythmic perpendicular emerald normal-vector ticks every 24px along the Good side (exact 2.2b match)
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

    return seg;
  };

  return {
    root,
    clipId,
    underLineLayer,
    overLineLayer,
    unclippedOverlayLayer,
    xAxisLine,
    yAxisLine,
    axisDecor,
    dotMatrix,
    plotHairlines,
    regionLayer,
    goodPoly,
    poorPoly,
    ticksPath,
    lineStroke,
    lineGlow,
    harvestKeyGroup,
    updateGeometry,
    destroy() {
      sunSpin.kill();
      root.remove();
    },
  };
}

// ── Locked Drafting Overlay (Rise/Run Triangle · Boxless Angle · Bias Ruler) ─

interface DraftingOverlayHandle {
  reset(): void;
  update(params: NeuronParams, seg: ClippedBoundary | null): void;
  scheduleOverlay(
    tl: gsap.core.Timeline,
    times: {
      tSlope: number;
      tRatioStart: number;
      tRatioEnd: number;
      tBias: number;
      tSplitNeg: number;
    }
  ): void;
  destroy(): void;
}

function createDraftingOverlay(plot: BarePlotHandle): DraftingOverlayHandle {
  // ── Step 3: Rise/Run Slope Triangle (in overLineLayer) ──
  const triGroup = svgEl('g', { class: 'draft-slope-tri', opacity: 0 }, plot.overLineLayer);
  const triFill = svgEl(
    'path',
    {
      d: '',
      fill: 'rgba(17, 17, 20, 0.032)',
      stroke: 'none',
    },
    triGroup
  );
  const runLine = svgEl(
    'line',
    {
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-dasharray': '7 5',
    },
    triGroup
  );
  const riseLine = svgEl(
    'line',
    {
      stroke: colors.orange,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-dasharray': '7 5',
    },
    triGroup
  );
  const rightAngleMark = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 1.5,
    },
    triGroup
  );
  const hypHighlight = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 4.2,
      'stroke-linecap': 'round',
    },
    triGroup
  );
  const pinCenter = svgEl(
    'circle',
    {
      cx: PLOT.cx,
      cy: PLOT.cy,
      r: 5,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    triGroup
  );
  const pinEnd = svgEl(
    'circle',
    {
      cx: PLOT.cx,
      cy: PLOT.cy,
      r: 5,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    triGroup
  );

  // Compact sleek leg pills (run = w₂ in cobalt, rise = −w₁ in orange)
  const makeMiniPill = (parent: Element, accent: string, bg: string, w: number) => {
    const g = svgEl('g', {}, parent);
    svgEl(
      'rect',
      {
        x: -w / 2,
        y: -11.5,
        width: w,
        height: 23,
        rx: 11.5,
        fill: bg,
        stroke: accent,
        'stroke-width': 1.5,
      },
      g
    );
    const label = svgText(
      '',
      {
        x: 0,
        y: 4.2,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      g
    );
    return { g, label };
  };

  const runPill = makeMiniPill(triGroup, colors.cobalt, '#FFFFFF', 88);
  const risePill = makeMiniPill(triGroup, colors.orange, '#FFFFFF', 96);

  // ── Step 3: Large, Clean, Boxless Top-Right Degree Angle Readout ──
  const angleGroup = svgEl(
    'g',
    { class: 'draft-angle-readout', opacity: 0 },
    plot.unclippedOverlayLayer
  );
  const angleText = svgText(
    '135°',
    {
      x: PLOT.xEnd - 24,
      y: PLOT.yTop + 56,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 54,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
      style: 'font-variant-numeric: tabular-nums;',
    },
    angleGroup
  );
  const angleLockSub = svgText(
    '2× weights · same angle',
    {
      x: PLOT.xEnd - 24,
      y: PLOT.yTop + 80,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 500,
      opacity: 0,
    },
    angleGroup
  );

  // ── Step 4: Ghost b = 0 Reference Line + Violet Perpendicular Offset Ruler ──
  const biasGroup = svgEl('g', { class: 'draft-bias-ruler', opacity: 0 }, plot.underLineLayer);
  const ghostLine = svgEl(
    'line',
    {
      stroke: colors.textSubtle,
      'stroke-width': 2.0,
      'stroke-dasharray': '7 7',
      'stroke-opacity': 0.58,
    },
    biasGroup
  );
  const ghostTagG = svgEl('g', {}, biasGroup);
  svgEl(
    'rect',
    {
      x: -32,
      y: -11,
      width: 64,
      height: 22,
      rx: 11,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.2,
    },
    ghostTagG
  );
  svgText(
    'b = 0',
    {
      x: 0,
      y: 4,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 600,
    },
    ghostTagG
  );

  const rulerOver = svgEl('g', { class: 'draft-bias-caliper', opacity: 0 }, plot.overLineLayer);
  const caliperShaft = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    rulerOver
  );
  const caliperStartBar = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    rulerOver
  );
  const caliperEndBar = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    rulerOver
  );
  const caliperSq = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 1.5,
      'stroke-opacity': 0.72,
    },
    rulerOver
  );
  const caliperFootDot = svgEl(
    'circle',
    {
      r: 5,
      fill: VIOLET,
      stroke: '#FFFFFF',
      'stroke-width': 2,
    },
    rulerOver
  );
  const biasPill = makeMiniPill(rulerOver, VIOLET, VIOLET_BG, 88);

  // Constant scale k so when (w₁, w₂) doubles, the similar triangle scales 2× right along the unmoving line!
  const TRI_K = 0.3;

  return {
    reset() {
      gsap.set([triGroup, angleGroup, angleLockSub, biasGroup, rulerOver], {
        opacity: 0,
      });
    },
    update(params, seg) {
      // 1) Update Rise/Run triangle (anchored at plot center, strictly on line when b = 0)
      const du = TRI_K * params.w2;
      const dv = -TRI_K * params.w1;
      const x0 = PLOT.cx;
      const y0 = PLOT.cy;
      const xCorner = uToX(du);
      const yCorner = y0;
      const xEnd = xCorner;
      const yEnd = vToY(dv);
      const dx = xCorner - x0;
      const dy = yEnd - yCorner;

      triFill.setAttribute(
        'd',
        `M ${x0.toFixed(1)} ${y0.toFixed(1)} L ${xCorner.toFixed(1)} ${yCorner.toFixed(1)} L ${xEnd.toFixed(1)} ${yEnd.toFixed(1)} Z`
      );
      runLine.setAttribute('x1', x0.toFixed(1));
      runLine.setAttribute('y1', y0.toFixed(1));
      runLine.setAttribute('x2', xCorner.toFixed(1));
      runLine.setAttribute('y2', yCorner.toFixed(1));

      riseLine.setAttribute('x1', xCorner.toFixed(1));
      riseLine.setAttribute('y1', yCorner.toFixed(1));
      riseLine.setAttribute('x2', xEnd.toFixed(1));
      riseLine.setAttribute('y2', yEnd.toFixed(1));

      hypHighlight.setAttribute('x1', x0.toFixed(1));
      hypHighlight.setAttribute('y1', y0.toFixed(1));
      hypHighlight.setAttribute('x2', xEnd.toFixed(1));
      hypHighlight.setAttribute('y2', yEnd.toFixed(1));

      pinCenter.setAttribute('cx', x0.toFixed(1));
      pinCenter.setAttribute('cy', y0.toFixed(1));
      pinEnd.setAttribute('cx', xEnd.toFixed(1));
      pinEnd.setAttribute('cy', yEnd.toFixed(1));

      // Right-angle square at corner (hidden when either leg is cramped)
      const sq = 12;
      const sx = dx >= 0 ? -sq : sq;
      const sy = dy >= 0 ? sq : -sq;
      if (Math.abs(dx) > 18 && Math.abs(dy) > 18) {
        rightAngleMark.setAttribute(
          'd',
          `M ${(xCorner + sx).toFixed(1)} ${yCorner.toFixed(1)} L ${(xCorner + sx).toFixed(1)} ${(yCorner + sy).toFixed(1)} L ${xCorner.toFixed(1)} ${(yCorner + sy).toFixed(1)}`
        );
      } else {
        rightAngleMark.setAttribute('d', '');
      }

      // Position leg pills cleanly outside the triangle with zero overlap against the line
      const runMidX = (x0 + xCorner) * 0.5;
      const runX = dx >= 0 ? Math.max(x0 + 50, runMidX) : Math.min(x0 - 50, runMidX);
      const runYOff = -24 * Math.tanh(dy / 14);
      setTransform(runPill.g, runX, y0 + runYOff, 1);
      runPill.label.textContent = `w₂ ${formatSigned(params.w2, 2)}`;

      const riseXOff = dx >= 0 ? 58 : -58;
      setTransform(risePill.g, xCorner + riseXOff, (yCorner + yEnd) * 0.5, 1);
      risePill.label.textContent = `−w₁ ${formatSigned(-params.w1, 2)}`;
      // Fade rise pill softly only during the brief zero-crossing when the rise leg collapses to 0px
      const riseAlpha = Math.min(1, Math.max(0, (Math.abs(dy) - 6) / 14));
      risePill.g.setAttribute('opacity', riseAlpha.toFixed(3));

      // Update Boxless Degree Angle Readout
      angleText.textContent = `${lineAngleDeg(params.w1, params.w2)}°`;

      // 2) Update Ghost b=0 line & Perpendicular Offset Ruler
      const zeroSeg = clipBoundarySegment(params.w1, params.w2, 0);
      if (zeroSeg) {
        ghostLine.setAttribute('x1', zeroSeg.ax.toFixed(1));
        ghostLine.setAttribute('y1', zeroSeg.ay.toFixed(1));
        ghostLine.setAttribute('x2', zeroSeg.bx.toFixed(1));
        ghostLine.setAttribute('y2', zeroSeg.by.toFixed(1));
        const gx = zeroSeg.ax + zeroSeg.screenTx * Math.min(110, zeroSeg.lenPx * 0.2);
        const gy = zeroSeg.ay + zeroSeg.screenTy * Math.min(110, zeroSeg.lenPx * 0.2);
        setTransform(ghostTagG, gx, gy, 1);
      }

      if (seg) {
        const foot = perpendicularFootFromCenter(params.w1, params.w2, params.b);
        const fdx = foot.x - PLOT.cx;
        const fdy = foot.y - PLOT.cy;
        const dist = Math.hypot(fdx, fdy);

        caliperShaft.setAttribute('x1', PLOT.cx.toFixed(1));
        caliperShaft.setAttribute('y1', PLOT.cy.toFixed(1));
        caliperShaft.setAttribute('x2', foot.x.toFixed(1));
        caliperShaft.setAttribute('y2', foot.y.toFixed(1));

        const barHalf = 9;
        caliperStartBar.setAttribute('x1', (PLOT.cx - seg.screenTx * barHalf).toFixed(1));
        caliperStartBar.setAttribute('y1', (PLOT.cy - seg.screenTy * barHalf).toFixed(1));
        caliperStartBar.setAttribute('x2', (PLOT.cx + seg.screenTx * barHalf).toFixed(1));
        caliperStartBar.setAttribute('y2', (PLOT.cy + seg.screenTy * barHalf).toFixed(1));

        caliperEndBar.setAttribute('x1', (foot.x - seg.screenTx * barHalf).toFixed(1));
        caliperEndBar.setAttribute('y1', (foot.y - seg.screenTy * barHalf).toFixed(1));
        caliperEndBar.setAttribute('x2', (foot.x + seg.screenTx * barHalf).toFixed(1));
        caliperEndBar.setAttribute('y2', (foot.y + seg.screenTy * barHalf).toFixed(1));

        caliperFootDot.setAttribute('cx', foot.x.toFixed(1));
        caliperFootDot.setAttribute('cy', foot.y.toFixed(1));

        if (dist > 22) {
          const ux = -fdx / dist;
          const uy = -fdy / dist;
          const s = 11;
          const p1x = foot.x + seg.screenTx * s;
          const p1y = foot.y + seg.screenTy * s;
          const p2x = p1x + ux * s;
          const p2y = p1y + uy * s;
          const p3x = foot.x + ux * s;
          const p3y = foot.y + uy * s;
          caliperSq.setAttribute(
            'd',
            `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${p3x.toFixed(1)} ${p3y.toFixed(1)}`
          );
        } else {
          caliperSq.setAttribute('d', '');
        }

        // Offset violet b pill cleanly perpendicular to the caliper shaft
        const midX = (PLOT.cx + foot.x) * 0.5;
        const midY = (PLOT.cy + foot.y) * 0.5;
        setTransform(biasPill.g, midX + seg.screenTx * 62, midY + seg.screenTy * 62, 1);
        biasPill.label.textContent = `b ${formatSigned(params.b, 2)}`;
      }
    },
    scheduleOverlay(tl, T) {
      // Step 3: Reveal rise/run triangle + boxless top-right degree angle readout
      tl.to([triGroup, angleGroup], { opacity: 1, duration: 0.45, ease: 'power2.out' }, T.tSlope + 0.1)
        .to(angleLockSub, { opacity: 0.9, duration: 0.3, ease: 'power2.out' }, T.tRatioStart + 0.12)
        .to(angleLockSub, { opacity: 0, duration: 0.28, ease: 'power2.out' }, T.tRatioEnd - 0.15)
        .to([triGroup, angleGroup], { opacity: 0, duration: 0.4, ease: 'power2.out' }, T.tBias - 0.12);

      // Step 4: Reveal dashed b = 0 ghost reference line + violet perpendicular caliper ruler
      tl.to([biasGroup, rulerOver], { opacity: 1, duration: 0.45, ease: 'power2.out' }, T.tBias + 0.08)
        .to([biasGroup, rulerOver], { opacity: 0, duration: 0.42, ease: 'power2.out' }, T.tSplitNeg - 0.12);
    },
    destroy() {
      gsap.killTweensOf([triGroup, angleGroup, angleLockSub, biasGroup, rulerOver]);
      triGroup.remove();
      angleGroup.remove();
      biasGroup.remove();
      rulerOver.remove();
    },
  };
}

// ── Locked 5-Step Story Choreography Driver ──────────────────────────────────

interface SceneHandle {
  replay(): void;
  destroy(): void;
}

function mountLockedDraftingScene(
  parent: Element,
  setCaption: (text: string) => void
): SceneHandle {
  const root = svgEl('g', { class: 's22line-drafting-locked' }, parent);
  const defs = svgEl('defs', {}, root);
  const shadowId = 's22line-drafting-shadow';
  createSoftShadowDef(defs, shadowId);

  const plot = createBarePlotScaffold(root, 'locked');
  const plaque = createDockedRightPlaque(root, shadowId);
  const overlay = createDraftingOverlay(plot);

  let mainTl: gsap.core.Timeline | null = null;
  const liveParams: NeuronParams = { ...START_LINE_PARAMS };

  const syncAll = () => {
    const seg = plot.updateGeometry(liveParams);
    plaque.updateParams(liveParams);
    overlay.update(liveParams, seg);
  };

  // Exact pacing across all 5 steps (~23.75s total)
  const T = {
    tLine: 2.35,
    tSlope: 4.85,
    tRatioStart: 10.25,
    tRatioPeak: 11.45,
    tRatioEnd: 13.05,
    tBias: 13.45,
    tSplitNeg: 18.85,
    tSplitPos: 20.85,
    tSplitSettle: 22.85,
  };

  const play = () => {
    mainTl?.kill();

    Object.assign(liveParams, START_LINE_PARAMS);

    // Reset base visuals cleanly to Step 1 (Axes only + Right Plaque already docked!)
    plaque.setHighlight('none');
    plaque.setSignMode('eq');
    overlay.reset();
    syncAll();

    prepStrokeDraw(plot.xAxisLine);
    prepStrokeDraw(plot.yAxisLine);
    gsap.set([plot.axisDecor, plot.dotMatrix, plot.plotHairlines], { opacity: 0 });
    gsap.set(plot.regionLayer, { opacity: 1 });
    gsap.set([plot.goodPoly, plot.poorPoly, plot.ticksPath, plot.harvestKeyGroup], { opacity: 0 });
    gsap.set(plot.lineStroke, { opacity: 0 });
    gsap.set(plot.lineGlow, { attr: { 'stroke-opacity': 0 } });

    setCaption(CAPTION_STEP1_AXES);

    mainTl = gsap.timeline();

    // ── STEP 1 (0.00s → 2.35s): Bare Temperature × Rainfall Axes Only ────────
    mainTl
      .to(plot.xAxisLine, { strokeDashoffset: 0, duration: 0.72, ease: 'power2.out' }, 0.25)
      .to(plot.yAxisLine, { strokeDashoffset: 0, duration: 0.72, ease: 'power2.out' }, 0.38)
      .to(plot.axisDecor, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.72)
      .to(plot.plotHairlines, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.88)
      .to(plot.dotMatrix, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 0.96);

    // ── STEP 2 (2.35s → 4.85s): Straight Line Draws Across Bare Axes ────────
    mainTl
      .call(
        () => {
          setCaption(CAPTION_STEP2_LINE);
          plaque.setHighlight('equation');
          syncAll();
          prepStrokeDraw(plot.lineStroke);
        },
        undefined,
        T.tLine
      )
      .set(plot.lineStroke, { opacity: 1 }, T.tLine + 0.02)
      .to(plot.lineStroke, { strokeDashoffset: 0, duration: 1.05, ease: 'power2.inOut' }, T.tLine + 0.04)
      .call(
        () => {
          // Clear dasharray once fully drawn so dynamic line resizing stays seamless!
          plot.lineStroke.style.strokeDasharray = 'none';
          plot.lineStroke.style.strokeDashoffset = '0';
        },
        undefined,
        T.tLine + 1.12
      )
      .to(
        plot.lineGlow,
        { attr: { 'stroke-opacity': 0.14 }, duration: 0.26, yoyo: true, repeat: 1 },
        T.tLine + 0.92
      );

    // ── STEP 3 (4.85s → 13.45s): Weights & Ratio Set the Line Angle ─────────
    mainTl.call(
      () => {
        setCaption(CAPTION_STEP3_SLOPE);
        plaque.setHighlight('weights');
        plaque.pulseWeights();
        syncAll();
      },
      undefined,
      T.tSlope
    );

    // 3a: Steepen (135° → 108°)
    mainTl.to(
      liveParams,
      {
        w1: 1.5,
        w2: 0.5,
        duration: 1.25,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tSlope + 0.35
    );

    // 3b: Flatten (108° → 163°)
    mainTl.to(
      liveParams,
      {
        w1: 0.35,
        w2: 1.15,
        duration: 1.25,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tSlope + 1.85
    );

    // 3c: Tilt upward (w₁ goes negative -> dashed orange ribbon! 163° → 33°)
    mainTl.to(
      liveParams,
      {
        w1: -0.65,
        w2: 1.0,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tSlope + 3.25
    );

    // 3d: Settle to 2.2b's angle (33° → 150°)
    mainTl.to(
      liveParams,
      {
        w1: SETTLED_22B_PARAMS.w1,
        w2: SETTLED_22B_PARAMS.w2,
        duration: 0.95,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tSlope + 4.42
    );

    // 3e: "Specifically Their Ratio" Proof — Scale BOTH weights ×2 in lockstep! Angle stays frozen at 150°!
    mainTl.call(
      () => {
        setCaption(CAPTION_STEP3_RATIO_PROOF);
        plaque.pulseWeights();
        syncAll();
      },
      undefined,
      T.tRatioStart
    );
    mainTl.to(
      liveParams,
      {
        w1: SETTLED_22B_PARAMS.w1 * 2,
        w2: SETTLED_22B_PARAMS.w2 * 2,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tRatioStart + 0.15
    );
    mainTl.to(
      liveParams,
      {
        w1: SETTLED_22B_PARAMS.w1,
        w2: SETTLED_22B_PARAMS.w2,
        duration: 0.85,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tRatioPeak + 0.72
    );

    // ── STEP 4 (13.45s → 18.85s): Bias b Slides Line Parallel to Itself ─────
    mainTl.call(
      () => {
        setCaption(CAPTION_STEP4_BIAS);
        plaque.setHighlight('bias');
        plaque.pulseBias();
        syncAll();
      },
      undefined,
      T.tBias
    );

    // Slide up-right (b -> -0.68)
    mainTl.to(
      liveParams,
      {
        b: -0.68,
        duration: 1.35,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tBias + 0.4
    );

    // Slide all the way across down-left (b -> +0.68)
    mainTl.to(
      liveParams,
      {
        b: 0.68,
        duration: 1.85,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tBias + 2.0
    );

    // Settle cleanly right onto 2.2b's exact starting line (b -> +0.20)
    mainTl.to(
      liveParams,
      {
        b: SETTLED_22B_PARAMS.b,
        duration: 1.15,
        ease: 'power2.inOut',
        onUpdate: syncAll,
      },
      T.tBias + 4.05
    );

    // ── STEP 5 (18.85s → 23.75s): 3-Beat Sequential Half-Plane Sign Split ───
    // Beat 1 (18.85s → 20.85s): Negative half-plane ONLY (< 0 rose + rose Yield pulse)
    mainTl
      .call(
        () => {
          setCaption(CAPTION_STEP5_SPLIT);
          plaque.setSignMode('lt');
          plaque.setHighlight('split-neg');
          plaque.pulseYield('rose');
          syncAll();
        },
        undefined,
        T.tSplitNeg
      )
      .to(
        plot.poorPoly,
        { opacity: POOR_HIGHLIGHT_OPACITY, duration: 0.55, ease: 'power2.out' },
        T.tSplitNeg + 0.12
      );

    // Beat 2 (20.85s → 22.85s): Positive half-plane ONLY (> 0 emerald + emerald ticks + green Yield pulse)
    mainTl
      .call(
        () => {
          plaque.setSignMode('gt');
          plaque.setHighlight('split-pos');
          plaque.pulseYield('green');
        },
        undefined,
        T.tSplitPos
      )
      .to(plot.poorPoly, { opacity: 0, duration: 0.45, ease: 'power2.out' }, T.tSplitPos + 0.04)
      .to(
        plot.goodPoly,
        { opacity: GOOD_HIGHLIGHT_OPACITY, duration: 0.55, ease: 'power2.out' },
        T.tSplitPos + 0.12
      )
      .to(plot.ticksPath, { opacity: 1, duration: 0.58, ease: 'power2.out' }, T.tSplitPos + 0.24);

    // Beat 3 (22.85s → 23.75s): Calmly de-highlight both washes to 2.2b whisper-tints + reveal HARVEST key
    mainTl
      .call(
        () => {
          plaque.setSignMode('gt');
          plaque.setHighlight('split-settle');
        },
        undefined,
        T.tSplitSettle
      )
      .to(
        plot.goodPoly,
        { opacity: GOOD_SETTLE_OPACITY, duration: 0.72, ease: 'power2.inOut' },
        T.tSplitSettle + 0.05
      )
      .to(
        plot.poorPoly,
        { opacity: POOR_SETTLE_OPACITY, duration: 0.72, ease: 'power2.inOut' },
        T.tSplitSettle + 0.05
      )
      .to(
        plot.harvestKeyGroup,
        { opacity: 1, duration: 0.58, ease: 'power2.out' },
        T.tSplitSettle + 0.18
      );

    overlay.scheduleOverlay(mainTl, T);
  };

  play();

  return {
    replay: play,
    destroy() {
      mainTl?.kill();
      overlay.destroy();
      plaque.destroy();
      plot.destroy();
      root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.2-line How the Formula Draws a Line (Locked: Drafting)
 *   • Exact visual bridge between locked 2.2a (Right Plaque) & 2.2b (Plot + Data)
 *   • Progressive 5-step build: bare axes -> straight line -> Rise/Run slope +
 *     boxless degree angle -> dashed b=0 + violet bias ruler -> sequential
 *     < 0 (rose) -> > 0 (emerald + ticks) -> calm 2.2b settle + HARVEST key
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_2_line_geometry: SliceDefinition = {
  id: '2.2-line',
  code: '2.2-line',
  title: 'Slice 2.2-line — Formula to Line',
  narration: CAPTION_STEP1_AXES,
  defaultVariant: 'locked',
  variants: [{ id: 'locked', label: 'Locked: Drafting' }],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'How the single-neuron formula w1*T + w2*R + b > 0 draws a straight line on Temperature-Rainfall axes, how weights set slope via their ratio, how bias shifts parallel position, and how the line splits negative and positive half-planes',
    });

    const svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    svgStyle.textContent = `.s22line-stage text { user-select: none; -webkit-user-select: none; }`;
    svg.appendChild(svgStyle);

    const stageG = svgEl('g', { class: 's22line-stage' }, svg);
    container.replaceChildren(svg);

    const scene = mountLockedDraftingScene(stageG, options.setCaption);

    return {
      replay() {
        scene.replay();
      },
      setVariant() {
        // Locked to single clean Drafting variant
      },
      destroy() {
        scene.destroy();
        svg.remove();
      },
    };
  },
};
