export type ActivationId = 'linear' | 'relu' | 'tanh';

export interface Vec2 {
  u: number;
  v: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface BalanceFarmPoint {
  id: number;
  temp: number; // °C in [10, 42]
  rain: number; // mm in [0, 100]
  u: number; // normalized (temp - 26) / 16 ∈ [-1, 1]
  v: number; // normalized (rain - 50) / 50 ∈ [-1, 1]
  isGood: boolean;
  region: 'good' | 'hot-dry' | 'cold-wet';
}

export interface CutHandles {
  p1: Vec2;
  p2: Vec2;
  /** +1 means positive (+z) normal is left of p1→p2; -1 flips it */
  sideSign: 1 | -1;
}

export interface HiddenNeuronWeights {
  w1: number;
  w2: number;
  b: number;
  /** Unit normal in (u, v) space */
  nu: number;
  nv: number;
  /** Unit tangent in (u, v) space */
  tu: number;
  tv: number;
  /** Signed offset in unit-normal coordinates: nu*u + nv*v + bUnit = 0 */
  bUnit: number;
}

export interface OutputSeparator {
  v1: number;
  v2: number;
  c: number;
  degenerate: boolean;
}

export interface MappedFarmPoint {
  point: BalanceFarmPoint;
  z1: number;
  z2: number;
  a1: number;
  a2: number;
  outScore: number;
  predictedGood: boolean;
  correct: boolean;
}

export interface HiddenViewBounds {
  cx: number;
  cy: number;
  half: number;
}

export interface MeshPolyline {
  kind: 'u-line' | 'v-line';
  index: number;
  value: number;
  inputPts: Vec2[];
  hiddenPts: Point2D[];
}

export interface SpaceFoldingEval {
  h1: HiddenNeuronWeights;
  h2: HiddenNeuronWeights;
  output: OutputSeparator;
  mapped: MappedFarmPoint[];
  correctCount: number;
  total: number;
  pct: number;
  bounds: HiddenViewBounds;
  mesh: MeshPolyline[];
  creaseH1: { inputSeg: [Vec2, Vec2] | null; hiddenPts: Point2D[] };
  creaseH2: { inputSeg: [Vec2, Vec2] | null; hiddenPts: Point2D[] };
  projectedGoodLoops: Vec2[][];
  projectedBoundarySegs: Array<[Vec2, Vec2]>;
}

// ── Domain & Network Constants ───────────────────────────────────────────────

export const TEMP_MIN = 10;
export const TEMP_MAX = 42;
export const RAIN_MIN = 0;
export const RAIN_MAX = 100;

/** Weight magnitude for each hidden neuron so z spans a vivid range for ReLU & tanh */
export const HIDDEN_GAIN = 1.45;

/** Handle clamping box and minimum separation in normalized (u, v) space */
export const UV_HANDLE_BOUND = 0.88;
export const UV_MIN_HANDLE_SEP = 0.30;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function uToTemp(u: number): number {
  return 26 + 16 * u;
}

export function vToRain(v: number): number {
  return 50 + 50 * v;
}

// ── Deterministic Blue-Noise Balance Band Dataset (~150 points) ──────────────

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

function generateBalanceBandDataset(): BalanceFarmPoint[] {
  const rand = mulberry32(42077);
  const raw: Array<{ u: number; v: number; isGood: boolean; region: BalanceFarmPoint['region'] }> =
    [];

  const isFarEnough = (u: number, v: number, minDist: number): boolean => {
    const d2 = minDist * minDist;
    for (let i = 0; i < raw.length; i++) {
      const du = raw[i].u - u;
      const dv = raw[i].v - v;
      if (du * du + dv * dv < d2) return false;
    }
    return true;
  };

  // 64 Good farms in central diagonal Balance Band (|u - v| <= 0.35, strictly inside < 0.42)
  let goodCount = 0;
  for (let attempt = 0; attempt < 45000 && goodCount < 64; attempt++) {
    const u = (rand() * 2 - 1) * 0.90;
    const v = (rand() * 2 - 1) * 0.90;
    if (Math.abs(u - v) <= 0.35 && isFarEnough(u, v, 0.112)) {
      raw.push({ u, v, isGood: true, region: 'good' });
      goodCount++;
    }
  }

  // 43 Poor (hot & dry) in bottom-right (u - v >= 0.53, strictly beyond > 0.48)
  let hotDryCount = 0;
  for (let attempt = 0; attempt < 45000 && hotDryCount < 43; attempt++) {
    const u = (rand() * 2 - 1) * 0.90;
    const v = (rand() * 2 - 1) * 0.90;
    if (u - v >= 0.53 && isFarEnough(u, v, 0.112)) {
      raw.push({ u, v, isGood: false, region: 'hot-dry' });
      hotDryCount++;
    }
  }

  // 43 Poor (cold & wet) in top-left (u - v <= -0.53, strictly beyond < -0.48)
  let coldWetCount = 0;
  for (let attempt = 0; attempt < 45000 && coldWetCount < 43; attempt++) {
    const u = (rand() * 2 - 1) * 0.90;
    const v = (rand() * 2 - 1) * 0.90;
    if (u - v <= -0.53 && isFarEnough(u, v, 0.112)) {
      raw.push({ u, v, isGood: false, region: 'cold-wet' });
      coldWetCount++;
    }
  }

  return raw.map((p, idx) => ({
    id: idx,
    u: Math.round(p.u * 1000) / 1000,
    v: Math.round(p.v * 1000) / 1000,
    temp: Math.round(uToTemp(p.u) * 10) / 10,
    rain: Math.round(vToRain(p.v) * 10) / 10,
    isGood: p.isGood,
    region: p.region,
  }));
}

export const BALANCE_BAND_POINTS: readonly BalanceFarmPoint[] = generateBalanceBandDataset();

// ── Activations & Smooth Morph Evaluation ────────────────────────────────────

export function evalActivation(act: ActivationId, z: number): number {
  if (act === 'linear') return z;
  if (act === 'relu') return z > 0 ? z : 0;
  return Math.tanh(z * 1.45);
}

export function evalBlendedActivation(
  from: ActivationId,
  to: ActivationId,
  t: number,
  z: number
): number {
  if (t >= 1 || from === to) return evalActivation(to, z);
  if (t <= 0) return evalActivation(from, z);
  return lerp(evalActivation(from, z), evalActivation(to, z), t);
}

// ── Line / Cut Geometry in Normalized (u, v) ∈ [-1, 1]² ──────────────────────

export function clipLineToBox(
  p0u: number,
  p0v: number,
  tu: number,
  tv: number,
  minU: number,
  maxU: number,
  minV: number,
  maxV: number
): { tMin: number; tMax: number; a: Vec2; b: Vec2 } | null {
  let tMin = -Infinity;
  let tMax = Infinity;

  const clipAxis = (origin: number, dir: number, lo: number, hi: number): boolean => {
    if (Math.abs(dir) < 1e-9) return origin >= lo && origin <= hi;
    let t1 = (lo - origin) / dir;
    let t2 = (hi - origin) / dir;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    return tMin <= tMax;
  };

  if (!clipAxis(p0u, tu, minU, maxU) || !clipAxis(p0v, tv, minV, maxV)) {
    return null;
  }
  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMax - tMin < 1e-5) {
    return null;
  }

  return {
    tMin,
    tMax,
    a: { u: p0u + tMin * tu, v: p0v + tMin * tv },
    b: { u: p0u + tMax * tu, v: p0v + tMax * tv },
  };
}

export function makeCutFromNormalAngle(
  angleDeg: number,
  bUnit: number,
  tFracA = 0.26,
  tFracB = 0.74
): CutHandles {
  const rad = (angleDeg * Math.PI) / 180;
  const nu = Math.cos(rad);
  const nv = Math.sin(rad);
  // Tangent t = (nv, -nu) gives (-tv, tu) = (nu, nv) when sideSign = +1
  const tu = nv;
  const tv = -nu;
  const cu = -bUnit * nu;
  const cv = -bUnit * nv;
  const clipped = clipLineToBox(
    cu,
    cv,
    tu,
    tv,
    -UV_HANDLE_BOUND,
    UV_HANDLE_BOUND,
    -UV_HANDLE_BOUND,
    UV_HANDLE_BOUND
  );
  if (clipped && clipped.tMax - clipped.tMin > UV_MIN_HANDLE_SEP) {
    const t1 = lerp(clipped.tMin, clipped.tMax, tFracA);
    const t2 = lerp(clipped.tMin, clipped.tMax, tFracB);
    return {
      p1: { u: cu + t1 * tu, v: cv + t1 * tv },
      p2: { u: cu + t2 * tu, v: cv + t2 * tv },
      sideSign: 1,
    };
  }
  return {
    p1: { u: clamp(cu - 0.35 * tu, -UV_HANDLE_BOUND, UV_HANDLE_BOUND), v: clamp(cv - 0.35 * tv, -UV_HANDLE_BOUND, UV_HANDLE_BOUND) },
    p2: { u: clamp(cu + 0.35 * tu, -UV_HANDLE_BOUND, UV_HANDLE_BOUND), v: clamp(cv + 0.35 * tv, -UV_HANDLE_BOUND, UV_HANDLE_BOUND) },
    sideSign: 1,
  };
}

/**
 * Teaching Preset Cuts:
 * Both cuts frame the Balance Band edges facing INWARD (+z toward Good):
 *  - h1 (cobalt): normal at 134° ("not too hot & dry"), bUnit = +0.29
 *  - h2 (violet): normal at -44° ("not too cold & wet"), bUnit = +0.29
 * Verified accuracies on BALANCE_BAND_POINTS (150 farms):
 *  - Linear: 107 / 150 (71%) — Good band stays trapped between both Poor wings!
 *  - ReLU:   150 / 150 (100%) — Good stays spread inside (a1 > 0, a2 > 0) while Poor folds onto axes!
 *  - tanh:   150 / 150 (100%) — Smooth rubber arc lifts Good cleanly past one straight line!
 */
export function createPresetCuts(): { h1: CutHandles; h2: CutHandles } {
  return {
    h1: makeCutFromNormalAngle(134, 0.29, 0.24, 0.76),
    h2: makeCutFromNormalAngle(-44, 0.29, 0.24, 0.76),
  };
}

export function cloneCut(cut: CutHandles): CutHandles {
  return {
    p1: { u: cut.p1.u, v: cut.p1.v },
    p2: { u: cut.p2.u, v: cut.p2.v },
    sideSign: cut.sideSign,
  };
}

export function weightsFromCut(cut: CutHandles, gain = HIDDEN_GAIN): HiddenNeuronWeights {
  const du = cut.p2.u - cut.p1.u;
  const dv = cut.p2.v - cut.p1.v;
  const len = Math.hypot(du, dv) || 1e-6;
  const tu = du / len;
  const tv = dv / len;
  const nu = -tv * cut.sideSign;
  const nv = tu * cut.sideSign;
  const bUnit = -(nu * cut.p1.u + nv * cut.p1.v);

  return {
    w1: nu * gain,
    w2: nv * gain,
    b: bUnit * gain,
    nu,
    nv,
    tu,
    tv,
    bUnit,
  };
}

export function clipCutToUnitBox(w: HiddenNeuronWeights): [Vec2, Vec2] | null {
  const p0u = -w.bUnit * w.nu;
  const p0v = -w.bUnit * w.nv;
  const clipped = clipLineToBox(p0u, p0v, w.tu, w.tv, -1, 1, -1, 1);
  if (!clipped) return null;
  return [clipped.a, clipped.b];
}

/** Constrain a dragged handle inside [-UV_HANDLE_BOUND, +UV_HANDLE_BOUND]² with min separation */
export function constrainHandleUV(rawMoving: Vec2, anchor: Vec2, fallbackDir: Vec2): Vec2 {
  const B = UV_HANDLE_BOUND;
  const target: Vec2 = {
    u: clamp(rawMoving.u, -B, B),
    v: clamp(rawMoving.v, -B, B),
  };
  const du = target.u - anchor.u;
  const dv = target.v - anchor.v;
  const dist = Math.hypot(du, dv);
  if (dist >= UV_MIN_HANDLE_SEP) return target;

  const dirU = dist > 1e-5 ? du / dist : fallbackDir.u;
  const dirV = dist > 1e-5 ? dv / dist : fallbackDir.v;
  const pushedU = anchor.u + dirU * UV_MIN_HANDLE_SEP;
  const pushedV = anchor.v + dirV * UV_MIN_HANDLE_SEP;

  if (Math.abs(pushedU) <= B && Math.abs(pushedV) <= B) {
    return { u: pushedU, v: pushedV };
  }

  // Exact circle-vs-box intersection fallback
  const R2 = UV_MIN_HANDLE_SEP * UV_MIN_HANDLE_SEP;
  const candidates: Vec2[] = [];

  for (const bu of [-B, B]) {
    const rem = R2 - (bu - anchor.u) * (bu - anchor.u);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const bv of [anchor.v - root, anchor.v + root]) {
        if (Math.abs(bv) <= B) candidates.push({ u: bu, v: bv });
      }
    }
  }
  for (const bv of [-B, B]) {
    const rem = R2 - (bv - anchor.v) * (bv - anchor.v);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const bu of [anchor.u - root, anchor.u + root]) {
        if (Math.abs(bu) <= B) candidates.push({ u: bu, v: bv });
      }
    }
  }

  if (candidates.length > 0) {
    let best = candidates[0];
    let bestD2 = Infinity;
    for (const c of candidates) {
      const d2 = (c.u - target.u) * (c.u - target.u) + (c.v - target.v) * (c.v - target.v);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = c;
      }
    }
    return best;
  }

  return { u: clamp(pushedU, -B, B), v: clamp(pushedV, -B, B) };
}

/** Translate both handles of a cut while keeping both strictly inside UV_HANDLE_BOUND */
export function translateCutUV(orig: CutHandles, deltaU: number, deltaV: number): CutHandles {
  const B = UV_HANDLE_BOUND;
  const minDU = Math.max(-B - orig.p1.u, -B - orig.p2.u);
  const maxDU = Math.min(B - orig.p1.u, B - orig.p2.u);
  const minDV = Math.max(-B - orig.p1.v, -B - orig.p2.v);
  const maxDV = Math.min(B - orig.p1.v, B - orig.p2.v);

  const du = clamp(deltaU, minDU, maxDU);
  const dv = clamp(deltaV, minDV, maxDV);

  return {
    p1: { u: orig.p1.u + du, v: orig.p1.v + dv },
    p2: { u: orig.p2.u + du, v: orig.p2.v + dv },
    sideSign: orig.sideSign,
  };
}

/** Signed perpendicular foot from (u, v) onto cut line w */
export function perpendicularFootUV(u: number, v: number, w: HiddenNeuronWeights): {
  foot: Vec2;
  signedDist: number;
} {
  const signedDist = w.nu * u + w.nv * v + w.bUnit;
  return {
    foot: {
      u: u - signedDist * w.nu,
      v: v - signedDist * w.nv,
    },
    signedDist,
  };
}

// ── Fast 60fps Auto-Fitted Linear Separator in Hidden Space (< 0.35ms) ───────

function solve3x3(A: number[][], rhs: number[]): [number, number, number] {
  const M = [
    [A[0][0], A[0][1], A[0][2], rhs[0]],
    [A[1][0], A[1][1], A[1][2], rhs[1]],
    [A[2][0], A[2][1], A[2][2], rhs[2]],
  ];

  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return [0, 0, 0];
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    const div = M[col][col];
    for (let c = col; c < 4; c++) M[col][c] /= div;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let c = col; c < 4; c++) M[r][c] -= factor * M[col][c];
    }
  }

  return [M[0][3], M[1][3], M[2][3]];
}

interface HiddenSample {
  a1: number;
  a2: number;
  isGood: boolean;
}

function scoreSeparator(samples: readonly HiddenSample[], v1: number, v2: number, c: number): {
  correct: number;
  minMargin: number;
} {
  let correct = 0;
  let minMargin = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const val = v1 * s.a1 + v2 * s.a2 + c;
    const ok = (val >= 0) === s.isGood;
    if (ok) {
      correct++;
      const absV = Math.abs(val);
      if (absV < minMargin) minMargin = absV;
    } else {
      minMargin = -1;
    }
  }
  return { correct, minMargin: minMargin === Infinity ? 0 : minMargin };
}

function runIRLS(
  samples: readonly HiddenSample[],
  initV1 = 0,
  initV2 = 0,
  initC = 0,
  steps = 24
): OutputSeparator {
  const n = samples.length;
  const regW = 1e-5;
  const regB = 1e-6;
  let w1 = initV1;
  let w2 = initV2;
  let b = initC;

  for (let iter = 0; iter < steps; iter++) {
    let g0 = regW * w1;
    let g1 = regW * w2;
    let g2 = regB * b;
    let h00 = regW;
    let h01 = 0;
    let h02 = 0;
    let h11 = regW;
    let h12 = 0;
    let h22 = regB;

    for (let i = 0; i < n; i++) {
      const s = samples[i];
      const y = s.isGood ? 1 : 0;
      const z = clamp(w1 * s.a1 + w2 * s.a2 + b, -30, 30);
      const p = 1 / (1 + Math.exp(-z));
      const diff = (p - y) / n;
      const wt = Math.max(1e-7, p * (1 - p)) / n;

      g0 += diff * s.a1;
      g1 += diff * s.a2;
      g2 += diff;

      h00 += wt * s.a1 * s.a1;
      h01 += wt * s.a1 * s.a2;
      h02 += wt * s.a1;
      h11 += wt * s.a2 * s.a2;
      h12 += wt * s.a2;
      h22 += wt;
    }

    const step = solve3x3(
      [
        [h00, h01, h02],
        [h01, h11, h12],
        [h02, h12, h22],
      ],
      [g0, g1, g2]
    );
    const stepNorm = Math.hypot(step[0], step[1], step[2]);
    const damp = stepNorm > 6 ? 6 / stepNorm : 1;
    w1 -= damp * step[0];
    w2 -= damp * step[1];
    b -= damp * step[2];
    if (stepNorm < 1e-6) break;
  }

  const norm = Math.hypot(w1, w2);
  if (!Number.isFinite(norm) || norm < 1e-4) {
    return { v1: -Math.SQRT1_2, v2: -Math.SQRT1_2, c: 0.25, degenerate: true };
  }
  return {
    v1: w1 / norm,
    v2: w2 / norm,
    c: b / norm,
    degenerate: false,
  };
}

// Reusable scratch array for angle sweep (zero per-frame GC churn)
const SWEEP_SCRATCH: Array<{ proj: number; isGood: boolean }> = [];

export function fitOutputSeparator(samples: readonly HiddenSample[]): OutputSeparator {
  const n = samples.length;
  if (n === 0) {
    return { v1: -Math.SQRT1_2, v2: -Math.SQRT1_2, c: 0.25, degenerate: true };
  }

  // Degenerate spread check
  let mean1 = 0;
  let mean2 = 0;
  for (let i = 0; i < n; i++) {
    mean1 += samples[i].a1;
    mean2 += samples[i].a2;
  }
  mean1 /= n;
  mean2 /= n;
  let spread = 0;
  for (let i = 0; i < n; i++) {
    const d1 = samples[i].a1 - mean1;
    const d2 = samples[i].a2 - mean2;
    spread += d1 * d1 + d2 * d2;
  }
  if (spread / n < 1e-8) {
    let goodCount = 0;
    for (let i = 0; i < n; i++) if (samples[i].isGood) goodCount++;
    const cVal = goodCount >= n - goodCount ? 0.2 : -0.2;
    return { v1: -Math.SQRT1_2, v2: -Math.SQRT1_2, c: cVal, degenerate: true };
  }

  // 1) Fast damped Newton / IRLS (finds exact max-margin separator whenever linearly separable!)
  const irls = runIRLS(samples, 0, 0, 0, 24);
  const irlsScore = scoreSeparator(samples, irls.v1, irls.v2, irls.c);
  if (irlsScore.correct === n && !irls.degenerate) {
    return irls;
  }

  // 2) Fast 24-angle 1D sweep (prevents symmetric-sandwich saddle traps in Linear mode!)
  if (SWEEP_SCRATCH.length !== n) {
    SWEEP_SCRATCH.length = n;
    for (let i = 0; i < n; i++) SWEEP_SCRATCH[i] = { proj: 0, isGood: false };
  }

  let totalGood = 0;
  for (let i = 0; i < n; i++) if (samples[i].isGood) totalGood++;

  let best: OutputSeparator = irls;
  let bestCorrect = irls.degenerate ? -1 : irlsScore.correct;
  let bestMargin = irlsScore.minMargin;

  // 24 angles around the full circle (every 15°) covering both polarities
  const ANGLES = 24;
  for (let k = 0; k < ANGLES; k++) {
    const rad = (k * Math.PI * 2) / ANGLES;
    const v1 = Math.cos(rad);
    const v2 = Math.sin(rad);

    for (let i = 0; i < n; i++) {
      SWEEP_SCRATCH[i].proj = v1 * samples[i].a1 + v2 * samples[i].a2;
      SWEEP_SCRATCH[i].isGood = samples[i].isGood;
    }
    SWEEP_SCRATCH.sort((a, b) => a.proj - b.proj);

    // Initially threshold is below all projections -> every point predicted Good
    let running = totalGood;
    for (let i = 0; i < n - 1; i++) {
      if (SWEEP_SCRATCH[i].isGood) running--;
      else running++;

      const gap = SWEEP_SCRATCH[i + 1].proj - SWEEP_SCRATCH[i].proj;
      if (gap > 1e-6) {
        if (running > bestCorrect || (running === bestCorrect && gap * 0.5 > bestMargin)) {
          bestCorrect = running;
          bestMargin = gap * 0.5;
          best = {
            v1,
            v2,
            c: -0.5 * (SWEEP_SCRATCH[i].proj + SWEEP_SCRATCH[i + 1].proj),
            degenerate: false,
          };
        }
      }
    }
  }

  // If sweep achieved 100%, polish with IRLS starting from sweep direction for centered max-margin placement
  if (bestCorrect === n) {
    const polished = runIRLS(samples, best.v1 * 3.5, best.v2 * 3.5, best.c * 3.5, 14);
    const polScore = scoreSeparator(samples, polished.v1, polished.v2, polished.c);
    if (polScore.correct === n && !polished.degenerate) {
      return polished;
    }
  }

  return best;
}

// ── Warped 11 × 11 Coordinate Mesh + Sharp ReLU Crease Intersections ─────────

const GRID_STEPS = 11; // -1, -0.8, ..., +1
const GRID_SUBDIV = 28;

function sampleGridLineWithCreases(
  isULine: boolean,
  fixedVal: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (z: number) => number
): { inputPts: Vec2[]; hiddenPts: Point2D[] } {
  // Collect parameter s ∈ [-1, 1] including exact z1 = 0 and z2 = 0 crossings
  const sVals: number[] = [];
  for (let i = 0; i <= GRID_SUBDIV; i++) {
    sVals.push(-1 + (2 * i) / GRID_SUBDIV);
  }

  const addZeroCross = (w: HiddenNeuronWeights) => {
    const denom = isULine ? w.w2 : w.w1;
    if (Math.abs(denom) > 1e-6) {
      const sCross = isULine
        ? -(w.w1 * fixedVal + w.b) / w.w2
        : -(w.w2 * fixedVal + w.b) / w.w1;
      if (sCross > -1 && sCross < 1) {
        sVals.push(sCross);
      }
    }
  };
  addZeroCross(h1);
  addZeroCross(h2);

  sVals.sort((a, b) => a - b);

  // Deduplicate close s values
  const inputPts: Vec2[] = [];
  const hiddenPts: Point2D[] = [];
  let prevS = -999;

  for (let i = 0; i < sVals.length; i++) {
    const s = sVals[i];
    if (s - prevS < 1e-4) continue;
    prevS = s;

    const u = isULine ? fixedVal : s;
    const v = isULine ? s : fixedVal;
    const z1 = h1.w1 * u + h1.w2 * v + h1.b;
    const z2 = h2.w1 * u + h2.w2 * v + h2.b;
    inputPts.push({ u, v });
    hiddenPts.push({ x: evalPhi(z1), y: evalPhi(z2) });
  }

  return { inputPts, hiddenPts };
}

function sampleCrease(
  target: HiddenNeuronWeights,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (z: number) => number
): { inputSeg: [Vec2, Vec2] | null; hiddenPts: Point2D[] } {
  const seg = clipCutToUnitBox(target);
  if (!seg) return { inputSeg: null, hiddenPts: [] };

  const [a, b] = seg;
  const steps = 24;
  const hiddenPts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = lerp(a.u, b.u, t);
    const v = lerp(a.v, b.v, t);
    const z1 = h1.w1 * u + h1.w2 * v + h1.b;
    const z2 = h2.w1 * u + h2.w2 * v + h2.b;
    hiddenPts.push({ x: evalPhi(z1), y: evalPhi(z2) });
  }

  return { inputSeg: seg, hiddenPts };
}

// ── Vector Marching-Squares Projected Decision Region & Contour in Input Space ─

const MS_RES = 24;
const MS_GRID = new Float32Array((MS_RES + 1) * (MS_RES + 1));

interface DirectedSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function computeProjectedDecisionInInputSpace(
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  out: OutputSeparator,
  evalPhi: (z: number) => number
): {
  goodLoops: Vec2[][];
  boundarySegs: Array<[Vec2, Vec2]>;
} {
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
  const loopSegs: DirectedSeg[] = [];

  const interpPos = (
    u1: number,
    v1: number,
    f1: number,
    u2: number,
    v2: number,
    f2: number
  ): Vec2 => {
    const denom = f1 - f2;
    const t = Math.abs(denom) > 1e-9 ? clamp(f1 / denom, 0.001, 0.999) : 0.5;
    return { u: lerp(u1, u2, t), v: lerp(v1, v2, t) };
  };

  // Emit directed edges keeping Positive (Good) region on the LEFT (CCW in (u, v))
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

      // Corners: bl(0)=bit0, br(1)=bit1, tr(2)=bit2, tl(3)=bit3
      const f0 = MS_GRID[iy * (N + 1) + ix];
      const f1 = MS_GRID[iy * (N + 1) + (ix + 1)];
      const f2 = MS_GRID[(iy + 1) * (N + 1) + (ix + 1)];
      const f3 = MS_GRID[(iy + 1) * (N + 1) + ix];

      const mask = (f0 >= 0 ? 1 : 0) | (f1 >= 0 ? 2 : 0) | (f2 >= 0 ? 4 : 0) | (f3 >= 0 ? 8 : 0);

      // Edge intersection points (only computed if needed):
      // E0: bottom (0->1), E1: right (1->2), E2: top (2->3), E3: left (3->0)
      if (mask !== 0 && mask !== 15) {
        const e0 = () => interpPos(u0, v0, f0, u1, v0, f1);
        const e1 = () => interpPos(u1, v0, f1, u1, v1, f2);
        const e2 = () => interpPos(u1, v1, f2, u0, v1, f3);
        const e3 = () => interpPos(u0, v1, f3, u0, v0, f0);

        switch (mask) {
          case 1:
            pushContour(e0(), e3());
            break;
          case 2:
            pushContour(e1(), e0());
            break;
          case 3:
            pushContour(e1(), e3());
            break;
          case 4:
            pushContour(e2(), e1());
            break;
          case 5: {
            const center = 0.25 * (f0 + f1 + f2 + f3);
            if (center >= 0) {
              pushContour(e0(), e1());
              pushContour(e2(), e3());
            } else {
              pushContour(e0(), e3());
              pushContour(e2(), e1());
            }
            break;
          }
          case 6:
            pushContour(e2(), e0());
            break;
          case 7:
            pushContour(e2(), e3());
            break;
          case 8:
            pushContour(e3(), e2());
            break;
          case 9:
            pushContour(e0(), e2());
            break;
          case 10: {
            const center = 0.25 * (f0 + f1 + f2 + f3);
            if (center >= 0) {
              pushContour(e1(), e2());
              pushContour(e3(), e0());
            } else {
              pushContour(e1(), e0());
              pushContour(e3(), e2());
            }
            break;
          }
          case 11:
            pushContour(e1(), e2());
            break;
          case 12:
            pushContour(e3(), e1());
            break;
          case 13:
            pushContour(e0(), e1());
            break;
          case 14:
            pushContour(e3(), e0());
            break;
        }
      }

      // Add outer box boundary edges where Good (>= 0) touches [-1, 1]² (CCW order)
      // Bottom border (iy === 0): left->right (u0 -> u1)
      if (iy === 0) {
        if (f0 >= 0 && f1 >= 0) {
          loopSegs.push({ ax: u0, ay: v0, bx: u1, by: v0 });
        } else if (f0 >= 0 && f1 < 0) {
          const p = interpPos(u0, v0, f0, u1, v0, f1);
          loopSegs.push({ ax: u0, ay: v0, bx: p.u, by: p.v });
        } else if (f0 < 0 && f1 >= 0) {
          const p = interpPos(u0, v0, f0, u1, v0, f1);
          loopSegs.push({ ax: p.u, ay: p.v, bx: u1, by: v0 });
        }
      }
      // Right border (ix === N - 1): bottom->top (v0 -> v1)
      if (ix === N - 1) {
        if (f1 >= 0 && f2 >= 0) {
          loopSegs.push({ ax: u1, ay: v0, bx: u1, by: v1 });
        } else if (f1 >= 0 && f2 < 0) {
          const p = interpPos(u1, v0, f1, u1, v1, f2);
          loopSegs.push({ ax: u1, ay: v0, bx: p.u, by: p.v });
        } else if (f1 < 0 && f2 >= 0) {
          const p = interpPos(u1, v0, f1, u1, v1, f2);
          loopSegs.push({ ax: p.u, ay: p.v, bx: u1, by: v1 });
        }
      }
      // Top border (iy === N - 1): right->left (u1 -> u0)
      if (iy === N - 1) {
        if (f2 >= 0 && f3 >= 0) {
          loopSegs.push({ ax: u1, ay: v1, bx: u0, by: v1 });
        } else if (f2 >= 0 && f3 < 0) {
          const p = interpPos(u1, v1, f2, u0, v1, f3);
          loopSegs.push({ ax: u1, ay: v1, bx: p.u, by: p.v });
        } else if (f2 < 0 && f3 >= 0) {
          const p = interpPos(u1, v1, f2, u0, v1, f3);
          loopSegs.push({ ax: p.u, ay: p.v, bx: u0, by: v1 });
        }
      }
      // Left border (ix === 0): top->bottom (v1 -> v0)
      if (ix === 0) {
        if (f3 >= 0 && f0 >= 0) {
          loopSegs.push({ ax: u0, ay: v1, bx: u0, by: v0 });
        } else if (f3 >= 0 && f0 < 0) {
          const p = interpPos(u0, v1, f3, u0, v0, f0);
          loopSegs.push({ ax: u0, ay: v1, bx: p.u, by: p.v });
        } else if (f3 < 0 && f0 >= 0) {
          const p = interpPos(u0, v1, f3, u0, v0, f0);
          loopSegs.push({ ax: p.u, ay: p.v, bx: u0, by: v0 });
        }
      }
    }
  }

  // Chain directed segments head-to-tail via integer spatial hashing (zero string allocs)
  const keyOf = (u: number, v: number) =>
    Math.round((u + 2) * 2000) * 16384 + Math.round((v + 2) * 2000);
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
      const nextKey = keyOf(seg.bx, seg.by);
      const candidates = startMap.get(nextKey);
      curIdx = -1;
      if (candidates) {
        for (let c = 0; c < candidates.length; c++) {
          if (!used[candidates[c]]) {
            curIdx = candidates[c];
            break;
          }
        }
      }
      safety++;
    }

    if (loop.length >= 3) {
      goodLoops.push(loop);
    }
  }

  return { goodLoops, boundarySegs };
}

// ── Full Forward Pass & Framing Evaluator ────────────────────────────────────

export function evaluateSpaceFolding(opts: {
  cutH1: CutHandles;
  cutH2: CutHandles;
  actFrom: ActivationId;
  actTo: ActivationId;
  actT: number;
}): SpaceFoldingEval {
  const { cutH1, cutH2, actFrom, actTo, actT } = opts;
  const h1 = weightsFromCut(cutH1);
  const h2 = weightsFromCut(cutH2);
  const evalPhi = (z: number) => evalBlendedActivation(actFrom, actTo, actT, z);

  // 1) Forward pass through hidden layer for all 150 farms
  const n = BALANCE_BAND_POINTS.length;
  const samples: HiddenSample[] = new Array(n);
  const z1Arr = new Float64Array(n);
  const z2Arr = new Float64Array(n);

  let minA1 = 0;
  let maxA1 = 0;
  let minA2 = 0;
  let maxA2 = 0;

  for (let i = 0; i < n; i++) {
    const pt = BALANCE_BAND_POINTS[i];
    const z1 = h1.w1 * pt.u + h1.w2 * pt.v + h1.b;
    const z2 = h2.w1 * pt.u + h2.w2 * pt.v + h2.b;
    const a1 = evalPhi(z1);
    const a2 = evalPhi(z2);
    z1Arr[i] = z1;
    z2Arr[i] = z2;
    samples[i] = { a1, a2, isGood: pt.isGood };
    if (a1 < minA1) minA1 = a1;
    if (a1 > maxA1) maxA1 = a1;
    if (a2 < minA2) minA2 = a2;
    if (a2 > maxA2) maxA2 = a2;
  }

  // 2) Include 5×5 grid samples in bounds so warped coordinate sheet fits cleanly inside frame
  for (let gi = -2; gi <= 2; gi++) {
    const su = gi * 0.5;
    for (let gj = -2; gj <= 2; gj++) {
      const sv = gj * 0.5;
      const a1 = evalPhi(h1.w1 * su + h1.w2 * sv + h1.b);
      const a2 = evalPhi(h2.w1 * su + h2.w2 * sv + h2.b);
      if (a1 < minA1) minA1 = a1;
      if (a1 > maxA1) maxA1 = a1;
      if (a2 < minA2) minA2 = a2;
      if (a2 > maxA2) maxA2 = a2;
    }
  }

  // Smooth square framing with generous margin around 0-axes and tanh bounds
  const span1 = Math.max(0.75, maxA1 - minA1);
  const span2 = Math.max(0.75, maxA2 - minA2);
  const maxSpan = Math.max(span1, span2);
  const pad = maxSpan * 0.14;
  const bounds: HiddenViewBounds = {
    cx: (minA1 + maxA1) * 0.5,
    cy: (minA2 + maxA2) * 0.5,
    half: Math.max(0.68, maxSpan * 0.5 + pad),
  };

  // 3) Auto-fit best linear output separator in Hidden Space
  const output = fitOutputSeparator(samples);

  // 4) Score all 150 farms
  const mapped: MappedFarmPoint[] = new Array(n);
  let correctCount = 0;

  for (let i = 0; i < n; i++) {
    const pt = BALANCE_BAND_POINTS[i];
    const s = samples[i];
    const outScore = output.v1 * s.a1 + output.v2 * s.a2 + output.c;
    const predictedGood = outScore >= 0;
    const correct = predictedGood === pt.isGood;
    if (correct) correctCount++;
    mapped[i] = {
      point: pt,
      z1: z1Arr[i],
      z2: z2Arr[i],
      a1: s.a1,
      a2: s.a2,
      outScore,
      predictedGood,
      correct,
    };
  }

  // 5) Build warped 11 × 11 coordinate mesh
  const mesh: MeshPolyline[] = [];
  for (let i = 0; i < GRID_STEPS; i++) {
    const val = -1 + (2 * i) / (GRID_STEPS - 1);
    const uLine = sampleGridLineWithCreases(true, val, h1, h2, evalPhi);
    mesh.push({
      kind: 'u-line',
      index: i,
      value: val,
      inputPts: uLine.inputPts,
      hiddenPts: uLine.hiddenPts,
    });
    const vLine = sampleGridLineWithCreases(false, val, h1, h2, evalPhi);
    mesh.push({
      kind: 'v-line',
      index: i,
      value: val,
      inputPts: vLine.inputPts,
      hiddenPts: vLine.hiddenPts,
    });
  }

  // 6) Crease curves (z1 = 0 and z2 = 0 mapped into Hidden Space)
  const creaseH1 = sampleCrease(h1, h1, h2, evalPhi);
  const creaseH2 = sampleCrease(h2, h1, h2, evalPhi);

  // 7) Projected output decision region + contour back in Input Space
  const { goodLoops, boundarySegs } = computeProjectedDecisionInInputSpace(
    h1,
    h2,
    output,
    evalPhi
  );

  return {
    h1,
    h2,
    output,
    mapped,
    correctCount,
    total: n,
    pct: n > 0 ? Math.round((correctCount / n) * 100) : 0,
    bounds,
    mesh,
    creaseH1,
    creaseH2,
    projectedGoodLoops: goodLoops,
    projectedBoundarySegs: boundarySegs,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// PURE SPACE TRANSFORMATION HELPERS (Block A — Pure Mapping Visualizer)
// ═════════════════════════════════════════════════════════════════════════════

export interface PureSpaceEval {
  h1: HiddenNeuronWeights;
  h2: HiddenNeuronWeights;
  bounds: HiddenViewBounds;
  mesh: MeshPolyline[];
  creaseH1: { inputSeg: [Vec2, Vec2] | null; hiddenPts: Point2D[] };
  creaseH2: { inputSeg: [Vec2, Vec2] | null; hiddenPts: Point2D[] };
  evalPhi: (z: number) => number;
  mapPoint: (u: number, v: number) => { z1: number; z2: number; a1: number; a2: number };
}

/**
 * Pure-Space Teaching Preset Cuts:
 * Oblique ~56° separation crossing near the origin so all 4 quadrants are generous:
 *  - Linear: unmistakable 2D shear into an open parallelogram
 *  - ReLU:   Q1 stays open, NW flattens onto h₂, SE flattens onto h₁, SW collapses to (0, 0)
 *  - tanh:   smooth rubber compression into (−1, 1)²
 */
export function createPureSpacePresetCuts(): { h1: CutHandles; h2: CutHandles } {
  return {
    h1: makeCutFromNormalAngle(18, 0.06, 0.22, 0.78),
    h2: makeCutFromNormalAngle(74, 0.06, 0.22, 0.78),
  };
}

export function evaluatePureSpace(opts: {
  cutH1: CutHandles;
  cutH2: CutHandles;
  actFrom: ActivationId;
  actTo: ActivationId;
  actT: number;
}): PureSpaceEval {
  const { cutH1, cutH2, actFrom, actTo, actT } = opts;
  const h1 = weightsFromCut(cutH1);
  const h2 = weightsFromCut(cutH2);
  const evalPhi = (z: number) => evalBlendedActivation(actFrom, actTo, actT, z);

  const mapPoint = (u: number, v: number) => {
    const z1 = h1.w1 * u + h1.w2 * v + h1.b;
    const z2 = h2.w1 * u + h2.w2 * v + h2.b;
    return { z1, z2, a1: evalPhi(z1), a2: evalPhi(z2) };
  };

  // Sample 9 × 9 across [-1, 1]² plus origin (0, 0) for stable, generous square framing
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

  const mesh: MeshPolyline[] = [];
  for (let i = 0; i < GRID_STEPS; i++) {
    const val = -1 + (2 * i) / (GRID_STEPS - 1);
    const uLine = sampleGridLineWithCreases(true, val, h1, h2, evalPhi);
    mesh.push({
      kind: 'u-line',
      index: i,
      value: val,
      inputPts: uLine.inputPts,
      hiddenPts: uLine.hiddenPts,
    });
    const vLine = sampleGridLineWithCreases(false, val, h1, h2, evalPhi);
    mesh.push({
      kind: 'v-line',
      index: i,
      value: val,
      inputPts: vLine.inputPts,
      hiddenPts: vLine.hiddenPts,
    });
  }

  const creaseH1 = sampleCrease(h1, h1, h2, evalPhi);
  const creaseH2 = sampleCrease(h2, h1, h2, evalPhi);

  return { h1, h2, bounds, mesh, creaseH1, creaseH2, evalPhi, mapPoint };
}

// ── Perceptual 4-Corner OKLab Spatial Color Field ────────────────────────────

interface OkLab {
  L: number;
  a: number;
  b: number;
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = clamp(c, 0, 1);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function rgbToOklab(r8: number, g8: number, b8: number): OkLab {
  const r = srgbToLinear(r8 / 255);
  const g = srgbToLinear(g8 / 255);
  const b = srgbToLinear(b8 / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToHex(L: number, a: number, b: number): string {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  const r = Math.round(linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) * 255);
  const g = Math.round(linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) * 255);
  const bl = Math.round(linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s) * 255);
  const hex = (n: number) => clamp(n, 0, 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(bl)}`;
}

/** Four perceptually unmistakable gallery corners for (u, v) ∈ [-1, 1]² */
export const SPATIAL_CORNER_COLORS = {
  nw: '#0D9488', // Teal (-1, +1)
  ne: '#EE900C', // Warm Amber (+1, +1)
  sw: '#3258C8', // Deep Indigo-Blue (-1, -1)
  se: '#E12B5B', // Coral-Rose (+1, -1)
} as const;

const CORNER_NW = rgbToOklab(13, 148, 136);
const CORNER_NE = rgbToOklab(238, 144, 12);
const CORNER_SW = rgbToOklab(50, 88, 200);
const CORNER_SE = rgbToOklab(225, 43, 91);

/** Smooth bilinear OKLab color for any (u, v) ∈ [-1, 1]² */
export function spatialColorHex(u: number, v: number, lightnessDelta = 0): string {
  const tx = clamp((u + 1) * 0.5, 0, 1);
  const ty = clamp((v + 1) * 0.5, 0, 1);
  const bL = lerp(CORNER_SW.L, CORNER_SE.L, tx);
  const bA = lerp(CORNER_SW.a, CORNER_SE.a, tx);
  const bB = lerp(CORNER_SW.b, CORNER_SE.b, tx);
  const tL = lerp(CORNER_NW.L, CORNER_NE.L, tx);
  const tA = lerp(CORNER_NW.a, CORNER_NE.a, tx);
  const tB = lerp(CORNER_NW.b, CORNER_NE.b, tx);

  // Gentle radial chroma lift so center stays lively rather than neutral gray
  const L = clamp(lerp(bL, tL, ty) + lightnessDelta, 0.22, 0.92);
  const a = lerp(bA, tA, ty) * 1.08;
  const b = lerp(bB, tB, ty) * 1.08;
  return oklabToHex(L, a, b);
}

// ── Exact Crease Splitting & Polyline Knot Insertion ─────────────────────────

/** Clip a convex polygon to the half-plane sign * (w1*u + w2*v + b) >= 0 */
export function clipPolygonByNeuron(
  poly: readonly Vec2[],
  w: HiddenNeuronWeights,
  sign: 1 | -1
): Vec2[] {
  if (poly.length < 3) return [];
  const out: Vec2[] = [];
  const evalFn = (p: Vec2) => sign * (w.w1 * p.u + w.w2 * p.v + w.b);

  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const next = poly[(i + 1) % poly.length];
    const dCur = evalFn(cur);
    const dNext = evalFn(next);
    const inCur = dCur >= -1e-7;
    const inNext = dNext >= -1e-7;

    if (inCur && inNext) {
      out.push(next);
    } else if (inCur && !inNext) {
      const denom = dCur - dNext;
      const t = Math.abs(denom) > 1e-9 ? clamp(dCur / denom, 0, 1) : 0.5;
      out.push({ u: lerp(cur.u, next.u, t), v: lerp(cur.v, next.v, t) });
    } else if (!inCur && inNext) {
      const denom = dCur - dNext;
      const t = Math.abs(denom) > 1e-9 ? clamp(dCur / denom, 0, 1) : 0.5;
      out.push({ u: lerp(cur.u, next.u, t), v: lerp(cur.v, next.v, t) });
      out.push(next);
    }
  }
  return out;
}

/** Split a convex UV polygon cleanly along both z1 = 0 and z2 = 0 creases */
export function splitQuadByCreases(
  quad: readonly Vec2[],
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights
): Vec2[][] {
  // Fast path: check if all 4 vertices have identical signs for both h1 and h2
  let minZ1 = Infinity;
  let maxZ1 = -Infinity;
  let minZ2 = Infinity;
  let maxZ2 = -Infinity;
  for (let i = 0; i < quad.length; i++) {
    const p = quad[i];
    const z1 = h1.w1 * p.u + h1.w2 * p.v + h1.b;
    const z2 = h2.w1 * p.u + h2.w2 * p.v + h2.b;
    if (z1 < minZ1) minZ1 = z1;
    if (z1 > maxZ1) maxZ1 = z1;
    if (z2 < minZ2) minZ2 = z2;
    if (z2 > maxZ2) maxZ2 = z2;
  }

  const crosses1 = minZ1 < -1e-5 && maxZ1 > 1e-5;
  const crosses2 = minZ2 < -1e-5 && maxZ2 > 1e-5;
  if (!crosses1 && !crosses2) {
    return [quad as Vec2[]];
  }

  let pieces: Vec2[][] = [quad as Vec2[]];
  if (crosses1) {
    const next: Vec2[][] = [];
    for (const p of pieces) {
      const pos = clipPolygonByNeuron(p, h1, 1);
      const neg = clipPolygonByNeuron(p, h1, -1);
      if (pos.length >= 3) next.push(pos);
      if (neg.length >= 3) next.push(neg);
    }
    pieces = next;
  }
  if (crosses2) {
    const next: Vec2[][] = [];
    for (const p of pieces) {
      const pos = clipPolygonByNeuron(p, h2, 1);
      const neg = clipPolygonByNeuron(p, h2, -1);
      if (pos.length >= 3) next.push(pos);
      if (neg.length >= 3) next.push(neg);
    }
    pieces = next;
  }
  return pieces;
}

/** Insert exact z1 = 0 and z2 = 0 crossings along a UV polyline so ReLU bends are razor-sharp */
export function insertCreaseKnots(
  pts: readonly Vec2[],
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights
): Vec2[] {
  if (pts.length < 2) return pts.slice();
  const out: Vec2[] = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const z1a = h1.w1 * a.u + h1.w2 * a.v + h1.b;
    const z1b = h1.w1 * b.u + h1.w2 * b.v + h1.b;
    const z2a = h2.w1 * a.u + h2.w2 * a.v + h2.b;
    const z2b = h2.w1 * b.u + h2.w2 * b.v + h2.b;

    const ts: number[] = [];
    if ((z1a < 0 && z1b > 0) || (z1a > 0 && z1b < 0)) {
      const t = z1a / (z1a - z1b);
      if (t > 1e-4 && t < 1 - 1e-4) ts.push(t);
    }
    if ((z2a < 0 && z2b > 0) || (z2a > 0 && z2b < 0)) {
      const t = z2a / (z2a - z2b);
      if (t > 1e-4 && t < 1 - 1e-4) ts.push(t);
    }
    if (ts.length === 2 && ts[0] > ts[1]) {
      const tmp = ts[0];
      ts[0] = ts[1];
      ts[1] = tmp;
    }
    for (let k = 0; k < ts.length; k++) {
      out.push({ u: lerp(a.u, b.u, ts[k]), v: lerp(a.v, b.v, ts[k]) });
    }
    out.push(b);
  }
  return out;
}

/** Clip the unit square [-1, 1]² by z1 <= 0 and z2 <= 0 (ReLU origin preimage) */
export function getCollapsedOriginPreimage(
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights
): Vec2[] {
  const box: Vec2[] = [
    { u: -1, v: -1 },
    { u: 1, v: -1 },
    { u: 1, v: 1 },
    { u: -1, v: 1 },
  ];
  return clipPolygonByNeuron(clipPolygonByNeuron(box, h1, -1), h2, -1);
}

/**
 * Compute exact line segment in [-1, 1]² where targetNeuron = targetZ and collapsedNeuron <= 0
 * (the entire ReLU preimage that flattened onto a single point on one axis!)
 */
export function getCollapsedAxisPreimage(
  targetNeuron: HiddenNeuronWeights,
  targetZ: number,
  collapsedNeuron: HiddenNeuronWeights
): [Vec2, Vec2] | null {
  const bEff = targetNeuron.bUnit - targetZ / HIDDEN_GAIN;
  const p0u = -bEff * targetNeuron.nu;
  const p0v = -bEff * targetNeuron.nv;
  const clipped = clipLineToBox(p0u, p0v, targetNeuron.tu, targetNeuron.tv, -1, 1, -1, 1);
  if (!clipped) return null;

  let a = clipped.a;
  let b = clipped.b;
  const fa = collapsedNeuron.w1 * a.u + collapsedNeuron.w2 * a.v + collapsedNeuron.b;
  const fb = collapsedNeuron.w1 * b.u + collapsedNeuron.w2 * b.v + collapsedNeuron.b;

  if (fa > 1e-5 && fb > 1e-5) return null;
  if (fa > 0 && fb <= 0) {
    const t = fa / (fa - fb);
    a = { u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t) };
  } else if (fb > 0 && fa <= 0) {
    const t = fa / (fa - fb);
    b = { u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t) };
  }
  return [a, b];
}

// ── Bidirectional Continuous Hidden → Input Space Inverter ───────────────────

export interface HiddenInverseResult {
  u: number;
  v: number;
  z1: number;
  z2: number;
  a1: number;
  a2: number;
  dist: number;
  collapsedH1: boolean;
  collapsedH2: boolean;
}

export function invertHiddenPoint(
  targetA1: number,
  targetA2: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  actFrom: ActivationId,
  actTo: ActivationId,
  actT: number
): HiddenInverseResult {
  const evalPhi = (z: number) => evalBlendedActivation(actFrom, actTo, actT, z);
  const det = h1.w1 * h2.w2 - h1.w2 * h2.w1;

  // 1) Fast exact analytical inverse when activation is pure & locally invertible
  if (Math.abs(det) > 1e-4 && (actT >= 0.999 || actFrom === actTo)) {
    const invAct = (a: number): number | null => {
      if (actTo === 'linear') return a;
      if (actTo === 'tanh') {
        if (Math.abs(a) < 0.998) return Math.atanh(a) / 1.45;
        return null;
      }
      if (actTo === 'relu') {
        return a > 0.002 ? a : null;
      }
      return null;
    };
    const z1 = invAct(targetA1);
    const z2 = invAct(targetA2);
    if (z1 !== null && z2 !== null) {
      const r1 = z1 - h1.b;
      const r2 = z2 - h2.b;
      const u = (r1 * h2.w2 - h1.w2 * r2) / det;
      const v = (h1.w1 * r2 - r1 * h2.w1) / det;
      if (u >= -1 && u <= 1 && v >= -1 && v <= 1) {
        const a1 = evalPhi(z1);
        const a2 = evalPhi(z2);
        return {
          u,
          v,
          z1,
          z2,
          a1,
          a2,
          dist: Math.hypot(a1 - targetA1, a2 - targetA2),
          collapsedH1: false,
          collapsedH2: false,
        };
      }
    }
  }

  // 2) Coarse 17 × 17 scan + local coordinate polish (handles morphing, ReLU folds & parallel cuts)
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

  // Pattern search refinement (5 halving steps -> sub-pixel accuracy, zero derivative blowups)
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
    if (!improved) step *= 0.5;
    else step *= 0.65;
  }

  const z1 = h1.w1 * bestU + h1.w2 * bestV + h1.b;
  const z2 = h2.w1 * bestU + h2.w2 * bestV + h2.b;
  const a1 = evalPhi(z1);
  const a2 = evalPhi(z2);
  const isRelu = actTo === 'relu' && actT > 0.92;

  return {
    u: bestU,
    v: bestV,
    z1,
    z2,
    a1,
    a2,
    dist: Math.hypot(a1 - targetA1, a2 - targetA2),
    collapsedH1: isRelu && a1 <= 0.025 && z1 <= 0.02,
    collapsedH2: isRelu && a2 <= 0.025 && z2 <= 0.02,
  };
}
