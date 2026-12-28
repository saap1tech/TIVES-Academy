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
import { RULE_CHALLENGE_STEPS } from '../data/ruleChallengePlots';

const { colors, fonts } = THEME;

// ── Shared Palette Tokens (Exact Continuity Across Chapter 2) ────────────────

export const VIOLET = '#9333EA';
export const VIOLET_BG = '#FAF5FF';
export const VIOLET_SOFT = 'rgba(147, 51, 234, 0.085)';
export const ORANGE_BG = '#FFF7ED';
export const COBALT_BG = '#EFF6FF';
export const SLATE_EDGE = '#64748B';
export const SLATE_EDGE_ACTIVE = '#334155';
export const SLATE_NODE_STROKE = '#3F3F46';
export const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';
export const TEAL = '#0D9488';
export const TEAL_SOFT = 'rgba(13, 148, 136, 0.11)';
export const GOOD_TINT = 'rgba(22, 163, 74, 0.085)';
export const POOR_TINT = 'rgba(225, 29, 72, 0.045)';
export const POOR_HIGHLIGHT_OPACITY = 0.13;
export const GOOD_HIGHLIGHT_OPACITY = 0.14;
export const GOOD_SETTLE_OPACITY = 0.085;
export const POOR_SETTLE_OPACITY = 0.045;
export const MISS_OPACITY = '0.32';

// ── Shared Plot & Right Plaque Geometry (Exact 2.2b / 2.4 Lock) ──────────────

export const PLOT = {
  ox: 168,
  oy: 758,
  w: 890,
  h: 580,
  xEnd: 1058,
  yTop: 178,
  cx: 613, // PLOT.ox + PLOT.w / 2
  cy: 468, // PLOT.oy - PLOT.h / 2
} as const;

export const HANDLE_PAD = 22;
export const HANDLE_BOUNDS = {
  minX: PLOT.ox + HANDLE_PAD,
  maxX: PLOT.xEnd - HANDLE_PAD,
  minY: PLOT.yTop + HANDLE_PAD,
  maxY: PLOT.oy - HANDLE_PAD,
} as const;
export const MIN_HANDLE_SEP = 64;

export const PLAQUE = {
  x: 1365,
  y: 108,
  w: 480,
  h: 740,
  cx: 1605,
} as const;

export const SIDEBAR_X = PLOT.xEnd + 52; // 1110
export const ACC_BAR_W = 166;
export const ACC_BAR_Y = PLOT.yTop + 88; // 266

export interface NeuronParams {
  w1: number;
  w2: number;
  b: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export const LIMITS = {
  w1: { min: -2.0, max: 2.0 },
  w2: { min: -2.0, max: 2.0 },
  b: { min: -1.5, max: 1.5 },
} as const;

export const START_LINE_PARAMS: NeuronParams = {
  w1: 0.8,
  w2: 0.8,
  b: 0.0,
};

export const INITIAL_TRAIN_PARAMS: NeuronParams = {
  w1: 0.55,
  w2: 0.95,
  b: 0.2,
};

export const CLEAN_DIAGONAL_PARAMS: NeuronParams = {
  w1: -1.28,
  w2: 1.0,
  b: -0.04,
};

// ── Precomputed Indexed Datasets ─────────────────────────────────────────────

export interface IndexedPoint {
  pt: FarmPoint;
  u: number; // (T - 26) / 16 ∈ [-1, 1]
  v: number; // (R - 50) / 50 ∈ [-1, 1]
  px: number;
  py: number;
  isGood: boolean;
}

function indexFarmPoints(raw: readonly FarmPoint[]): IndexedPoint[] {
  return raw.map((pt) => ({
    pt,
    u: (pt.temp - 26) / 16,
    v: (pt.rain - 50) / 50,
    px: PLOT.ox + ((pt.temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w,
    py: PLOT.oy - ((pt.rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h,
    isGood: pt.outcome === 'good',
  }));
}

export const DIAGONAL_POINTS: IndexedPoint[] = (() => {
  const step = RULE_CHALLENGE_STEPS.find((s) => s.id === 'diagonal');
  return indexFarmPoints(step ? step.points : []);
})();

export const ATOLL_POINTS: IndexedPoint[] = indexFarmPoints(
  COMPLEX_DATASETS['atoll-valleys'].points
);

// ── Pure Math & Zero-Drift Transform Helpers ─────────────────────────────────

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function roundParam(val: number): number {
  const r = Math.round(val * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

export function formatSigned(val: number, decimals = 2): string {
  const rounded = Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
  const absStr = Math.abs(rounded).toFixed(decimals);
  if (rounded < 0) return `−${absStr}`;
  return `+${absStr}`;
}

/** Inclination angle of w1·u + w2·v = 0 in [0°, 180°), invariant under positive scaling of (w1, w2) */
export function lineAngleDeg(w1: number, w2: number): number {
  let deg = (Math.atan2(-w1, w2) * 180) / Math.PI;
  if (deg < 0) deg += 180;
  return Math.round(deg) % 180;
}

/** Exact screen-space perpendicular foot from plot center (PLOT.cx, PLOT.cy) onto w1·u + w2·v + b = 0 */
export function perpendicularFootFromCenter(w1: number, w2: number, b: number): ScreenPoint {
  const A = (2 * w1) / PLOT.w;
  const B = (-2 * w2) / PLOT.h;
  const denom = A * A + B * B;
  if (denom < 1e-12) return { x: PLOT.cx, y: PLOT.cy };
  return {
    x: PLOT.cx - (b * A) / denom,
    y: PLOT.cy - (b * B) / denom,
  };
}

export function uToX(u: number): number {
  return PLOT.ox + (u + 1) * 0.5 * PLOT.w;
}

export function vToY(v: number): number {
  return PLOT.oy - (v + 1) * 0.5 * PLOT.h;
}

export function xToU(x: number): number {
  return ((x - PLOT.ox) / PLOT.w) * 2 - 1;
}

export function yToV(y: number): number {
  return ((PLOT.oy - y) / PLOT.h) * 2 - 1;
}

export function tempToPlotX(temp: number): number {
  return PLOT.ox + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w;
}

export function rainToPlotY(rain: number): number {
  return PLOT.oy - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h;
}

export function tempToU(temp: number): number {
  return (temp - 26) / 16;
}

export function rainToV(rain: number): number {
  return (rain - 50) / 50;
}

export function setTransform(el: Element, x: number, y: number, scale = 1): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

export function setTransformRot(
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

export function setCameraTransform(el: Element, cx: number, cy: number, scale: number): void {
  el.setAttribute(
    'transform',
    `translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-960, -540)`
  );
}

export function polarToSvg(cx: number, cy: number, r: number, angleDeg: number): ScreenPoint {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

export function describeArc(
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

export function diamondPath(cx: number, cy: number, r: number): string {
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

export function cubicHorizPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.44
): string {
  const dx = (x2 - x1) * tension;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function cubicVertPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.48
): string {
  const dy = (y2 - y1) * tension;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function cubicHorizPointAt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
  tension = 0.44
): ScreenPoint {
  const dx = (x2 - x1) * tension;
  const cx1 = x1 + dx;
  const cy1 = y1;
  const cx2 = x2 - dx;
  const cy2 = y2;
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * x1 + 3 * uu * t * cx1 + 3 * u * tt * cx2 + tt * t * x2,
    y: uu * u * y1 + 3 * uu * t * cy1 + 3 * u * tt * cy2 + tt * t * y2,
  };
}

export function cubicVertPointAt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
  tension = 0.48
): ScreenPoint {
  const dy = (y2 - y1) * tension;
  const cx1 = x1;
  const cy1 = y1 + dy;
  const cx2 = x2;
  const cy2 = y2 - dy;
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * u * x1 + 3 * uu * t * cx1 + 3 * u * tt * cx2 + tt * t * x2,
    y: uu * u * y1 + 3 * uu * t * cy1 + 3 * u * tt * cy2 + tt * t * y2,
  };
}

export function weightToStrokeWidth(w: number): number {
  const mag = Math.abs(w);
  if (mag >= 0.7) return 6.4;
  if (mag >= 0.45) return 5.2;
  if (mag >= 0.24) return 3.6;
  if (mag >= 0.18) return 3.0;
  return 2.3;
}

export function clientToSvg(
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

// ── Half-Plane & Boundary Clipping + Free 2D Handle Math ─────────────────────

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

export function clipHalfPlanePath(w1: number, w2: number, b: number, sign: 1 | -1): string {
  const evalPt = (p: Vec2) => sign * (w1 * p.u + w2 * p.v + b);

  if (Math.hypot(w1, w2) < 1e-4) {
    if (sign === 1 ? b > 0 : b <= 0) {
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

export interface ClippedBoundary {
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

export function clipBoundarySegment(w1: number, w2: number, b: number): ClippedBoundary | null {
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

export function buildNormalTicksPath(seg: ClippedBoundary, spacing = 24, tickLen = 11): string {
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

export function clampHandleToBounds(x: number, y: number): ScreenPoint {
  return {
    x: clamp(x, HANDLE_BOUNDS.minX, HANDLE_BOUNDS.maxX),
    y: clamp(y, HANDLE_BOUNDS.minY, HANDLE_BOUNDS.maxY),
  };
}

export function constrainHandleAgainstAnchor(
  rawMoving: ScreenPoint,
  anchor: ScreenPoint,
  fallbackDir: ScreenPoint
): ScreenPoint {
  const target = clampHandleToBounds(rawMoving.x, rawMoving.y);
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const dist = Math.hypot(dx, dy);

  if (dist >= MIN_HANDLE_SEP) return target;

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

export function paramsFromHandles(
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
  if (len < 1e-6) return { ...INITIAL_TRAIN_PARAMS };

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

function clipSegmentToHandleBounds(seg: ClippedBoundary): { dLo: number; dHi: number } | null {
  let dLo = 0;
  let dHi = seg.lenPx;

  const clipAxis = (origin: number, dir: number, minVal: number, maxVal: number): boolean => {
    if (Math.abs(dir) < 1e-8) return origin >= minVal && origin <= maxVal;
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

export function computeHandlesOnSegment(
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

// ── Dataset Evaluation & Deterministic 5-Orientation Atoll Solver ────────────

export interface EvalResult {
  correctCount: number;
  total: number;
  pct: number;
  correctFlags: boolean[];
}

export function evaluatePoints(
  points: readonly IndexedPoint[],
  params: NeuronParams
): EvalResult {
  const { w1, w2, b } = params;
  const isDegenerate = Math.hypot(w1, w2) < 0.05;
  const n = points.length;
  const correctFlags: boolean[] = new Array(n);
  let correctCount = 0;

  for (let i = 0; i < n; i++) {
    const p = points[i];
    const score = isDegenerate ? b : w1 * p.u + w2 * p.v + b;
    const ok = (score > 0) === p.isGood;
    correctFlags[i] = ok;
    if (ok) correctCount++;
  }

  return {
    correctCount,
    total: n,
    pct: n > 0 ? Math.round((correctCount / n) * 100) : 0,
    correctFlags,
  };
}

export interface OrientationCut {
  index: number;
  label: string;
  deg: number;
  params: NeuronParams;
  correctCount: number;
  total: number;
  pct: number;
  correctFlags: boolean[];
  tagEnd: 'a' | 'b';
}

export function solveFiveAtollBestCuts(): OrientationCut[] {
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
            const ev = evaluatePoints(ATOLL_POINTS, cand);
            if (ev.correctCount > bestCount) {
              bestCount = ev.correctCount;
              bestDeg = deg;
              bestParams = cand;
            }
          }
        }
      }
    }

    const finalEval = evaluatePoints(ATOLL_POINTS, bestParams);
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

// ── Shared Crisp Vector Emblems & Shadow Defs (Strictly Local 0, 0) ──────────

export function createSoftShadowDef(defs: SVGDefsElement, id: string): void {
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
      stdDeviation: 10,
      'flood-color': '#111114',
      'flood-opacity': 0.06,
    },
    filter
  );
}

export function drawSunMark(parent: Element, scale = 1): { raysGroup: SVGGElement } {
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

export function drawRainMark(parent: Element, scale = 1): void {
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

export interface SproutMarkHandle {
  stem: SVGPathElement;
  leafL: SVGPathElement;
  leafR: SVGPathElement;
}

export function drawSproutMark(parent: Element, scale = 1): SproutMarkHandle {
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

// ── Reusable Tactile SVG Slider (Locked 2.2b Variant C) ──────────────────────

export interface SvgSliderHandle {
  group: SVGGElement;
  setValue(val: number): void;
  setDisabled(disabled: boolean): void;
}

export function createSvgSlider(opts: {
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
}): SvgSliderHandle {
  const { svg, parent, x, y, width, min, max, accent, softFill, symbol, compact } = opts;
  const step = opts.step ?? 0.01;
  const trackY = compact ? 18 : 22;
  const trackH = compact ? 5.5 : 6.5;
  const thumbR = compact ? 9.5 : 10.5;

  const group = svgEl('g', { class: 'ch2-slider', transform: `translate(${x}, ${y})` }, parent);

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
    { cx: 0, cy: 0, r: thumbR + 6, fill: softFill, opacity: 0 },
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
  const thumbCore = svgEl('circle', { cx: 0, cy: 0, r: 2.6, fill: accent }, thumbGroup);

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
    if (!disabled) gsap.to(thumbHalo, { opacity: 1, duration: 0.16, overwrite: 'auto' });
  });
  hitRect.addEventListener('pointerleave', () => {
    if (!dragging) gsap.to(thumbHalo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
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
    if (e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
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

export type ButtonTone = 'ghost' | 'outline' | 'primary' | 'success';

export interface SvgButtonHandle {
  group: SVGGElement;
  setTone(tone: ButtonTone): void;
  setLabel(label: string): void;
  setVisible(visible: boolean): void;
}

export function createSvgPillButton(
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
      class: 'ch2-pill-btn',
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
  group.addEventListener('click', () => {
    (group as unknown as HTMLElement).blur?.();
    onClick();
  });
  group.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onClick();
    }
  });

  return {
    group,
    setTone(tone: ButtonTone) {
      currentTone = tone;
      applyTone();
    },
    setLabel(label: string) {
      labelEl.textContent = label;
    },
    setVisible(visible: boolean) {
      group.style.display = visible ? '' : 'none';
    },
  };
}

// ── Safe Lightweight Rich Text Renderer (Zero innerHTML!) ────────────────────

function prettyMath(raw: string): string {
  return raw
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi/g, 'φ')
    .replace(/_\{([^}]+)\}/g, '$1')
    .replace(/_([0-9a-zA-Z])/g, '$1')
    .replace(/[{}]/g, '')
    .trim();
}

export function appendFormattedText(container: HTMLElement, text: string): void {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\$[^$]+\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      container.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }
    const tok = match[0];
    if (tok.startsWith('**') && tok.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = tok.slice(2, -2);
      container.appendChild(strong);
    } else if (tok.startsWith('`') && tok.endsWith('`')) {
      const code = document.createElement('code');
      code.className = 'ch2-inline-code';
      code.textContent = tok.slice(1, -1);
      container.appendChild(code);
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      const math = document.createElement('span');
      math.className = 'ch2-inline-math';
      math.textContent = prettyMath(tok.slice(1, -1));
      container.appendChild(math);
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$([^$]+)\$/g, (_, m: string) => prettyMath(m))
    .replace(/\s+/g, ' ')
    .trim();
}
