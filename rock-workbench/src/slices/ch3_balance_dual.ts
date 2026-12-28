import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  GOOD_TINT,
  MISS_OPACITY,
  POOR_TINT,
  VIOLET,
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  diamondPath,
  setTransform,
  type SvgButtonHandle,
} from './ch2_helpers';
import {
  BALANCE_BAND_POINTS,
  clamp,
  clipCutToUnitBox,
  clipLineToBox,
  cloneCut,
  lerp,
  makeCutFromNormalAngle,
  weightsFromCut,
  type ActivationId,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type OutputSeparator,
  type Point2D,
  type Vec2,
} from '../math/spaceFolding';
import {
  DEFAULT_ADAM_PARAMS,
  cloneWeights,
  computeTargetHiddenBounds,
  cutHandlesFromNeuron,
  hiddenNeuronFromRaw,
  outputCutHandlesFromSep,
  outputSeparatorFromRaw,
  rawNeuronFromCut,
  rawOutputFromCut,
  type AdamTrainerState,
  type EvalMetrics,
  type MlpWeights,
  type OutputCutHandles,
  type TrainActivation,
} from '../math/autoTrain';
import {
  DUAL_HIDDEN_RECT,
  DUAL_INPUT_RECT,
  drawWeatherInputAxes,
  evalCh3BlendedActivation,
  type PlotRect,
} from './ch3_pure_planes';

const { colors, fonts } = THEME;

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.13)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.13)';
const GREEN_SOFT_FILL = 'rgba(22, 163, 74, 0.14)';

const HANDLE_PAD_PX = 22;
const MIN_HANDLE_SEP_PX = 64;
const SOLVED_THRESHOLD_PCT = 98;
const TARGET_STEPS_PER_SEC = 52;
const CONVERGED_LOSS_THRESHOLD = 0.05;
const MANUAL_STEP_NUDGE = 5;

const GRID_STEPS = 11;
const GRID_SUBDIV = 28;
const MS_RES = 32;
const MS_GRID = new Float32Array((MS_RES + 1) * (MS_RES + 1));

// ── Consistent Pure Math.tanh(x) Trainer for Beat 3.4 ───────────────────────

function evalLocalPhi(act: TrainActivation, x: number): number {
  return act === 'relu' ? (x > 0 ? x : 0) : Math.tanh(x);
}

function evalLocalPhiDeriv(act: TrainActivation, x: number, a: number): number {
  return act === 'relu' ? (x > 0 ? 1 : 0) : 1 - a * a;
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const e = Math.exp(-x);
    return 1 / (1 + e);
  }
  const e = Math.exp(x);
  return e / (1 + e);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function evaluateLocalMlp(
  weights: MlpWeights,
  activation: TrainActivation,
  l2 = DEFAULT_ADAM_PARAMS[activation].l2
): EvalMetrics {
  const n = BALANCE_BAND_POINTS.length;
  let dataLoss = 0;
  let correctCount = 0;
  const { w11, w12, b1, w21, w22, b2, v1, v2, c } = weights;

  for (let i = 0; i < n; i++) {
    const pt = BALANCE_BAND_POINTS[i];
    const x1 = w11 * pt.u + w12 * pt.v + b1;
    const x2 = w21 * pt.u + w22 * pt.v + b2;
    const a1 = evalLocalPhi(activation, x1);
    const a2 = evalLocalPhi(activation, x2);
    const logit = v1 * a1 + v2 * a2 + c;
    const y = pt.isGood ? 1 : 0;
    const absL = Math.abs(logit);
    dataLoss += (logit > 0 ? logit : 0) - logit * y + Math.log1p(Math.exp(-absL));
    if ((logit >= 0) === pt.isGood) correctCount++;
  }

  dataLoss /= n;
  const reg =
    0.5 *
    l2 *
    (w11 * w11 + w12 * w12 + b1 * b1 + w21 * w21 + w22 * w22 + b2 * b2 + v1 * v1 + v2 * v2 + c * c);

  return {
    loss: dataLoss + reg,
    dataLoss,
    correctCount,
    total: n,
    pct: n > 0 ? Math.round((correctCount / n) * 100) : 0,
  };
}

const LOCAL_GRAD = new Float64Array(9);

function stepLocalAdam(state: AdamTrainerState, steps = 1): EvalMetrics {
  const hp = DEFAULT_ADAM_PARAMS[state.activation];
  const lr = state.activation === 'tanh' ? 0.04 : hp.lr;
  const { beta1, beta2, eps, l2 } = hp;
  const n = BALANCE_BAND_POINTS.length;
  const invN = 1 / n;
  const act = state.activation;
  const w = state.weights;
  let lastMetrics = state.metrics;

  for (let s = 0; s < steps; s++) {
    let gW11 = l2 * w.w11;
    let gW12 = l2 * w.w12;
    let gB1 = l2 * w.b1;
    let gW21 = l2 * w.w21;
    let gW22 = l2 * w.w22;
    let gB2 = l2 * w.b2;
    let gV1 = l2 * w.v1;
    let gV2 = l2 * w.v2;
    let gC = l2 * w.c;

    for (let i = 0; i < n; i++) {
      const pt = BALANCE_BAND_POINTS[i];
      const u = pt.u;
      const v = pt.v;
      const y = pt.isGood ? 1 : 0;

      const x1 = w.w11 * u + w.w12 * v + w.b1;
      const x2 = w.w21 * u + w.w22 * v + w.b2;
      const a1 = evalLocalPhi(act, x1);
      const a2 = evalLocalPhi(act, x2);
      const logit = w.v1 * a1 + w.v2 * a2 + w.c;
      const dLogit = (sigmoid(logit) - y) * invN;

      gV1 += dLogit * a1;
      gV2 += dLogit * a2;
      gC += dLogit;

      const dX1 = dLogit * w.v1 * evalLocalPhiDeriv(act, x1, a1);
      const dX2 = dLogit * w.v2 * evalLocalPhiDeriv(act, x2, a2);

      gW11 += dX1 * u;
      gW12 += dX1 * v;
      gB1 += dX1;
      gW21 += dX2 * u;
      gW22 += dX2 * v;
      gB2 += dX2;
    }

    LOCAL_GRAD[0] = gW11;
    LOCAL_GRAD[1] = gW12;
    LOCAL_GRAD[2] = gB1;
    LOCAL_GRAD[3] = gW21;
    LOCAL_GRAD[4] = gW22;
    LOCAL_GRAD[5] = gB2;
    LOCAL_GRAD[6] = gV1;
    LOCAL_GRAD[7] = gV2;
    LOCAL_GRAD[8] = gC;

    state.adamT += 1;
    state.step += 1;
    const bc1 = 1 - Math.pow(beta1, state.adamT);
    const bc2 = 1 - Math.pow(beta2, state.adamT);

    const vals = [w.w11, w.w12, w.b1, w.w21, w.w22, w.b2, w.v1, w.v2, w.c];
    for (let k = 0; k < 9; k++) {
      const g = LOCAL_GRAD[k];
      state.m[k] = beta1 * state.m[k] + (1 - beta1) * g;
      state.v[k] = beta2 * state.v[k] + (1 - beta2) * g * g;
      const mHat = state.m[k] / bc1;
      const vHat = state.v[k] / bc2;
      vals[k] -= (lr * mHat) / (Math.sqrt(vHat) + eps);
    }

    w.w11 = vals[0];
    w.w12 = vals[1];
    w.b1 = vals[2];
    w.w21 = vals[3];
    w.w22 = vals[4];
    w.b2 = vals[5];
    w.v1 = vals[6];
    w.v2 = vals[7];
    w.c = vals[8];

    lastMetrics = evaluateLocalMlp(w, act, l2);
    state.lossHistory.push(lastMetrics.loss);
    if (state.lossHistory.length > 420) state.lossHistory.shift();
  }

  state.metrics = lastMetrics;
  return lastMetrics;
}

function resetLocalAdamMoments(state: AdamTrainerState): void {
  state.m.fill(0);
  state.v.fill(0);
  state.adamT = 0;
  state.metrics = evaluateLocalMlp(state.weights, state.activation);
}

function createLocalScrambledWeights(activation: TrainActivation, seed: number): MlpWeights {
  const rand = mulberry32(seed * 2654435761 + (activation === 'relu' ? 1013904223 : 747796405));

  const tryCandidate = (): MlpWeights => {
    const swap = rand() < 0.5;
    const degA = 135 + (rand() * 2 - 1) * 62;
    const degB = -45 + (rand() * 2 - 1) * 62;
    const ang1 = ((swap ? degB : degA) * Math.PI) / 180;
    const ang2 = ((swap ? degA : degB) * Math.PI) / 180;

    const gain1 = activation === 'relu' ? 1.05 + rand() * 0.52 : 1.35 + rand() * 0.65;
    const gain2 = activation === 'relu' ? 1.05 + rand() * 0.52 : 1.35 + rand() * 0.65;

    if (activation === 'relu') {
      const b1Unit = (rand() * 2 - 1) * 0.34 + 0.08;
      const b2Unit = (rand() * 2 - 1) * 0.34 + 0.08;
      return {
        w11: Math.cos(ang1) * gain1,
        w12: Math.sin(ang1) * gain1,
        b1: b1Unit * gain1,
        w21: Math.cos(ang2) * gain2,
        w22: Math.sin(ang2) * gain2,
        b2: b2Unit * gain2,
        v1: -(0.65 + rand() * 0.78),
        v2: -(0.65 + rand() * 0.78),
        c: 0.2 + rand() * 0.95,
      };
    }

    const outSign = rand() < 0.5 ? 1 : -1;
    const b1Unit = outSign * (0.05 + rand() * 0.38);
    const b2Unit = outSign * (0.05 + rand() * 0.38);
    return {
      w11: Math.cos(ang1) * gain1,
      w12: Math.sin(ang1) * gain1,
      b1: b1Unit * gain1,
      w21: Math.cos(ang2) * gain2,
      w22: Math.sin(ang2) * gain2,
      b2: b2Unit * gain2,
      v1: outSign * (0.65 + rand() * 0.85),
      v2: outSign * (0.65 + rand() * 0.85),
      c: (rand() * 2 - 1) * 0.75,
    };
  };

  let bestFallback = tryCandidate();
  let bestDist = Infinity;

  for (let attempt = 0; attempt < 50; attempt++) {
    const cand = tryCandidate();
    const m = evaluateLocalMlp(cand, activation);
    let aliveOk = true;
    if (activation === 'relu') {
      let a1Count = 0;
      let a2Count = 0;
      for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
        const pt = BALANCE_BAND_POINTS[i];
        if (cand.w11 * pt.u + cand.w12 * pt.v + cand.b1 > 0.02) a1Count++;
        if (cand.w21 * pt.u + cand.w22 * pt.v + cand.b2 > 0.02) a2Count++;
      }
      if (a1Count < 45 || a2Count < 45 || a1Count > 132 || a2Count > 132) aliveOk = false;
    }
    if (aliveOk && m.pct >= 48 && m.pct <= 66) return cand;
    const dist = Math.abs(m.pct - 57) + (aliveOk ? 0 : 100);
    if (dist < bestDist) {
      bestDist = dist;
      bestFallback = cand;
    }
  }
  return bestFallback;
}

function createLocalAdamTrainer(
  activation: TrainActivation,
  seed: number,
  initialWeights?: MlpWeights
): AdamTrainerState {
  const weights = initialWeights ? cloneWeights(initialWeights) : createLocalScrambledWeights(activation, seed);
  const metrics = evaluateLocalMlp(weights, activation);
  return {
    activation,
    weights,
    m: new Float64Array(9),
    v: new Float64Array(9),
    adamT: 0,
    step: 0,
    lossHistory: [metrics.loss],
    metrics,
  };
}

// ── Stage Specs ──────────────────────────────────────────────────────────────

interface TrioStageSpec {
  index: 0 | 1 | 2;
  activation: ActivationId;
  shortLabel: string;
  chipLabel: string;
  accent: string;
  bounds: HiddenViewBounds;
  createStartPose: () => {
    h1: CutHandles;
    h2: CutHandles;
    out: OutputCutHandles;
  };
}

const TRIO_STAGES: readonly TrioStageSpec[] = [
  {
    index: 0,
    activation: 'relu',
    shortLabel: 'ReLU',
    chipLabel: '1 · ReLU',
    accent: colors.cobalt,
    bounds: { cx: 1.0, cy: 1.0, half: 1.35 },
    createStartPose: () => ({
      h1: makeCutFromNormalAngle(124, 0.26, 0.24, 0.76),
      h2: makeCutFromNormalAngle(-34, 0.26, 0.24, 0.76),
      out: { p1: { x: 0.16, y: 1.02 }, p2: { x: 1.15, y: 0.28 }, sideSign: -1 },
    }),
  },
  {
    index: 1,
    activation: 'tanh',
    shortLabel: 'tanh',
    chipLabel: '2 · tanh',
    accent: VIOLET,
    bounds: { cx: 0.0, cy: 0.0, half: 1.25 },
    createStartPose: () => ({
      h1: makeCutFromNormalAngle(116, 0.22, 0.24, 0.76),
      h2: makeCutFromNormalAngle(-26, 0.22, 0.24, 0.76),
      out: { p1: { x: -0.35, y: 0.78 }, p2: { x: 0.72, y: -0.15 }, sideSign: 1 },
    }),
  },
  {
    index: 2,
    activation: 'linear',
    shortLabel: 'Linear',
    chipLabel: 'Linear',
    accent: colors.textPrimary,
    bounds: { cx: 0.0, cy: 0.0, half: 2.3 },
    createStartPose: () => ({
      h1: makeCutFromNormalAngle(126, 0.26, 0.24, 0.76),
      h2: makeCutFromNormalAngle(-36, 0.26, 0.24, 0.76),
      out: { p1: { x: -1.1, y: 0.75 }, p2: { x: 1.1, y: 1.15 }, sideSign: -1 },
    }),
  },
];

const FOLD_STAGES: readonly TrioStageSpec[] = [TRIO_STAGES[0], TRIO_STAGES[1]];
const LINEAR_WALL_STAGE: TrioStageSpec = TRIO_STAGES[2];

function uvToPx(rect: PlotRect, u: number, v: number): Point2D {
  return { x: rect.ox + (u + 1) * 0.5 * rect.w, y: rect.oy - (v + 1) * 0.5 * rect.h };
}

function pxToUV(rect: PlotRect, x: number, y: number): Vec2 {
  return { u: ((x - rect.ox) / rect.w) * 2 - 1, v: ((rect.oy - y) / rect.h) * 2 - 1 };
}

function hiddenToPx(rect: PlotRect, bounds: HiddenViewBounds, a1: number, a2: number): Point2D {
  const nx = (a1 - (bounds.cx - bounds.half)) / (2 * bounds.half);
  const ny = (bounds.cy + bounds.half - a2) / (2 * bounds.half);
  return { x: rect.ox + nx * rect.w, y: rect.yTop + ny * rect.h };
}

function pxToHidden(rect: PlotRect, bounds: HiddenViewBounds, x: number, y: number): Point2D {
  const nx = (x - rect.ox) / rect.w;
  const ny = (y - rect.yTop) / rect.h;
  return {
    x: bounds.cx - bounds.half + nx * (2 * bounds.half),
    y: bounds.cy + bounds.half - ny * (2 * bounds.half),
  };
}

function cloneOutputCut(out: OutputCutHandles): OutputCutHandles {
  return { p1: { ...out.p1 }, p2: { ...out.p2 }, sideSign: out.sideSign };
}

function separatorFromOutputCut(out: OutputCutHandles): OutputSeparator {
  const dx = out.p2.x - out.p1.x;
  const dy = out.p2.y - out.p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { v1: Math.SQRT1_2, v2: Math.SQRT1_2, c: 0, degenerate: true };
  const tx = dx / len;
  const ty = dy / len;
  const v1 = -ty * out.sideSign;
  const v2 = tx * out.sideSign;
  const c = -(v1 * out.p1.x + v2 * out.p1.y);
  return { v1, v2, c, degenerate: false };
}

function constrainHandlePx(rect: PlotRect, rawMoving: Point2D, anchor: Point2D, fallbackDir: Point2D): Point2D {
  const minX = rect.ox + HANDLE_PAD_PX;
  const maxX = rect.xEnd - HANDLE_PAD_PX;
  const minY = rect.yTop + HANDLE_PAD_PX;
  const maxY = rect.oy - HANDLE_PAD_PX;
  const target: Point2D = { x: clamp(rawMoving.x, minX, maxX), y: clamp(rawMoving.y, minY, maxY) };
  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= MIN_HANDLE_SEP_PX) return target;
  const baseAngle = dist > 1e-4 ? Math.atan2(dy, dx) : Math.atan2(fallbackDir.y, fallbackDir.x);
  let best: Point2D | null = null;
  let bestD2 = Infinity;
  for (let i = 0; i < 32; i++) {
    const step = Math.ceil(i / 2) * (Math.PI / 16) * (i % 2 === 0 ? 1 : -1);
    const ang = baseAngle + step;
    const cx = anchor.x + Math.cos(ang) * MIN_HANDLE_SEP_PX;
    const cy = anchor.y + Math.sin(ang) * MIN_HANDLE_SEP_PX;
    if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) {
      const d2 = (cx - target.x) * (cx - target.x) + (cy - target.y) * (cy - target.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = { x: cx, y: cy };
      }
    }
  }
  if (best) return best;
  const ux = dist > 1e-4 ? dx / dist : fallbackDir.x;
  const uy = dist > 1e-4 ? dy / dist : fallbackDir.y;
  return { x: clamp(anchor.x + ux * MIN_HANDLE_SEP_PX, minX, maxX), y: clamp(anchor.y + uy * MIN_HANDLE_SEP_PX, minY, maxY) };
}

function translatePairPx(rect: PlotRect, origA: Point2D, origB: Point2D, deltaX: number, deltaY: number) {
  const minX = rect.ox + HANDLE_PAD_PX;
  const maxX = rect.xEnd - HANDLE_PAD_PX;
  const minY = rect.yTop + HANDLE_PAD_PX;
  const maxY = rect.oy - HANDLE_PAD_PX;
  const dx = clamp(deltaX, Math.max(minX - origA.x, minX - origB.x), Math.min(maxX - origA.x, maxX - origB.x));
  const dy = clamp(deltaY, Math.max(minY - origA.y, minY - origB.y), Math.min(maxY - origA.y, maxY - origB.y));
  return { a: { x: origA.x + dx, y: origA.y + dy }, b: { x: origB.x + dx, y: origB.y + dy } };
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
  tickLen = 9
): string {
  const count = Math.floor(len / spacing);
  const parts: string[] = [];
  for (let i = 1; i < count; i++) {
    const d = i * spacing;
    const x1 = ax + tx * d;
    const y1 = ay + ty * d;
    parts.push(`M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${(x1 + nx * tickLen).toFixed(1)} ${(y1 + ny * tickLen).toFixed(1)}`);
  }
  return parts.join(' ');
}

function clipHiddenHalfPlanePath(rect: PlotRect, bounds: HiddenViewBounds, sep: OutputSeparator, sign: 1 | -1): string {
  const minX = bounds.cx - bounds.half;
  const maxX = bounds.cx + bounds.half;
  const minY = bounds.cy - bounds.half;
  const maxY = bounds.cy + bounds.half;
  const box: Point2D[] = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
  const evalPt = (p: Point2D) => sign * (sep.v1 * p.x + sep.v2 * p.y + sep.c);
  const out: Point2D[] = [];
  for (let i = 0; i < box.length; i++) {
    const cur = box[i];
    const next = box[(i + 1) % box.length];
    const dCur = evalPt(cur);
    const dNext = evalPt(next);
    const inCur = dCur >= 0;
    const inNext = dNext >= 0;
    if (inCur && inNext) out.push(next);
    else if (inCur && !inNext) {
      const t = dCur / (dCur - dNext);
      out.push({ x: lerp(cur.x, next.x, t), y: lerp(cur.y, next.y, t) });
    } else if (!inCur && inNext) {
      const t = dCur / (dCur - dNext);
      out.push({ x: lerp(cur.x, next.x, t), y: lerp(cur.y, next.y, t) });
      out.push(next);
    }
  }
  if (out.length < 3) return '';
  return (
    out
      .map((p, idx) => {
        const px = hiddenToPx(rect, bounds, p.x, p.y);
        return `${idx === 0 ? 'M' : 'L'} ${px.x.toFixed(1)} ${px.y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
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

function sampleWarpedGridLine(
  isULine: boolean,
  fixedVal: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (x: number) => number
): Point2D[] {
  const sVals: number[] = [];
  for (let i = 0; i <= GRID_SUBDIV; i++) sVals.push(-1 + (2 * i) / GRID_SUBDIV);
  const addCross = (w: HiddenNeuronWeights) => {
    const denom = isULine ? w.w2 : w.w1;
    if (Math.abs(denom) > 1e-6) {
      const sCross = isULine ? -(w.w1 * fixedVal + w.b) / w.w2 : -(w.w2 * fixedVal + w.b) / w.w1;
      if (sCross > -1 && sCross < 1) sVals.push(sCross);
    }
  };
  addCross(h1);
  addCross(h2);
  sVals.sort((a, b) => a - b);
  const pts: Point2D[] = [];
  let prev = -999;
  for (let i = 0; i < sVals.length; i++) {
    if (sVals[i] - prev < 1e-4) continue;
    prev = sVals[i];
    const u = isULine ? fixedVal : sVals[i];
    const v = isULine ? sVals[i] : fixedVal;
    pts.push({ x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b), y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b) });
  }
  return pts;
}

function sampleCreaseCurve(
  target: HiddenNeuronWeights,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (x: number) => number
): Point2D[] {
  const seg = clipCutToUnitBox(target);
  if (!seg) return [];
  const [a, b] = seg;
  const pts: Point2D[] = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    const u = lerp(a.u, b.u, t);
    const v = lerp(a.v, b.v, t);
    pts.push({ x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b), y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b) });
  }
  return pts;
}

function computeProjectedDecision(
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  out: OutputSeparator,
  evalPhi: (x: number) => number
): { goodLoops: Vec2[][]; boundarySegs: Array<[Vec2, Vec2]> } {
  const N = MS_RES;
  const step = 2 / N;
  for (let iy = 0; iy <= N; iy++) {
    const v = -1 + iy * step;
    for (let ix = 0; ix <= N; ix++) {
      const u = -1 + ix * step;
      const a1 = evalPhi(h1.w1 * u + h1.w2 * v + h1.b);
      const a2 = evalPhi(h2.w1 * u + h2.w2 * v + h2.b);
      MS_GRID[iy * (N + 1) + ix] = out.v1 * a1 + out.v2 * a2 + out.c;
    }
  }
  const boundarySegs: Array<[Vec2, Vec2]> = [];
  const loopSegs: Array<{ ax: number; ay: number; bx: number; by: number }> = [];
  const interpPos = (u1: number, v1: number, f1: number, u2: number, v2: number, f2: number): Vec2 => {
    const denom = f1 - f2;
    const t = Math.abs(denom) > 1e-9 ? clamp(f1 / denom, 0.001, 0.999) : 0.5;
    return { u: lerp(u1, u2, t), v: lerp(v1, v2, t) };
  };
  const pushContour = (p: Vec2, q: Vec2) => {
    boundarySegs.push([p, q]);
    loopSegs.push({ ax: p.u, ay: p.v, bx: q.u, by: q.v });
  };

  for (let iy = 0; iy < N; iy++) {
    const v0 = -1 + iy * step;
    const v1 = v0 + step;
    for (let ix = 0; ix < N; ix++) {
      const u0 = -1 + ix * step;
      const u1 = u0 + step;
      const f0 = MS_GRID[iy * (N + 1) + ix];
      const f1 = MS_GRID[iy * (N + 1) + ix + 1];
      const f2 = MS_GRID[(iy + 1) * (N + 1) + ix + 1];
      const f3 = MS_GRID[(iy + 1) * (N + 1) + ix];
      const mask = (f0 >= 0 ? 1 : 0) | (f1 >= 0 ? 2 : 0) | (f2 >= 0 ? 4 : 0) | (f3 >= 0 ? 8 : 0);
      if (mask !== 0 && mask !== 15) {
        const e0 = () => interpPos(u0, v0, f0, u1, v0, f1);
        const e1 = () => interpPos(u1, v0, f1, u1, v1, f2);
        const e2 = () => interpPos(u1, v1, f2, u0, v1, f3);
        const e3 = () => interpPos(u0, v1, f3, u0, v0, f0);
        switch (mask) {
          case 1: pushContour(e0(), e3()); break;
          case 2: pushContour(e1(), e0()); break;
          case 3: pushContour(e1(), e3()); break;
          case 4: pushContour(e2(), e1()); break;
          case 5: {
            if (0.25 * (f0 + f1 + f2 + f3) >= 0) { pushContour(e0(), e1()); pushContour(e2(), e3()); }
            else { pushContour(e0(), e3()); pushContour(e2(), e1()); }
            break;
          }
          case 6: pushContour(e2(), e0()); break;
          case 7: pushContour(e2(), e3()); break;
          case 8: pushContour(e3(), e2()); break;
          case 9: pushContour(e0(), e2()); break;
          case 10: {
            if (0.25 * (f0 + f1 + f2 + f3) >= 0) { pushContour(e1(), e2()); pushContour(e3(), e0()); }
            else { pushContour(e1(), e0()); pushContour(e3(), e2()); }
            break;
          }
          case 11: pushContour(e1(), e2()); break;
          case 12: pushContour(e3(), e1()); break;
          case 13: pushContour(e0(), e1()); break;
          case 14: pushContour(e3(), e0()); break;
        }
      }
      if (iy === 0) {
        if (f0 >= 0 && f1 >= 0) loopSegs.push({ ax: u0, ay: v0, bx: u1, by: v0 });
        else if (f0 >= 0 && f1 < 0) { const p = interpPos(u0, v0, f0, u1, v0, f1); loopSegs.push({ ax: u0, ay: v0, bx: p.u, by: p.v }); }
        else if (f0 < 0 && f1 >= 0) { const p = interpPos(u0, v0, f0, u1, v0, f1); loopSegs.push({ ax: p.u, ay: p.v, bx: u1, by: v0 }); }
      }
      if (ix === N - 1) {
        if (f1 >= 0 && f2 >= 0) loopSegs.push({ ax: u1, ay: v0, bx: u1, by: v1 });
        else if (f1 >= 0 && f2 < 0) { const p = interpPos(u1, v0, f1, u1, v1, f2); loopSegs.push({ ax: u1, ay: v0, bx: p.u, by: p.v }); }
        else if (f1 < 0 && f2 >= 0) { const p = interpPos(u1, v0, f1, u1, v1, f2); loopSegs.push({ ax: p.u, ay: p.v, bx: u1, by: v1 }); }
      }
      if (iy === N - 1) {
        if (f2 >= 0 && f3 >= 0) loopSegs.push({ ax: u1, ay: v1, bx: u0, by: v1 });
        else if (f2 >= 0 && f3 < 0) { const p = interpPos(u1, v1, f2, u0, v1, f3); loopSegs.push({ ax: u1, ay: v1, bx: p.u, by: p.v }); }
        else if (f2 < 0 && f3 >= 0) { const p = interpPos(u1, v1, f2, u0, v1, f3); loopSegs.push({ ax: p.u, ay: p.v, bx: u0, by: v1 }); }
      }
      if (ix === 0) {
        if (f3 >= 0 && f0 >= 0) loopSegs.push({ ax: u0, ay: v1, bx: u0, by: v0 });
        else if (f3 >= 0 && f0 < 0) { const p = interpPos(u0, v1, f3, u0, v0, f0); loopSegs.push({ ax: u0, ay: v1, bx: p.u, by: p.v }); }
        else if (f3 < 0 && f0 >= 0) { const p = interpPos(u0, v1, f3, u0, v0, f0); loopSegs.push({ ax: p.u, ay: p.v, bx: u0, by: v0 }); }
      }
    }
  }

  const keyOf = (u: number, v: number) => Math.round((u + 2) * 2000) * 16384 + Math.round((v + 2) * 2000);
  const startMap = new Map<number, number[]>();
  for (let i = 0; i < loopSegs.length; i++) {
    const k = keyOf(loopSegs[i].ax, loopSegs[i].ay);
    const list = startMap.get(k);
    if (list) list.push(i);
    else startMap.set(k, [i]);
  }
  const used = new Uint8Array(loopSegs.length);
  const goodLoops: Vec2[][] = [];
  for (let i = 0; i < loopSegs.length; i++) {
    if (used[i]) continue;
    const loop: Vec2[] = [];
    let curIdx = i;
    let safety = 0;
    while (curIdx !== -1 && !used[curIdx] && safety < loopSegs.length + 2) {
      used[curIdx] = 1;
      const seg = loopSegs[curIdx];
      loop.push({ u: seg.ax, v: seg.ay });
      const candidates = startMap.get(keyOf(seg.bx, seg.by));
      curIdx = -1;
      if (candidates) {
        for (let c = 0; c < candidates.length; c++) {
          if (!used[candidates[c]]) { curIdx = candidates[c]; break; }
        }
      }
      safety++;
    }
    if (loop.length >= 3) goodLoops.push(loop);
  }
  return { goodLoops, boundarySegs };
}

export interface BalanceDualController {
  root: SVGGElement;
  enterLinearWallMode(immediate?: boolean): void;
  lockForLinearPayoff(): void;
  enterTrioMode(immediate?: boolean): void;
  enterAutoTrainMode(animateScramble?: boolean): void;
  didLearnerFoldBand(): boolean;
  setGlobalPaused(paused: boolean): void;
  stopTraining(): void;
  getAccuracyPct(): number;
  destroy(): void;
}

export function createBalanceDualPlanes(opts: {
  svg: SVGSVGElement;
  parent: SVGGElement;
  defs: SVGDefsElement;
  uid: string;
  onLinearWallPayoff: () => void;
  onTrioStageChange: (stageIndex: 0 | 1) => void;
  onTrioComplete: () => void;
  onAutoTrainContinue: () => void;
  onUserResume?: () => void;
}): BalanceDualController {
  const {
    svg,
    parent,
    defs,
    uid,
    onLinearWallPayoff,
    onTrioStageChange,
    onTrioComplete,
    onAutoTrainContinue,
    onUserResume,
  } = opts;

  const shadowId = `ch3-bal-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const inClipId = `ch3-bal-in-clip-${uid}`;
  const inCp = svgEl('clipPath', { id: inClipId }, defs);
  svgEl('rect', { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.yTop, width: DUAL_INPUT_RECT.w, height: DUAL_INPUT_RECT.h }, inCp);

  const hidClipId = `ch3-bal-hid-clip-${uid}`;
  const hidCp = svgEl('clipPath', { id: hidClipId }, defs);
  svgEl('rect', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop, width: DUAL_HIDDEN_RECT.w, height: DUAL_HIDDEN_RECT.h }, hidCp);

  const root = svgEl('g', { class: 'ch3-balance-dual-root', opacity: 0 }, parent);
  gsap.set(root, { display: 'none' });

  // ── Top Bar (Aligned to ox = 172 and xEnd = 1748, y = 52) ──────────────────
  const topBarG = svgEl('g', { class: 'ch3-bal-topbar' }, root);
  const ctrlY = 52;

  // Left: Minimal Good/Poor Farm Key
  const legG = svgEl('g', { transform: `translate(${DUAL_INPUT_RECT.ox}, ${ctrlY + 19})`, 'pointer-events': 'none' }, topBarG);
  svgEl('circle', { cx: 6, cy: -2, r: 4.5, fill: colors.green }, legG);
  svgText('Good', { x: 17, y: 2.5, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 13.5, 'font-weight': 500 }, legG);
  svgEl('path', { d: diamondPath(74, -2, 5.1), fill: colors.rose }, legG);
  svgText('Poor', { x: 85, y: 2.5, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 13.5, 'font-weight': 500 }, legG);

  // Right (Mode A/B: Non-clickable Fold Stage Stepper [1 · ReLU  2 · tanh] + Reset)
  const trioTopG = svgEl('g', { class: 'ch3-bal-trio-top' }, topBarG);
  const foldStepperG = svgEl('g', { 'pointer-events': 'none' }, trioTopG);
  const chipDots: SVGCircleElement[] = [];
  const chipTexts: SVGTextElement[] = [];
  FOLD_STAGES.forEach((st, idx) => {
    const cx = 1256 + idx * 96;
    const cg = svgEl('g', { transform: `translate(${cx}, ${ctrlY + 17})` }, foldStepperG);
    const dot = svgEl('circle', { cx: 0, cy: 0, r: 4, fill: colors.borderStrong }, cg);
    const txt = svgText(st.chipLabel, { x: 11, y: 4.5, fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 600 }, cg);
    chipDots.push(dot);
    chipTexts.push(txt);
  });

  const trioResetBtn = createSvgPillButton(trioTopG, {
    x: 1666,
    y: ctrlY,
    width: 82,
    height: 36,
    label: 'Reset',
    tone: 'outline',
    fontSize: 13.5,
    onClick: () => {
      if ((mode === 'trio' || mode === 'linear-wall') && !trioLocked) {
        onUserResume?.();
        resetCurrentStage();
      }
    },
  });

  // Right (Mode C: Auto-Train ReLU|tanh Radio Toggle + Clean Error Readout — flush to xEnd = 1748)
  const trainTopG = svgEl('g', { class: 'ch3-bal-train-top' }, topBarG);
  gsap.set(trainTopG, { display: 'none' });

  const actPillW = 152;
  const actSegW = (actPillW - 6) / 2;
  const trainActG = svgEl(
    'g',
    {
      transform: `translate(1254, ${ctrlY})`,
      role: 'radiogroup',
      'aria-label': 'Activation function',
    },
    trainTopG
  );
  svgEl('rect', { x: 0, y: 0, width: actPillW, height: 36, rx: 18, fill: colors.surface, stroke: colors.border, 'stroke-width': 1.2 }, trainActG);
  const trainActBg = svgEl('rect', { x: 3, y: 3, width: actSegW, height: 30, rx: 15, fill: colors.textPrimary, filter: `url(#${shadowId})` }, trainActG);
  const trainActLabels = new Map<TrainActivation, SVGTextElement>();
  const trainActItems = new Map<TrainActivation, SVGGElement>();
  const trainActs: readonly TrainActivation[] = ['relu', 'tanh'];
  trainActs.forEach((act, idx) => {
    const sx = 3 + idx * actSegW;
    const label = act === 'relu' ? 'ReLU' : 'tanh';
    const itemG = svgEl(
      'g',
      {
        class: 'ch3-seg-radio',
        cursor: 'pointer',
        role: 'radio',
        tabindex: '0',
        'aria-checked': idx === 0 ? 'true' : 'false',
        'aria-label': label,
        'data-b34-act': act,
      },
      trainActG
    );
    svgEl('rect', { x: sx, y: 0, width: actSegW, height: 36, rx: 18, fill: 'transparent' }, itemG);
    const txt = svgText(label, { x: sx + actSegW / 2, y: 22.8, 'text-anchor': 'middle', fill: idx === 0 ? '#FFFFFF' : colors.textMuted, 'font-family': fonts.ui, 'font-size': 13.5, 'font-weight': 600, 'pointer-events': 'none' }, itemG);
    trainActLabels.set(act, txt);
    trainActItems.set(act, itemG);

    const activate = () => {
      if (mode === 'train') switchTrainActivation(act);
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
        if (mode !== 'train') return;
        const nextAct = trainActs[(idx + 1) % trainActs.length];
        switchTrainActivation(nextAct);
        (trainActItems.get(nextAct) as unknown as HTMLElement)?.focus?.();
      }
    });
  });

  // Clean Error pill (x = 1420..1538)
  const lossHudG = svgEl('g', { transform: `translate(1420, ${ctrlY})`, 'pointer-events': 'none' }, trainTopG);
  svgEl('rect', { x: 0, y: 0, width: 118, height: 36, rx: 18, fill: '#FFFFFF', stroke: colors.border, 'stroke-width': 1.2 }, lossHudG);
  svgText('ERR', { x: 18, y: 22.5, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 11.5, 'font-weight': 600, 'letter-spacing': '0.06em' }, lossHudG);
  const b34LossText = svgText('0.68', { x: 100, y: 22.5, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 13, 'font-weight': 700 }, lossHudG);

  // Shared Accuracy Badge (trio: x = 1456..1652, train: x = 1552..1748 flush with xEnd = 1748)
  const accBadgeG = svgEl('g', { class: 'ch3-bal-acc-badge', transform: `translate(1456, ${ctrlY})`, 'pointer-events': 'none' }, topBarG);
  const accBadgeBg = svgEl('rect', { x: 0, y: 0, width: 196, height: 36, rx: 18, fill: '#FFFFFF', stroke: colors.border, 'stroke-width': 1.2 }, accBadgeG);
  const accPctText = svgText('68%', { x: 18, y: 23.5, fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 16.5, 'font-weight': 700, class: 'ch3-bal-acc-pct' }, accBadgeG);
  const accCountText = svgText('102 / 150', { x: 180, y: 22.5, 'text-anchor': 'end', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 }, accBadgeG);

  // ── Dual Planes Scaffold ───────────────────────────────────────────────────
  const planesG = svgEl('g', { class: 'ch3-bal-planes' }, root);

  svgText('INPUT SPACE', { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.yTop - 38, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 600, 'letter-spacing': '0.12em' }, planesG);
  svgText('Temperature × Rainfall', { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.yTop - 16, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600, 'letter-spacing': '-0.02em' }, planesG);

  svgText('HIDDEN SPACE', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop - 38, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 600, 'letter-spacing': '0.12em' }, planesG);
  const hiddenSubtitle = svgText('h₁ × h₂', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop - 16, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600, 'letter-spacing': '-0.02em' }, planesG);

  // Input Space interior + canonical Temperature × Rainfall axes
  const inInteriorG = svgEl('g', { 'clip-path': `url(#${inClipId})` }, planesG);
  const outerInputBoxCmd = `M ${DUAL_INPUT_RECT.ox} ${DUAL_INPUT_RECT.yTop} L ${DUAL_INPUT_RECT.xEnd} ${DUAL_INPUT_RECT.yTop} L ${DUAL_INPUT_RECT.xEnd} ${DUAL_INPUT_RECT.oy} L ${DUAL_INPUT_RECT.ox} ${DUAL_INPUT_RECT.oy} Z`;
  const inPoorPath = svgEl('path', { d: outerInputBoxCmd, fill: POOR_TINT, 'fill-rule': 'evenodd' }, inInteriorG);
  const inGoodPath = svgEl('path', { d: '', fill: GOOD_TINT, 'fill-rule': 'evenodd' }, inInteriorG);
  const inBoundaryPath = svgEl('path', { d: '', fill: 'none', stroke: '#111114', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, inInteriorG);

  const inDotsG = svgEl('g', { 'pointer-events': 'none' }, inInteriorG);
  const inDotEls: SVGElement[] = BALANCE_BAND_POINTS.map((pt) => {
    const p = uvToPx(DUAL_INPUT_RECT, pt.u, pt.v);
    return pt.isGood
      ? svgEl('circle', { cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: 5.2, fill: colors.green, stroke: '#FFFFFF', 'stroke-width': 1.6 }, inDotsG)
      : svgEl('path', { d: diamondPath(p.x, p.y, 5.9), fill: colors.rose, stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, inDotsG);
  });

  drawWeatherInputAxes(planesG, DUAL_INPUT_RECT);

  // Hidden Space interior
  const hidInteriorG = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, planesG);
  const hidPoorPoly = svgEl('path', { d: '', fill: POOR_TINT }, hidInteriorG);
  const hidGoodPoly = svgEl('path', { d: '', fill: GOOD_TINT }, hidInteriorG);
  const zeroXLine = svgEl('line', { stroke: colors.cobalt, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 }, hidInteriorG);
  const zeroYLine = svgEl('line', { stroke: VIOLET, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 }, hidInteriorG);
  const meshEls: SVGPathElement[] = Array.from({ length: GRID_STEPS * 2 }, () =>
    svgEl('path', { fill: 'none', stroke: '#EAEAF2', 'stroke-width': 1.0, 'stroke-linejoin': 'round' }, hidInteriorG)
  );
  const crease1El = svgEl('path', { fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.2, 'stroke-opacity': 0.72, 'stroke-linecap': 'round' }, hidInteriorG);
  const crease2El = svgEl('path', { fill: 'none', stroke: VIOLET, 'stroke-width': 2.2, 'stroke-opacity': 0.72, 'stroke-linecap': 'round' }, hidInteriorG);

  const hidDotsG = svgEl('g', { 'pointer-events': 'none' }, hidInteriorG);
  const hidDotWraps: SVGGElement[] = [];
  const hidDotEls: SVGElement[] = [];
  for (const pt of BALANCE_BAND_POINTS) {
    const w = svgEl('g', {}, hidDotsG);
    const el = pt.isGood
      ? svgEl('circle', { cx: 0, cy: 0, r: 5.2, fill: colors.green, stroke: '#FFFFFF', 'stroke-width': 1.6 }, w)
      : svgEl('path', { d: diamondPath(0, 0, 5.9), fill: colors.rose, stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, w);
    hidDotWraps.push(w);
    hidDotEls.push(el);
  }

  // Hidden Space axes
  const hidAxesG = svgEl('g', { 'pointer-events': 'none' }, planesG);
  svgEl('rect', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop, width: DUAL_HIDDEN_RECT.w, height: DUAL_HIDDEN_RECT.h, fill: 'none', stroke: colors.border, 'stroke-width': 1.1 }, hidAxesG);
  svgEl('line', { x1: DUAL_HIDDEN_RECT.ox, y1: DUAL_HIDDEN_RECT.oy, x2: DUAL_HIDDEN_RECT.xEnd, y2: DUAL_HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 }, hidAxesG);
  svgEl('line', { x1: DUAL_HIDDEN_RECT.ox, y1: DUAL_HIDDEN_RECT.yTop, x2: DUAL_HIDDEN_RECT.ox, y2: DUAL_HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 }, hidAxesG);
  const hidTicksLayer = svgEl('g', {}, hidAxesG);
  const h1AxG = svgEl('g', { transform: `translate(${DUAL_HIDDEN_RECT.cx.toFixed(1)}, ${(DUAL_HIDDEN_RECT.oy + 49).toFixed(1)})` }, hidAxesG);
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1AxG);
  svgText('h₁', { x: -4, y: 1, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 }, h1AxG);
  const h2AxG = svgEl('g', { transform: `translate(${(DUAL_HIDDEN_RECT.ox - 62).toFixed(1)}, ${DUAL_HIDDEN_RECT.cy.toFixed(1)})` }, hidAxesG);
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2AxG);
  svgText('h₂', { x: -4, y: 1, fill: VIOLET, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 }, h2AxG);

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
      svgEl('line', { x1: px.toFixed(1), y1: DUAL_HIDDEN_RECT.oy, x2: px.toFixed(1), y2: DUAL_HIDDEN_RECT.oy + 6, stroke: tv === 0 ? colors.cobalt : colors.axisLine, 'stroke-width': tv === 0 ? 1.8 : 1.3 }, hidTicksLayer);
      svgText(formatTickNum(tv), { x: px.toFixed(1), y: DUAL_HIDDEN_RECT.oy + 22, 'text-anchor': 'middle', fill: tv === 0 ? colors.cobalt : colors.textMuted, 'font-family': fonts.mono, 'font-size': 12, 'font-weight': tv === 0 ? 600 : 500 }, hidTicksLayer);
    }
    for (const tv of computeNiceTicks(minY, maxY, 5)) {
      const py = hiddenToPx(DUAL_HIDDEN_RECT, bounds, bounds.cx, tv).y;
      if (py < DUAL_HIDDEN_RECT.yTop + 8 || py > DUAL_HIDDEN_RECT.oy - 8) continue;
      svgEl('line', { x1: DUAL_HIDDEN_RECT.ox - 6, y1: py.toFixed(1), x2: DUAL_HIDDEN_RECT.ox, y2: py.toFixed(1), stroke: tv === 0 ? VIOLET : colors.axisLine, 'stroke-width': tv === 0 ? 1.8 : 1.3 }, hidTicksLayer);
      svgText(formatTickNum(tv), { x: DUAL_HIDDEN_RECT.ox - 12, y: (py + 4).toFixed(1), 'text-anchor': 'end', fill: tv === 0 ? VIOLET : colors.textMuted, 'font-family': fonts.mono, 'font-size': 12, 'font-weight': tv === 0 ? 600 : 500 }, hidTicksLayer);
    }
  };

  // ── Draggable Input Cuts (h₁, h₂) + Draggable Output Cut ──────────────────
  const cutsLayer = svgEl('g', { class: 'ch3-bal-cuts' }, root);

  const markDragInteraction = () => {
    onUserResume?.();
    if (mode === 'trio') beat33Dragged = true;
  };

  const makeInputCutView = (
    label: 'h₁' | 'h₂',
    color: string,
    softFill: string,
    getCut: () => CutHandles,
    onChange: (next: CutHandles) => void
  ) => {
    const g = svgEl('g', {}, cutsLayer);
    const halo = svgEl('line', { stroke: '#FFFFFF', 'stroke-width': 5.4, 'stroke-linecap': 'round', 'stroke-opacity': 0.8, 'pointer-events': 'none' }, g);
    const ticks = svgEl('path', { fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-opacity': 0.48, 'pointer-events': 'none' }, g);
    const line = svgEl('line', { stroke: color, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'pointer-events': 'none' }, g);
    const hitLine = svgEl('line', { stroke: 'transparent', 'stroke-width': 20, cursor: 'grab' }, g);
    const tagG = svgEl('g', { 'pointer-events': 'none' }, g);
    svgEl('rect', { x: -16, y: -12, width: 32, height: 24, rx: 12, fill: '#FFFFFF', stroke: color, 'stroke-width': 1.6 }, tagG);
    svgText(label, { x: 0, y: 4.5, 'text-anchor': 'middle', fill: color, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 700 }, tagG);

    const handlesG = svgEl('g', {}, g);
    const mkH = () => {
      const hg = svgEl('g', { cursor: 'grab' }, handlesG);
      const hHalo = svgEl('circle', { cx: 0, cy: 0, r: 16, fill: softFill, opacity: 0 }, hg);
      svgEl('circle', { cx: 0, cy: 0, r: 8.2, fill: '#FFFFFF', stroke: color, 'stroke-width': 2.5 }, hg);
      svgEl('circle', { cx: 0, cy: 0, r: 2.5, fill: color }, hg);
      const hit = svgEl('circle', { cx: 0, cy: 0, r: 21, fill: 'transparent' }, hg);
      return { hg, hHalo, hit };
    };
    const hA = mkH();
    const hB = mkH();

    let enabled = true;
    let drag: null | { part: 'p1' | 'p2' | 'line'; startPx: Point2D; origA: Point2D; origB: Point2D; sideSign: 1 | -1; fallback: Point2D } = null;

    const down = (part: 'p1' | 'p2' | 'line', el: Element, e: PointerEvent) => {
      if (!enabled) return;
      e.preventDefault();
      e.stopPropagation();
      markDragInteraction();
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const c = getCut();
      const origA = uvToPx(DUAL_INPUT_RECT, c.p1.u, c.p1.v);
      const origB = uvToPx(DUAL_INPUT_RECT, c.p2.u, c.p2.v);
      const len = Math.hypot(origB.x - origA.x, origB.y - origA.y) || 1;
      drag = {
        part,
        startPx: pt,
        origA,
        origB,
        sideSign: c.sideSign,
        fallback: part === 'p1' ? { x: -(origB.x - origA.x) / len, y: -(origB.y - origA.y) / len } : { x: (origB.x - origA.x) / len, y: (origB.y - origA.y) / len },
      };
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      el.setAttribute('cursor', 'grabbing');
      if (part === 'p1') hA.hHalo.setAttribute('opacity', '1');
      if (part === 'p2') hB.hHalo.setAttribute('opacity', '1');
    };
    const move = (e: PointerEvent) => {
      if (!drag || !enabled) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      if (drag.part === 'line') {
        const res = translatePairPx(DUAL_INPUT_RECT, drag.origA, drag.origB, pt.x - drag.startPx.x, pt.y - drag.startPx.y);
        onChange({ p1: pxToUV(DUAL_INPUT_RECT, res.a.x, res.a.y), p2: pxToUV(DUAL_INPUT_RECT, res.b.x, res.b.y), sideSign: drag.sideSign });
      } else if (drag.part === 'p1') {
        const nextA = constrainHandlePx(DUAL_INPUT_RECT, pt, drag.origB, drag.fallback);
        onChange({ p1: pxToUV(DUAL_INPUT_RECT, nextA.x, nextA.y), p2: pxToUV(DUAL_INPUT_RECT, drag.origB.x, drag.origB.y), sideSign: drag.sideSign });
      } else {
        const nextB = constrainHandlePx(DUAL_INPUT_RECT, pt, drag.origA, drag.fallback);
        onChange({ p1: pxToUV(DUAL_INPUT_RECT, drag.origA.x, drag.origA.y), p2: pxToUV(DUAL_INPUT_RECT, nextB.x, nextB.y), sideSign: drag.sideSign });
      }
    };
    const up = (el: Element, e: PointerEvent) => {
      if (!drag) return;
      drag = null;
      el.setAttribute('cursor', 'grab');
      hA.hHalo.setAttribute('opacity', '0');
      hB.hHalo.setAttribute('opacity', '0');
      try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    };
    for (const h of [hA, hB]) {
      h.hit.addEventListener('pointerenter', () => {
        if (enabled) h.hHalo.setAttribute('opacity', '0.85');
      });
      h.hit.addEventListener('pointerleave', () => {
        if (!drag) h.hHalo.setAttribute('opacity', '0');
      });
    }
    for (const [el, part] of [[hitLine, 'line'], [hA.hit, 'p1'], [hB.hit, 'p2']] as const) {
      el.addEventListener('pointerdown', (e) => down(part, el, e as PointerEvent));
      el.addEventListener('pointermove', (e) => move(e as PointerEvent));
      el.addEventListener('pointerup', (e) => up(el, e as PointerEvent));
      el.addEventListener('pointercancel', (e) => up(el, e as PointerEvent));
    }

    return {
      update(cut: CutHandles, weights: HiddenNeuronWeights) {
        const seg = clipCutToUnitBox(weights);
        if (seg) {
          const a = uvToPx(DUAL_INPUT_RECT, seg[0].u, seg[0].v);
          const b = uvToPx(DUAL_INPUT_RECT, seg[1].u, seg[1].v);
          for (const l of [halo, line, hitLine]) {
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
          ticks.setAttribute('d', buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len));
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
        if (!enabled) drag = null;
        hitLine.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
        handlesG.setAttribute('pointer-events', enabled ? 'auto' : 'none');
        if (immediate) gsap.set(handlesG, { opacity: enabled ? 1 : 0 });
        else gsap.to(handlesG, { opacity: enabled ? 1 : 0, duration: 0.24, ease: 'power2.out' });
      },
    };
  };

  // Output cut (Hidden Space, green normal ticks + diamond handles)
  const outCutG = svgEl('g', { class: 'ch3-bal-outcut' }, root);
  const outHalo = svgEl('line', { stroke: '#FFFFFF', 'stroke-width': 6.0, 'stroke-linecap': 'round', 'stroke-opacity': 0.84, 'pointer-events': 'none' }, outCutG);
  const outTicks = svgEl('path', { fill: 'none', stroke: colors.green, 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-opacity': 0.65, 'pointer-events': 'none' }, outCutG);
  const outLine = svgEl('line', { stroke: '#111114', 'stroke-width': 2.8, 'stroke-linecap': 'round', 'pointer-events': 'none' }, outCutG);
  const outHitLine = svgEl('line', { stroke: 'transparent', 'stroke-width': 22, cursor: 'grab' }, outCutG);
  const outHandlesG = svgEl('g', {}, outCutG);

  const mkOutHandle = () => {
    const hg = svgEl('g', { cursor: 'grab' }, outHandlesG);
    svgEl('circle', { cx: 0, cy: 0, r: 15, fill: GREEN_SOFT_FILL, opacity: 0.55 }, hg);
    svgEl('path', { d: diamondPath(0, 0, 9.2), fill: '#FFFFFF', stroke: '#111114', 'stroke-width': 2.3, 'stroke-linejoin': 'round' }, hg);
    svgEl('circle', { cx: 0, cy: 0, r: 2.3, fill: colors.green }, hg);
    const hit = svgEl('circle', { cx: 0, cy: 0, r: 22, fill: 'transparent' }, hg);
    return { hg, hit };
  };
  const outHA = mkOutHandle();
  const outHB = mkOutHandle();

  let outEnabled = true;
  let outDrag: null | { part: 'p1' | 'p2' | 'line'; startPx: Point2D; origA: Point2D; origB: Point2D; sideSign: 1 | -1; fallback: Point2D } = null;

  const startOutDrag = (part: 'p1' | 'p2' | 'line', el: Element, e: PointerEvent) => {
    if (!outEnabled) return;
    e.preventDefault();
    e.stopPropagation();
    markDragInteraction();
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const origA = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, outCut.p1.x, outCut.p1.y);
    const origB = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, outCut.p2.x, outCut.p2.y);
    const len = Math.hypot(origB.x - origA.x, origB.y - origA.y) || 1;
    outDrag = {
      part,
      startPx: pt,
      origA,
      origB,
      sideSign: outCut.sideSign,
      fallback: part === 'p1' ? { x: -(origB.x - origA.x) / len, y: -(origB.y - origA.y) / len } : { x: (origB.x - origA.x) / len, y: (origB.y - origA.y) / len },
    };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    el.setAttribute('cursor', 'grabbing');
  };
  const moveOutDrag = (e: PointerEvent) => {
    if (!outDrag || !outEnabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    if (outDrag.part === 'line') {
      const res = translatePairPx(DUAL_HIDDEN_RECT, outDrag.origA, outDrag.origB, pt.x - outDrag.startPx.x, pt.y - outDrag.startPx.y);
      outCut = { p1: pxToHidden(DUAL_HIDDEN_RECT, curBounds, res.a.x, res.a.y), p2: pxToHidden(DUAL_HIDDEN_RECT, curBounds, res.b.x, res.b.y), sideSign: outDrag.sideSign };
    } else if (outDrag.part === 'p1') {
      const nextA = constrainHandlePx(DUAL_HIDDEN_RECT, pt, outDrag.origB, outDrag.fallback);
      outCut = { p1: pxToHidden(DUAL_HIDDEN_RECT, curBounds, nextA.x, nextA.y), p2: pxToHidden(DUAL_HIDDEN_RECT, curBounds, outDrag.origB.x, outDrag.origB.y), sideSign: outDrag.sideSign };
    } else {
      const nextB = constrainHandlePx(DUAL_HIDDEN_RECT, pt, outDrag.origA, outDrag.fallback);
      outCut = { p1: pxToHidden(DUAL_HIDDEN_RECT, curBounds, outDrag.origA.x, outDrag.origA.y), p2: pxToHidden(DUAL_HIDDEN_RECT, curBounds, nextB.x, nextB.y), sideSign: outDrag.sideSign };
    }
    if (mode === 'train') {
      const raw = rawOutputFromCut(outCut, trainer.weights.v1, trainer.weights.v2);
      trainer.weights.v1 = raw.v1;
      trainer.weights.v2 = raw.v2;
      trainer.weights.c = raw.c;
      resetLocalAdamMoments(trainer);
      isAutoConverged = false;
      syncTrainBtnUi();
    }
    renderAll(false);
  };
  const endOutDrag = (el: Element, e: PointerEvent) => {
    if (!outDrag) return;
    outDrag = null;
    el.setAttribute('cursor', 'grab');
    try { el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  for (const [el, part] of [[outHitLine, 'line'], [outHA.hit, 'p1'], [outHB.hit, 'p2']] as const) {
    el.addEventListener('pointerdown', (e) => startOutDrag(part, el, e as PointerEvent));
    el.addEventListener('pointermove', (e) => moveOutDrag(e as PointerEvent));
    el.addEventListener('pointerup', (e) => endOutDrag(el, e as PointerEvent));
    el.addEventListener('pointercancel', (e) => endOutDrag(el, e as PointerEvent));
  }

  // ── Bottom Bar (Centered Auto-Train Capsule + Flush Continue →) ────────────
  const bottomBarG = svgEl('g', { class: 'ch3-bal-bottom' }, root);

  const trainCapsuleG = svgEl('g', { class: 'ch3-b34-capsule', transform: 'translate(775, 958)' }, bottomBarG);
  gsap.set(trainCapsuleG, { display: 'none' });
  svgEl('rect', { x: 0, y: 0, width: 370, height: 52, rx: 26, fill: '#FFFFFF', stroke: colors.border, 'stroke-width': 1.2, filter: `url(#${shadowId})` }, trainCapsuleG);

  const b34TrainBtnG = svgEl('g', { class: 'ch3-b34-train-btn', cursor: 'pointer', role: 'button', tabindex: '0' }, trainCapsuleG);
  const b34TrainBg = svgEl('rect', { x: 7, y: 7, width: 126, height: 38, rx: 19, fill: '#111114' }, b34TrainBtnG);
  const b34PlayGlyph = svgEl('path', { d: 'M 29 20.5 L 39 26 L 29 31.5 Z', fill: '#FFFFFF' }, b34TrainBtnG);
  const b34PauseGlyph = svgEl('g', {}, b34TrainBtnG);
  svgEl('rect', { x: 28, y: 20.5, width: 3.3, height: 11, rx: 1, fill: '#FFFFFF' }, b34PauseGlyph);
  svgEl('rect', { x: 34.5, y: 20.5, width: 3.3, height: 11, rx: 1, fill: '#FFFFFF' }, b34PauseGlyph);
  gsap.set(b34PauseGlyph, { display: 'none' });
  const b34TrainLbl = svgText('Train', { x: 80, y: 31, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.ui, 'font-size': 14.5, 'font-weight': 600, 'pointer-events': 'none' }, b34TrainBtnG);

  createSvgPillButton(trainCapsuleG, { x: 143, y: 7, width: 96, height: 38, label: 'Step +5', tone: 'outline', fontSize: 13.8, onClick: () => handleManualStep() });
  createSvgPillButton(trainCapsuleG, { x: 249, y: 7, width: 114, height: 38, label: 'Scramble', tone: 'outline', fontSize: 13.8, onClick: () => handleScramble() });

  const continueBtn: SvgButtonHandle = createSvgPillButton(bottomBarG, {
    x: 1608,
    y: 964,
    width: 140,
    height: 42,
    label: 'Continue →',
    tone: 'primary',
    fontSize: 14.5,
    onClick: () => {
      onUserResume?.();
      if (mode === 'linear-wall') {
        if (trioLocked) return;
        onLinearWallPayoff();
      } else if (mode === 'trio') {
        if (trioLocked) return;
        if (trioStageIdx < 1) {
          morphToTrioStage(1);
        } else {
          onTrioComplete();
        }
      } else {
        stopTraining();
        onAutoTrainContinue();
      }
    },
  });

  // ── Shared State ───────────────────────────────────────────────────────────
  let mode: 'linear-wall' | 'trio' | 'train' = 'linear-wall';
  let trioStageIdx: 0 | 1 = 0;
  let trioLocked = false;
  let beat33Dragged = false;
  let beat33BestAcc = 0;
  let actFrom: ActivationId = 'relu';
  let actTo: ActivationId = 'relu';
  const morphAnim = { actT: 1, cx: 1.0, cy: 1.0, half: 1.35 };
  let curBounds: HiddenViewBounds = { cx: 1.0, cy: 1.0, half: 1.35 };
  let cutH1: CutHandles = cloneCut(TRIO_STAGES[0].createStartPose().h1);
  let cutH2: CutHandles = cloneCut(TRIO_STAGES[0].createStartPose().h2);
  let outCut: OutputCutHandles = cloneOutputCut(TRIO_STAGES[0].createStartPose().out);

  let trainAct: TrainActivation = 'relu';
  let scrambleSeed = 1;
  let trainer: AdamTrainerState = createLocalAdamTrainer('relu', 1);
  let isTraining = false;
  let isGlobalPaused = false;
  let isAutoConverged = false;
  let rafId: number | null = null;
  let lastRafMs = 0;
  let stepAccum = 0;
  let morphTween: gsap.core.Tween | null = null;
  let cachedCorrect: boolean[] | null = null;
  let latestPct = 68;

  const cutH1View = makeInputCutView('h₁', colors.cobalt, COBALT_SOFT_FILL, () => cutH1, (next) => {
    cutH1 = next;
    if (mode === 'train') {
      const raw = rawNeuronFromCut(cutH1, trainer.weights.w11, trainer.weights.w12);
      trainer.weights.w11 = raw.w1;
      trainer.weights.w12 = raw.w2;
      trainer.weights.b1 = raw.b;
      resetLocalAdamMoments(trainer);
      isAutoConverged = false;
      syncTrainBtnUi();
    }
    renderAll(false);
  });

  const cutH2View = makeInputCutView('h₂', VIOLET, VIOLET_SOFT_FILL, () => cutH2, (next) => {
    cutH2 = next;
    if (mode === 'train') {
      const raw = rawNeuronFromCut(cutH2, trainer.weights.w21, trainer.weights.w22);
      trainer.weights.w21 = raw.w1;
      trainer.weights.w22 = raw.w2;
      trainer.weights.b2 = raw.b;
      resetLocalAdamMoments(trainer);
      isAutoConverged = false;
      syncTrainBtnUi();
    }
    renderAll(false);
  });

  const setAllCutsInteractive = (enabled: boolean, immediate = false) => {
    cutH1View.setInteractive(enabled, immediate);
    cutH2View.setInteractive(enabled, immediate);
    outEnabled = enabled;
    if (!enabled) outDrag = null;
    outHitLine.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
    outHandlesG.setAttribute('pointer-events', enabled ? 'auto' : 'none');
    if (immediate) gsap.set(outHandlesG, { opacity: enabled ? 1 : 0 });
    else gsap.to(outHandlesG, { opacity: enabled ? 1 : 0, duration: 0.24, ease: 'power2.out' });
  };

  const syncTrioChips = (activeIdx: number, allDone = false) => {
    FOLD_STAGES.forEach((st, idx) => {
      const isActive = !allDone && idx === activeIdx;
      const isDone = allDone || idx < activeIdx;
      chipDots[idx].setAttribute('fill', isActive ? st.accent : isDone ? colors.green : colors.borderStrong);
      chipTexts[idx].setAttribute('fill', isActive ? colors.textPrimary : isDone ? colors.green : colors.textSubtle);
    });
  };

  const syncTrainBtnUi = () => {
    const running = isTraining && !isGlobalPaused;
    b34TrainBg.setAttribute('fill', running ? '#0D9488' : '#111114');
    gsap.set(b34PlayGlyph, { display: running ? 'none' : '' });
    gsap.set(b34PauseGlyph, { display: running ? '' : 'none' });
    b34TrainLbl.textContent = running ? 'Pause' : isAutoConverged ? 'Retrain' : 'Train';
  };

  const syncTrainActUi = (immediate = false) => {
    const targetX = trainAct === 'relu' ? 3 : 3 + actSegW;
    if (immediate) {
      gsap.killTweensOf(trainActBg);
      trainActBg.setAttribute('x', targetX.toFixed(1));
    } else {
      gsap.to(trainActBg, { attr: { x: targetX }, duration: 0.22, ease: 'power3.out' });
    }
    trainActLabels.forEach((el, id) => el.setAttribute('fill', id === trainAct ? '#FFFFFF' : colors.textMuted));
    trainActItems.forEach((el, id) => el.setAttribute('aria-checked', id === trainAct ? 'true' : 'false'));
  };

  const renderAll = (resyncHandlesFromWeights: boolean) => {
    let h1: HiddenNeuronWeights;
    let h2: HiddenNeuronWeights;
    let outSep: OutputSeparator;
    let evalPhi: (x: number) => number;
    let scoreOf: (a1: number, a2: number) => number;

    if (mode === 'trio' || mode === 'linear-wall') {
      curBounds = { cx: morphAnim.cx, cy: morphAnim.cy, half: morphAnim.half };
      h1 = weightsFromCut(cutH1);
      h2 = weightsFromCut(cutH2);
      outSep = separatorFromOutputCut(outCut);
      evalPhi = (x: number) => evalCh3BlendedActivation(actFrom, actTo, morphAnim.actT, x);
      scoreOf = (a1, a2) => outSep.v1 * a1 + outSep.v2 * a2 + outSep.c;
    } else {
      h1 = hiddenNeuronFromRaw(trainer.weights.w11, trainer.weights.w12, trainer.weights.b1);
      h2 = hiddenNeuronFromRaw(trainer.weights.w21, trainer.weights.w22, trainer.weights.b2);
      outSep = outputSeparatorFromRaw(trainer.weights.v1, trainer.weights.v2, trainer.weights.c);
      evalPhi = (x: number) => evalLocalPhi(trainAct, x);
      scoreOf = (a1, a2) => trainer.weights.v1 * a1 + trainer.weights.v2 * a2 + trainer.weights.c;
      if (resyncHandlesFromWeights) {
        cutH1 = cutHandlesFromNeuron(h1);
        cutH2 = cutHandlesFromNeuron(h2);
        outCut = outputCutHandlesFromSep(outSep, curBounds);
      }
    }

    const { goodLoops, boundarySegs } = computeProjectedDecision(h1, h2, outSep, evalPhi);
    const loopParts: string[] = [];
    for (let i = 0; i < goodLoops.length; i++) {
      const segs = goodLoops[i].map((v, j) => {
        const p = uvToPx(DUAL_INPUT_RECT, v.u, v.v);
        return `${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      });
      loopParts.push(segs.join(' ') + ' Z');
    }
    const goodD = loopParts.join(' ');
    inGoodPath.setAttribute('d', goodD);
    inPoorPath.setAttribute('d', goodD ? `${outerInputBoxCmd} ${goodD}` : outerInputBoxCmd);

    inBoundaryPath.setAttribute(
      'd',
      boundarySegs
        .map(([a, b]) => {
          const pa = uvToPx(DUAL_INPUT_RECT, a.u, a.v);
          const pb = uvToPx(DUAL_INPUT_RECT, b.u, b.v);
          return `M ${pa.x.toFixed(1)} ${pa.y.toFixed(1)} L ${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`;
        })
        .join(' ')
    );

    cutH1View.update(cutH1, h1);
    cutH2View.update(cutH2, h2);

    updateHiddenAxes(curBounds);
    const z0 = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, 0, 0);
    zeroXLine.setAttribute('x1', z0.x.toFixed(1));
    zeroXLine.setAttribute('y1', DUAL_HIDDEN_RECT.yTop.toFixed(1));
    zeroXLine.setAttribute('x2', z0.x.toFixed(1));
    zeroXLine.setAttribute('y2', DUAL_HIDDEN_RECT.oy.toFixed(1));
    zeroYLine.setAttribute('x1', DUAL_HIDDEN_RECT.ox.toFixed(1));
    zeroYLine.setAttribute('y1', z0.y.toFixed(1));
    zeroYLine.setAttribute('x2', DUAL_HIDDEN_RECT.xEnd.toFixed(1));
    zeroYLine.setAttribute('y2', z0.y.toFixed(1));

    hidGoodPoly.setAttribute('d', clipHiddenHalfPlanePath(DUAL_HIDDEN_RECT, curBounds, outSep, 1));
    hidPoorPoly.setAttribute('d', clipHiddenHalfPlanePath(DUAL_HIDDEN_RECT, curBounds, outSep, -1));

    let mIdx = 0;
    for (let i = 0; i < GRID_STEPS; i++) {
      const val = -1 + (2 * i) / (GRID_STEPS - 1);
      for (const isU of [true, false]) {
        const pts = sampleWarpedGridLine(isU, val, h1, h2, evalPhi);
        meshEls[mIdx++].setAttribute(
          'd',
          pts
            .map((pt, j) => {
              const p = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, pt.x, pt.y);
              return `${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
            })
            .join(' ')
        );
      }
    }
    const mkCrease = (pts: Point2D[]) =>
      pts.length < 2
        ? ''
        : pts
            .map((pt, j) => {
              const p = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, pt.x, pt.y);
              return `${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
            })
            .join(' ');
    crease1El.setAttribute('d', mkCrease(sampleCreaseCurve(h1, h1, h2, evalPhi)));
    crease2El.setAttribute('d', mkCrease(sampleCreaseCurve(h2, h1, h2, evalPhi)));

    const p0x = -outSep.c * outSep.v1;
    const p0y = -outSep.c * outSep.v2;
    const clipped = clipLineToBox(
      p0x,
      p0y,
      outSep.v2,
      -outSep.v1,
      curBounds.cx - curBounds.half,
      curBounds.cx + curBounds.half,
      curBounds.cy - curBounds.half,
      curBounds.cy + curBounds.half
    );
    if (clipped) {
      const a = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, p0x + clipped.tMin * outSep.v2, p0y - clipped.tMin * outSep.v1);
      const b = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, p0x + clipped.tMax * outSep.v2, p0y - clipped.tMax * outSep.v1);
      for (const l of [outHalo, outLine, outHitLine]) {
        l.setAttribute('x1', a.x.toFixed(1));
        l.setAttribute('y1', a.y.toFixed(1));
        l.setAttribute('x2', b.x.toFixed(1));
        l.setAttribute('y2', b.y.toFixed(1));
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const rawNx = outSep.v1;
      const rawNy = -outSep.v2;
      const nLen = Math.hypot(rawNx, rawNy) || 1;
      outTicks.setAttribute('d', buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len));
    }
    const op1 = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, outCut.p1.x, outCut.p1.y);
    const op2 = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, outCut.p2.x, outCut.p2.y);
    setTransform(outHA.hg, op1.x, op1.y, 1);
    setTransform(outHB.hg, op2.x, op2.y, 1);

    const forceAll = cachedCorrect === null;
    if (!cachedCorrect) cachedCorrect = new Array(BALANCE_BAND_POINTS.length).fill(false);
    let correctCount = 0;
    for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
      const pt = BALANCE_BAND_POINTS[i];
      const a1 = evalPhi(h1.w1 * pt.u + h1.w2 * pt.v + h1.b);
      const a2 = evalPhi(h2.w1 * pt.u + h2.w2 * pt.v + h2.b);
      const hp = hiddenToPx(DUAL_HIDDEN_RECT, curBounds, a1, a2);
      setTransform(hidDotWraps[i], hp.x, hp.y, 1);
      const ok = (scoreOf(a1, a2) >= 0) === pt.isGood;
      if (ok) correctCount++;
      if (forceAll || cachedCorrect[i] !== ok) {
        const op = ok ? '1' : MISS_OPACITY;
        inDotEls[i].style.opacity = op;
        hidDotEls[i].style.opacity = op;
        cachedCorrect[i] = ok;
      }
    }

    const total = BALANCE_BAND_POINTS.length;
    const pct = Math.round((correctCount / total) * 100);
    latestPct = pct;
    if (mode === 'trio' && beat33Dragged && pct > beat33BestAcc) {
      beat33BestAcc = pct;
    }

    accPctText.textContent = `${pct}%`;
    accCountText.textContent = `${correctCount} / ${total}`;
    const solved = pct >= SOLVED_THRESHOLD_PCT;
    accPctText.setAttribute('fill', solved ? colors.green : colors.textPrimary);
    accBadgeBg.setAttribute('stroke', solved ? 'rgba(22, 163, 74, 0.42)' : colors.border);

    if (mode === 'trio' && !trioLocked) {
      continueBtn.setTone(solved ? 'success' : 'primary');
    } else if (mode === 'linear-wall' && !trioLocked) {
      continueBtn.setTone('primary');
    } else if (mode === 'train') {
      b34LossText.textContent = trainer.metrics.loss.toFixed(2);
      continueBtn.setTone(correctCount === total ? 'success' : 'primary');
    }
  };

  // ── Fold Stage Morphing (ReLU -> tanh) ─────────────────────────────────────
  const alignOutputSide = (fromOut: OutputCutHandles, targetSign: 1 | -1): OutputCutHandles =>
    fromOut.sideSign === targetSign
      ? cloneOutputCut(fromOut)
      : { p1: { ...fromOut.p2 }, p2: { ...fromOut.p1 }, sideSign: targetSign };

  const morphToTrioStage = (nextIdx: 0 | 1) => {
    morphTween?.kill();
    const spec = FOLD_STAGES[nextIdx];
    const prevAct = actTo;
    trioStageIdx = nextIdx;
    const startH1 = cloneCut(cutH1);
    const startH2 = cloneCut(cutH2);
    const targetPose = spec.createStartPose();
    const startOut = alignOutputSide(outCut, targetPose.out.sideSign);
    const startB = { ...curBounds };

    actFrom = prevAct;
    actTo = spec.activation;
    morphAnim.actT = 0;

    syncTrioChips(nextIdx, false);
    hiddenSubtitle.textContent = 'h₁ × h₂';
    onTrioStageChange(nextIdx);

    const p = { t: 0 };
    morphTween = gsap.to(p, {
      t: 1,
      duration: 0.52,
      ease: 'power3.inOut',
      onUpdate: () => {
        const t = p.t;
        morphAnim.actT = t;
        morphAnim.cx = lerp(startB.cx, spec.bounds.cx, t);
        morphAnim.cy = lerp(startB.cy, spec.bounds.cy, t);
        morphAnim.half = lerp(startB.half, spec.bounds.half, t);
        cutH1 = {
          p1: { u: lerp(startH1.p1.u, targetPose.h1.p1.u, t), v: lerp(startH1.p1.v, targetPose.h1.p1.v, t) },
          p2: { u: lerp(startH1.p2.u, targetPose.h1.p2.u, t), v: lerp(startH1.p2.v, targetPose.h1.p2.v, t) },
          sideSign: targetPose.h1.sideSign,
        };
        cutH2 = {
          p1: { u: lerp(startH2.p1.u, targetPose.h2.p1.u, t), v: lerp(startH2.p1.v, targetPose.h2.p1.v, t) },
          p2: { u: lerp(startH2.p2.u, targetPose.h2.p2.u, t), v: lerp(startH2.p2.v, targetPose.h2.p2.v, t) },
          sideSign: targetPose.h2.sideSign,
        };
        outCut = {
          p1: { x: lerp(startOut.p1.x, targetPose.out.p1.x, t), y: lerp(startOut.p1.y, targetPose.out.p1.y, t) },
          p2: { x: lerp(startOut.p2.x, targetPose.out.p2.x, t), y: lerp(startOut.p2.y, targetPose.out.p2.y, t) },
          sideSign: targetPose.out.sideSign,
        };
        renderAll(false);
      },
      onComplete: () => {
        actFrom = spec.activation;
        morphAnim.actT = 1;
        renderAll(false);
      },
    });
  };

  const resetCurrentStage = () => {
    morphTween?.kill();
    const spec = mode === 'linear-wall' ? LINEAR_WALL_STAGE : FOLD_STAGES[trioStageIdx];
    const targetPose = spec.createStartPose();
    const startH1 = cloneCut(cutH1);
    const startH2 = cloneCut(cutH2);
    const startOut = alignOutputSide(outCut, targetPose.out.sideSign);
    const p = { t: 0 };
    morphTween = gsap.to(p, {
      t: 1,
      duration: 0.32,
      ease: 'power3.out',
      onUpdate: () => {
        const t = p.t;
        cutH1 = {
          p1: { u: lerp(startH1.p1.u, targetPose.h1.p1.u, t), v: lerp(startH1.p1.v, targetPose.h1.p1.v, t) },
          p2: { u: lerp(startH1.p2.u, targetPose.h1.p2.u, t), v: lerp(startH1.p2.v, targetPose.h1.p2.v, t) },
          sideSign: targetPose.h1.sideSign,
        };
        cutH2 = {
          p1: { u: lerp(startH2.p1.u, targetPose.h2.p1.u, t), v: lerp(startH2.p1.v, targetPose.h2.p1.v, t) },
          p2: { u: lerp(startH2.p2.u, targetPose.h2.p2.u, t), v: lerp(startH2.p2.v, targetPose.h2.p2.v, t) },
          sideSign: targetPose.h2.sideSign,
        };
        outCut = {
          p1: { x: lerp(startOut.p1.x, targetPose.out.p1.x, t), y: lerp(startOut.p1.y, targetPose.out.p1.y, t) },
          p2: { x: lerp(startOut.p2.x, targetPose.out.p2.x, t), y: lerp(startOut.p2.y, targetPose.out.p2.y, t) },
          sideSign: targetPose.out.sideSign,
        };
        renderAll(false);
      },
    });
  };

  // ── Auto-Train Loop (Beat 3.4) ─────────────────────────────────────────────
  const stopTraining = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    isTraining = false;
    stepAccum = 0;
    syncTrainBtnUi();
    if (mode === 'train') setAllCutsInteractive(true, false);
  };

  const tickTrain = (nowMs: number) => {
    if (!isTraining || mode !== 'train' || isGlobalPaused) {
      rafId = null;
      return;
    }
    const dtSec = lastRafMs > 0 ? Math.min(0.05, (nowMs - lastRafMs) / 1000) : 1 / 60;
    lastRafMs = nowMs;
    stepAccum += dtSec * TARGET_STEPS_PER_SEC;
    const stepsToRun = Math.min(3, Math.floor(stepAccum));
    if (stepsToRun > 0) {
      stepAccum -= stepsToRun;
      const m = stepLocalAdam(trainer, stepsToRun);
      const targetB = computeTargetHiddenBounds(trainAct, trainer.weights);
      curBounds = {
        cx: lerp(curBounds.cx, targetB.cx, 0.16),
        cy: lerp(curBounds.cy, targetB.cy, 0.16),
        half: lerp(curBounds.half, targetB.half, 0.16),
      };
      renderAll(true);
      if (m.correctCount === m.total && m.loss < CONVERGED_LOSS_THRESHOLD) {
        isAutoConverged = true;
        stopTraining();
        return;
      }
    }
    rafId = requestAnimationFrame(tickTrain);
  };

  const startTraining = () => {
    if (mode !== 'train') return;
    onUserResume?.();
    if (morphTween) {
      morphTween.kill();
      morphTween = null;
      trainer = createLocalAdamTrainer(trainAct, scrambleSeed, cloneWeights(trainer.weights));
    }
    if (isAutoConverged && trainer.metrics.correctCount === trainer.metrics.total && trainer.metrics.loss < CONVERGED_LOSS_THRESHOLD) {
      scrambleSeed += 1;
      trainer = createLocalAdamTrainer(trainAct, scrambleSeed);
      curBounds = computeTargetHiddenBounds(trainAct, trainer.weights);
      cachedCorrect = null;
      isAutoConverged = false;
      renderAll(true);
    }
    isTraining = true;
    lastRafMs = 0;
    stepAccum = 1;
    syncTrainBtnUi();
    setAllCutsInteractive(false, false);
    if (!isGlobalPaused && rafId === null) {
      rafId = requestAnimationFrame(tickTrain);
    }
  };

  const toggleTraining = () => {
    if (mode !== 'train') return;
    if (isTraining) stopTraining();
    else startTraining();
  };

  const handleManualStep = () => {
    if (mode !== 'train') return;
    onUserResume?.();
    if (isTraining) stopTraining();
    if (morphTween) {
      morphTween.kill();
      morphTween = null;
      trainer = createLocalAdamTrainer(trainAct, scrambleSeed, cloneWeights(trainer.weights));
    }
    isAutoConverged = false;
    const m = stepLocalAdam(trainer, MANUAL_STEP_NUDGE);
    if (m.correctCount === m.total && m.loss < CONVERGED_LOSS_THRESHOLD) {
      isAutoConverged = true;
    }
    syncTrainBtnUi();
    const targetB = computeTargetHiddenBounds(trainAct, trainer.weights);
    curBounds = {
      cx: lerp(curBounds.cx, targetB.cx, 0.45),
      cy: lerp(curBounds.cy, targetB.cy, 0.45),
      half: lerp(curBounds.half, targetB.half, 0.45),
    };
    renderAll(true);
  };

  const tweenTrainWeights = (nextAct: TrainActivation, nextW: MlpWeights, dur: number) => {
    morphTween?.kill();
    const startW = cloneWeights(trainer.weights);
    const startB = { ...curBounds };
    const targetB = computeTargetHiddenBounds(nextAct, nextW);
    trainAct = nextAct;
    isAutoConverged = false;
    hiddenSubtitle.textContent = 'h₁ × h₂';
    syncTrainActUi(false);
    syncTrainBtnUi();
    trainer = createLocalAdamTrainer(nextAct, scrambleSeed, nextW);
    const p = { t: 0 };
    morphTween = gsap.to(p, {
      t: 1,
      duration: dur,
      ease: 'power3.out',
      onUpdate: () => {
        const t = p.t;
        trainer.weights.w11 = lerp(startW.w11, nextW.w11, t);
        trainer.weights.w12 = lerp(startW.w12, nextW.w12, t);
        trainer.weights.b1 = lerp(startW.b1, nextW.b1, t);
        trainer.weights.w21 = lerp(startW.w21, nextW.w21, t);
        trainer.weights.w22 = lerp(startW.w22, nextW.w22, t);
        trainer.weights.b2 = lerp(startW.b2, nextW.b2, t);
        trainer.weights.v1 = lerp(startW.v1, nextW.v1, t);
        trainer.weights.v2 = lerp(startW.v2, nextW.v2, t);
        trainer.weights.c = lerp(startW.c, nextW.c, t);
        curBounds = { cx: lerp(startB.cx, targetB.cx, t), cy: lerp(startB.cy, targetB.cy, t), half: lerp(startB.half, targetB.half, t) };
        renderAll(true);
      },
      onComplete: () => {
        morphTween = null;
        trainer = createLocalAdamTrainer(nextAct, scrambleSeed, nextW);
        curBounds = { ...targetB };
        isAutoConverged = false;
        syncTrainBtnUi();
        renderAll(true);
      },
    });
  };

  const handleScramble = () => {
    if (mode !== 'train') return;
    onUserResume?.();
    if (isTraining) stopTraining();
    scrambleSeed += 1;
    tweenTrainWeights(trainAct, createLocalScrambledWeights(trainAct, scrambleSeed), 0.3);
  };

  const switchTrainActivation = (next: TrainActivation) => {
    onUserResume?.();
    if (isTraining) stopTraining();
    scrambleSeed += 1;
    tweenTrainWeights(next, createLocalScrambledWeights(next, scrambleSeed), 0.36);
  };

  b34TrainBtnG.addEventListener('click', () => {
    (b34TrainBtnG as unknown as HTMLElement).blur?.();
    toggleTraining();
  });
  b34TrainBtnG.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      toggleTraining();
    }
  });

  return {
    root,
    enterLinearWallMode(immediate = false) {
      stopTraining();
      morphTween?.kill();
      morphTween = null;
      mode = 'linear-wall';
      trioLocked = false;
      cachedCorrect = null;

      const s = LINEAR_WALL_STAGE;
      const pose0 = s.createStartPose();
      actFrom = 'linear';
      actTo = 'linear';
      morphAnim.actT = 1;
      morphAnim.cx = s.bounds.cx;
      morphAnim.cy = s.bounds.cy;
      morphAnim.half = s.bounds.half;
      curBounds = { ...s.bounds };
      cutH1 = cloneCut(pose0.h1);
      cutH2 = cloneCut(pose0.h2);
      outCut = cloneOutputCut(pose0.out);

      gsap.set(trioTopG, { display: '', opacity: 1 });
      gsap.set(foldStepperG, { display: 'none' });
      gsap.set(trainTopG, { display: 'none' });
      gsap.set(trainCapsuleG, { display: 'none' });
      setTransform(accBadgeG, 1456, ctrlY, 1);
      trioResetBtn.setVisible(true);
      continueBtn.setVisible(true);
      continueBtn.setTone('primary');
      hiddenSubtitle.textContent = 'h₁ × h₂';
      setAllCutsInteractive(true, immediate);
      renderAll(false);
    },
    lockForLinearPayoff() {
      morphTween?.kill();
      morphTween = null;
      trioLocked = true;
      setAllCutsInteractive(false, false);
      trioResetBtn.setVisible(false);
      continueBtn.setVisible(false);
    },
    enterTrioMode(immediate = false) {
      stopTraining();
      morphTween?.kill();
      morphTween = null;
      mode = 'trio';
      trioStageIdx = 0;
      trioLocked = false;
      beat33Dragged = false;
      beat33BestAcc = 0;
      cachedCorrect = null;

      const s0 = FOLD_STAGES[0];
      const pose0 = s0.createStartPose();
      actFrom = s0.activation;
      actTo = s0.activation;
      morphAnim.actT = 1;
      morphAnim.cx = s0.bounds.cx;
      morphAnim.cy = s0.bounds.cy;
      morphAnim.half = s0.bounds.half;
      curBounds = { ...s0.bounds };
      cutH1 = cloneCut(pose0.h1);
      cutH2 = cloneCut(pose0.h2);
      outCut = cloneOutputCut(pose0.out);

      gsap.set(trioTopG, { display: '', opacity: 1 });
      gsap.set(foldStepperG, { display: '' });
      gsap.set(trainTopG, { display: 'none' });
      gsap.set(trainCapsuleG, { display: 'none' });
      setTransform(accBadgeG, 1456, ctrlY, 1);
      trioResetBtn.setVisible(true);
      continueBtn.setVisible(true);
      continueBtn.setTone('primary');
      syncTrioChips(0, false);
      hiddenSubtitle.textContent = 'h₁ × h₂';
      setAllCutsInteractive(true, immediate);
      renderAll(false);
    },
    enterAutoTrainMode(animateScramble = false) {
      stopTraining();
      morphTween?.kill();
      morphTween = null;
      mode = 'train';
      trioLocked = false;
      trainAct = 'relu';
      scrambleSeed = 1;
      isAutoConverged = false;
      cachedCorrect = null;

      const nextW = createLocalScrambledWeights(trainAct, scrambleSeed);
      gsap.set(trioTopG, { display: 'none' });
      gsap.set(trainTopG, { display: '', opacity: 1 });
      gsap.set(trainCapsuleG, { display: '', opacity: 1 });
      setTransform(accBadgeG, 1552, ctrlY, 1);
      continueBtn.setVisible(true);
      continueBtn.setTone('primary');
      hiddenSubtitle.textContent = 'h₁ × h₂';
      syncTrainActUi(true);
      syncTrainBtnUi();
      setAllCutsInteractive(true, true);

      if (animateScramble) {
        tweenTrainWeights(trainAct, nextW, 0.38);
      } else {
        trainer = createLocalAdamTrainer(trainAct, scrambleSeed, nextW);
        curBounds = computeTargetHiddenBounds(trainAct, trainer.weights);
        renderAll(true);
      }
    },
    didLearnerFoldBand() {
      return beat33Dragged && beat33BestAcc >= 90;
    },
    setGlobalPaused(paused: boolean) {
      isGlobalPaused = paused;
      syncTrainBtnUi();
      if (paused) {
        morphTween?.pause();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else {
        morphTween?.resume();
        if (isTraining && mode === 'train' && rafId === null) {
          lastRafMs = 0;
          rafId = requestAnimationFrame(tickTrain);
        }
      }
    },
    stopTraining,
    getAccuracyPct() {
      return latestPct;
    },
    destroy() {
      stopTraining();
      morphTween?.kill();
      root.remove();
    },
  };
}
