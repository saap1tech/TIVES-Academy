import {
  BALANCE_BAND_POINTS,
  clamp,
  clipLineToBox,
  lerp,
  type BalanceFarmPoint,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type OutputSeparator,
  type Point2D,
} from './spaceFolding';

export type TrainActivation = 'relu' | 'tanh';

export interface MlpWeights {
  w11: number;
  w12: number;
  b1: number;
  w21: number;
  w22: number;
  b2: number;
  v1: number;
  v2: number;
  c: number;
}

export interface OutputCutHandles {
  p1: Point2D;
  p2: Point2D;
  sideSign: 1 | -1;
}

export interface EvalMetrics {
  loss: number;
  dataLoss: number;
  correctCount: number;
  total: number;
  pct: number;
}

export interface AdamTrainerState {
  activation: TrainActivation;
  weights: MlpWeights;
  m: Float64Array; // 9 first-moment estimates
  v: Float64Array; // 9 second-moment estimates
  adamT: number; // Adam bias-correction step counter (resets on manual drag)
  step: number; // Total visible optimization steps since scramble
  lossHistory: number[];
  metrics: EvalMetrics;
}

export interface AdamHyperparams {
  lr: number;
  beta1: number;
  beta2: number;
  eps: number;
  l2: number;
}

export const DEFAULT_ADAM_PARAMS: Record<TrainActivation, AdamHyperparams> = {
  relu: {
    lr: 0.028,
    beta1: 0.9,
    beta2: 0.999,
    eps: 1e-8,
    l2: 1e-4,
  },
  tanh: {
    lr: 0.032,
    beta1: 0.9,
    beta2: 0.999,
    eps: 1e-8,
    l2: 1e-4,
  },
};

export const TANH_SLOPE = 1.45;

// ── Deterministic PRNG ───────────────────────────────────────────────────────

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

// ── Activation & Analytical Derivative ───────────────────────────────────────

export function evalTrainPhi(activation: TrainActivation, z: number): number {
  if (activation === 'relu') return z > 0 ? z : 0;
  return Math.tanh(z * TANH_SLOPE);
}

function evalTrainPhiDeriv(activation: TrainActivation, z: number, a: number): number {
  if (activation === 'relu') return z > 0 ? 1 : 0;
  return TANH_SLOPE * (1 - a * a);
}

function sigmoid(x: number): number {
  if (x >= 0) {
    const e = Math.exp(-x);
    return 1 / (1 + e);
  }
  const e = Math.exp(x);
  return e / (1 + e);
}

// ── Weights <-> Geometry Conversions ─────────────────────────────────────────

export function cloneWeights(w: MlpWeights): MlpWeights {
  return {
    w11: w.w11,
    w12: w.w12,
    b1: w.b1,
    w21: w.w21,
    w22: w.w22,
    b2: w.b2,
    v1: w.v1,
    v2: w.v2,
    c: w.c,
  };
}

export function hiddenNeuronFromRaw(w1: number, w2: number, b: number): HiddenNeuronWeights {
  const mag = Math.hypot(w1, w2);
  const safeMag = mag > 1e-6 ? mag : 1;
  const nu = mag > 1e-6 ? w1 / safeMag : Math.SQRT1_2;
  const nv = mag > 1e-6 ? w2 / safeMag : Math.SQRT1_2;
  const tu = nv;
  const tv = -nu;
  const bUnit = b / safeMag;
  return { w1, w2, b, nu, nv, tu, tv, bUnit };
}

export function outputSeparatorFromRaw(v1: number, v2: number, c: number): OutputSeparator {
  const mag = Math.hypot(v1, v2);
  if (!Number.isFinite(mag) || mag < 1e-6) {
    return { v1: Math.SQRT1_2, v2: Math.SQRT1_2, c: 0, degenerate: true };
  }
  return {
    v1: v1 / mag,
    v2: v2 / mag,
    c: c / mag,
    degenerate: false,
  };
}

/** Place two clean handles along a hidden neuron's z = 0 line inside [-0.84, 0.84]² */
export function cutHandlesFromNeuron(w: HiddenNeuronWeights): CutHandles {
  const bound = 0.84;
  const p0u = -w.bUnit * w.nu;
  const p0v = -w.bUnit * w.nv;
  const clipped = clipLineToBox(p0u, p0v, w.tu, w.tv, -bound, bound, -bound, bound);
  if (clipped && clipped.tMax - clipped.tMin > 0.24) {
    const t1 = lerp(clipped.tMin, clipped.tMax, 0.24);
    const t2 = lerp(clipped.tMin, clipped.tMax, 0.76);
    return {
      p1: { u: p0u + t1 * w.tu, v: p0v + t1 * w.tv },
      p2: { u: p0u + t2 * w.tu, v: p0v + t2 * w.tv },
      sideSign: 1,
    };
  }
  // Fallback when line sits outside inner box
  const cu = clamp(p0u, -0.55, 0.55);
  const cv = clamp(p0v, -0.55, 0.55);
  return {
    p1: { u: clamp(cu - 0.3 * w.tu, -bound, bound), v: clamp(cv - 0.3 * w.tv, -bound, bound) },
    p2: { u: clamp(cu + 0.3 * w.tu, -bound, bound), v: clamp(cv + 0.3 * w.tv, -bound, bound) },
    sideSign: 1,
  };
}

/** Update raw hidden neuron weights from a manual cut drag while preserving magnitude */
export function rawNeuronFromCut(
  cut: CutHandles,
  prevW1: number,
  prevW2: number
): { w1: number; w2: number; b: number } {
  const du = cut.p2.u - cut.p1.u;
  const dv = cut.p2.v - cut.p1.v;
  const len = Math.hypot(du, dv) || 1e-6;
  const tu = du / len;
  const tv = dv / len;
  const nu = -tv * cut.sideSign;
  const nv = tu * cut.sideSign;
  const bUnit = -(nu * cut.p1.u + nv * cut.p1.v);
  const mag = clamp(Math.hypot(prevW1, prevW2), 0.9, 3.8);
  return {
    w1: nu * mag,
    w2: nv * mag,
    b: bUnit * mag,
  };
}

/** Place two clean diamond handles along the output cut inside Hidden Space bounds */
export function outputCutHandlesFromSep(
  sep: OutputSeparator,
  bounds: HiddenViewBounds
): OutputCutHandles {
  const inset = bounds.half * 0.14;
  const minX = bounds.cx - bounds.half + inset;
  const maxX = bounds.cx + bounds.half - inset;
  const minY = bounds.cy - bounds.half + inset;
  const maxY = bounds.cy + bounds.half - inset;

  const p0x = -sep.c * sep.v1;
  const p0y = -sep.c * sep.v2;
  // Tangent tx = v2, ty = -v1 gives (-ty, tx) = (v1, v2) when sideSign = +1
  const tx = sep.v2;
  const ty = -sep.v1;
  const clipped = clipLineToBox(p0x, p0y, tx, ty, minX, maxX, minY, maxY);
  if (clipped && clipped.tMax - clipped.tMin > bounds.half * 0.26) {
    const t1 = lerp(clipped.tMin, clipped.tMax, 0.24);
    const t2 = lerp(clipped.tMin, clipped.tMax, 0.76);
    return {
      p1: { x: p0x + t1 * tx, y: p0y + t1 * ty },
      p2: { x: p0x + t2 * tx, y: p0y + t2 * ty },
      sideSign: 1,
    };
  }
  const cx = clamp(p0x, minX + bounds.half * 0.2, maxX - bounds.half * 0.2);
  const cy = clamp(p0y, minY + bounds.half * 0.2, maxY - bounds.half * 0.2);
  const span = bounds.half * 0.35;
  return {
    p1: { x: clamp(cx - span * tx, minX, maxX), y: clamp(cy - span * ty, minY, maxY) },
    p2: { x: clamp(cx + span * tx, minX, maxX), y: clamp(cy + span * ty, minY, maxY) },
    sideSign: 1,
  };
}

/** Update raw output weights from a manual output-cut drag while preserving magnitude */
export function rawOutputFromCut(
  out: OutputCutHandles,
  prevV1: number,
  prevV2: number
): { v1: number; v2: number; c: number } {
  const dx = out.p2.x - out.p1.x;
  const dy = out.p2.y - out.p1.y;
  const len = Math.hypot(dx, dy) || 1e-6;
  const tx = dx / len;
  const ty = dy / len;
  const v1u = -ty * out.sideSign;
  const v2u = tx * out.sideSign;
  const cu = -(v1u * out.p1.x + v2u * out.p1.y);
  const mag = clamp(Math.hypot(prevV1, prevV2), 1.2, 6.5);
  return {
    v1: v1u * mag,
    v2: v2u * mag,
    c: cu * mag,
  };
}

// ── Forward Pass & Exact Analytical Backpropagation ──────────────────────────

export function evaluateMlp(
  weights: MlpWeights,
  activation: TrainActivation,
  points: readonly BalanceFarmPoint[] = BALANCE_BAND_POINTS,
  l2 = DEFAULT_ADAM_PARAMS[activation].l2
): EvalMetrics {
  const n = points.length;
  let dataLoss = 0;
  let correctCount = 0;

  const { w11, w12, b1, w21, w22, b2, v1, v2, c } = weights;

  for (let i = 0; i < n; i++) {
    const pt = points[i];
    const z1 = w11 * pt.u + w12 * pt.v + b1;
    const z2 = w21 * pt.u + w22 * pt.v + b2;
    const a1 = evalTrainPhi(activation, z1);
    const a2 = evalTrainPhi(activation, z2);
    const logit = v1 * a1 + v2 * a2 + c;
    const y = pt.isGood ? 1 : 0;

    // Numerically stable binary cross-entropy: max(logit, 0) - logit * y + log(1 + exp(-|logit|))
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

const GRAD_BUF = new Float64Array(9);

export function stepAdam(
  state: AdamTrainerState,
  steps = 1,
  points: readonly BalanceFarmPoint[] = BALANCE_BAND_POINTS
): EvalMetrics {
  const hp = DEFAULT_ADAM_PARAMS[state.activation];
  const { lr, beta1, beta2, eps, l2 } = hp;
  const n = points.length;
  const invN = 1 / n;
  const act = state.activation;
  const w = state.weights;

  let lastMetrics: EvalMetrics = state.metrics;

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
      const pt = points[i];
      const u = pt.u;
      const v = pt.v;
      const y = pt.isGood ? 1 : 0;

      const z1 = w.w11 * u + w.w12 * v + w.b1;
      const z2 = w.w21 * u + w.w22 * v + w.b2;
      const a1 = evalTrainPhi(act, z1);
      const a2 = evalTrainPhi(act, z2);
      const logit = w.v1 * a1 + w.v2 * a2 + w.c;
      const p = sigmoid(logit);

      const dLogit = (p - y) * invN;

      gV1 += dLogit * a1;
      gV2 += dLogit * a2;
      gC += dLogit;

      const dZ1 = dLogit * w.v1 * evalTrainPhiDeriv(act, z1, a1);
      const dZ2 = dLogit * w.v2 * evalTrainPhiDeriv(act, z2, a2);

      gW11 += dZ1 * u;
      gW12 += dZ1 * v;
      gB1 += dZ1;

      gW21 += dZ2 * u;
      gW22 += dZ2 * v;
      gB2 += dZ2;
    }

    GRAD_BUF[0] = gW11;
    GRAD_BUF[1] = gW12;
    GRAD_BUF[2] = gB1;
    GRAD_BUF[3] = gW21;
    GRAD_BUF[4] = gW22;
    GRAD_BUF[5] = gB2;
    GRAD_BUF[6] = gV1;
    GRAD_BUF[7] = gV2;
    GRAD_BUF[8] = gC;

    state.adamT += 1;
    state.step += 1;
    const bc1 = 1 - Math.pow(beta1, state.adamT);
    const bc2 = 1 - Math.pow(beta2, state.adamT);

    const vals = [w.w11, w.w12, w.b1, w.w21, w.w22, w.b2, w.v1, w.v2, w.c];
    for (let k = 0; k < 9; k++) {
      const g = GRAD_BUF[k];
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

    lastMetrics = evaluateMlp(w, act, points, l2);
    state.lossHistory.push(lastMetrics.loss);
    if (state.lossHistory.length > 420) {
      state.lossHistory.shift();
    }
  }

  state.metrics = lastMetrics;
  return lastMetrics;
}

export function resetAdamMoments(state: AdamTrainerState): void {
  state.m.fill(0);
  state.v.fill(0);
  state.adamT = 0;
  state.metrics = evaluateMlp(state.weights, state.activation);
}

// ── Smart Misaligned Scramble Generator ──────────────────────────────────────

/**
 * Generates genuinely varied misaligned starting weights (~48–66% accuracy)
 * with hidden cuts crossing through the data interior so both ReLU and tanh
 * avoid dead-neuron traps and reliably converge to 100% (150/150) via Adam.
 */
export function createScrambledWeights(activation: TrainActivation, seed: number): MlpWeights {
  const rand = mulberry32(seed * 2654435761 + (activation === 'relu' ? 1013904223 : 747796405));

  const tryCandidate = (): MlpWeights => {
    // Place the two hidden normals on opposite broad hemispheres of the data diagonal
    // while allowing wide ±62° angular tilt and random h₁/h₂ role swapping so every
    // scramble starts from a genuinely different misaligned geometry & discovers varied folds.
    const swap = rand() < 0.5;
    const degA = 135 + (rand() * 2 - 1) * 62; // 73° .. 197°
    const degB = -45 + (rand() * 2 - 1) * 62; // -107° .. +17°
    const ang1 = ((swap ? degB : degA) * Math.PI) / 180;
    const ang2 = ((swap ? degA : degB) * Math.PI) / 180;

    const gain1 = activation === 'relu' ? 1.05 + rand() * 0.52 : 0.95 + rand() * 0.62;
    const gain2 = activation === 'relu' ? 1.05 + rand() * 0.52 : 0.95 + rand() * 0.62;

    if (activation === 'relu') {
      const b1Unit = (rand() * 2 - 1) * 0.34 + 0.08;
      const b2Unit = (rand() * 2 - 1) * 0.34 + 0.08;
      const w11 = Math.cos(ang1) * gain1;
      const w12 = Math.sin(ang1) * gain1;
      const b1 = b1Unit * gain1;
      const w21 = Math.cos(ang2) * gain2;
      const w22 = Math.sin(ang2) * gain2;
      const b2 = b2Unit * gain2;

      // Negative output weights keep the ReLU sum concave so both hidden cuts actively
      // fold both Poor wings (discovering either inward or outward folds!)
      const v1 = -(0.65 + rand() * 0.78);
      const v2 = -(0.65 + rand() * 0.78);
      const c = 0.2 + rand() * 0.95;
      return { w11, w12, b1, w21, w22, b2, v1, v2, c };
    }

    // For tanh, matching output sign (both + or both −) with gentle inward-biased curvature
    // (outSign * b > 0 on average) avoids the inverted-bowl saddle while sampling both polarities
    const outSign = rand() < 0.5 ? 1 : -1;
    const b1Unit = outSign * (0.05 + rand() * 0.38);
    const b2Unit = outSign * (0.05 + rand() * 0.38);
    const w11 = Math.cos(ang1) * gain1;
    const w12 = Math.sin(ang1) * gain1;
    const b1 = b1Unit * gain1;
    const w21 = Math.cos(ang2) * gain2;
    const w22 = Math.sin(ang2) * gain2;
    const b2 = b2Unit * gain2;

    const v1 = outSign * (0.65 + rand() * 0.85);
    const v2 = outSign * (0.65 + rand() * 0.85);
    const c = (rand() * 2 - 1) * 0.75;
    return { w11, w12, b1, w21, w22, b2, v1, v2, c };
  };

  let bestFallback: MlpWeights = tryCandidate();
  let bestDist = Infinity;

  for (let attempt = 0; attempt < 50; attempt++) {
    const cand = tryCandidate();
    const m = evaluateMlp(cand, activation);

    // Ensure both ReLU neurons are well alive on the dataset (no dead-ReLU starts)
    let aliveOk = true;
    if (activation === 'relu') {
      let a1Count = 0;
      let a2Count = 0;
      for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
        const pt = BALANCE_BAND_POINTS[i];
        if (cand.w11 * pt.u + cand.w12 * pt.v + cand.b1 > 0.02) a1Count++;
        if (cand.w21 * pt.u + cand.w22 * pt.v + cand.b2 > 0.02) a2Count++;
      }
      if (a1Count < 45 || a2Count < 45 || a1Count > 132 || a2Count > 132) {
        aliveOk = false;
      }
    }

    // Ensure genuinely misaligned starting accuracy (48% .. 66%)
    if (aliveOk && m.pct >= 48 && m.pct <= 66) {
      return cand;
    }

    const dist = Math.abs(m.pct - 57) + (aliveOk ? 0 : 100);
    if (dist < bestDist) {
      bestDist = dist;
      bestFallback = cand;
    }
  }

  return bestFallback;
}

export function createAdamTrainer(
  activation: TrainActivation,
  seed: number,
  initialWeights?: MlpWeights
): AdamTrainerState {
  const weights = initialWeights ? cloneWeights(initialWeights) : createScrambledWeights(activation, seed);
  const metrics = evaluateMlp(weights, activation);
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

/** Compute smooth Hidden Space framing bounds that keep all mapped points & origin comfortably visible */
export function computeTargetHiddenBounds(
  activation: TrainActivation,
  weights: MlpWeights
): HiddenViewBounds {
  if (activation === 'tanh') {
    return { cx: 0, cy: 0, half: 1.25 };
  }

  // ReLU: start from 3.3's canonical [-0.35, 2.35]² and gently expand only if activations exceed 2.12
  let maxA = 1.85;
  for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
    const pt = BALANCE_BAND_POINTS[i];
    const z1 = weights.w11 * pt.u + weights.w12 * pt.v + weights.b1;
    const z2 = weights.w21 * pt.u + weights.w22 * pt.v + weights.b2;
    if (z1 > maxA) maxA = z1;
    if (z2 > maxA) maxA = z2;
  }
  const maxCoord = Math.max(2.35, maxA * 1.12);
  const padNeg = Math.max(0.35, maxCoord * 0.145);
  const half = (maxCoord + padNeg) * 0.5;
  const center = -padNeg + half;
  return { cx: center, cy: center, half };
}
