import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  VIOLET,
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  formatSigned,
  setTransform,
} from './ch2_helpers';
import {
  RAIN_MAX,
  RAIN_MIN,
  SPATIAL_CORNER_COLORS,
  TEMP_MAX,
  TEMP_MIN,
  clamp,
  clipCutToUnitBox,
  cloneCut,
  constrainHandleUV,
  createPureSpacePresetCuts,
  getCollapsedAxisPreimage,
  getCollapsedOriginPreimage,
  lerp,
  perpendicularFootUV,
  spatialColorHex,
  splitQuadByCreases,
  translateCutUV,
  weightsFromCut,
  type ActivationId,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type Point2D,
  type Vec2,
} from '../math/spaceFolding';

const { colors, fonts } = THEME;

export type PureViewMode = 'dots' | 'sheet';

const ACTIVATIONS: ReadonlyArray<{ id: ActivationId; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'relu', label: 'ReLU' },
  { id: 'tanh', label: 'tanh' },
];

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.12)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.12)';

const DOT_GRID_N = 19;
const DOT_BOUND = 0.9;
// Exact grid index (14, 12) -> u = +0.5 (34°C), v = +0.3 (65 mm) — interior, well clear of edges
const SAMPLE_IX = 14;
const SAMPLE_IY = 12;
const SAMPLE_IDX = SAMPLE_IY * DOT_GRID_N + SAMPLE_IX;
const SAMPLE_U = -DOT_BOUND + (2 * DOT_BOUND * SAMPLE_IX) / (DOT_GRID_N - 1);
const SAMPLE_V = -DOT_BOUND + (2 * DOT_BOUND * SAMPLE_IY) / (DOT_GRID_N - 1);
const SAMPLE_COLOR = spatialColorHex(SAMPLE_U, SAMPLE_V);

const GRID_STEPS = 11;
const GRID_SUBDIV = 28;

export interface PlotRect {
  ox: number;
  oy: number;
  w: number;
  h: number;
  xEnd: number;
  yTop: number;
  cx: number;
  cy: number;
}

export function makePlotRect(ox: number, yTop: number, w: number, h: number): PlotRect {
  return {
    ox,
    yTop,
    w,
    h,
    xEnd: ox + w,
    oy: yTop + h,
    cx: ox + w * 0.5,
    cy: yTop + h * 0.5,
  };
}

// Symmetrical Dual Planes layout (172px outer margins, 304px clean center gap, 224px serene top band)
export const DUAL_INPUT_RECT = makePlotRect(172, 224, 636, 636);
export const DUAL_HIDDEN_RECT = makePlotRect(1112, 224, 636, 636);

// Canonical Chapter 3 activation rule: pure Math.tanh(x) everywhere (strictly in (-1, +1))
export function evalCh3Activation(act: ActivationId, x: number): number {
  if (act === 'linear') return x;
  if (act === 'relu') return x > 0 ? x : 0;
  return Math.tanh(x);
}

export function evalCh3BlendedActivation(
  from: ActivationId,
  to: ActivationId,
  t: number,
  x: number
): number {
  if (t >= 1 || from === to) return evalCh3Activation(to, x);
  if (t <= 0) return evalCh3Activation(from, x);
  return lerp(evalCh3Activation(from, x), evalCh3Activation(to, x), t);
}

/** Shared Temperature (°C) × Rainfall (mm) axes so Input Space stays one continuous farm world across Ch. 3 */
export function drawWeatherInputAxes(parent: Element, rect: PlotRect): SVGGElement {
  const axesG = svgEl('g', { 'pointer-events': 'none' }, parent);

  svgEl(
    'rect',
    {
      x: rect.ox,
      y: rect.yTop,
      width: rect.w,
      height: rect.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    axesG
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.oy,
      x2: rect.xEnd,
      y2: rect.oy,
      stroke: colors.orange,
      'stroke-width': 2.2,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    axesG
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.yTop,
      x2: rect.ox,
      y2: rect.oy,
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    axesG
  );

  for (const t of [14, 22, 30, 38]) {
    const px = rect.ox + ((t - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * rect.w;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: rect.oy,
        x2: px.toFixed(1),
        y2: rect.oy + 6,
        stroke: colors.orange,
        'stroke-opacity': 0.62,
        'stroke-width': 1.5,
      },
      axesG
    );
    svgText(
      `${t}°`,
      {
        x: px.toFixed(1),
        y: rect.oy + 22,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': 500,
      },
      axesG
    );
  }

  for (const r of [20, 60, 100]) {
    const py = rect.oy - ((r - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * rect.h;
    svgEl(
      'line',
      {
        x1: rect.ox - 6,
        y1: py.toFixed(1),
        x2: rect.ox,
        y2: py.toFixed(1),
        stroke: colors.cobalt,
        'stroke-opacity': 0.62,
        'stroke-width': 1.5,
      },
      axesG
    );
    svgText(
      `${r}`,
      {
        x: rect.ox - 12,
        y: (py + 4).toFixed(1),
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': 500,
      },
      axesG
    );
  }

  svgText(
    'Temperature (°C)',
    {
      x: rect.cx.toFixed(1),
      y: (rect.oy + 49).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 15,
      'font-weight': 600,
    },
    axesG
  );

  const rainLblG = svgEl(
    'g',
    { transform: `translate(${(rect.ox - 66).toFixed(1)}, ${rect.cy.toFixed(1)}) rotate(-90)` },
    axesG
  );
  svgText(
    'Rainfall (mm)',
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 15,
      'font-weight': 600,
    },
    rainLblG
  );

  return axesG;
}

function uvToPx(rect: PlotRect, u: number, v: number): Point2D {
  return {
    x: rect.ox + (u + 1) * 0.5 * rect.w,
    y: rect.oy - (v + 1) * 0.5 * rect.h,
  };
}

function pxToUV(rect: PlotRect, x: number, y: number): Vec2 {
  return {
    u: ((x - rect.ox) / rect.w) * 2 - 1,
    v: ((rect.oy - y) / rect.h) * 2 - 1,
  };
}

function hiddenToPx(rect: PlotRect, bounds: HiddenViewBounds, a1: number, a2: number): Point2D {
  const nx = (a1 - (bounds.cx - bounds.half)) / (2 * bounds.half);
  const ny = (bounds.cy + bounds.half - a2) / (2 * bounds.half);
  return {
    x: rect.ox + nx * rect.w,
    y: rect.yTop + ny * rect.h,
  };
}

function pxToHidden(rect: PlotRect, bounds: HiddenViewBounds, x: number, y: number): Point2D {
  const nx = (x - rect.ox) / rect.w;
  const ny = (y - rect.yTop) / rect.h;
  return {
    x: bounds.cx - bounds.half + nx * (2 * bounds.half),
    y: bounds.cy + bounds.half - ny * (2 * bounds.half),
  };
}

function buildTicksPath(
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  nx: number,
  ny: number,
  len: number,
  spacing = 24,
  tickLen = 8.5
): string {
  const count = Math.floor(len / spacing);
  const parts: string[] = [];
  for (let i = 1; i < count; i++) {
    const d = i * spacing;
    const x1 = ax + tx * d;
    const y1 = ay + ty * d;
    const x2 = x1 + nx * tickLen;
    const y2 = y1 + ny * tickLen;
    parts.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`);
  }
  return parts.join(' ');
}

function computeNiceTicks(minVal: number, maxVal: number, maxCount = 5): number[] {
  const span = maxVal - minVal;
  if (span <= 1e-6) return [0];
  const rawStep = span / maxCount;
  const candidates = [0.25, 0.5, 1, 2, 2.5, 5];
  let step = candidates[candidates.length - 1];
  for (const c of candidates) {
    if (c >= rawStep) {
      step = c;
      break;
    }
  }
  const start = Math.ceil(minVal / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= maxVal + 1e-6; v += step) {
    ticks.push(Math.abs(v) < 1e-6 ? 0 : Math.round(v * 100) / 100);
  }
  return ticks;
}

function formatTickNum(v: number): string {
  if (Math.abs(v) < 1e-6) return '0';
  return v
    .toFixed(2)
    .replace(/\.?0+$/, '')
    .replace('-', '−');
}

function easeOutBack(t: number): number {
  const c1 = 1.45;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
}

// ── Pure Space Evaluator (Using Exact Math.tanh(x)) ──────────────────────────

interface LocalPureEval {
  h1: HiddenNeuronWeights;
  h2: HiddenNeuronWeights;
  bounds: HiddenViewBounds;
  mesh: Point2D[][];
  creaseH1: Point2D[];
  creaseH2: Point2D[];
  evalPhi: (x: number) => number;
  mapPoint: (u: number, v: number) => { x1: number; x2: number; a1: number; a2: number };
}

function sampleMeshLine(
  isULine: boolean,
  fixedVal: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (x: number) => number
): Point2D[] {
  const sVals: number[] = [];
  for (let i = 0; i <= GRID_SUBDIV; i++) sVals.push(-1 + (2 * i) / GRID_SUBDIV);
  const addZero = (w: HiddenNeuronWeights) => {
    const denom = isULine ? w.w2 : w.w1;
    if (Math.abs(denom) > 1e-6) {
      const sCross = isULine ? -(w.w1 * fixedVal + w.b) / w.w2 : -(w.w2 * fixedVal + w.b) / w.w1;
      if (sCross > -1 && sCross < 1) sVals.push(sCross);
    }
  };
  addZero(h1);
  addZero(h2);
  sVals.sort((a, b) => a - b);

  const pts: Point2D[] = [];
  let prev = -999;
  for (let i = 0; i < sVals.length; i++) {
    if (sVals[i] - prev < 1e-4) continue;
    prev = sVals[i];
    const u = isULine ? fixedVal : sVals[i];
    const v = isULine ? sVals[i] : fixedVal;
    pts.push({
      x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b),
      y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b),
    });
  }
  return pts;
}

function sampleCrease(
  target: HiddenNeuronWeights,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (x: number) => number
): Point2D[] {
  const seg = clipCutToUnitBox(target);
  if (!seg) return [];
  const [a, b] = seg;
  const pts: Point2D[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const u = lerp(a.u, b.u, t);
    const v = lerp(a.v, b.v, t);
    pts.push({
      x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b),
      y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b),
    });
  }
  return pts;
}

function evaluateLocalPureSpace(
  cutH1: CutHandles,
  cutH2: CutHandles,
  actFrom: ActivationId,
  actTo: ActivationId,
  actT: number
): LocalPureEval {
  const h1 = weightsFromCut(cutH1);
  const h2 = weightsFromCut(cutH2);
  const evalPhi = (x: number) => evalCh3BlendedActivation(actFrom, actTo, actT, x);

  const mapPoint = (u: number, v: number) => {
    const x1 = h1.w1 * u + h1.w2 * v + h1.b;
    const x2 = h2.w1 * u + h2.w2 * v + h2.b;
    return { x1, x2, a1: evalPhi(x1), a2: evalPhi(x2) };
  };

  let minA1 = 0;
  let maxA1 = 0;
  let minA2 = 0;
  let maxA2 = 0;
  for (let iy = 0; iy <= 8; iy++) {
    const v = -1 + (2 * iy) / 8;
    for (let ix = 0; ix <= 8; ix++) {
      const u = -1 + (2 * ix) / 8;
      const a1 = evalPhi(h1.w1 * u + h1.w2 * v + h1.b);
      const a2 = evalPhi(h2.w1 * u + h2.w2 * v + h2.b);
      if (a1 < minA1) minA1 = a1;
      if (a1 > maxA1) maxA1 = a1;
      if (a2 < minA2) minA2 = a2;
      if (a2 > maxA2) maxA2 = a2;
    }
  }

  const span1 = Math.max(0.85, maxA1 - minA1);
  const span2 = Math.max(0.85, maxA2 - minA2);
  const maxSpan = Math.max(span1, span2);
  const pad = maxSpan * 0.16;
  const bounds: HiddenViewBounds = {
    cx: (minA1 + maxA1) * 0.5,
    cy: (minA2 + maxA2) * 0.5,
    half: Math.max(0.75, maxSpan * 0.5 + pad),
  };

  const mesh: Point2D[][] = [];
  for (let i = 0; i < GRID_STEPS; i++) {
    const val = -1 + (2 * i) / (GRID_STEPS - 1);
    mesh.push(sampleMeshLine(true, val, h1, h2, evalPhi));
    mesh.push(sampleMeshLine(false, val, h1, h2, evalPhi));
  }

  const creaseH1 = sampleCrease(h1, h1, h2, evalPhi);
  const creaseH2 = sampleCrease(h2, h1, h2, evalPhi);

  return { h1, h2, bounds, mesh, creaseH1, creaseH2, evalPhi, mapPoint };
}

function invertPureHiddenPoint(
  targetA1: number,
  targetA2: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  actFrom: ActivationId,
  actTo: ActivationId,
  actT: number
): { u: number; v: number; collapsedH1: boolean; collapsedH2: boolean } {
  const evalPhi = (x: number) => evalCh3BlendedActivation(actFrom, actTo, actT, x);
  const det = h1.w1 * h2.w2 - h1.w2 * h2.w1;

  if (Math.abs(det) > 1e-4 && (actT >= 0.999 || actFrom === actTo)) {
    const invAct = (a: number): number | null => {
      if (actTo === 'linear') return a;
      if (actTo === 'tanh') return Math.abs(a) < 0.998 ? Math.atanh(a) : null;
      return a > 0.002 ? a : null;
    };
    const x1 = invAct(targetA1);
    const x2 = invAct(targetA2);
    if (x1 !== null && x2 !== null) {
      const r1 = x1 - h1.b;
      const r2 = x2 - h2.b;
      const u = (r1 * h2.w2 - h1.w2 * r2) / det;
      const v = (h1.w1 * r2 - r1 * h2.w1) / det;
      if (u >= -1 && u <= 1 && v >= -1 && v <= 1) {
        return { u, v, collapsedH1: false, collapsedH2: false };
      }
    }
  }

  let bestU = 0;
  let bestV = 0;
  let bestD2 = Infinity;
  const N = 16;
  for (let iy = 0; iy <= N; iy++) {
    const v = -1 + (2 * iy) / N;
    for (let ix = 0; ix <= N; ix++) {
      const u = -1 + (2 * ix) / N;
      const a1 = evalPhi(h1.w1 * u + h1.w2 * v + h1.b);
      const a2 = evalPhi(h2.w1 * u + h2.w2 * v + h2.b);
      const d2 = (a1 - targetA1) * (a1 - targetA1) + (a2 - targetA2) * (a2 - targetA2);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestU = u;
        bestV = v;
      }
    }
  }

  let step = 1 / N;
  for (let iter = 0; iter < 6; iter++) {
    let improved = false;
    const dirs = [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
      [step, step],
      [-step, step],
      [step, -step],
      [-step, -step],
    ];
    for (let d = 0; d < dirs.length; d++) {
      const cu = clamp(bestU + dirs[d][0], -1, 1);
      const cv = clamp(bestV + dirs[d][1], -1, 1);
      const a1 = evalPhi(h1.w1 * cu + h1.w2 * cv + h1.b);
      const a2 = evalPhi(h2.w1 * cu + h2.w2 * cv + h2.b);
      const d2 = (a1 - targetA1) * (a1 - targetA1) + (a2 - targetA2) * (a2 - targetA2);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestU = cu;
        bestV = cv;
        improved = true;
      }
    }
    step *= improved ? 0.65 : 0.5;
  }

  const x1 = h1.w1 * bestU + h1.w2 * bestV + h1.b;
  const x2 = h2.w1 * bestU + h2.w2 * bestV + h2.b;
  const isRelu = actTo === 'relu' && actT > 0.92;
  return {
    u: bestU,
    v: bestV,
    collapsedH1: isRelu && x1 <= 0.015 && Math.abs(targetA1) < 0.05,
    collapsedH2: isRelu && x2 <= 0.015 && Math.abs(targetA2) < 0.05,
  };
}

// ── Precomputed Field Specs (Dots 19×19 + Sheet 16×16) ───────────────────────

interface UniformDotSpec {
  u: number;
  v: number;
  color: string;
  radialDelay: number;
}

const UNIFORM_DOTS: readonly UniformDotSpec[] = (() => {
  const raw: Array<{ u: number; v: number; color: string; dist: number }> = [];
  let maxDist = 0;
  for (let iy = 0; iy < DOT_GRID_N; iy++) {
    const v = -DOT_BOUND + (2 * DOT_BOUND * iy) / (DOT_GRID_N - 1);
    for (let ix = 0; ix < DOT_GRID_N; ix++) {
      const u = -DOT_BOUND + (2 * DOT_BOUND * ix) / (DOT_GRID_N - 1);
      const dist = Math.hypot(u - SAMPLE_U, v - SAMPLE_V);
      if (dist > maxDist) maxDist = dist;
      raw.push({ u, v, color: spatialColorHex(u, v), dist });
    }
  }
  return raw.map((d) => ({
    u: d.u,
    v: d.v,
    color: d.color,
    radialDelay: maxDist > 1e-6 ? (d.dist / maxDist) * 0.64 : 0,
  }));
})();

interface SheetTileSpec {
  quad: [Vec2, Vec2, Vec2, Vec2];
  color: string;
  strokeColor: string;
}

const SHEET_N = 16;
const SHEET_BOUND = 0.96;
const SHEET_TILES: readonly SheetTileSpec[] = (() => {
  const tiles: SheetTileSpec[] = [];
  const step = (2 * SHEET_BOUND) / SHEET_N;
  for (let iy = 0; iy < SHEET_N; iy++) {
    const v0 = -SHEET_BOUND + iy * step;
    const v1 = v0 + step;
    const vc = (v0 + v1) * 0.5;
    for (let ix = 0; ix < SHEET_N; ix++) {
      const u0 = -SHEET_BOUND + ix * step;
      const u1 = u0 + step;
      const uc = (u0 + u1) * 0.5;
      const checker = (ix + iy) % 2 === 0 ? 0.032 : -0.032;
      tiles.push({
        quad: [
          { u: u0, v: v0 },
          { u: u1, v: v0 },
          { u: u1, v: v1 },
          { u: u0, v: v1 },
        ],
        color: spatialColorHex(uc, vc, checker),
        strokeColor: spatialColorHex(uc, vc, -0.04),
      });
    }
  }
  return tiles;
})();

export interface PureDualPlanesController {
  root: SVGGElement;
  reset(opts: { showActivationToggle: boolean; bareForWalk: boolean }): void;
  buildWalkPointTimeline(tl: gsap.core.Timeline): void;
  buildGridBloomTimeline(tl: gsap.core.Timeline): void;
  buildFullBloomRevealTimeline(tl: gsap.core.Timeline): void;
  setInteractive(enabled: boolean, immediate?: boolean): void;
  setGlobalPaused(paused: boolean): void;
  setOnContinue(cb: () => void): void;
  destroy(): void;
}

export function createPureDualPlanes(opts: {
  svg: SVGSVGElement;
  parent: SVGGElement;
  defs: SVGDefsElement;
  uid: string;
  onUserResume?: () => void;
}): PureDualPlanesController {
  const { svg, parent, defs, uid, onUserResume } = opts;

  const shadowId = `ch3-pure-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const inClipId = `ch3-pure-in-clip-${uid}`;
  const inCp = svgEl('clipPath', { id: inClipId }, defs);
  svgEl(
    'rect',
    {
      x: DUAL_INPUT_RECT.ox,
      y: DUAL_INPUT_RECT.yTop,
      width: DUAL_INPUT_RECT.w,
      height: DUAL_INPUT_RECT.h,
    },
    inCp
  );

  const hidClipId = `ch3-pure-hid-clip-${uid}`;
  const hidCp = svgEl('clipPath', { id: hidClipId }, defs);
  svgEl(
    'rect',
    {
      x: DUAL_HIDDEN_RECT.ox,
      y: DUAL_HIDDEN_RECT.yTop,
      width: DUAL_HIDDEN_RECT.w,
      height: DUAL_HIDDEN_RECT.h,
    },
    hidCp
  );

  const root = svgEl('g', { class: 'ch3-pure-planes-root', opacity: 0 }, parent);
  gsap.set(root, { display: 'none' });

  // ── Top Bar Controls (Flush with DUAL_HIDDEN_RECT.xEnd = 1748, y = 52) ─────
  const controlsG = svgEl('g', { class: 'ch3-pure-controls', opacity: 0, 'pointer-events': 'none' }, root);
  const pillH = 36;
  const ctrlY = 52;

  // Segmented Radio Group: Linear | ReLU | tanh (shown only in Beat 3.2 Stage C)
  const actPillW = 276;
  const actSegW = (actPillW - 6) / 3;
  const actSegG = svgEl(
    'g',
    {
      class: 'ch3-pure-act-toggle',
      transform: `translate(1180, ${ctrlY})`,
      role: 'radiogroup',
      'aria-label': 'Activation function',
    },
    controlsG
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: actPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    actSegG
  );
  const actActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: actSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    actSegG
  );

  const actLabels = new Map<ActivationId, SVGTextElement>();
  const actItems = new Map<ActivationId, SVGGElement>();
  ACTIVATIONS.forEach((act, idx) => {
    const sx = 3 + idx * actSegW;
    const itemG = svgEl(
      'g',
      {
        class: 'ch3-seg-radio',
        cursor: 'pointer',
        role: 'radio',
        tabindex: '0',
        'aria-checked': idx === 0 ? 'true' : 'false',
        'aria-label': act.label,
        'data-pure-act': act.id,
      },
      actSegG
    );
    svgEl(
      'rect',
      { x: sx, y: 0, width: actSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      act.label,
      {
        x: sx + actSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      itemG
    );
    actLabels.set(act.id, txt);
    actItems.set(act.id, itemG);

    const activate = () => {
      if (!interactiveOpen || !activationToggleVisible) return;
      onUserResume?.();
      switchActivation(act.id);
    };
    itemG.addEventListener('click', () => {
      (itemG as unknown as HTMLElement).blur?.();
      activate();
    });
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        activate();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        if (!interactiveOpen || !activationToggleVisible) return;
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        const nextAct = ACTIVATIONS[(idx + delta + ACTIVATIONS.length) % ACTIVATIONS.length];
        onUserResume?.();
        switchActivation(nextAct.id);
        (actItems.get(nextAct.id) as unknown as HTMLElement)?.focus?.();
      }
    });
  });

  // Segmented Radio Group: Dots | Sheet
  const viewPillW = 152;
  const viewSegW = (viewPillW - 6) / 2;
  const viewSegG = svgEl(
    'g',
    {
      class: 'ch3-pure-view-toggle',
      transform: `translate(1470, ${ctrlY})`,
      role: 'radiogroup',
      'aria-label': 'Display style',
    },
    controlsG
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: viewPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    viewSegG
  );
  const viewActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: viewSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    viewSegG
  );

  const viewModes: readonly PureViewMode[] = ['dots', 'sheet'];
  const modeLabels = new Map<PureViewMode, SVGTextElement>();
  const modeItems = new Map<PureViewMode, SVGGElement>();
  viewModes.forEach((mode, idx) => {
    const sx = 3 + idx * viewSegW;
    const label = mode === 'dots' ? 'Dots' : 'Sheet';
    const itemG = svgEl(
      'g',
      {
        class: 'ch3-seg-radio',
        cursor: 'pointer',
        role: 'radio',
        tabindex: '0',
        'aria-checked': idx === 0 ? 'true' : 'false',
        'aria-label': label,
        'data-pure-view': mode,
      },
      viewSegG
    );
    svgEl(
      'rect',
      { x: sx, y: 0, width: viewSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      label,
      {
        x: sx + viewSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      itemG
    );
    modeLabels.set(mode, txt);
    modeItems.set(mode, itemG);

    const activate = () => {
      if (!interactiveOpen) return;
      onUserResume?.();
      setViewMode(mode, false);
    };
    itemG.addEventListener('click', () => {
      (itemG as unknown as HTMLElement).blur?.();
      activate();
    });
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        activate();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        if (!interactiveOpen) return;
        const nextMode = viewModes[(idx + 1) % viewModes.length];
        onUserResume?.();
        setViewMode(nextMode, false);
        (modeItems.get(nextMode) as unknown as HTMLElement)?.focus?.();
      }
    });
  });

  // Reset Cuts Pill (x = 1636..1748)
  createSvgPillButton(controlsG, {
    x: 1636,
    y: ctrlY,
    width: 112,
    height: pillH,
    label: 'Reset Cuts',
    tone: 'outline',
    fontSize: 13.5,
    onClick: () => {
      if (!interactiveOpen) return;
      onUserResume?.();
      resetCuts();
    },
  });

  // ── Dual Planes Scaffold (Zero Middle Arrow, Consistent Temperature × Rainfall) ──
  const planesG = svgEl('g', { class: 'ch3-pure-planes' }, root);

  svgText(
    'INPUT SPACE',
    {
      x: DUAL_INPUT_RECT.ox,
      y: DUAL_INPUT_RECT.yTop - 38,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    planesG
  );
  svgText(
    'Temperature × Rainfall',
    {
      x: DUAL_INPUT_RECT.ox,
      y: DUAL_INPUT_RECT.yTop - 16,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    planesG
  );

  svgText(
    'HIDDEN SPACE',
    {
      x: DUAL_HIDDEN_RECT.ox,
      y: DUAL_HIDDEN_RECT.yTop - 38,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    planesG
  );
  svgText(
    'h₁ × h₂',
    {
      x: DUAL_HIDDEN_RECT.ox,
      y: DUAL_HIDDEN_RECT.yTop - 16,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    planesG
  );

  // Input Space interior + canonical Temperature × Rainfall axes
  const inInteriorG = svgEl('g', { 'clip-path': `url(#${inClipId})` }, planesG);
  drawWeatherInputAxes(planesG, DUAL_INPUT_RECT);

  // Hidden Space interior + axes
  const hidInteriorG = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, planesG);
  const zeroAxesG = svgEl('g', { 'pointer-events': 'none' }, hidInteriorG);
  const zeroXLine = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 },
    zeroAxesG
  );
  const zeroYLine = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 },
    zeroAxesG
  );

  const hidAxesG = svgEl('g', { 'pointer-events': 'none' }, planesG);
  svgEl(
    'rect',
    {
      x: DUAL_HIDDEN_RECT.ox,
      y: DUAL_HIDDEN_RECT.yTop,
      width: DUAL_HIDDEN_RECT.w,
      height: DUAL_HIDDEN_RECT.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    hidAxesG
  );
  svgEl(
    'line',
    {
      x1: DUAL_HIDDEN_RECT.ox,
      y1: DUAL_HIDDEN_RECT.oy,
      x2: DUAL_HIDDEN_RECT.xEnd,
      y2: DUAL_HIDDEN_RECT.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    hidAxesG
  );
  svgEl(
    'line',
    {
      x1: DUAL_HIDDEN_RECT.ox,
      y1: DUAL_HIDDEN_RECT.yTop,
      x2: DUAL_HIDDEN_RECT.ox,
      y2: DUAL_HIDDEN_RECT.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    hidAxesG
  );
  const hidTicksLayer = svgEl('g', {}, hidAxesG);
  const h1LabelG = svgEl(
    'g',
    { transform: `translate(${DUAL_HIDDEN_RECT.cx.toFixed(1)}, ${(DUAL_HIDDEN_RECT.oy + 49).toFixed(1)})` },
    hidAxesG
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1LabelG);
  svgText(
    'h₁',
    { x: -4, y: 1, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 },
    h1LabelG
  );
  const h2LabelG = svgEl(
    'g',
    { transform: `translate(${(DUAL_HIDDEN_RECT.ox - 62).toFixed(1)}, ${DUAL_HIDDEN_RECT.cy.toFixed(1)})` },
    hidAxesG
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2LabelG);
  svgText(
    'h₂',
    { x: -4, y: 1, fill: VIOLET, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 },
    h2LabelG
  );

  let lastBoundsKey = '';
  const updateHiddenAxes = (bounds: HiddenViewBounds) => {
    const minX = bounds.cx - bounds.half;
    const maxX = bounds.cx + bounds.half;
    const minY = bounds.cy - bounds.half;
    const maxY = bounds.cy + bounds.half;
    const key = `${minX.toFixed(2)},${maxX.toFixed(2)},${minY.toFixed(2)},${maxY.toFixed(2)}`;
    if (key === lastBoundsKey) return;
    lastBoundsKey = key;

    hidTicksLayer.replaceChildren();
    for (const tv of computeNiceTicks(minX, maxX, 5)) {
      const px = hiddenToPx(DUAL_HIDDEN_RECT, bounds, tv, bounds.cy).x;
      if (px < DUAL_HIDDEN_RECT.ox + 8 || px > DUAL_HIDDEN_RECT.xEnd - 8) continue;
      svgEl(
        'line',
        {
          x1: px.toFixed(1),
          y1: DUAL_HIDDEN_RECT.oy,
          x2: px.toFixed(1),
          y2: DUAL_HIDDEN_RECT.oy + 6,
          stroke: tv === 0 ? colors.cobalt : colors.axisLine,
          'stroke-width': tv === 0 ? 1.8 : 1.3,
        },
        hidTicksLayer
      );
      svgText(
        formatTickNum(tv),
        {
          x: px.toFixed(1),
          y: DUAL_HIDDEN_RECT.oy + 22,
          'text-anchor': 'middle',
          fill: tv === 0 ? colors.cobalt : colors.textMuted,
          'font-family': fonts.mono,
          'font-size': 12,
          'font-weight': tv === 0 ? 600 : 500,
        },
        hidTicksLayer
      );
    }
    for (const tv of computeNiceTicks(minY, maxY, 5)) {
      const py = hiddenToPx(DUAL_HIDDEN_RECT, bounds, bounds.cx, tv).y;
      if (py < DUAL_HIDDEN_RECT.yTop + 8 || py > DUAL_HIDDEN_RECT.oy - 8) continue;
      svgEl(
        'line',
        {
          x1: DUAL_HIDDEN_RECT.ox - 6,
          y1: py.toFixed(1),
          x2: DUAL_HIDDEN_RECT.ox,
          y2: py.toFixed(1),
          stroke: tv === 0 ? VIOLET : colors.axisLine,
          'stroke-width': tv === 0 ? 1.8 : 1.3,
        },
        hidTicksLayer
      );
      svgText(
        formatTickNum(tv),
        {
          x: DUAL_HIDDEN_RECT.ox - 12,
          y: (py + 4).toFixed(1),
          'text-anchor': 'end',
          fill: tv === 0 ? VIOLET : colors.textMuted,
          'font-family': fonts.mono,
          'font-size': 12,
          'font-weight': tv === 0 ? 600 : 500,
        },
        hidTicksLayer
      );
    }
  };

  // ── Dots (19×19 = 361) & Sheet (16×16 = 256) Fields ────────────────────────
  const dotsInGroup = svgEl('g', { 'pointer-events': 'none' }, inInteriorG);
  const dotsHidGroup = svgEl('g', { 'pointer-events': 'none' }, hidInteriorG);

  const dotsInMesh = svgEl('g', { 'pointer-events': 'none' }, dotsInGroup);
  for (let i = 1; i < 10; i++) {
    const val = -1 + (2 * i) / 10;
    const x = uvToPx(DUAL_INPUT_RECT, val, 0).x;
    const y = uvToPx(DUAL_INPUT_RECT, 0, val).y;
    svgEl(
      'line',
      {
        x1: x.toFixed(1),
        y1: DUAL_INPUT_RECT.yTop,
        x2: x.toFixed(1),
        y2: DUAL_INPUT_RECT.oy,
        stroke: colors.gridLine,
        'stroke-width': 1,
      },
      dotsInMesh
    );
    svgEl(
      'line',
      {
        x1: DUAL_INPUT_RECT.ox,
        y1: y.toFixed(1),
        x2: DUAL_INPUT_RECT.xEnd,
        y2: y.toFixed(1),
        stroke: colors.gridLine,
        'stroke-width': 1,
      },
      dotsInMesh
    );
  }

  const dotsHidMesh = svgEl('g', { 'pointer-events': 'none' }, dotsHidGroup);
  const meshEls: SVGPathElement[] = Array.from({ length: GRID_STEPS * 2 }, () =>
    svgEl(
      'path',
      { fill: 'none', stroke: '#EAEAF2', 'stroke-width': 1.05, 'stroke-linejoin': 'round' },
      dotsHidMesh
    )
  );

  const inDotsLayer = svgEl('g', {}, dotsInGroup);
  const inDotEls: SVGCircleElement[] = UNIFORM_DOTS.map((d) => {
    const p = uvToPx(DUAL_INPUT_RECT, d.u, d.v);
    return svgEl(
      'circle',
      {
        cx: p.x.toFixed(1),
        cy: p.y.toFixed(1),
        r: 0,
        fill: d.color,
        'fill-opacity': 0.92,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      inDotsLayer
    );
  });

  const hidDotsLayer = svgEl('g', {}, dotsHidGroup);
  const hidDotEls: SVGCircleElement[] = UNIFORM_DOTS.map((d) =>
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 0,
        fill: d.color,
        'fill-opacity': 0.86,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      hidDotsLayer
    )
  );

  const dotsCreasesG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, dotsHidGroup);
  const makeCreasePair = (p: Element, color: string) => ({
    halo: svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 5.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.78,
      },
      p
    ),
    line: svgEl(
      'path',
      {
        fill: 'none',
        stroke: color,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.9,
      },
      p
    ),
  });
  const dCrease1 = makeCreasePair(dotsCreasesG, colors.cobalt);
  const dCrease2 = makeCreasePair(dotsCreasesG, VIOLET);

  // Sheet field
  const sheetInGroup = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, inInteriorG);
  const sheetHidGroup = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, hidInteriorG);
  for (const t of SHEET_TILES) {
    const tl = uvToPx(DUAL_INPUT_RECT, t.quad[3].u, t.quad[3].v);
    const br = uvToPx(DUAL_INPUT_RECT, t.quad[1].u, t.quad[1].v);
    svgEl(
      'rect',
      {
        x: tl.x.toFixed(1),
        y: tl.y.toFixed(1),
        width: (br.x - tl.x).toFixed(1),
        height: (br.y - tl.y).toFixed(1),
        fill: t.color,
        'fill-opacity': 0.58,
        stroke: '#FFFFFF',
        'stroke-width': 1,
        'stroke-opacity': 0.85,
      },
      sheetInGroup
    );
  }
  const sheetTileLayer = svgEl('g', {}, sheetHidGroup);
  const sheetTileEls: SVGPathElement[] = SHEET_TILES.map((t) =>
    svgEl(
      'path',
      {
        fill: t.color,
        'fill-opacity': 0.62,
        stroke: '#FFFFFF',
        'stroke-width': 0.9,
        'stroke-opacity': 0.72,
        'stroke-linejoin': 'round',
      },
      sheetTileLayer
    )
  );
  const collapsedLayer = svgEl('g', {}, sheetHidGroup);
  const collapsedStrokeEls: SVGPathElement[] = SHEET_TILES.map((t) =>
    svgEl(
      'path',
      {
        fill: 'none',
        stroke: t.strokeColor,
        'stroke-width': 4.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.55,
      },
      collapsedLayer
    )
  );
  const originJewel = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 7.5,
      fill: SPATIAL_CORNER_COLORS.sw,
      'fill-opacity': 0.88,
      stroke: '#FFFFFF',
      'stroke-width': 2,
      opacity: 0,
    },
    sheetHidGroup
  );
  const sCrease1 = makeCreasePair(sheetHidGroup, colors.cobalt);
  const sCrease2 = makeCreasePair(sheetHidGroup, VIOLET);

  // Walkthrough hosts inside clipped panes
  const inWalkHost = svgEl('g', { class: 'ch3-pure-wt-in', 'pointer-events': 'none' }, inInteriorG);
  const hidWalkHost = svgEl('g', { class: 'ch3-pure-wt-hid', 'pointer-events': 'none' }, hidInteriorG);

  // Hover hit rects
  const inHoverHit = svgEl(
    'rect',
    {
      x: DUAL_INPUT_RECT.ox,
      y: DUAL_INPUT_RECT.yTop,
      width: DUAL_INPUT_RECT.w,
      height: DUAL_INPUT_RECT.h,
      fill: 'transparent',
      'pointer-events': 'none',
    },
    planesG
  );
  const hidHoverHit = svgEl(
    'rect',
    {
      x: DUAL_HIDDEN_RECT.ox,
      y: DUAL_HIDDEN_RECT.yTop,
      width: DUAL_HIDDEN_RECT.w,
      height: DUAL_HIDDEN_RECT.h,
      fill: 'transparent',
      'pointer-events': 'none',
    },
    planesG
  );

  // Bidirectional Hover Readouts (ALWAYS h₁ / h₂ — never z₁ / z₂!)
  const makePillLabel = (p: Element, color: string) => {
    const g = svgEl('g', { 'pointer-events': 'none' }, p);
    const bg = svgEl(
      'rect',
      {
        x: -36,
        y: -10,
        width: 72,
        height: 20,
        rx: 6,
        fill: 'rgba(255,255,255,0.95)',
        stroke: color,
        'stroke-opacity': 0.38,
        'stroke-width': 1.1,
      },
      g
    );
    const txt = svgText(
      '',
      { x: 0, y: 4, 'text-anchor': 'middle', fill: color, 'font-family': fonts.mono, 'font-size': 11, 'font-weight': 600 },
      g
    );
    return {
      set(x: number, y: number, label: string, rect: PlotRect) {
        txt.textContent = label;
        const w = Math.max(46, label.length * 7.2 + 12);
        bg.setAttribute('x', (-w * 0.5).toFixed(1));
        bg.setAttribute('width', w.toFixed(1));
        setTransform(
          g,
          clamp(x, rect.ox + w * 0.5 + 4, rect.xEnd - w * 0.5 - 4),
          clamp(y, rect.yTop + 14, rect.oy - 14),
          1
        );
      },
    };
  };

  interface HoverState {
    u: number;
    v: number;
    source: 'input' | 'hidden';
    collapsedH1: boolean;
    collapsedH2: boolean;
  }

  const inHoverG = svgEl('g', { 'pointer-events': 'none' }, inInteriorG);
  gsap.set(inHoverG, { display: 'none' });
  const preimagePoly = svgEl(
    'path',
    {
      fill: 'rgba(17,17,20,0.085)',
      stroke: colors.textPrimary,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 4',
      'stroke-opacity': 0.55,
    },
    inHoverG
  );
  const preimageSeg = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 3,
      'stroke-dasharray': '6 5',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.72,
    },
    inHoverG
  );
  const dashH1 = svgEl('line', { stroke: colors.cobalt, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }, inHoverG);
  const footH1 = svgEl('circle', { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 }, inHoverG);
  const dashH2 = svgEl('line', { stroke: VIOLET, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }, inHoverG);
  const footH2 = svgEl('circle', { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 }, inHoverG);
  const pillH1 = makePillLabel(inHoverG, colors.cobalt);
  const pillH2 = makePillLabel(inHoverG, VIOLET);
  const inMarkerG = svgEl('g', {}, inHoverG);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, inMarkerG);
  const inMarkerCore = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, inMarkerG);
  svgEl('circle', { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 }, inMarkerG);

  const hidHoverG = svgEl('g', { 'pointer-events': 'none' }, hidInteriorG);
  gsap.set(hidHoverG, { display: 'none' });
  const dropX = svgEl('line', { stroke: colors.cobalt, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' }, hidHoverG);
  const dropY = svgEl('line', { stroke: VIOLET, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' }, hidHoverG);
  const tickX = svgEl('circle', { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 }, hidHoverG);
  const tickY = svgEl('circle', { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 }, hidHoverG);
  const pillX = makePillLabel(hidHoverG, colors.cobalt);
  const pillY = makePillLabel(hidHoverG, VIOLET);
  const hidMarkerG = svgEl('g', {}, hidHoverG);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, hidMarkerG);
  const hidMarkerCore = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, hidMarkerG);
  svgEl('circle', { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 }, hidMarkerG);

  // ── Draggable h₁ & h₂ Cuts ─────────────────────────────────────────────────
  const cutsLayer = svgEl('g', { class: 'ch3-pure-cuts' }, root);

  const makeCutView = (
    label: 'h₁' | 'h₂',
    color: string,
    softFill: string,
    getCut: () => CutHandles,
    onChange: (next: CutHandles) => void
  ) => {
    const group = svgEl('g', { class: `ch3-pure-cut-${label}` }, cutsLayer);
    const haloLine = svgEl(
      'line',
      { stroke: '#FFFFFF', 'stroke-width': 5.6, 'stroke-linecap': 'round', 'stroke-opacity': 0.82, 'pointer-events': 'none' },
      group
    );
    const ticksPath = svgEl(
      'path',
      { fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-opacity': 0.48, 'pointer-events': 'none' },
      group
    );
    const lineEl = svgEl(
      'line',
      { stroke: color, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'pointer-events': 'none' },
      group
    );
    const hitLine = svgEl('line', { stroke: 'transparent', 'stroke-width': 20, cursor: 'default', 'pointer-events': 'none' }, group);

    const tagG = svgEl('g', { 'pointer-events': 'none' }, group);
    svgEl('rect', { x: -16, y: -12, width: 32, height: 24, rx: 12, fill: '#FFFFFF', stroke: color, 'stroke-width': 1.6 }, tagG);
    svgText(label, { x: 0, y: 4.5, 'text-anchor': 'middle', fill: color, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 700 }, tagG);

    const handlesGroup = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
    const makeH = () => {
      const hg = svgEl('g', { cursor: 'grab' }, handlesGroup);
      const halo = svgEl('circle', { cx: 0, cy: 0, r: 16, fill: softFill, opacity: 0 }, hg);
      svgEl('circle', { cx: 0, cy: 0, r: 8.2, fill: '#FFFFFF', stroke: color, 'stroke-width': 2.5 }, hg);
      svgEl('circle', { cx: 0, cy: 0, r: 2.5, fill: color }, hg);
      const hit = svgEl('circle', { cx: 0, cy: 0, r: 21, fill: 'transparent' }, hg);
      return { hg, halo, hit };
    };
    const hA = makeH();
    const hB = makeH();

    let enabled = false;
    let dragMode: null | { part: 'p1' | 'p2' | 'line'; startUV: Vec2; origCut: CutHandles; fallbackDir: Vec2 } = null;

    const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
      if (!enabled) return;
      e.preventDefault();
      e.stopPropagation();
      onUserResume?.();
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const orig = cloneCut(getCut());
      const du = orig.p2.u - orig.p1.u;
      const dv = orig.p2.v - orig.p1.v;
      const len = Math.hypot(du, dv) || 1;
      dragMode = {
        part,
        startUV: pxToUV(DUAL_INPUT_RECT, pt.x, pt.y),
        origCut: orig,
        fallbackDir: part === 'p1' ? { u: -du / len, v: -dv / len } : { u: du / len, v: dv / len },
      };
      try {
        targetEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      isDraggingCut = true;
      if (hoverState) {
        hoverState = null;
        renderHover();
      }
      if (part === 'p1') gsap.to(hA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
      if (part === 'p2') gsap.to(hB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    };

    const moveDrag = (e: PointerEvent) => {
      if (!dragMode || !enabled) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const curUV = pxToUV(DUAL_INPUT_RECT, pt.x, pt.y);
      if (dragMode.part === 'line') {
        onChange(translateCutUV(dragMode.origCut, curUV.u - dragMode.startUV.u, curUV.v - dragMode.startUV.v));
      } else if (dragMode.part === 'p1') {
        onChange({
          p1: constrainHandleUV(curUV, dragMode.origCut.p2, dragMode.fallbackDir),
          p2: { ...dragMode.origCut.p2 },
          sideSign: dragMode.origCut.sideSign,
        });
      } else {
        onChange({
          p1: { ...dragMode.origCut.p1 },
          p2: constrainHandleUV(curUV, dragMode.origCut.p1, dragMode.fallbackDir),
          sideSign: dragMode.origCut.sideSign,
        });
      }
    };

    const endDrag = (targetEl: Element, e: PointerEvent) => {
      if (!dragMode) return;
      const part = dragMode.part;
      dragMode = null;
      try {
        targetEl.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      isDraggingCut = false;
      if (part === 'p1') gsap.to(hA.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
      if (part === 'p2') gsap.to(hB.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    };

    const wire = (el: Element, part: 'p1' | 'p2' | 'line') => {
      el.addEventListener('pointerdown', (e) => startDrag(part, el, e as PointerEvent));
      el.addEventListener('pointermove', (e) => moveDrag(e as PointerEvent));
      el.addEventListener('pointerup', (e) => endDrag(el, e as PointerEvent));
      el.addEventListener('pointercancel', (e) => endDrag(el, e as PointerEvent));
    };
    wire(hitLine, 'line');
    wire(hA.hit, 'p1');
    wire(hB.hit, 'p2');

    return {
      group,
      update(cut: CutHandles, weights: HiddenNeuronWeights) {
        const seg = clipCutToUnitBox(weights);
        if (seg) {
          const a = uvToPx(DUAL_INPUT_RECT, seg[0].u, seg[0].v);
          const b = uvToPx(DUAL_INPUT_RECT, seg[1].u, seg[1].v);
          for (const l of [haloLine, lineEl, hitLine]) {
            l.setAttribute('x1', a.x.toFixed(1));
            l.setAttribute('y1', a.y.toFixed(1));
            l.setAttribute('x2', b.x.toFixed(1));
            l.setAttribute('y2', b.y.toFixed(1));
          }
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const rawNx = weights.nu / DUAL_INPUT_RECT.w;
          const rawNy = -weights.nv / DUAL_INPUT_RECT.h;
          const nLen = Math.hypot(rawNx, rawNy) || 1;
          ticksPath.setAttribute(
            'd',
            buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len, 24, 8.5)
          );
          const topEnd = a.y < b.y ? a : b;
          const botEnd = a.y < b.y ? b : a;
          const dLen = Math.hypot(botEnd.x - topEnd.x, botEnd.y - topEnd.y) || 1;
          setTransform(
            tagG,
            clamp(topEnd.x + ((botEnd.x - topEnd.x) / dLen) * 28, DUAL_INPUT_RECT.ox + 22, DUAL_INPUT_RECT.xEnd - 22),
            clamp(topEnd.y + ((botEnd.y - topEnd.y) / dLen) * 28, DUAL_INPUT_RECT.yTop + 18, DUAL_INPUT_RECT.oy - 18),
            1
          );
        }
        const p1 = uvToPx(DUAL_INPUT_RECT, cut.p1.u, cut.p1.v);
        const p2 = uvToPx(DUAL_INPUT_RECT, cut.p2.u, cut.p2.v);
        setTransform(hA.hg, p1.x, p1.y, 1);
        setTransform(hB.hg, p2.x, p2.y, 1);
      },
      setInteractive(next: boolean, immediate = false) {
        enabled = next;
        if (!enabled) dragMode = null;
        hitLine.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
        hitLine.setAttribute('cursor', enabled ? 'grab' : 'default');
        handlesGroup.setAttribute('pointer-events', enabled ? 'auto' : 'none');
        gsap.killTweensOf(handlesGroup);
        if (immediate) gsap.set(handlesGroup, { opacity: enabled ? 1 : 0 });
        else gsap.to(handlesGroup, { opacity: enabled ? 1 : 0, duration: enabled ? 0.34 : 0.22, ease: 'power2.out' });
      },
    };
  };

  // Bottom Continue -> Pill (aligned flush with DUAL_HIDDEN_RECT.xEnd = 1748)
  const bottomActionsG = svgEl('g', { class: 'ch3-pure-bottom', opacity: 0, 'pointer-events': 'none' }, root);
  let onContinueCb: () => void = () => {};

  createSvgPillButton(bottomActionsG, {
    x: 1608,
    y: 964,
    width: 140,
    height: 42,
    label: 'Continue →',
    tone: 'primary',
    fontSize: 14.5,
    onClick: () => {
      if (!interactiveOpen) return;
      onUserResume?.();
      onContinueCb();
    },
  });

  // ── State ──────────────────────────────────────────────────────────────────
  const initPreset = createPureSpacePresetCuts();
  let cutH1: CutHandles = cloneCut(initPreset.h1);
  let cutH2: CutHandles = cloneCut(initPreset.h2);
  let activation: ActivationId = 'linear';
  let actFrom: ActivationId = 'linear';
  let actTo: ActivationId = 'linear';
  const animState = { actT: 1 };
  let activationToggleVisible = false;
  let interactiveOpen = false;
  let isDraggingCut = false;
  let hoverState: HoverState | null = null;
  let actTween: gsap.core.Tween | null = null;
  let resetTween: gsap.core.Tween | null = null;
  let latestEval: LocalPureEval = evaluateLocalPureSpace(cutH1, cutH2, 'linear', 'linear', 1);

  const cutH1View = makeCutView(
    'h₁',
    colors.cobalt,
    COBALT_SOFT_FILL,
    () => cutH1,
    (next) => {
      resetTween?.kill();
      cutH1 = next;
      renderAll();
    }
  );
  const cutH2View = makeCutView(
    'h₂',
    VIOLET,
    VIOLET_SOFT_FILL,
    () => cutH2,
    (next) => {
      resetTween?.kill();
      cutH2 = next;
      renderAll();
    }
  );

  // Wire bidirectional hover
  inHoverHit.addEventListener('pointermove', (e) => {
    if (!interactiveOpen || isDraggingCut) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const uv = pxToUV(DUAL_INPUT_RECT, pt.x, pt.y);
    if (uv.u < -1 || uv.u > 1 || uv.v < -1 || uv.v > 1) {
      hoverState = null;
    } else {
      hoverState = { u: uv.u, v: uv.v, source: 'input', collapsedH1: false, collapsedH2: false };
    }
    renderHover();
  });
  inHoverHit.addEventListener('pointerleave', () => {
    if (hoverState?.source === 'input') {
      hoverState = null;
      renderHover();
    }
  });
  hidHoverHit.addEventListener('pointermove', (e) => {
    if (!interactiveOpen || isDraggingCut) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const hp = pxToHidden(DUAL_HIDDEN_RECT, latestEval.bounds, pt.x, pt.y);
    const inv = invertPureHiddenPoint(hp.x, hp.y, latestEval.h1, latestEval.h2, actFrom, actTo, animState.actT);
    const mapped = latestEval.mapPoint(inv.u, inv.v);
    const mappedPx = hiddenToPx(DUAL_HIDDEN_RECT, latestEval.bounds, mapped.a1, mapped.a2);
    hoverState =
      Math.hypot(mappedPx.x - pt.x, mappedPx.y - pt.y) <= 28
        ? { u: inv.u, v: inv.v, source: 'hidden', collapsedH1: inv.collapsedH1, collapsedH2: inv.collapsedH2 }
        : null;
    renderHover();
  });
  hidHoverHit.addEventListener('pointerleave', () => {
    if (hoverState?.source === 'hidden') {
      hoverState = null;
      renderHover();
    }
  });

  const renderHover = () => {
    if (!hoverState) {
      gsap.set([inHoverG, hidHoverG], { display: 'none' });
      return;
    }
    gsap.set([inHoverG, hidHoverG], { display: '' });
    const m = latestEval.mapPoint(hoverState.u, hoverState.v);
    const ptPx = uvToPx(DUAL_INPUT_RECT, hoverState.u, hoverState.v);
    const col = spatialColorHex(hoverState.u, hoverState.v);
    setTransform(inMarkerG, ptPx.x, ptPx.y, 1);
    inMarkerCore.setAttribute('fill', col);

    // Consistent h₁ / h₂ notation across Linear, ReLU, and tanh (never switch to z₁ / z₂!)
    const f1 = perpendicularFootUV(hoverState.u, hoverState.v, latestEval.h1);
    const f1Px = uvToPx(DUAL_INPUT_RECT, f1.foot.u, f1.foot.v);
    dashH1.setAttribute('x1', ptPx.x.toFixed(1));
    dashH1.setAttribute('y1', ptPx.y.toFixed(1));
    dashH1.setAttribute('x2', f1Px.x.toFixed(1));
    dashH1.setAttribute('y2', f1Px.y.toFixed(1));
    footH1.setAttribute('cx', f1Px.x.toFixed(1));
    footH1.setAttribute('cy', f1Px.y.toFixed(1));
    pillH1.set((ptPx.x + f1Px.x) * 0.5, (ptPx.y + f1Px.y) * 0.5 - 14, `h₁ ${formatSigned(m.a1, 2)}`, DUAL_INPUT_RECT);

    const f2 = perpendicularFootUV(hoverState.u, hoverState.v, latestEval.h2);
    const f2Px = uvToPx(DUAL_INPUT_RECT, f2.foot.u, f2.foot.v);
    dashH2.setAttribute('x1', ptPx.x.toFixed(1));
    dashH2.setAttribute('y1', ptPx.y.toFixed(1));
    dashH2.setAttribute('x2', f2Px.x.toFixed(1));
    dashH2.setAttribute('y2', f2Px.y.toFixed(1));
    footH2.setAttribute('cx', f2Px.x.toFixed(1));
    footH2.setAttribute('cy', f2Px.y.toFixed(1));
    pillH2.set((ptPx.x + f2Px.x) * 0.5, (ptPx.y + f2Px.y) * 0.5 + 15, `h₂ ${formatSigned(m.a2, 2)}`, DUAL_INPUT_RECT);

    const showCollapsed =
      hoverState.source === 'hidden' &&
      actTo === 'relu' &&
      animState.actT > 0.92 &&
      (hoverState.collapsedH1 || hoverState.collapsedH2);

    if (showCollapsed && hoverState.collapsedH1 && hoverState.collapsedH2) {
      const poly = getCollapsedOriginPreimage(latestEval.h1, latestEval.h2);
      if (poly.length >= 3) {
        const d =
          poly
            .map((v, i) => {
              const p = uvToPx(DUAL_INPUT_RECT, v.u, v.v);
              return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
            })
            .join(' ') + ' Z';
        preimagePoly.setAttribute('d', d);
        gsap.set(preimagePoly, { display: '' });
      } else {
        gsap.set(preimagePoly, { display: 'none' });
      }
      gsap.set(preimageSeg, { display: 'none' });
    } else if (showCollapsed) {
      gsap.set(preimagePoly, { display: 'none' });
      const seg = hoverState.collapsedH1
        ? getCollapsedAxisPreimage(latestEval.h2, m.a2, latestEval.h1)
        : getCollapsedAxisPreimage(latestEval.h1, m.a1, latestEval.h2);
      if (seg) {
        const a = uvToPx(DUAL_INPUT_RECT, seg[0].u, seg[0].v);
        const b = uvToPx(DUAL_INPUT_RECT, seg[1].u, seg[1].v);
        preimageSeg.setAttribute('x1', a.x.toFixed(1));
        preimageSeg.setAttribute('y1', a.y.toFixed(1));
        preimageSeg.setAttribute('x2', b.x.toFixed(1));
        preimageSeg.setAttribute('y2', b.y.toFixed(1));
        preimageSeg.setAttribute('stroke', hoverState.collapsedH1 ? colors.cobalt : VIOLET);
        gsap.set(preimageSeg, { display: '' });
      } else {
        gsap.set(preimageSeg, { display: 'none' });
      }
    } else {
      gsap.set([preimagePoly, preimageSeg], { display: 'none' });
    }

    const hp = hiddenToPx(DUAL_HIDDEN_RECT, latestEval.bounds, m.a1, m.a2);
    setTransform(hidMarkerG, hp.x, hp.y, 1);
    hidMarkerCore.setAttribute('fill', col);
    dropX.setAttribute('x1', hp.x.toFixed(1));
    dropX.setAttribute('y1', hp.y.toFixed(1));
    dropX.setAttribute('x2', hp.x.toFixed(1));
    dropX.setAttribute('y2', DUAL_HIDDEN_RECT.oy.toFixed(1));
    tickX.setAttribute('cx', hp.x.toFixed(1));
    tickX.setAttribute('cy', DUAL_HIDDEN_RECT.oy.toFixed(1));
    pillX.set(hp.x, DUAL_HIDDEN_RECT.oy - 16, formatSigned(m.a1, 2), DUAL_HIDDEN_RECT);

    dropY.setAttribute('x1', hp.x.toFixed(1));
    dropY.setAttribute('y1', hp.y.toFixed(1));
    dropY.setAttribute('x2', DUAL_HIDDEN_RECT.ox.toFixed(1));
    dropY.setAttribute('y2', hp.y.toFixed(1));
    tickY.setAttribute('cx', DUAL_HIDDEN_RECT.ox.toFixed(1));
    tickY.setAttribute('cy', hp.y.toFixed(1));
    pillY.set(DUAL_HIDDEN_RECT.ox + 34, hp.y - 14, formatSigned(m.a2, 2), DUAL_HIDDEN_RECT);
  };

  const toHiddenPath = (pts: Point2D[], bounds: HiddenViewBounds): string => {
    if (pts.length < 2) return '';
    const parts: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = hiddenToPx(DUAL_HIDDEN_RECT, bounds, pts[i].x, pts[i].y);
      parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return parts.join(' ');
  };

  const setBloomProgress = (p: number) => {
    const span = 0.36;
    for (let i = 0; i < UNIFORM_DOTS.length; i++) {
      if (p <= 0) {
        inDotEls[i].setAttribute('r', '0');
        hidDotEls[i].setAttribute('r', '0');
        continue;
      }
      if (i === SAMPLE_IDX) {
        inDotEls[i].setAttribute('r', '4.6');
        hidDotEls[i].setAttribute('r', '4.6');
        continue;
      }
      const localT = clamp((p - UNIFORM_DOTS[i].radialDelay) / span, 0, 1);
      const r = localT <= 0 ? 0 : Math.max(0, 4.6 * easeOutBack(localT));
      const rStr = r.toFixed(2);
      inDotEls[i].setAttribute('r', rStr);
      hidDotEls[i].setAttribute('r', rStr);
    }
  };

  const setViewMode = (mode: PureViewMode, immediate = false) => {
    const targetX = mode === 'dots' ? 3 : 3 + viewSegW;
    if (immediate) {
      gsap.killTweensOf(viewActivePill);
      viewActivePill.setAttribute('x', targetX.toFixed(1));
      gsap.set([dotsInGroup, dotsHidGroup], { opacity: mode === 'dots' ? 1 : 0 });
      gsap.set([sheetInGroup, sheetHidGroup], { opacity: mode === 'dots' ? 0 : 1 });
    } else {
      gsap.to(viewActivePill, { attr: { x: targetX }, duration: 0.24, ease: 'power3.out', overwrite: 'auto' });
      gsap.to([dotsInGroup, dotsHidGroup], { opacity: mode === 'dots' ? 1 : 0, duration: 0.26, ease: 'power2.out', overwrite: 'auto' });
      gsap.to([sheetInGroup, sheetHidGroup], { opacity: mode === 'dots' ? 0 : 1, duration: 0.26, ease: 'power2.out', overwrite: 'auto' });
    }
    modeLabels.forEach((el, m) => el.setAttribute('fill', m === mode ? '#FFFFFF' : colors.textMuted));
    modeItems.forEach((el, m) => el.setAttribute('aria-checked', m === mode ? 'true' : 'false'));
  };

  const setActivationUi = (act: ActivationId, immediate = false) => {
    const idx = ACTIVATIONS.findIndex((a) => a.id === act);
    const targetX = 3 + idx * actSegW;
    if (immediate) {
      gsap.killTweensOf(actActivePill);
      actActivePill.setAttribute('x', targetX.toFixed(1));
    } else {
      gsap.to(actActivePill, { attr: { x: targetX }, duration: 0.24, ease: 'power3.out', overwrite: 'auto' });
    }
    actLabels.forEach((el, id) => el.setAttribute('fill', id === act ? '#FFFFFF' : colors.textMuted));
    actItems.forEach((el, id) => el.setAttribute('aria-checked', id === act ? 'true' : 'false'));
  };

  const renderAll = () => {
    latestEval = evaluateLocalPureSpace(cutH1, cutH2, actFrom, actTo, animState.actT);

    cutH1View.update(cutH1, latestEval.h1);
    cutH2View.update(cutH2, latestEval.h2);
    updateHiddenAxes(latestEval.bounds);

    const z0 = hiddenToPx(DUAL_HIDDEN_RECT, latestEval.bounds, 0, 0);
    zeroXLine.setAttribute('x1', z0.x.toFixed(1));
    zeroXLine.setAttribute('y1', DUAL_HIDDEN_RECT.yTop.toFixed(1));
    zeroXLine.setAttribute('x2', z0.x.toFixed(1));
    zeroXLine.setAttribute('y2', DUAL_HIDDEN_RECT.oy.toFixed(1));
    zeroYLine.setAttribute('x1', DUAL_HIDDEN_RECT.ox.toFixed(1));
    zeroYLine.setAttribute('y1', z0.y.toFixed(1));
    zeroYLine.setAttribute('x2', DUAL_HIDDEN_RECT.xEnd.toFixed(1));
    zeroYLine.setAttribute('y2', z0.y.toFixed(1));

    for (let i = 0; i < latestEval.mesh.length; i++) {
      meshEls[i].setAttribute('d', toHiddenPath(latestEval.mesh[i], latestEval.bounds));
    }

    const d1 = toHiddenPath(latestEval.creaseH1, latestEval.bounds);
    const d2 = toHiddenPath(latestEval.creaseH2, latestEval.bounds);
    dCrease1.halo.setAttribute('d', d1);
    dCrease1.line.setAttribute('d', d1);
    dCrease2.halo.setAttribute('d', d2);
    dCrease2.line.setAttribute('d', d2);
    sCrease1.halo.setAttribute('d', d1);
    sCrease1.line.setAttribute('d', d1);
    sCrease2.halo.setAttribute('d', d2);
    sCrease2.line.setAttribute('d', d2);

    const { h1, h2, bounds, evalPhi } = latestEval;
    const minX = bounds.cx - bounds.half;
    const maxY = bounds.cy + bounds.half;
    const invSpan = 1 / (2 * bounds.half);

    for (let i = 0; i < UNIFORM_DOTS.length; i++) {
      const d = UNIFORM_DOTS[i];
      const a1 = evalPhi(h1.w1 * d.u + h1.w2 * d.v + h1.b);
      const a2 = evalPhi(h2.w1 * d.u + h2.w2 * d.v + h2.b);
      hidDotEls[i].setAttribute('cx', (DUAL_HIDDEN_RECT.ox + (a1 - minX) * invSpan * DUAL_HIDDEN_RECT.w).toFixed(1));
      hidDotEls[i].setAttribute('cy', (DUAL_HIDDEN_RECT.yTop + (maxY - a2) * invSpan * DUAL_HIDDEN_RECT.h).toFixed(1));
    }

    const reluWeight = actTo === 'relu' ? animState.actT : actFrom === 'relu' ? 1 - animState.actT : 0;
    let hasDoubleCollapsed = false;
    let originSumU = 0;
    let originSumV = 0;
    let originCount = 0;

    for (let i = 0; i < SHEET_TILES.length; i++) {
      const tile = SHEET_TILES[i];
      const pieces = splitQuadByCreases(tile.quad, h1, h2);
      const openParts: string[] = [];
      const collapsedParts: string[] = [];

      for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
        const poly = pieces[pIdx];
        if (poly.length < 3) continue;
        let cu = 0;
        let cv = 0;
        for (let k = 0; k < poly.length; k++) {
          cu += poly[k].u;
          cv += poly[k].v;
        }
        cu /= poly.length;
        cv /= poly.length;
        const neg1 = h1.w1 * cu + h1.w2 * cv + h1.b < -1e-4;
        const neg2 = h2.w1 * cu + h2.w2 * cv + h2.b < -1e-4;

        if (reluWeight > 0.65 && neg1 && neg2) {
          hasDoubleCollapsed = true;
          originSumU += cu;
          originSumV += cv;
          originCount++;
          continue;
        }

        let dPiece = '';
        for (let k = 0; k < poly.length; k++) {
          const a1 = evalPhi(h1.w1 * poly[k].u + h1.w2 * poly[k].v + h1.b);
          const a2 = evalPhi(h2.w1 * poly[k].u + h2.w2 * poly[k].v + h2.b);
          const sx = DUAL_HIDDEN_RECT.ox + (a1 - minX) * invSpan * DUAL_HIDDEN_RECT.w;
          const sy = DUAL_HIDDEN_RECT.yTop + (maxY - a2) * invSpan * DUAL_HIDDEN_RECT.h;
          dPiece += `${k === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)} `;
        }
        dPiece += 'Z';
        if (reluWeight > 0.65 && (neg1 || neg2)) collapsedParts.push(dPiece);
        else openParts.push(dPiece);
      }

      sheetTileEls[i].setAttribute('d', openParts.join(' '));
      if (collapsedParts.length > 0) {
        collapsedStrokeEls[i].setAttribute('d', collapsedParts.join(' '));
        collapsedStrokeEls[i].setAttribute('stroke-opacity', (0.48 * reluWeight).toFixed(2));
      } else {
        collapsedStrokeEls[i].setAttribute('d', '');
      }
    }

    if (hasDoubleCollapsed && reluWeight > 0.5 && originCount > 0) {
      originJewel.setAttribute('cx', z0.x.toFixed(1));
      originJewel.setAttribute('cy', z0.y.toFixed(1));
      originJewel.setAttribute('fill', spatialColorHex(originSumU / originCount, originSumV / originCount));
      originJewel.setAttribute('opacity', clamp((reluWeight - 0.5) * 2, 0, 1).toFixed(2));
    } else {
      originJewel.setAttribute('opacity', '0');
    }

    renderHover();
  };

  const switchActivation = (next: ActivationId) => {
    if (next === activation && animState.actT >= 1) return;
    actTween?.kill();
    actFrom = animState.actT < 0.5 ? actFrom : actTo;
    actTo = next;
    activation = next;
    animState.actT = 0;

    setActivationUi(next, false);

    actTween = gsap.to(animState, {
      actT: 1,
      duration: 0.52,
      ease: 'power3.inOut',
      onUpdate: renderAll,
      onComplete: () => {
        actFrom = next;
        animState.actT = 1;
        renderAll();
      },
    });
  };

  const resetCuts = () => {
    resetTween?.kill();
    const target = createPureSpacePresetCuts();
    const startH1 = cloneCut(cutH1);
    const startH2 = cloneCut(cutH2);
    const proxy = { t: 0 };
    resetTween = gsap.to(proxy, {
      t: 1,
      duration: 0.34,
      ease: 'power3.out',
      onUpdate: () => {
        const p = proxy.t;
        cutH1 = {
          p1: { u: lerp(startH1.p1.u, target.h1.p1.u, p), v: lerp(startH1.p1.v, target.h1.p1.v, p) },
          p2: { u: lerp(startH1.p2.u, target.h1.p2.u, p), v: lerp(startH1.p2.v, target.h1.p2.v, p) },
          sideSign: target.h1.sideSign,
        };
        cutH2 = {
          p1: { u: lerp(startH2.p1.u, target.h2.p1.u, p), v: lerp(startH2.p1.v, target.h2.p1.v, p) },
          p2: { u: lerp(startH2.p2.u, target.h2.p2.u, p), v: lerp(startH2.p2.v, target.h2.p2.v, p) },
          sideSign: target.h2.sideSign,
        };
        renderAll();
      },
    });
  };

  // ── Clean Pure Geometric Walk (One Highlighted Farm -> h₁ across, h₂ up) ──
  let walkCleanNodes: SVGGElement[] = [];
  const clearWalkNodes = () => {
    inWalkHost.replaceChildren();
    hidWalkHost.replaceChildren();
    walkCleanNodes = [];
  };

  const buildWalkPointTimeline = (tl: gsap.core.Timeline) => {
    clearWalkNodes();
    renderAll();

    const mapped = latestEval.mapPoint(SAMPLE_U, SAMPLE_V);
    const inPt = uvToPx(DUAL_INPUT_RECT, SAMPLE_U, SAMPLE_V);
    const hidPt = hiddenToPx(DUAL_HIDDEN_RECT, latestEval.bounds, mapped.a1, mapped.a2);
    const foot1 = perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h1).foot;
    const foot2 = perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h2).foot;
    const foot1Px = uvToPx(DUAL_INPUT_RECT, foot1.u, foot1.v);
    const foot2Px = uvToPx(DUAL_INPUT_RECT, foot2.u, foot2.v);
    const zeroPx = hiddenToPx(DUAL_HIDDEN_RECT, latestEval.bounds, 0, 0);

    const annoIn = svgEl('g', {}, inWalkHost);
    const annoHid = svgEl('g', {}, hidWalkHost);
    walkCleanNodes = [annoIn, annoHid];

    const makeSampleDot = (p: Element, pos: Point2D) => {
      const g = svgEl('g', { opacity: 0 }, p);
      setTransform(g, pos.x, pos.y, 0.2);
      const ripple = svgEl('circle', { cx: 0, cy: 0, r: 8, fill: 'none', stroke: SAMPLE_COLOR, 'stroke-width': 2.2, opacity: 0 }, g);
      svgEl('circle', { cx: 0, cy: 0, r: 12.5, fill: SAMPLE_COLOR, 'fill-opacity': 0.16 }, g);
      svgEl('circle', { cx: 0, cy: 0, r: 7.4, fill: SAMPLE_COLOR, stroke: '#FFFFFF', 'stroke-width': 2.2 }, g);
      return { g, ripple };
    };

    const makeDrop = (foot: Point2D, color: string, label: string, off: Point2D) => {
      const line = svgEl(
        'line',
        { x1: foot.x.toFixed(1), y1: foot.y.toFixed(1), x2: foot.x.toFixed(1), y2: foot.y.toFixed(1), stroke: color, 'stroke-width': 2.4, 'stroke-linecap': 'round' },
        annoIn
      );
      const footRing = svgEl('circle', { cx: foot.x.toFixed(1), cy: foot.y.toFixed(1), r: 4, fill: '#FFFFFF', stroke: color, 'stroke-width': 2, opacity: 0 }, annoIn);
      const num = svgText(
        label,
        {
          x: ((foot.x + inPt.x) * 0.5 + off.x).toFixed(1),
          y: ((foot.y + inPt.y) * 0.5 + off.y).toFixed(1),
          'text-anchor': 'middle',
          fill: color,
          'font-family': fonts.mono,
          'font-size': 13.5,
          'font-weight': 700,
          opacity: 0,
        },
        annoIn
      );
      return { line, footRing, num };
    };

    const drop1 = makeDrop(foot1Px, colors.cobalt, formatSigned(mapped.a1, 2), { x: 0, y: -14 });
    const drop2 = makeDrop(foot2Px, VIOLET, formatSigned(mapped.a2, 2), { x: 28, y: 8 });

    const originDot = svgEl('circle', { cx: zeroPx.x.toFixed(1), cy: zeroPx.y.toFixed(1), r: 4.2, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 1.8, opacity: 0 }, annoHid);
    const walkX = svgEl('line', { x1: zeroPx.x.toFixed(1), y1: zeroPx.y.toFixed(1), x2: zeroPx.x.toFixed(1), y2: zeroPx.y.toFixed(1), stroke: colors.cobalt, 'stroke-width': 2.8, 'stroke-linecap': 'round' }, annoHid);
    const walkXLabel = svgText(`h₁ ${formatSigned(mapped.a1, 2)}`, { x: ((zeroPx.x + hidPt.x) * 0.5).toFixed(1), y: (zeroPx.y + 22).toFixed(1), 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 13, 'font-weight': 700, opacity: 0 }, annoHid);
    const walkY = svgEl('line', { x1: hidPt.x.toFixed(1), y1: zeroPx.y.toFixed(1), x2: hidPt.x.toFixed(1), y2: zeroPx.y.toFixed(1), stroke: VIOLET, 'stroke-width': 2.8, 'stroke-linecap': 'round' }, annoHid);
    const walkYLabel = svgText(`h₂ ${formatSigned(mapped.a2, 2)}`, { x: (hidPt.x + 14).toFixed(1), y: ((zeroPx.y + hidPt.y) * 0.5 + 4).toFixed(1), 'text-anchor': 'start', fill: VIOLET, 'font-family': fonts.mono, 'font-size': 13, 'font-weight': 700, opacity: 0 }, annoHid);
    const elbowDot = svgEl('circle', { cx: hidPt.x.toFixed(1), cy: zeroPx.y.toFixed(1), r: 3.6, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2, opacity: 0 }, annoHid);

    const tracerBead = svgEl('g', { opacity: 0 }, annoHid);
    setTransform(tracerBead, zeroPx.x, zeroPx.y, 1);
    const tracerHalo = svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: colors.cobalt, 'fill-opacity': 0.18 }, tracerBead);
    const tracerCore = svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.8 }, tracerBead);

    const inSample = makeSampleDot(inWalkHost, inPt);
    const hidSample = makeSampleDot(hidWalkHost, hidPt);

    // 1. Drop vivid sample farm on Temperature × Rainfall (zero cluttered coordinate text!)
    const inPop = { s: 0.2 };
    tl.to(inSample.g, { opacity: 1, duration: 0.16 }, 0.12)
      .to(inPop, { s: 1, duration: 0.44, ease: 'back.out(2)', onUpdate: () => setTransform(inSample.g, inPt.x, inPt.y, inPop.s) }, 0.12)
      .fromTo(inSample.ripple, { opacity: 0.72, attr: { r: 7.4 } }, { opacity: 0, attr: { r: 25 }, duration: 0.64, ease: 'power2.out' }, 0.2)
      .to(originDot, { opacity: 1, duration: 0.26 }, 0.44);

    // 2. Measure score from h₁ -> glide horizontally along h₁ in Hidden Space
    const d1P = { p: 0 };
    const wxP = { x: zeroPx.x };
    tl.to(drop1.footRing, { opacity: 1, duration: 0.16 }, 1.05)
      .to(
        d1P,
        {
          p: 1,
          duration: 0.48,
          ease: 'power2.out',
          onUpdate: () => {
            drop1.line.setAttribute('x2', lerp(foot1Px.x, inPt.x, d1P.p).toFixed(1));
            drop1.line.setAttribute('y2', lerp(foot1Px.y, inPt.y, d1P.p).toFixed(1));
          },
        },
        1.1
      )
      .to(drop1.num, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 1.38)
      .to(tracerBead, { opacity: 1, duration: 0.16 }, 1.62)
      .to(
        wxP,
        {
          x: hidPt.x,
          duration: 0.85,
          ease: 'power3.inOut',
          onUpdate: () => {
            walkX.setAttribute('x2', wxP.x.toFixed(1));
            setTransform(tracerBead, wxP.x, zeroPx.y, 1);
          },
        },
        1.68
      )
      .to(walkXLabel, { opacity: 1, duration: 0.26 }, 2.02)
      .to(elbowDot, { opacity: 1, duration: 0.16 }, 2.48);

    // 3. Measure score from h₂ -> glide vertically along h₂ -> land vivid transformed farm!
    const d2P = { p: 0 };
    const wyP = { y: zeroPx.y };
    const hidPop = { s: 0.2 };
    tl.to(drop2.footRing, { opacity: 1, duration: 0.16 }, 2.95)
      .to(
        d2P,
        {
          p: 1,
          duration: 0.48,
          ease: 'power2.out',
          onUpdate: () => {
            drop2.line.setAttribute('x2', lerp(foot2Px.x, inPt.x, d2P.p).toFixed(1));
            drop2.line.setAttribute('y2', lerp(foot2Px.y, inPt.y, d2P.p).toFixed(1));
          },
        },
        3.0
      )
      .to(drop2.num, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 3.28)
      .call(
        () => {
          tracerHalo.setAttribute('fill', VIOLET);
          tracerCore.setAttribute('fill', VIOLET);
        },
        undefined,
        3.52
      )
      .to(
        wyP,
        {
          y: hidPt.y,
          duration: 0.85,
          ease: 'power3.inOut',
          onUpdate: () => {
            walkY.setAttribute('y2', wyP.y.toFixed(1));
            setTransform(tracerBead, hidPt.x, wyP.y, 1);
          },
        },
        3.58
      )
      .to(walkYLabel, { opacity: 1, duration: 0.26 }, 3.92)
      .to(tracerBead, { opacity: 0, duration: 0.18 }, 4.38)
      .to(hidSample.g, { opacity: 1, duration: 0.14 }, 4.4)
      .to(hidPop, { s: 1, duration: 0.44, ease: 'back.out(2)', onUpdate: () => setTransform(hidSample.g, hidPt.x, hidPt.y, hidPop.s) }, 4.4)
      .fromTo(hidSample.ripple, { opacity: 0.78, attr: { r: 7.4 } }, { opacity: 0, attr: { r: 26 }, duration: 0.68, ease: 'power2.out' }, 4.46);
  };

  const buildGridBloomTimeline = (tl: gsap.core.Timeline) => {
    if (walkCleanNodes.length > 0) {
      tl.to(walkCleanNodes, { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0);
    }
    tl.to([inWalkHost, hidWalkHost], { opacity: 0, duration: 0.42, ease: 'power2.out' }, 0.16);

    const bloomProxy = { p: 0 };
    tl.to([dotsInMesh, dotsHidMesh], { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.14)
      .to(
        bloomProxy,
        {
          p: 1,
          duration: 1.32,
          ease: 'power1.inOut',
          onUpdate: () => setBloomProgress(bloomProxy.p),
        },
        0.12
      )
      .to(dotsCreasesG, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.86)
      .call(() => {
        clearWalkNodes();
        gsap.set([inWalkHost, hidWalkHost], { opacity: 1 });
      }, undefined, 1.48);
  };

  const buildFullBloomRevealTimeline = (tl: gsap.core.Timeline) => {
    const bloomProxy = { p: 0 };
    tl.set(root, { display: '' }, 0)
      .to(root, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.04)
      .to([dotsInMesh, dotsHidMesh], { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.14)
      .to(
        bloomProxy,
        {
          p: 1,
          duration: 0.96,
          ease: 'power1.inOut',
          onUpdate: () => setBloomProgress(bloomProxy.p),
        },
        0.12
      )
      .to(dotsCreasesG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.62);
  };

  return {
    root,
    reset({ showActivationToggle }) {
      actTween?.kill();
      resetTween?.kill();
      clearWalkNodes();
      gsap.set([inWalkHost, hidWalkHost], { opacity: 1 });

      const fresh = createPureSpacePresetCuts();
      cutH1 = cloneCut(fresh.h1);
      cutH2 = cloneCut(fresh.h2);
      activation = 'linear';
      actFrom = 'linear';
      actTo = 'linear';
      animState.actT = 1;
      activationToggleVisible = showActivationToggle;
      interactiveOpen = false;
      isDraggingCut = false;
      hoverState = null;

      gsap.set(actSegG, { display: showActivationToggle ? '' : 'none' });

      setActivationUi('linear', true);
      setViewMode('dots', true);
      cutH1View.setInteractive(false, true);
      cutH2View.setInteractive(false, true);

      inHoverHit.setAttribute('pointer-events', 'none');
      inHoverHit.setAttribute('cursor', 'default');
      hidHoverHit.setAttribute('pointer-events', 'none');
      hidHoverHit.setAttribute('cursor', 'default');

      gsap.set([controlsG, bottomActionsG], { opacity: 0 });
      controlsG.setAttribute('pointer-events', 'none');
      bottomActionsG.setAttribute('pointer-events', 'none');

      renderAll();
      setBloomProgress(0);
      gsap.set([dotsInMesh, dotsHidMesh, dotsCreasesG], { opacity: 0 });
    },
    buildWalkPointTimeline,
    buildGridBloomTimeline,
    buildFullBloomRevealTimeline,
    setInteractive(enabled: boolean, immediate = false) {
      interactiveOpen = enabled;
      cutH1View.setInteractive(enabled, immediate);
      cutH2View.setInteractive(enabled, immediate);
      inHoverHit.setAttribute('pointer-events', enabled ? 'all' : 'none');
      inHoverHit.setAttribute('cursor', enabled ? 'crosshair' : 'default');
      hidHoverHit.setAttribute('pointer-events', enabled ? 'all' : 'none');
      hidHoverHit.setAttribute('cursor', enabled ? 'crosshair' : 'default');
      controlsG.setAttribute('pointer-events', enabled ? 'auto' : 'none');
      bottomActionsG.setAttribute('pointer-events', enabled ? 'auto' : 'none');

      if (!enabled && hoverState) {
        hoverState = null;
        renderHover();
      }
      if (immediate) {
        gsap.set([controlsG, bottomActionsG], { opacity: enabled ? 1 : 0 });
      } else {
        gsap.to([controlsG, bottomActionsG], {
          opacity: enabled ? 1 : 0,
          duration: enabled ? 0.4 : 0.24,
          ease: 'power2.out',
        });
      }
    },
    setGlobalPaused(paused: boolean) {
      if (paused) {
        actTween?.pause();
        resetTween?.pause();
      } else {
        actTween?.resume();
        resetTween?.resume();
      }
    },
    setOnContinue(cb: () => void) {
      onContinueCb = cb;
    },
    destroy() {
      actTween?.kill();
      resetTween?.kill();
      clearWalkNodes();
      root.remove();
    },
  };
}
