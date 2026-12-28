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
  formatSigned,
  setTransform,
  type SvgButtonHandle,
} from './ch2_helpers';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import {
  BALANCE_BAND_POINTS,
  clamp,
  clipCutToUnitBox,
  clipLineToBox,
  cloneCut,
  lerp,
  perpendicularFootUV,
  type BalanceFarmPoint,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type OutputSeparator,
  type Point2D,
  type Vec2,
} from '../math/spaceFolding';
import {
  cloneWeights,
  computeTargetHiddenBounds,
  createAdamTrainer,
  createScrambledWeights,
  cutHandlesFromNeuron,
  evalTrainPhi,
  hiddenNeuronFromRaw,
  outputCutHandlesFromSep,
  outputSeparatorFromRaw,
  rawNeuronFromCut,
  rawOutputFromCut,
  resetAdamMoments,
  stepAdam,
  type AdamTrainerState,
  type MlpWeights,
  type OutputCutHandles,
  type TrainActivation,
} from '../math/autoTrain';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ═════════════════════════════════════════════════════════════════════════════
// CONSTANTS & CAPTIONS
// ═════════════════════════════════════════════════════════════════════════════

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.13)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.13)';

const HANDLE_PAD_PX = 22;
const MIN_HANDLE_SEP_PX = 64;

/** Smooth, display-rate-independent Adam speed (~52 steps/sec => ~3.2–4.2s full convergence) */
const TARGET_STEPS_PER_SEC = 52;
const CONVERGED_LOSS_THRESHOLD = 0.05;
const MANUAL_STEP_NUDGE = 5;

const CAPTION_OPEN =
  'You just found those cuts by hand. Now watch the network learn them on its own — press Train to nudge the weights downhill step by step, or Scramble to watch it find a brand-new fold.';
const CAPTION_CLOSED =
  'Gradient descent moved all three cuts together — nudging every weight downhill until the hidden space folded the balance band into one clean separation.';

// ═════════════════════════════════════════════════════════════════════════════
// GEOMETRY, PIXEL-SPACE CLAMPING & FAST 32×32 MARCHING SQUARES
// ═════════════════════════════════════════════════════════════════════════════

interface PlotRect {
  ox: number;
  oy: number;
  w: number;
  h: number;
  xEnd: number;
  yTop: number;
  cx: number;
  cy: number;
}

function makePlotRect(ox: number, yTop: number, w: number, h: number): PlotRect {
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

function cloneOutputCut(out: OutputCutHandles): OutputCutHandles {
  return {
    p1: { x: out.p1.x, y: out.p1.y },
    p2: { x: out.p2.x, y: out.p2.y },
    sideSign: out.sideSign,
  };
}

function constrainHandlePx(
  rect: PlotRect,
  rawMoving: Point2D,
  anchor: Point2D,
  fallbackDir: Point2D
): Point2D {
  const minX = rect.ox + HANDLE_PAD_PX;
  const maxX = rect.xEnd - HANDLE_PAD_PX;
  const minY = rect.yTop + HANDLE_PAD_PX;
  const maxY = rect.oy - HANDLE_PAD_PX;

  const target: Point2D = {
    x: clamp(rawMoving.x, minX, maxX),
    y: clamp(rawMoving.y, minY, maxY),
  };

  const dx = target.x - anchor.x;
  const dy = target.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= MIN_HANDLE_SEP_PX) return target;

  const ux = dist > 1e-4 ? dx / dist : fallbackDir.x;
  const uy = dist > 1e-4 ? dy / dist : fallbackDir.y;
  const pushedX = anchor.x + ux * MIN_HANDLE_SEP_PX;
  const pushedY = anchor.y + uy * MIN_HANDLE_SEP_PX;

  if (pushedX >= minX && pushedX <= maxX && pushedY >= minY && pushedY <= maxY) {
    return { x: pushedX, y: pushedY };
  }

  const R2 = MIN_HANDLE_SEP_PX * MIN_HANDLE_SEP_PX;
  const candidates: Point2D[] = [];

  for (const bx of [minX, maxX]) {
    const rem = R2 - (bx - anchor.x) * (bx - anchor.x);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const by of [anchor.y - root, anchor.y + root]) {
        if (by >= minY && by <= maxY) candidates.push({ x: bx, y: by });
      }
    }
  }
  for (const by of [minY, maxY]) {
    const rem = R2 - (by - anchor.y) * (by - anchor.y);
    if (rem >= 0) {
      const root = Math.sqrt(rem);
      for (const bx of [anchor.x - root, anchor.x + root]) {
        if (bx >= minX && bx <= maxX) candidates.push({ x: bx, y: by });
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

  return { x: clamp(pushedX, minX, maxX), y: clamp(pushedY, minY, maxY) };
}

function translatePairPx(
  rect: PlotRect,
  origA: Point2D,
  origB: Point2D,
  deltaX: number,
  deltaY: number
): { a: Point2D; b: Point2D } {
  const minX = rect.ox + HANDLE_PAD_PX;
  const maxX = rect.xEnd - HANDLE_PAD_PX;
  const minY = rect.yTop + HANDLE_PAD_PX;
  const maxY = rect.oy - HANDLE_PAD_PX;

  const minDX = Math.max(minX - origA.x, minX - origB.x);
  const maxDX = Math.min(maxX - origA.x, maxX - origB.x);
  const minDY = Math.max(minY - origA.y, minY - origB.y);
  const maxDY = Math.min(maxY - origA.y, maxY - origB.y);

  const dx = clamp(deltaX, minDX, maxDX);
  const dy = clamp(deltaY, minDY, maxDY);

  return {
    a: { x: origA.x + dx, y: origA.y + dy },
    b: { x: origB.x + dx, y: origB.y + dy },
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
  tickLen = 9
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

function clipHiddenHalfPlanePath(
  rect: PlotRect,
  bounds: HiddenViewBounds,
  sep: OutputSeparator,
  sign: 1 | -1
): string {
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

    if (inCur && inNext) {
      out.push(next);
    } else if (inCur && !inNext) {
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
    const clean = Math.abs(v) < 1e-6 ? 0 : Math.round(v * 100) / 100;
    ticks.push(clean);
  }
  return ticks;
}

function formatTickNum(v: number): string {
  if (Math.abs(v) < 1e-6) return '0';
  const s = v.toFixed(2).replace(/\.?0+$/, '');
  return s.replace('-', '−');
}

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const variant =
    BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim') ??
    BOLD_CUE_VARIANTS[BOLD_CUE_VARIANTS.length - 1];
  return variant.create(underlay, overlay, shell);
}

// ── Warped 11 × 11 Mesh, Creases & 32 × 32 Projected Region ──────────────────

const GRID_STEPS = 11;
const GRID_SUBDIV = 28;
const MS_RES = 32;
const MS_GRID = new Float32Array((MS_RES + 1) * (MS_RES + 1));

interface DirectedSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

function sampleWarpedGridLine(
  isULine: boolean,
  fixedVal: number,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (z: number) => number
): Point2D[] {
  const sVals: number[] = [];
  for (let i = 0; i <= GRID_SUBDIV; i++) {
    sVals.push(-1 + (2 * i) / GRID_SUBDIV);
  }
  const addCross = (w: HiddenNeuronWeights) => {
    const denom = isULine ? w.w2 : w.w1;
    if (Math.abs(denom) > 1e-6) {
      const sCross = isULine
        ? -(w.w1 * fixedVal + w.b) / w.w2
        : -(w.w2 * fixedVal + w.b) / w.w1;
      if (sCross > -1 && sCross < 1) sVals.push(sCross);
    }
  };
  addCross(h1);
  addCross(h2);
  sVals.sort((a, b) => a - b);

  const pts: Point2D[] = [];
  let prevS = -999;
  for (let i = 0; i < sVals.length; i++) {
    const s = sVals[i];
    if (s - prevS < 1e-4) continue;
    prevS = s;
    const u = isULine ? fixedVal : s;
    const v = isULine ? s : fixedVal;
    pts.push({
      x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b),
      y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b),
    });
  }
  return pts;
}

function sampleCreaseCurve(
  target: HiddenNeuronWeights,
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  evalPhi: (z: number) => number
): Point2D[] {
  const seg = clipCutToUnitBox(target);
  if (!seg) return [];
  const [a, b] = seg;
  const steps = 26;
  const pts: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = lerp(a.u, b.u, t);
    const v = lerp(a.v, b.v, t);
    pts.push({
      x: evalPhi(h1.w1 * u + h1.w2 * v + h1.b),
      y: evalPhi(h2.w1 * u + h2.w2 * v + h2.b),
    });
  }
  return pts;
}

function computeProjectedDecisionInInputSpace(
  h1: HiddenNeuronWeights,
  h2: HiddenNeuronWeights,
  out: OutputSeparator,
  evalPhi: (z: number) => number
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
      const f1 = MS_GRID[iy * (N + 1) + (ix + 1)];
      const f2 = MS_GRID[(iy + 1) * (N + 1) + (ix + 1)];
      const f3 = MS_GRID[(iy + 1) * (N + 1) + ix];

      const mask = (f0 >= 0 ? 1 : 0) | (f1 >= 0 ? 2 : 0) | (f2 >= 0 ? 4 : 0) | (f3 >= 0 ? 8 : 0);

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
    if (loop.length >= 3) goodLoops.push(loop);
  }

  return { goodLoops, boundarySegs };
}

interface MappedDotEval {
  point: BalanceFarmPoint;
  z1: number;
  z2: number;
  a1: number;
  a2: number;
  correct: boolean;
}

interface TrainFrameEval {
  h1: HiddenNeuronWeights;
  h2: HiddenNeuronWeights;
  outSep: OutputSeparator;
  bounds: HiddenViewBounds;
  mapped: MappedDotEval[];
  correctCount: number;
  total: number;
  pct: number;
  meshPaths: Point2D[][];
  creaseH1: Point2D[];
  creaseH2: Point2D[];
  goodLoops: Vec2[][];
  boundarySegs: Array<[Vec2, Vec2]>;
}

function evaluateTrainFrame(
  weights: MlpWeights,
  activation: TrainActivation,
  bounds: HiddenViewBounds
): TrainFrameEval {
  const h1 = hiddenNeuronFromRaw(weights.w11, weights.w12, weights.b1);
  const h2 = hiddenNeuronFromRaw(weights.w21, weights.w22, weights.b2);
  const outSep = outputSeparatorFromRaw(weights.v1, weights.v2, weights.c);
  const evalPhi = (z: number) => evalTrainPhi(activation, z);

  const n = BALANCE_BAND_POINTS.length;
  const mapped: MappedDotEval[] = new Array(n);
  let correctCount = 0;

  for (let i = 0; i < n; i++) {
    const pt = BALANCE_BAND_POINTS[i];
    const z1 = h1.w1 * pt.u + h1.w2 * pt.v + h1.b;
    const z2 = h2.w1 * pt.u + h2.w2 * pt.v + h2.b;
    const a1 = evalPhi(z1);
    const a2 = evalPhi(z2);
    const logit = weights.v1 * a1 + weights.v2 * a2 + weights.c;
    const correct = (logit >= 0) === pt.isGood;
    if (correct) correctCount++;
    mapped[i] = { point: pt, z1, z2, a1, a2, correct };
  }

  const meshPaths: Point2D[][] = [];
  for (let i = 0; i < GRID_STEPS; i++) {
    const val = -1 + (2 * i) / (GRID_STEPS - 1);
    meshPaths.push(sampleWarpedGridLine(true, val, h1, h2, evalPhi));
    meshPaths.push(sampleWarpedGridLine(false, val, h1, h2, evalPhi));
  }

  const creaseH1 = sampleCreaseCurve(h1, h1, h2, evalPhi);
  const creaseH2 = sampleCreaseCurve(h2, h1, h2, evalPhi);
  const { goodLoops, boundarySegs } = computeProjectedDecisionInInputSpace(h1, h2, outSep, evalPhi);

  return {
    h1,
    h2,
    outSep,
    bounds,
    mapped,
    correctCount,
    total: n,
    pct: n > 0 ? Math.round((correctCount / n) * 100) : 0,
    meshPaths,
    creaseH1,
    creaseH2,
    goodLoops,
    boundarySegs,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// TOP BAR (CLEAN LEGEND LEFT · OPEN CENTER · ReLU|tanh + STEP/LOSS + ACC RIGHT)
// ═════════════════════════════════════════════════════════════════════════════

interface TopBarHandle {
  group: SVGGElement;
  setActivation(act: TrainActivation, immediate?: boolean): void;
  setMetrics(
    step: number,
    loss: number,
    lossHistory: readonly number[],
    correct: number,
    total: number,
    pct: number,
    celebrate: boolean
  ): void;
  setControlsLocked(locked: boolean, immediate?: boolean): void;
}

function createTopBar(opts: {
  parent: Element;
  shadowId: string;
  initialAct: TrainActivation;
  onSelectActivation: (act: TrainActivation) => void;
}): TopBarHandle {
  const { parent, shadowId, initialAct, onSelectActivation } = opts;
  const group = svgEl('g', { class: 's34-topbar' }, parent);

  // ── Left: Whisper-clean Harvest & Cuts Legend aligned to Input Space left edge (x = 156)
  const legendG = svgEl(
    'g',
    { transform: 'translate(156, 58)', 'pointer-events': 'none' },
    group
  );

  svgEl('circle', { cx: 6, cy: -2, r: 4.5, fill: colors.green }, legendG);
  svgText(
    'Good',
    {
      x: 17,
      y: 2.5,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.2,
      'font-weight': 500,
    },
    legendG
  );

  svgEl('path', { d: diamondPath(74, -2, 5.1), fill: colors.rose }, legendG);
  svgText(
    'Poor',
    {
      x: 85,
      y: 2.5,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.2,
      'font-weight': 500,
    },
    legendG
  );

  svgEl(
    'line',
    { x1: 132, y1: -10, x2: 132, y2: 6, stroke: colors.border, 'stroke-width': 1.2 },
    legendG
  );

  svgEl(
    'line',
    {
      x1: 148,
      y1: -2,
      x2: 164,
      y2: -2,
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    legendG
  );
  svgText(
    'h₁',
    {
      x: 171,
      y: 2.5,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    legendG
  );

  svgEl(
    'line',
    {
      x1: 204,
      y1: -2,
      x2: 220,
      y2: -2,
      stroke: VIOLET,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    legendG
  );
  svgText(
    'h₂',
    {
      x: 227,
      y: 2.5,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    legendG
  );

  svgEl(
    'line',
    {
      x1: 262,
      y1: -2,
      x2: 278,
      y2: -2,
      stroke: colors.textPrimary,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    legendG
  );
  svgText(
    'Output',
    {
      x: 286,
      y: 2.5,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.2,
      'font-weight': 500,
    },
    legendG
  );

  // ── Right (x = 1096..1764 — leaves pure open center x = 824..1096 for Aurora "Your turn" pill!)

  // 1) Monochrome `ReLU | tanh` segmented pill (x = 1096..1232, w = 136, h = 36)
  const segG = svgEl('g', { transform: 'translate(1096, 40)' }, group);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 136,
      height: 36,
      rx: 18,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    segG
  );

  const thumbW = 64;
  const thumbXRelu = 3;
  const thumbXTanh = 69;
  const segThumb = svgEl(
    'rect',
    {
      x: initialAct === 'relu' ? thumbXRelu : thumbXTanh,
      y: 3,
      width: thumbW,
      height: 30,
      rx: 15,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
      'pointer-events': 'none',
    },
    segG
  );

  const makeSegOption = (act: TrainActivation, label: string, xOffset: number) => {
    const optG = svgEl(
      'g',
      {
        cursor: 'pointer',
        role: 'button',
        tabindex: '0',
      },
      segG
    );
    svgEl(
      'rect',
      { x: xOffset, y: 0, width: 68, height: 36, rx: 18, fill: 'transparent' },
      optG
    );
    const txt = svgText(
      label,
      {
        x: xOffset + 34,
        y: 22.8,
        'text-anchor': 'middle',
        fill: act === initialAct ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.2,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      optG
    );
    const trigger = () => onSelectActivation(act);
    optG.addEventListener('click', trigger);
    optG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger();
      }
    });
    return txt;
  };

  const reluTxt = makeSegOption('relu', 'ReLU', 0);
  const tanhTxt = makeSegOption('tanh', 'tanh', 68);

  // 2) Compact mono STEP & LOSS readout + whisper-clean inline loss sparkline (x = 1252..1536)
  const metricsG = svgEl('g', { 'pointer-events': 'none' }, group);

  svgText(
    'STEP',
    {
      x: 1254,
      y: 52.5,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 9.8,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    metricsG
  );
  const stepValText = svgText(
    '0',
    {
      x: 1254,
      y: 70.5,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    metricsG
  );

  svgText(
    'LOSS',
    {
      x: 1326,
      y: 52.5,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 9.8,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    metricsG
  );
  const lossValText = svgText(
    '0.66',
    {
      x: 1326,
      y: 70.5,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    metricsG
  );

  // Whisper-clean inline loss sparkline (~92×22px, zero heavy box!)
  const sparkX = 1434;
  const sparkY = 47;
  const sparkW = 92;
  const sparkH = 22;

  svgEl(
    'line',
    {
      x1: sparkX,
      y1: sparkY + sparkH,
      x2: sparkX + sparkW,
      y2: sparkY + sparkH,
      stroke: colors.border,
      'stroke-width': 1,
    },
    metricsG
  );
  const sparkArea = svgEl(
    'path',
    {
      fill: 'rgba(17, 17, 20, 0.045)',
      d: '',
    },
    metricsG
  );
  const sparkLine = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.65,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      d: '',
    },
    metricsG
  );
  const sparkDot = svgEl(
    'circle',
    {
      cx: sparkX,
      cy: sparkY + sparkH,
      r: 2.5,
      fill: colors.textPrimary,
    },
    metricsG
  );

  // 3) Bold IBM Plex Mono tabular-nums Accuracy % pill (x = 1548..1764, flush with Hidden Space right edge!)
  const accG = svgEl(
    'g',
    { transform: 'translate(1548, 40)', 'pointer-events': 'none' },
    group
  );

  const accBg = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 216,
      height: 36,
      rx: 18,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    accG
  );

  svgText(
    'ACC',
    {
      x: 16,
      y: 22.5,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 11,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    accG
  );

  const accPctWrap = svgEl('g', { transform: 'translate(92, 23.5)' }, accG);
  const accPctText = svgText(
    '60%',
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 700,
      style: 'font-variant-numeric: tabular-nums;',
    },
    accPctWrap
  );

  const accCountText = svgText(
    '90 / 150',
    {
      x: 200,
      y: 22.5,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12.2,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    accG
  );

  let wasPerfect = false;

  return {
    group,
    setActivation(act: TrainActivation, immediate = false) {
      const targetX = act === 'relu' ? thumbXRelu : thumbXTanh;
      gsap.killTweensOf(segThumb);
      if (immediate) {
        segThumb.setAttribute('x', String(targetX));
      } else {
        gsap.to(segThumb, {
          attr: { x: targetX },
          duration: 0.24,
          ease: 'power3.out',
        });
      }
      reluTxt.setAttribute('fill', act === 'relu' ? '#FFFFFF' : colors.textMuted);
      tanhTxt.setAttribute('fill', act === 'tanh' ? '#FFFFFF' : colors.textMuted);
    },
    setMetrics(step, loss, lossHistory, correct, total, pct, celebrate) {
      const isPerfect = correct === total && total > 0;

      stepValText.textContent = String(step);
      lossValText.textContent = loss < 0.005 ? '0.00' : loss.toFixed(2);
      lossValText.setAttribute('fill', isPerfect && loss < 0.08 ? colors.green : colors.textPrimary);

      // Update whisper-clean inline loss sparkline
      const n = lossHistory.length;
      if (n > 0) {
        let maxL = 0.85;
        for (let i = 0; i < n; i++) {
          if (lossHistory[i] > maxL) maxL = lossHistory[i];
        }
        const strokeCol = isPerfect ? colors.green : colors.textPrimary;
        const fillCol = isPerfect ? 'rgba(22, 163, 74, 0.09)' : 'rgba(17, 17, 20, 0.045)';
        sparkLine.setAttribute('stroke', strokeCol);
        sparkArea.setAttribute('fill', fillCol);
        sparkDot.setAttribute('fill', strokeCol);

        if (n === 1) {
          const y0 = sparkY + sparkH - clamp(lossHistory[0] / maxL, 0, 1) * sparkH;
          sparkLine.setAttribute('d', `M ${sparkX} ${y0.toFixed(1)} L ${sparkX + 10} ${y0.toFixed(1)}`);
          sparkArea.setAttribute('d', '');
          sparkDot.setAttribute('cx', (sparkX + 10).toFixed(1));
          sparkDot.setAttribute('cy', y0.toFixed(1));
        } else {
          const stride = Math.max(1, Math.floor(n / 64));
          const pts: Point2D[] = [];
          for (let i = 0; i < n; i += stride) {
            const x = sparkX + (i / (n - 1)) * sparkW;
            const y = sparkY + sparkH - clamp(lossHistory[i] / maxL, 0, 1) * sparkH;
            pts.push({ x, y });
          }
          if ((n - 1) % stride !== 0) {
            const lastY = sparkY + sparkH - clamp(lossHistory[n - 1] / maxL, 0, 1) * sparkH;
            pts.push({ x: sparkX + sparkW, y: lastY });
          }
          const lineD = pts
            .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
            .join(' ');
          const lastPt = pts[pts.length - 1];
          const baseY = (sparkY + sparkH).toFixed(1);
          sparkLine.setAttribute('d', lineD);
          sparkArea.setAttribute(
            'd',
            `${lineD} L ${lastPt.x.toFixed(1)} ${baseY} L ${pts[0].x.toFixed(1)} ${baseY} Z`
          );
          sparkDot.setAttribute('cx', lastPt.x.toFixed(1));
          sparkDot.setAttribute('cy', lastPt.y.toFixed(1));
        }
      }

      // Accuracy pill (turns #16A34A green at 100%)
      accPctText.textContent = `${pct}%`;
      accCountText.textContent = `${correct} / ${total}`;
      accPctText.setAttribute('fill', isPerfect ? colors.green : colors.textPrimary);
      accCountText.setAttribute('fill', isPerfect ? colors.green : colors.textMuted);
      accBg.setAttribute('fill', isPerfect ? 'rgba(22, 163, 74, 0.08)' : colors.surface);
      accBg.setAttribute('stroke', isPerfect ? 'rgba(22, 163, 74, 0.42)' : colors.border);

      if (isPerfect && !wasPerfect && celebrate) {
        const pop = { s: 1 };
        gsap.to(pop, {
          s: 1.15,
          duration: 0.16,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: () => setTransform(accPctWrap, 92, 23.5, pop.s),
        });
      }
      wasPerfect = isPerfect;
    },
    setControlsLocked(locked: boolean, immediate = false) {
      segG.setAttribute('pointer-events', locked ? 'none' : 'auto');
      gsap.killTweensOf(segG);
      if (immediate) {
        gsap.set(segG, { opacity: locked ? 0.38 : 1 });
      } else {
        gsap.to(segG, {
          opacity: locked ? 0.38 : 1,
          duration: 0.24,
          ease: 'power2.out',
        });
      }
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// AXES BUILDERS (`Temp × Rain` INPUT SPACE & `h₁ × h₂` HIDDEN SPACE)
// ═════════════════════════════════════════════════════════════════════════════

function buildTempRainInputAxes(parent: Element, rect: PlotRect): SVGGElement {
  const g = svgEl('g', { class: 's34-input-axes', 'pointer-events': 'none' }, parent);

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
    g
  );

  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.oy,
      x2: rect.xEnd,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    g
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.yTop,
      x2: rect.ox,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    g
  );

  const tempTicks: Array<{ u: number; label: string }> = [
    { u: -1, label: '10°' },
    { u: -0.5, label: '18°' },
    { u: 0, label: '26°' },
    { u: 0.5, label: '34°' },
    { u: 1, label: '42°' },
  ];
  for (const t of tempTicks) {
    const px = uvToPx(rect, t.u, 0).x;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: rect.oy,
        x2: px.toFixed(1),
        y2: rect.oy + 6,
        stroke: colors.axisLine,
        'stroke-width': 1.35,
      },
      g
    );
    svgText(
      t.label,
      {
        x: px.toFixed(1),
        y: rect.oy + 22,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': 500,
      },
      g
    );
  }

  const rainTicks: Array<{ v: number; label: string }> = [
    { v: -1, label: '0' },
    { v: -0.5, label: '25' },
    { v: 0, label: '50' },
    { v: 0.5, label: '75' },
    { v: 1, label: '100' },
  ];
  for (const r of rainTicks) {
    const py = uvToPx(rect, 0, r.v).y;
    svgEl(
      'line',
      {
        x1: rect.ox - 6,
        y1: py.toFixed(1),
        x2: rect.ox,
        y2: py.toFixed(1),
        stroke: colors.axisLine,
        'stroke-width': 1.35,
      },
      g
    );
    svgText(
      r.label,
      {
        x: rect.ox - 12,
        y: (py + 4.2).toFixed(1),
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': 500,
      },
      g
    );
  }

  svgText(
    'Temperature (°C)',
    {
      x: rect.cx.toFixed(1),
      y: (rect.oy + 50).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    g
  );

  svgText(
    'Rainfall (mm)',
    {
      x: 0,
      y: 0,
      transform: `translate(${(rect.ox - 54).toFixed(1)}, ${rect.cy.toFixed(1)}) rotate(-90)`,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    g
  );

  return g;
}

interface HiddenAxesHandle {
  group: SVGGElement;
  update(bounds: HiddenViewBounds): void;
}

function buildHiddenAxes(parent: Element, rect: PlotRect): HiddenAxesHandle {
  const group = svgEl('g', { class: 's34-hidden-axes', 'pointer-events': 'none' }, parent);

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
    group
  );

  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.oy,
      x2: rect.xEnd,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    group
  );
  svgEl(
    'line',
    {
      x1: rect.ox,
      y1: rect.yTop,
      x2: rect.ox,
      y2: rect.oy,
      stroke: colors.axisLine,
      'stroke-width': 1.6,
    },
    group
  );

  const ticksLayer = svgEl('g', {}, group);

  const h1LabelG = svgEl(
    'g',
    { transform: `translate(${rect.cx.toFixed(1)}, ${(rect.oy + 48).toFixed(1)})` },
    group
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1LabelG);
  svgText(
    'h₁',
    {
      x: -4,
      y: 1,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    h1LabelG
  );

  const h2LabelG = svgEl(
    'g',
    { transform: `translate(${(rect.ox - 54).toFixed(1)}, ${rect.cy.toFixed(1)})` },
    group
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2LabelG);
  svgText(
    'h₂',
    {
      x: -4,
      y: 1,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    h2LabelG
  );

  let lastKey = '';

  return {
    group,
    update(bounds: HiddenViewBounds) {
      const minX = bounds.cx - bounds.half;
      const maxX = bounds.cx + bounds.half;
      const minY = bounds.cy - bounds.half;
      const maxY = bounds.cy + bounds.half;
      const key = `${minX.toFixed(2)},${maxX.toFixed(2)},${minY.toFixed(2)},${maxY.toFixed(2)}`;
      if (key === lastKey) return;
      lastKey = key;

      ticksLayer.replaceChildren();

      const xTicks = computeNiceTicks(minX, maxX, 5);
      for (const tv of xTicks) {
        const px = hiddenToPx(rect, bounds, tv, bounds.cy).x;
        if (px < rect.ox + 8 || px > rect.xEnd - 8) continue;
        svgEl(
          'line',
          {
            x1: px.toFixed(1),
            y1: rect.oy,
            x2: px.toFixed(1),
            y2: rect.oy + 6,
            stroke: tv === 0 ? colors.cobalt : colors.axisLine,
            'stroke-width': tv === 0 ? 1.8 : 1.3,
          },
          ticksLayer
        );
        svgText(
          formatTickNum(tv),
          {
            x: px.toFixed(1),
            y: rect.oy + 22,
            'text-anchor': 'middle',
            fill: tv === 0 ? colors.cobalt : colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 12,
            'font-weight': tv === 0 ? 600 : 500,
          },
          ticksLayer
        );
      }

      const yTicks = computeNiceTicks(minY, maxY, 5);
      for (const tv of yTicks) {
        const py = hiddenToPx(rect, bounds, bounds.cx, tv).y;
        if (py < rect.yTop + 8 || py > rect.oy - 8) continue;
        svgEl(
          'line',
          {
            x1: rect.ox - 6,
            y1: py.toFixed(1),
            x2: rect.ox,
            y2: py.toFixed(1),
            stroke: tv === 0 ? VIOLET : colors.axisLine,
            'stroke-width': tv === 0 ? 1.8 : 1.3,
          },
          ticksLayer
        );
        svgText(
          formatTickNum(tv),
          {
            x: rect.ox - 12,
            y: (py + 4).toFixed(1),
            'text-anchor': 'end',
            fill: tv === 0 ? VIOLET : colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 12,
            'font-weight': tv === 0 ? 600 : 500,
          },
          ticksLayer
        );
      }
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// DRAGGABLE HIDDEN CUTS (`h₁` COBALT & `h₂` VIOLET — ACTIVE WHEN PAUSED)
// ═════════════════════════════════════════════════════════════════════════════

interface DraggableHiddenCutHandle {
  group: SVGGElement;
  update(cut: CutHandles, weights: HiddenNeuronWeights): void;
  setInteractive(enabled: boolean, immediate?: boolean): void;
}

function createDraggableHiddenCut(opts: {
  svg: SVGSVGElement;
  parent: Element;
  rect: PlotRect;
  label: 'h₁' | 'h₂';
  color: string;
  softFill: string;
  getCut: () => CutHandles;
  onChange: (next: CutHandles) => void;
  onDragState: (dragging: boolean) => void;
}): DraggableHiddenCutHandle {
  const { svg, parent, rect, label, color, softFill, getCut, onChange, onDragState } = opts;

  const group = svgEl('g', { class: `s34-cut-${label}` }, parent);

  const haloLine = svgEl(
    'line',
    {
      stroke: '#FFFFFF',
      'stroke-width': 5.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.84,
      'pointer-events': 'none',
    },
    group
  );

  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: color,
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.56,
      'pointer-events': 'none',
    },
    group
  );

  const lineEl = svgEl(
    'line',
    {
      stroke: color,
      'stroke-width': 2.65,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    group
  );

  const hitLine = svgEl(
    'line',
    {
      stroke: 'transparent',
      'stroke-width': 22,
      cursor: 'grab',
    },
    group
  );

  const tagG = svgEl('g', { 'pointer-events': 'none' }, group);
  svgEl(
    'rect',
    {
      x: -16,
      y: -12,
      width: 32,
      height: 24,
      rx: 12,
      fill: '#FFFFFF',
      stroke: color,
      'stroke-width': 1.6,
    },
    tagG
  );
  svgText(
    label,
    {
      x: 0,
      y: 4.5,
      'text-anchor': 'middle',
      fill: color,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 700,
    },
    tagG
  );

  const handlesGroup = svgEl('g', {}, group);

  const makeHandle = () => {
    const hg = svgEl('g', { cursor: 'grab' }, handlesGroup);
    const halo = svgEl('circle', { cx: 0, cy: 0, r: 16.5, fill: softFill, opacity: 0 }, hg);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 8.4,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 2.5,
      },
      hg
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.5, fill: color }, hg);
    const hit = svgEl('circle', { cx: 0, cy: 0, r: 22, fill: 'transparent' }, hg);
    return { hg, halo, hit };
  };

  const hA = makeHandle();
  const hB = makeHandle();

  let enabled = true;
  let dragMode: null | {
    part: 'p1' | 'p2' | 'line';
    startPt: Point2D;
    origP1Px: Point2D;
    origP2Px: Point2D;
    origCut: CutHandles;
    fallbackDir: Point2D;
  } = null;

  const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const orig = cloneCut(getCut());
    const p1Px = uvToPx(rect, orig.p1.u, orig.p1.v);
    const p2Px = uvToPx(rect, orig.p2.u, orig.p2.v);
    const dx = p2Px.x - p1Px.x;
    const dy = p2Px.y - p1Px.y;
    const len = Math.hypot(dx, dy) || 1;

    dragMode = {
      part,
      startPt: pt,
      origP1Px: p1Px,
      origP2Px: p2Px,
      origCut: orig,
      fallbackDir: part === 'p1' ? { x: -dx / len, y: -dy / len } : { x: dx / len, y: dy / len },
    };

    try {
      targetEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState(true);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const moveDrag = (e: PointerEvent) => {
    if (!dragMode || !enabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;

    if (dragMode.part === 'line') {
      const moved = translatePairPx(
        rect,
        dragMode.origP1Px,
        dragMode.origP2Px,
        pt.x - dragMode.startPt.x,
        pt.y - dragMode.startPt.y
      );
      onChange({
        p1: pxToUV(rect, moved.a.x, moved.a.y),
        p2: pxToUV(rect, moved.b.x, moved.b.y),
        sideSign: dragMode.origCut.sideSign,
      });
    } else if (dragMode.part === 'p1') {
      const nextPx = constrainHandlePx(rect, pt, dragMode.origP2Px, dragMode.fallbackDir);
      onChange({
        p1: pxToUV(rect, nextPx.x, nextPx.y),
        p2: { ...dragMode.origCut.p2 },
        sideSign: dragMode.origCut.sideSign,
      });
    } else {
      const nextPx = constrainHandlePx(rect, pt, dragMode.origP1Px, dragMode.fallbackDir);
      onChange({
        p1: { ...dragMode.origCut.p1 },
        p2: pxToUV(rect, nextPx.x, nextPx.y),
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
    onDragState(false);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
  };

  const wireTarget = (el: Element, part: 'p1' | 'p2' | 'line', halo?: SVGCircleElement) => {
    el.addEventListener('pointerdown', (e) => startDrag(part, el, e as PointerEvent));
    el.addEventListener('pointermove', (e) => moveDrag(e as PointerEvent));
    el.addEventListener('pointerup', (e) => endDrag(el, e as PointerEvent));
    el.addEventListener('pointercancel', (e) => endDrag(el, e as PointerEvent));
    if (halo) {
      el.addEventListener('pointerenter', () => {
        if (enabled) gsap.to(halo, { opacity: 0.9, duration: 0.15, overwrite: 'auto' });
      });
      el.addEventListener('pointerleave', () => {
        if (!dragMode) gsap.to(halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
      });
    }
  };

  wireTarget(hitLine, 'line');
  wireTarget(hA.hit, 'p1', hA.halo);
  wireTarget(hB.hit, 'p2', hB.halo);

  return {
    group,
    update(cut: CutHandles, weights: HiddenNeuronWeights) {
      const seg = clipCutToUnitBox(weights);
      if (seg) {
        const a = uvToPx(rect, seg[0].u, seg[0].v);
        const b = uvToPx(rect, seg[1].u, seg[1].v);
        for (const l of [haloLine, lineEl, hitLine]) {
          l.setAttribute('x1', a.x.toFixed(1));
          l.setAttribute('y1', a.y.toFixed(1));
          l.setAttribute('x2', b.x.toFixed(1));
          l.setAttribute('y2', b.y.toFixed(1));
        }

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const rawNx = weights.nu / rect.w;
        const rawNy = -weights.nv / rect.h;
        const nLen = Math.hypot(rawNx, rawNy) || 1;
        ticksPath.setAttribute(
          'd',
          buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len, 24, 8.5)
        );

        const topEnd = a.y < b.y ? a : b;
        const botEnd = a.y < b.y ? b : a;
        const dirX = botEnd.x - topEnd.x;
        const dirY = botEnd.y - topEnd.y;
        const dLen = Math.hypot(dirX, dirY) || 1;
        const tagX = clamp(topEnd.x + (dirX / dLen) * 28, rect.ox + 22, rect.xEnd - 22);
        const tagY = clamp(topEnd.y + (dirY / dLen) * 28, rect.yTop + 18, rect.oy - 18);
        setTransform(tagG, tagX, tagY, 1);
        tagG.style.display = '';
      } else {
        for (const l of [haloLine, lineEl, hitLine]) {
          l.setAttribute('x1', '-999');
          l.setAttribute('y1', '-999');
          l.setAttribute('x2', '-999');
          l.setAttribute('y2', '-999');
        }
        ticksPath.setAttribute('d', '');
        tagG.style.display = 'none';
      }

      const p1 = uvToPx(rect, cut.p1.u, cut.p1.v);
      const p2 = uvToPx(rect, cut.p2.u, cut.p2.v);
      setTransform(hA.hg, p1.x, p1.y, 1);
      setTransform(hB.hg, p2.x, p2.y, 1);
    },
    setInteractive(nextEnabled: boolean, immediate = false) {
      enabled = nextEnabled;
      if (!enabled) dragMode = null;
      hitLine.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
      hitLine.setAttribute('cursor', enabled ? 'grab' : 'default');
      handlesGroup.setAttribute('pointer-events', enabled ? 'auto' : 'none');
      gsap.killTweensOf(handlesGroup);
      if (immediate) {
        gsap.set(handlesGroup, { opacity: enabled ? 1 : 0 });
      } else {
        gsap.to(handlesGroup, {
          opacity: enabled ? 1 : 0,
          duration: enabled ? 0.24 : 0.18,
          ease: 'power2.out',
        });
      }
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// DRAGGABLE `#111114` OUTPUT CUT IN HIDDEN SPACE (DIAMOND HANDLES + EMERALD TICKS)
// ═════════════════════════════════════════════════════════════════════════════

interface DraggableOutputCutHandle {
  update(outCut: OutputCutHandles, sep: OutputSeparator, bounds: HiddenViewBounds): void;
  setInteractive(enabled: boolean, immediate?: boolean): void;
}

function createDraggableOutputCut(opts: {
  svg: SVGSVGElement;
  lineLayer: SVGGElement;
  handlesLayer: SVGGElement;
  rect: PlotRect;
  shadowId: string;
  getOutCut: () => OutputCutHandles;
  getBounds: () => HiddenViewBounds;
  onChange: (next: OutputCutHandles) => void;
  onDragState: (dragging: boolean) => void;
}): DraggableOutputCutHandle {
  const { svg, lineLayer, handlesLayer, rect, shadowId, getOutCut, getBounds, onChange, onDragState } =
    opts;

  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 1.75,
      'stroke-opacity': 0.6,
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

  const lineHalo = svgEl(
    'line',
    {
      stroke: '#FFFFFF',
      'stroke-width': 5.8,
      'stroke-opacity': 0.82,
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
      'stroke-width': 26,
      'stroke-linecap': 'round',
      cursor: 'grab',
    },
    handlesLayer
  );

  const diamondsGroup = svgEl('g', {}, handlesLayer);

  const makeDiamondHandle = () => {
    const g = svgEl('g', { cursor: 'grab' }, diamondsGroup);
    const halo = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 20, fill: 'rgba(17, 17, 20, 0.09)', opacity: 0 },
      g
    );
    svgEl(
      'rect',
      {
        x: -9,
        y: -9,
        width: 18,
        height: 18,
        rx: 5,
        fill: '#FFFFFF',
        stroke: '#111114',
        'stroke-width': 2.5,
        transform: 'rotate(45)',
        filter: `url(#${shadowId})`,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.7, fill: colors.green, 'pointer-events': 'none' }, g);
    const hit = svgEl('circle', { cx: 0, cy: 0, r: 24, fill: 'transparent' }, g);
    return { g, halo, hit };
  };

  const handleA = makeDiamondHandle();
  const handleB = makeDiamondHandle();

  let enabled = true;
  let dragMode: null | {
    part: 'p1' | 'p2' | 'line';
    startPt: Point2D;
    origP1Px: Point2D;
    origP2Px: Point2D;
    origOut: OutputCutHandles;
    bounds: HiddenViewBounds;
    fallbackDir: Point2D;
  } = null;

  const setLineGlow = (on: boolean) => {
    gsap.to(lineGlow, {
      attr: { 'stroke-opacity': on ? 0.14 : 0 },
      duration: 0.15,
      overwrite: 'auto',
    });
  };

  const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
    if (!enabled) return;
    e.preventDefault();
    e.stopPropagation();
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;

    const orig = cloneOutputCut(getOutCut());
    const bounds = getBounds();
    const p1Px = hiddenToPx(rect, bounds, orig.p1.x, orig.p1.y);
    const p2Px = hiddenToPx(rect, bounds, orig.p2.x, orig.p2.y);
    const dx = p2Px.x - p1Px.x;
    const dy = p2Px.y - p1Px.y;
    const len = Math.hypot(dx, dy) || 1;

    dragMode = {
      part,
      startPt: pt,
      origP1Px: p1Px,
      origP2Px: p2Px,
      origOut: orig,
      bounds: { ...bounds },
      fallbackDir: part === 'p1' ? { x: -dx / len, y: -dy / len } : { x: dx / len, y: dy / len },
    };

    try {
      targetEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState(true);
    setLineGlow(true);
    if (part === 'p1') gsap.to(handleA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    if (part === 'p2') gsap.to(handleB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const moveDrag = (e: PointerEvent) => {
    if (!dragMode || !enabled) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;

    if (dragMode.part === 'line') {
      const moved = translatePairPx(
        rect,
        dragMode.origP1Px,
        dragMode.origP2Px,
        pt.x - dragMode.startPt.x,
        pt.y - dragMode.startPt.y
      );
      onChange({
        p1: pxToHidden(rect, dragMode.bounds, moved.a.x, moved.a.y),
        p2: pxToHidden(rect, dragMode.bounds, moved.b.x, moved.b.y),
        sideSign: dragMode.origOut.sideSign,
      });
    } else if (dragMode.part === 'p1') {
      const nextPx = constrainHandlePx(rect, pt, dragMode.origP2Px, dragMode.fallbackDir);
      onChange({
        p1: pxToHidden(rect, dragMode.bounds, nextPx.x, nextPx.y),
        p2: { ...dragMode.origOut.p2 },
        sideSign: dragMode.origOut.sideSign,
      });
    } else {
      const nextPx = constrainHandlePx(rect, pt, dragMode.origP1Px, dragMode.fallbackDir);
      onChange({
        p1: { ...dragMode.origOut.p1 },
        p2: pxToHidden(rect, dragMode.bounds, nextPx.x, nextPx.y),
        sideSign: dragMode.origOut.sideSign,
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
    onDragState(false);
    setLineGlow(false);
    if (part === 'p1') gsap.to(handleA.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    if (part === 'p2') gsap.to(handleB.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
  };

  const wire = (el: Element, part: 'p1' | 'p2' | 'line', halo?: SVGCircleElement) => {
    el.addEventListener('pointerdown', (e) => startDrag(part, el, e as PointerEvent));
    el.addEventListener('pointermove', (e) => moveDrag(e as PointerEvent));
    el.addEventListener('pointerup', (e) => endDrag(el, e as PointerEvent));
    el.addEventListener('pointercancel', (e) => endDrag(el, e as PointerEvent));
    el.addEventListener('pointerenter', () => {
      if (!enabled) return;
      if (part === 'line') setLineGlow(true);
      if (halo) gsap.to(halo, { opacity: 0.9, duration: 0.15, overwrite: 'auto' });
    });
    el.addEventListener('pointerleave', () => {
      if (!dragMode) {
        if (part === 'line') setLineGlow(false);
        if (halo) gsap.to(halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
      }
    });
  };

  wire(lineHit, 'line');
  wire(handleA.hit, 'p1', handleA.halo);
  wire(handleB.hit, 'p2', handleB.halo);

  return {
    update(outCut: OutputCutHandles, sep: OutputSeparator, bounds: HiddenViewBounds) {
      const minX = bounds.cx - bounds.half;
      const maxX = bounds.cx + bounds.half;
      const minY = bounds.cy - bounds.half;
      const maxY = bounds.cy + bounds.half;

      const p0x = -sep.c * sep.v1;
      const p0y = -sep.c * sep.v2;
      const tx = -sep.v2;
      const ty = sep.v1;

      const clipped = clipLineToBox(p0x, p0y, tx, ty, minX, maxX, minY, maxY);
      if (clipped) {
        const a = hiddenToPx(rect, bounds, clipped.a.u, clipped.a.v);
        const b = hiddenToPx(rect, bounds, clipped.b.u, clipped.b.v);
        for (const l of [lineGlow, lineHalo, lineStroke, lineHit]) {
          l.setAttribute('x1', a.x.toFixed(1));
          l.setAttribute('y1', a.y.toFixed(1));
          l.setAttribute('x2', b.x.toFixed(1));
          l.setAttribute('y2', b.y.toFixed(1));
        }
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nLen = Math.hypot(sep.v1, -sep.v2) || 1;
        ticksPath.setAttribute(
          'd',
          buildTicksPath(a.x, a.y, dx / len, dy / len, sep.v1 / nLen, -sep.v2 / nLen, len, 24, 10.5)
        );
      } else {
        for (const l of [lineGlow, lineHalo, lineStroke, lineHit]) {
          l.setAttribute('x1', '-999');
          l.setAttribute('y1', '-999');
          l.setAttribute('x2', '-999');
          l.setAttribute('y2', '-999');
        }
        ticksPath.setAttribute('d', '');
      }

      const h1Px = hiddenToPx(rect, bounds, outCut.p1.x, outCut.p1.y);
      const h2Px = hiddenToPx(rect, bounds, outCut.p2.x, outCut.p2.y);
      setTransform(handleA.g, h1Px.x, h1Px.y, 1);
      setTransform(handleB.g, h2Px.x, h2Px.y, 1);
    },
    setInteractive(nextEnabled: boolean, immediate = false) {
      enabled = nextEnabled;
      if (!enabled) dragMode = null;
      lineHit.setAttribute('pointer-events', enabled ? 'stroke' : 'none');
      lineHit.setAttribute('cursor', enabled ? 'grab' : 'default');
      diamondsGroup.setAttribute('pointer-events', enabled ? 'auto' : 'none');
      gsap.killTweensOf(diamondsGroup);
      if (immediate) {
        gsap.set(diamondsGroup, { opacity: enabled ? 1 : 0 });
      } else {
        gsap.to(diamondsGroup, {
          opacity: enabled ? 1 : 0,
          duration: enabled ? 0.24 : 0.18,
          ease: 'power2.out',
        });
      }
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// BIDIRECTIONAL POINT HOVER INSPECTION (SUPPRESSED WHILE TRAINING OR DRAGGING)
// ═════════════════════════════════════════════════════════════════════════════

interface PillLabel {
  set(x: number, y: number, label: string, minX: number, maxX: number, minY: number, maxY: number): void;
}

function createPillLabel(parent: Element, color: string): PillLabel {
  const group = svgEl('g', { 'pointer-events': 'none' }, parent);
  const bg = svgEl(
    'rect',
    {
      x: -36,
      y: -10,
      width: 72,
      height: 20,
      rx: 6,
      fill: 'rgba(255, 255, 255, 0.96)',
      stroke: color,
      'stroke-opacity': 0.38,
      'stroke-width': 1.1,
    },
    group
  );
  const text = svgText(
    '',
    {
      x: 0,
      y: 4,
      'text-anchor': 'middle',
      fill: color,
      'font-family': fonts.mono,
      'font-size': 11,
      'font-weight': 600,
    },
    group
  );

  return {
    set(x, y, label, minX, maxX, minY, maxY) {
      text.textContent = label;
      const w = Math.max(46, label.length * 7.1 + 12);
      bg.setAttribute('x', (-w * 0.5).toFixed(1));
      bg.setAttribute('width', w.toFixed(1));
      const cx = clamp(x, minX + w * 0.5 + 4, maxX - w * 0.5 - 4);
      const cy = clamp(y, minY + 14, maxY - 14);
      setTransform(group, cx, cy, 1);
    },
  };
}

function createBidirectionalHoverLayers(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
) {
  const inG = svgEl('g', { class: 's34-in-hover', 'pointer-events': 'none' }, inParent);
  const dash1Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.5, 'stroke-opacity': 0.85 },
    inG
  );
  const dash1 = svgEl(
    'line',
    {
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    inG
  );
  const foot1 = svgEl(
    'circle',
    { r: 3.6, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    inG
  );
  const dash2Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.5, 'stroke-opacity': 0.85 },
    inG
  );
  const dash2 = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 1.75,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    inG
  );
  const foot2 = svgEl(
    'circle',
    { r: 3.6, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    inG
  );
  const pillZ1 = createPillLabel(inG, colors.cobalt);
  const pillZ2 = createPillLabel(inG, VIOLET);

  const inMarkerG = svgEl('g', {}, inG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 10.2, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 4.2 },
    inMarkerG
  );
  const inRing = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 10.2, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.1 },
    inMarkerG
  );

  const hidG = svgEl('g', { class: 's34-hid-hover', 'pointer-events': 'none' }, hidParent);
  const dropXHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.85 },
    hidG
  );
  const dropX = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    hidG
  );
  const dropYHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.85 },
    hidG
  );
  const dropY = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    hidG
  );
  const tickX = svgEl(
    'circle',
    { r: 3.6, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    hidG
  );
  const tickY = svgEl(
    'circle',
    { r: 3.6, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    hidG
  );
  const pillA1 = createPillLabel(hidG, colors.cobalt);
  const pillA2 = createPillLabel(hidG, VIOLET);

  const hidMarkerG = svgEl('g', {}, hidG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 10.2, fill: 'none', stroke: '#FFFFFF', 'stroke-width': 4.2 },
    hidMarkerG
  );
  const hidRing = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 10.2, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.1 },
    hidMarkerG
  );

  inG.style.display = 'none';
  hidG.style.display = 'none';

  return {
    update(ev: TrainFrameEval, hoverIdx: number | null) {
      if (hoverIdx === null || hoverIdx < 0 || hoverIdx >= ev.mapped.length) {
        inG.style.display = 'none';
        hidG.style.display = 'none';
        return;
      }

      const item = ev.mapped[hoverIdx];
      const pt = item.point;
      const inPx = uvToPx(inputRect, pt.u, pt.v);
      const hidPx = hiddenToPx(hiddenRect, ev.bounds, item.a1, item.a2);
      const ringCol = pt.isGood ? colors.green : colors.rose;

      inG.style.display = '';
      hidG.style.display = '';

      setTransform(inMarkerG, inPx.x, inPx.y, 1);
      inRing.setAttribute('stroke', ringCol);

      const f1 = perpendicularFootUV(pt.u, pt.v, ev.h1);
      const f1Px = uvToPx(inputRect, f1.foot.u, f1.foot.v);
      for (const l of [dash1Halo, dash1]) {
        l.setAttribute('x1', inPx.x.toFixed(1));
        l.setAttribute('y1', inPx.y.toFixed(1));
        l.setAttribute('x2', f1Px.x.toFixed(1));
        l.setAttribute('y2', f1Px.y.toFixed(1));
      }
      foot1.setAttribute('cx', f1Px.x.toFixed(1));
      foot1.setAttribute('cy', f1Px.y.toFixed(1));
      pillZ1.set(
        (inPx.x + f1Px.x) * 0.5,
        (inPx.y + f1Px.y) * 0.5 - 14,
        `z₁ ${formatSigned(item.z1, 2)}`,
        inputRect.ox,
        inputRect.xEnd,
        inputRect.yTop,
        inputRect.oy
      );

      const f2 = perpendicularFootUV(pt.u, pt.v, ev.h2);
      const f2Px = uvToPx(inputRect, f2.foot.u, f2.foot.v);
      for (const l of [dash2Halo, dash2]) {
        l.setAttribute('x1', inPx.x.toFixed(1));
        l.setAttribute('y1', inPx.y.toFixed(1));
        l.setAttribute('x2', f2Px.x.toFixed(1));
        l.setAttribute('y2', f2Px.y.toFixed(1));
      }
      foot2.setAttribute('cx', f2Px.x.toFixed(1));
      foot2.setAttribute('cy', f2Px.y.toFixed(1));
      pillZ2.set(
        (inPx.x + f2Px.x) * 0.5,
        (inPx.y + f2Px.y) * 0.5 + 15,
        `z₂ ${formatSigned(item.z2, 2)}`,
        inputRect.ox,
        inputRect.xEnd,
        inputRect.yTop,
        inputRect.oy
      );

      setTransform(hidMarkerG, hidPx.x, hidPx.y, 1);
      hidRing.setAttribute('stroke', ringCol);

      for (const l of [dropXHalo, dropX]) {
        l.setAttribute('x1', hidPx.x.toFixed(1));
        l.setAttribute('y1', hidPx.y.toFixed(1));
        l.setAttribute('x2', hidPx.x.toFixed(1));
        l.setAttribute('y2', hiddenRect.oy.toFixed(1));
      }
      tickX.setAttribute('cx', hidPx.x.toFixed(1));
      tickX.setAttribute('cy', hiddenRect.oy.toFixed(1));
      pillA1.set(
        hidPx.x,
        hiddenRect.oy - 16,
        item.a1.toFixed(2),
        hiddenRect.ox,
        hiddenRect.xEnd,
        hiddenRect.yTop,
        hiddenRect.oy
      );

      for (const l of [dropYHalo, dropY]) {
        l.setAttribute('x1', hidPx.x.toFixed(1));
        l.setAttribute('y1', hidPx.y.toFixed(1));
        l.setAttribute('x2', hiddenRect.ox.toFixed(1));
        l.setAttribute('y2', hidPx.y.toFixed(1));
      }
      tickY.setAttribute('cx', hiddenRect.ox.toFixed(1));
      tickY.setAttribute('cy', hidPx.y.toFixed(1));
      pillA2.set(
        hiddenRect.ox + 32,
        hidPx.y - 14,
        item.a2.toFixed(2),
        hiddenRect.ox,
        hiddenRect.xEnd,
        hiddenRect.yTop,
        hiddenRect.oy
      );
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// CRISP PRIMARY TRAIN / PAUSE SVG BUTTON (VECTOR PLAY & PAUSE MARKS)
// ═════════════════════════════════════════════════════════════════════════════

interface TrainButtonHandle {
  group: SVGGElement;
  setRunning(running: boolean): void;
}

function createTrainToggleButton(
  parent: Element,
  opts: { x: number; y: number; width: number; height: number; onClick: () => void }
): TrainButtonHandle {
  const { x, y, width, height, onClick } = opts;
  const group = svgEl(
    'g',
    {
      class: 's34-train-btn',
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
      fill: '#111114',
      stroke: '#111114',
      'stroke-width': 1.4,
    },
    group
  );

  const iconG = svgEl(
    'g',
    { transform: `translate(${25}, ${height / 2})`, 'pointer-events': 'none' },
    group
  );

  const playTri = svgEl(
    'path',
    {
      d: 'M -3.5 -5.4 L 5.8 0 L -3.5 5.4 Z',
      fill: '#FFFFFF',
    },
    iconG
  );

  const pauseBars = svgEl('g', { style: 'display:none;' }, iconG);
  svgEl('rect', { x: -4.2, y: -5.2, width: 3.0, height: 10.4, rx: 1, fill: '#FFFFFF' }, pauseBars);
  svgEl('rect', { x: 1.4, y: -5.2, width: 3.0, height: 10.4, rx: 1, fill: '#FFFFFF' }, pauseBars);

  const labelEl = svgText(
    'Train',
    {
      x: width * 0.5 + 9,
      y: height * 0.5 + 5,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '-0.01em',
      'pointer-events': 'none',
    },
    group
  );

  let running = false;
  let hovered = false;

  const paint = () => {
    if (running) {
      rect.setAttribute('fill', hovered ? '#0055D6' : colors.cobalt);
      rect.setAttribute('stroke', hovered ? '#0055D6' : colors.cobalt);
    } else {
      rect.setAttribute('fill', hovered ? '#27272D' : '#111114');
      rect.setAttribute('stroke', hovered ? '#27272D' : '#111114');
    }
  };

  group.addEventListener('pointerenter', () => {
    hovered = true;
    paint();
  });
  group.addEventListener('pointerleave', () => {
    hovered = false;
    paint();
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
    setRunning(isRun: boolean) {
      running = isRun;
      playTri.style.display = isRun ? 'none' : '';
      pauseBars.style.display = isRun ? '' : 'none';
      labelEl.textContent = isRun ? 'Pause' : 'Train';
      paint();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE 3.4 DEFINITION — LETTING THE NETWORK LEARN (LIVE GRADIENT DESCENT)
// ═════════════════════════════════════════════════════════════════════════════

export const s3_4_auto_train: SliceDefinition = {
  id: '3.4',
  code: '3.4',
  title: 'Slice 3.4 — Letting the Network Learn',
  narration: CAPTION_OPEN,
  variants: [{ id: 'train', label: 'Live Gradient Descent' }],
  defaultVariant: 'train',

  mount(container, options): SliceInstance {
    container.replaceChildren();

    const svg = svgEl(
      'svg',
      {
        viewBox: `0 0 ${stage.width} ${stage.height}`,
        width: '100%',
        height: '100%',
        preserveAspectRatio: 'xMidYMid meet',
        style: 'display:block; user-select:none; -webkit-user-select:none;',
      },
      container
    );

    const defs = svgEl('defs', {}, svg);
    const uid = Math.random().toString(36).slice(2, 7);
    const shadowId = `s34-shadow-${uid}`;
    const inClipId = `s34-in-clip-${uid}`;
    const hidClipId = `s34-hid-clip-${uid}`;
    createSoftShadowDef(defs, shadowId);

    // Layering: Aurora Rim underlay -> stage -> Aurora Rim overlay ("Your turn" presence pill)
    const cueUnderlay = svgEl('g', { class: 's34-cue-underlay', 'pointer-events': 'none' }, svg);
    const stageLayer = svgEl('g', { class: 's34-stage' }, svg);
    const cueOverlay = svgEl('g', { class: 's34-cue-overlay', 'pointer-events': 'none' }, svg);

    const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, options.shell);
    auroraCue.setInteractive(false, true);

    // Exact locked Dual Planes geometry (pure open #FFFFFF center gutter x: 824..1096!)
    const inputRect = makePlotRect(156, 204, 668, 668);
    const hiddenRect = makePlotRect(1096, 204, 668, 668);

    const inClip = svgEl('clipPath', { id: inClipId }, defs);
    svgEl(
      'rect',
      { x: inputRect.ox, y: inputRect.yTop, width: inputRect.w, height: inputRect.h },
      inClip
    );
    const hidClip = svgEl('clipPath', { id: hidClipId }, defs);
    svgEl(
      'rect',
      { x: hiddenRect.ox, y: hiddenRect.yTop, width: hiddenRect.w, height: hiddenRect.h },
      hidClip
    );

    // ── Mutable Trainer & Interaction State ──────────────────────────────────
    let activation: TrainActivation = 'relu';
    let scrambleSeed = 1;
    let trainer: AdamTrainerState = createAdamTrainer(activation, scrambleSeed);

    let curBounds: HiddenViewBounds = computeTargetHiddenBounds(activation, trainer.weights);

    let isTraining = false;
    let isAutoConverged = false;
    let isClosed = false;
    let isDragging = false;
    let isTransitioning = false;
    let hoverIdx: number | null = null;

    let rafId: number | null = null;
    let lastRafMs = 0;
    let stepAccum = 0;

    let transitionTween: gsap.core.Tween | null = null;
    let entranceTl: gsap.core.Timeline | null = null;

    let latestEval: TrainFrameEval = evaluateTrainFrame(trainer.weights, activation, curBounds);
    let cutH1: CutHandles = cutHandlesFromNeuron(latestEval.h1);
    let cutH2: CutHandles = cutHandlesFromNeuron(latestEval.h2);
    let outCut: OutputCutHandles = outputCutHandlesFromSep(latestEval.outSep, curBounds);

    // ── Top Bar ──────────────────────────────────────────────────────────────
    const topBar = createTopBar({
      parent: stageLayer,
      shadowId,
      initialAct: activation,
      onSelectActivation: (nextAct) => {
        if (isClosed || nextAct === activation) return;
        switchActivation(nextAct);
      },
    });

    // ── Dual Planes Scaffold ─────────────────────────────────────────────────
    const planesGroup = svgEl('g', { class: 's34-planes' }, stageLayer);

    svgEl(
      'rect',
      {
        x: inputRect.ox,
        y: inputRect.yTop,
        width: inputRect.w,
        height: inputRect.h,
        fill: '#FFFFFF',
      },
      planesGroup
    );
    svgEl(
      'rect',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop,
        width: hiddenRect.w,
        height: hiddenRect.h,
        fill: '#FFFFFF',
      },
      planesGroup
    );

    // Plane Headers (exact 3.3 continuity)
    svgText(
      'Input Space',
      {
        x: inputRect.ox,
        y: inputRect.yTop - 20,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 16.5,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      planesGroup
    );
    svgText(
      'Temp × Rain',
      {
        x: inputRect.xEnd,
        y: inputRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      planesGroup
    );

    svgText(
      'Hidden Space',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop - 20,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 16.5,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      planesGroup
    );
    const hiddenSubtitle = svgText(
      'h₁ × h₂  ·  ReLU',
      {
        x: hiddenRect.xEnd,
        y: hiddenRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      planesGroup
    );

    // ── Input Space Clipped Layers ───────────────────────────────────────────
    const inInner = svgEl('g', { 'clip-path': `url(#${inClipId})` }, planesGroup);

    const inRegionG = svgEl('g', { 'pointer-events': 'none' }, inInner);
    const inPoorPath = svgEl(
      'path',
      { fill: POOR_TINT, 'fill-rule': 'evenodd', d: '' },
      inRegionG
    );
    const inGoodPath = svgEl('path', { fill: GOOD_TINT, d: '' }, inRegionG);
    const inBoundaryPath = svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#111114',
        'stroke-width': 1.55,
        'stroke-dasharray': '5 4',
        'stroke-opacity': 0.3,
        'stroke-linecap': 'round',
        d: '',
      },
      inRegionG
    );

    const inGridG = svgEl('g', { 'pointer-events': 'none' }, inInner);
    for (let i = 1; i < 10; i++) {
      const val = -1 + (2 * i) / 10;
      const gx = uvToPx(inputRect, val, 0).x;
      const gy = uvToPx(inputRect, 0, val).y;
      svgEl(
        'line',
        {
          x1: gx.toFixed(1),
          y1: inputRect.yTop,
          x2: gx.toFixed(1),
          y2: inputRect.oy,
          stroke: colors.gridLine,
          'stroke-width': 1,
        },
        inGridG
      );
      svgEl(
        'line',
        {
          x1: inputRect.ox,
          y1: gy.toFixed(1),
          x2: inputRect.xEnd,
          y2: gy.toFixed(1),
          stroke: colors.gridLine,
          'stroke-width': 1,
        },
        inGridG
      );
    }

    const inDotsG = svgEl('g', { 'pointer-events': 'none' }, inInner);
    const inDotEls: SVGElement[] = new Array(BALANCE_BAND_POINTS.length);
    const inDotPxCoords: Point2D[] = new Array(BALANCE_BAND_POINTS.length);

    for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
      const pt = BALANCE_BAND_POINTS[i];
      const px = uvToPx(inputRect, pt.u, pt.v);
      inDotPxCoords[i] = px;

      const wrap = svgEl('g', {}, inDotsG);
      setTransform(wrap, px.x, px.y, 1);

      const shape = pt.isGood
        ? svgEl(
            'circle',
            {
              cx: 0,
              cy: 0,
              r: 5.3,
              fill: colors.green,
              stroke: '#FFFFFF',
              'stroke-width': 1.5,
            },
            wrap
          )
        : svgEl(
            'path',
            {
              d: diamondPath(0, 0, 5.9),
              fill: colors.rose,
              stroke: '#FFFFFF',
              'stroke-width': 1.55,
              'stroke-linejoin': 'round',
            },
            wrap
          );

      shape.style.opacity = MISS_OPACITY;
      inDotEls[i] = shape;
    }

    buildTempRainInputAxes(planesGroup, inputRect);

    // ── Hidden Space Clipped Layers ──────────────────────────────────────────
    const hidInner = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, planesGroup);

    const hidRegionG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const hidPoorPoly = svgEl('path', { fill: POOR_TINT, d: '' }, hidRegionG);
    const hidGoodPoly = svgEl('path', { fill: GOOD_TINT, d: '' }, hidRegionG);

    const zeroAxesG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const zeroXLine = svgEl(
      'line',
      {
        stroke: colors.cobalt,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.34,
      },
      zeroAxesG
    );
    const zeroYLine = svgEl(
      'line',
      {
        stroke: VIOLET,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.34,
      },
      zeroAxesG
    );

    const meshG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const meshEls: SVGPathElement[] = [];
    for (let i = 0; i < GRID_STEPS * 2; i++) {
      meshEls.push(
        svgEl(
          'path',
          {
            fill: 'none',
            stroke: '#E8E8F1',
            'stroke-width': 1.05,
            'stroke-linejoin': 'round',
          },
          meshG
        )
      );
    }

    const creaseG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const crease1Halo = svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 4.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.78,
      },
      creaseG
    );
    const crease1El = svgEl(
      'path',
      {
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.82,
      },
      creaseG
    );
    const crease2Halo = svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 4.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.78,
      },
      creaseG
    );
    const crease2El = svgEl(
      'path',
      {
        fill: 'none',
        stroke: VIOLET,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.82,
      },
      creaseG
    );

    const hidDotsG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const hidDotWraps: SVGGElement[] = new Array(BALANCE_BAND_POINTS.length);
    const hidDotEls: SVGElement[] = new Array(BALANCE_BAND_POINTS.length);
    const hidDotPxCoords: Point2D[] = new Array(BALANCE_BAND_POINTS.length);

    for (let i = 0; i < BALANCE_BAND_POINTS.length; i++) {
      const pt = BALANCE_BAND_POINTS[i];
      const wrap = svgEl('g', {}, hidDotsG);
      hidDotWraps[i] = wrap;
      hidDotPxCoords[i] = { x: hiddenRect.cx, y: hiddenRect.cy };

      const shape = pt.isGood
        ? svgEl(
            'circle',
            {
              cx: 0,
              cy: 0,
              r: 5.3,
              fill: colors.green,
              stroke: '#FFFFFF',
              'stroke-width': 1.5,
            },
            wrap
          )
        : svgEl(
            'path',
            {
              d: diamondPath(0, 0, 5.9),
              fill: colors.rose,
              stroke: '#FFFFFF',
              'stroke-width': 1.55,
              'stroke-linejoin': 'round',
            },
            wrap
          );

      shape.style.opacity = MISS_OPACITY;
      hidDotEls[i] = shape;
    }

    const hidOutputLineLayer = svgEl('g', { class: 's34-out-line' }, hidInner);
    const hoverLayers = createBidirectionalHoverLayers(inInner, hidInner, inputRect, hiddenRect);
    const hiddenAxes = buildHiddenAxes(planesGroup, hiddenRect);

    // ── Bidirectional Hover Hit Surfaces ─────────────────────────────────────
    const inHoverHit = svgEl(
      'rect',
      {
        x: inputRect.ox,
        y: inputRect.yTop,
        width: inputRect.w,
        height: inputRect.h,
        fill: 'transparent',
        cursor: 'crosshair',
      },
      stageLayer
    );
    const hidHoverHit = svgEl(
      'rect',
      {
        x: hiddenRect.ox,
        y: hiddenRect.yTop,
        width: hiddenRect.w,
        height: hiddenRect.h,
        fill: 'transparent',
        cursor: 'crosshair',
      },
      stageLayer
    );

    const findNearestDot = (
      coords: readonly Point2D[],
      px: number,
      py: number,
      maxR = 24
    ): number | null => {
      let bestIdx = -1;
      let bestD2 = maxR * maxR;
      for (let i = 0; i < coords.length; i++) {
        const dx = coords[i].x - px;
        const dy = coords[i].y - py;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      return bestIdx >= 0 ? bestIdx : null;
    };

    const handleHoverMove = (coords: readonly Point2D[], e: PointerEvent) => {
      if (isDragging || isTraining || isTransitioning) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const next = findNearestDot(coords, pt.x, pt.y, 24);
      if (next !== hoverIdx) {
        hoverIdx = next;
        hoverLayers.update(latestEval, hoverIdx);
      }
    };

    const clearHover = () => {
      if (hoverIdx !== null) {
        hoverIdx = null;
        hoverLayers.update(latestEval, null);
      }
    };

    inHoverHit.addEventListener('pointermove', (e) => handleHoverMove(inDotPxCoords, e));
    inHoverHit.addEventListener('pointerleave', clearHover);
    hidHoverHit.addEventListener('pointermove', (e) => handleHoverMove(hidDotPxCoords, e));
    hidHoverHit.addEventListener('pointerleave', clearHover);

    // ── All 3 Cuts (Draggable When Paused so Learner Can Perturb & Recover!) ─
    const cutsLayer = svgEl('g', { class: 's34-cuts-layer' }, stageLayer);
    const hidHandlesLayer = svgEl('g', { class: 's34-out-handles' }, stageLayer);

    const onDragState = (dragging: boolean) => {
      isDragging = dragging;
      if (dragging) clearHover();
    };

    const onManualPerturb = () => {
      transitionTween?.kill();
      isTransitioning = false;
      isAutoConverged = false;
      resetAdamMoments(trainer);
      trainer.lossHistory.push(trainer.metrics.loss);
      if (trainer.lossHistory.length > 420) trainer.lossHistory.shift();
    };

    const cutH1View = createDraggableHiddenCut({
      svg,
      parent: cutsLayer,
      rect: inputRect,
      label: 'h₁',
      color: colors.cobalt,
      softFill: COBALT_SOFT_FILL,
      getCut: () => cutH1,
      onChange: (next) => {
        if (isTraining || isClosed) return;
        cutH1 = next;
        const raw = rawNeuronFromCut(next, trainer.weights.w11, trainer.weights.w12);
        trainer.weights.w11 = raw.w1;
        trainer.weights.w12 = raw.w2;
        trainer.weights.b1 = raw.b;
        onManualPerturb();
        renderAll(false, false);
      },
      onDragState,
    });

    const cutH2View = createDraggableHiddenCut({
      svg,
      parent: cutsLayer,
      rect: inputRect,
      label: 'h₂',
      color: VIOLET,
      softFill: VIOLET_SOFT_FILL,
      getCut: () => cutH2,
      onChange: (next) => {
        if (isTraining || isClosed) return;
        cutH2 = next;
        const raw = rawNeuronFromCut(next, trainer.weights.w21, trainer.weights.w22);
        trainer.weights.w21 = raw.w1;
        trainer.weights.w22 = raw.w2;
        trainer.weights.b2 = raw.b;
        onManualPerturb();
        renderAll(false, false);
      },
      onDragState,
    });

    const outCutView = createDraggableOutputCut({
      svg,
      lineLayer: hidOutputLineLayer,
      handlesLayer: hidHandlesLayer,
      rect: hiddenRect,
      shadowId,
      getOutCut: () => outCut,
      getBounds: () => curBounds,
      onChange: (next) => {
        if (isTraining || isClosed) return;
        outCut = next;
        const raw = rawOutputFromCut(next, trainer.weights.v1, trainer.weights.v2);
        trainer.weights.v1 = raw.v1;
        trainer.weights.v2 = raw.v2;
        trainer.weights.c = raw.c;
        onManualPerturb();
        renderAll(false, false);
      },
      onDragState,
    });

    // ── Bottom Control Bar (Hint Left · Training Capsule Center · Continue Right) ─
    const bottomBarG = svgEl('g', { class: 's34-bottom-bar' }, stageLayer);

    const hintText = svgText(
      'Pause anytime to drag any cut, then press Train to watch it recover',
      {
        x: inputRect.ox,
        y: 1000,
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.2,
        'font-weight': 500,
        'pointer-events': 'none',
      },
      bottomBarG
    );

    // Centered crisp capsule: [ ▶ Train | Step | Scramble ] (w = 354, x = 783..1137, y = 968..1020)
    const capW = 354;
    const capH = 52;
    const capX = Math.round((stage.width - capW) * 0.5);
    const capY = 968;
    const capsuleG = svgEl(
      'g',
      { class: 's34-train-capsule', transform: `translate(${capX}, ${capY})` },
      bottomBarG
    );

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: capW,
        height: capH,
        rx: capH / 2,
        fill: '#FFFFFF',
        stroke: colors.border,
        'stroke-width': 1.3,
        filter: `url(#${shadowId})`,
      },
      capsuleG
    );

    const trainBtn = createTrainToggleButton(capsuleG, {
      x: 7,
      y: 7,
      width: 122,
      height: 38,
      onClick: () => toggleTraining(),
    });

    createSvgPillButton(capsuleG, {
      x: 139,
      y: 7,
      width: 84,
      height: 38,
      label: 'Step',
      tone: 'outline',
      fontSize: 14,
      onClick: () => handleManualStep(),
    });

    createSvgPillButton(capsuleG, {
      x: 233,
      y: 7,
      width: 114,
      height: 38,
      label: 'Scramble',
      tone: 'outline',
      fontSize: 14,
      onClick: () => handleScramble(),
    });

    // Right: Continue → / quiet Re-open ↺ (flush with Hidden Space right edge x = 1764)
    const continueBtn: SvgButtonHandle = createSvgPillButton(bottomBarG, {
      x: 1624,
      y: 973,
      width: 140,
      height: 42,
      label: 'Continue →',
      tone: 'primary',
      fontSize: 14.5,
      onClick: () => enterClosedState(),
    });

    const reopenBtn: SvgButtonHandle = createSvgPillButton(bottomBarG, {
      x: 1628,
      y: 973,
      width: 136,
      height: 42,
      label: 'Re-open ↺',
      tone: 'outline',
      fontSize: 14,
      onClick: () => reopenInteractive(),
    });
    reopenBtn.setVisible(false);

    // ── 60 fps Render Pipeline ───────────────────────────────────────────────
    let cachedCorrect: boolean[] | null = null;
    const outerInputBoxCmd = `M ${inputRect.ox} ${inputRect.yTop} L ${inputRect.xEnd} ${inputRect.yTop} L ${inputRect.xEnd} ${inputRect.oy} L ${inputRect.ox} ${inputRect.oy} Z`;

    const syncHandlesFromEval = () => {
      cutH1 = cutHandlesFromNeuron(latestEval.h1);
      cutH2 = cutHandlesFromNeuron(latestEval.h2);
      outCut = outputCutHandlesFromSep(latestEval.outSep, curBounds);
    };

    const renderAll = (celebrate: boolean, resyncHandles = true) => {
      latestEval = evaluateTrainFrame(trainer.weights, activation, curBounds);
      if (resyncHandles) {
        syncHandlesFromEval();
      }

      // 1) Input Space: projected Good/Poor decision region (zero-overlap evenodd)
      const loopParts: string[] = [];
      for (let i = 0; i < latestEval.goodLoops.length; i++) {
        const loop = latestEval.goodLoops[i];
        const segs: string[] = [];
        for (let j = 0; j < loop.length; j++) {
          const p = uvToPx(inputRect, loop[j].u, loop[j].v);
          segs.push(`${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
        }
        loopParts.push(segs.join(' ') + ' Z');
      }
      const goodD = loopParts.join(' ');
      inGoodPath.setAttribute('d', goodD);
      inPoorPath.setAttribute('d', goodD ? `${outerInputBoxCmd} ${goodD}` : outerInputBoxCmd);

      const bParts: string[] = [];
      for (let i = 0; i < latestEval.boundarySegs.length; i++) {
        const [a, b] = latestEval.boundarySegs[i];
        const pa = uvToPx(inputRect, a.u, a.v);
        const pb = uvToPx(inputRect, b.u, b.v);
        bParts.push(`M ${pa.x.toFixed(1)} ${pa.y.toFixed(1)} L ${pb.x.toFixed(1)} ${pb.y.toFixed(1)}`);
      }
      inBoundaryPath.setAttribute('d', bParts.join(' '));

      // 2) Input Space: h₁ & h₂ cuts
      cutH1View.update(cutH1, latestEval.h1);
      cutH2View.update(cutH2, latestEval.h2);

      // 3) Hidden Space: axes, zero-lines, warped mesh, creases, half-planes & output cut
      hiddenAxes.update(curBounds);
      const z0 = hiddenToPx(hiddenRect, curBounds, 0, 0);
      zeroXLine.setAttribute('x1', z0.x.toFixed(1));
      zeroXLine.setAttribute('y1', hiddenRect.yTop.toFixed(1));
      zeroXLine.setAttribute('x2', z0.x.toFixed(1));
      zeroXLine.setAttribute('y2', hiddenRect.oy.toFixed(1));
      zeroYLine.setAttribute('x1', hiddenRect.ox.toFixed(1));
      zeroYLine.setAttribute('y1', z0.y.toFixed(1));
      zeroYLine.setAttribute('x2', hiddenRect.xEnd.toFixed(1));
      zeroYLine.setAttribute('y2', z0.y.toFixed(1));

      hidGoodPoly.setAttribute(
        'd',
        clipHiddenHalfPlanePath(hiddenRect, curBounds, latestEval.outSep, 1)
      );
      hidPoorPoly.setAttribute(
        'd',
        clipHiddenHalfPlanePath(hiddenRect, curBounds, latestEval.outSep, -1)
      );

      for (let i = 0; i < latestEval.meshPaths.length; i++) {
        const pts = latestEval.meshPaths[i];
        const parts: string[] = [];
        for (let j = 0; j < pts.length; j++) {
          const p = hiddenToPx(hiddenRect, curBounds, pts[j].x, pts[j].y);
          parts.push(`${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
        }
        meshEls[i].setAttribute('d', parts.join(' '));
      }

      const toCreaseD = (pts: Point2D[]): string => {
        if (pts.length < 2) return '';
        const parts: string[] = [];
        for (let i = 0; i < pts.length; i++) {
          const p = hiddenToPx(hiddenRect, curBounds, pts[i].x, pts[i].y);
          parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
        }
        return parts.join(' ');
      };
      const c1D = toCreaseD(latestEval.creaseH1);
      crease1Halo.setAttribute('d', c1D);
      crease1El.setAttribute('d', c1D);
      const c2D = toCreaseD(latestEval.creaseH2);
      crease2Halo.setAttribute('d', c2D);
      crease2El.setAttribute('d', c2D);

      outCutView.update(outCut, latestEval.outSep, curBounds);

      // 4) All 150 dots across BOTH spaces (pure 1.0 / 0.32 opacity feedback!)
      const mustRefreshOpacity = cachedCorrect === null;
      if (!cachedCorrect) cachedCorrect = new Array(latestEval.mapped.length).fill(false);

      for (let i = 0; i < latestEval.mapped.length; i++) {
        const item = latestEval.mapped[i];
        const hp = hiddenToPx(hiddenRect, curBounds, item.a1, item.a2);
        hidDotPxCoords[i] = hp;
        setTransform(hidDotWraps[i], hp.x, hp.y, 1);

        if (mustRefreshOpacity || cachedCorrect[i] !== item.correct) {
          const op = item.correct ? '1' : MISS_OPACITY;
          inDotEls[i].style.opacity = op;
          hidDotEls[i].style.opacity = op;
          cachedCorrect[i] = item.correct;
        }
      }

      // 5) Top-right HUD (Step, Loss, Sparkline, Accuracy %) & Continue button green at 100%
      topBar.setMetrics(
        trainer.step,
        trainer.metrics.loss,
        trainer.lossHistory,
        latestEval.correctCount,
        latestEval.total,
        latestEval.pct,
        celebrate
      );
      if (!isClosed) {
        const isPerfect = latestEval.correctCount === latestEval.total;
        continueBtn.setTone(isPerfect ? 'success' : 'primary');
      }

      // 6) Hover sync
      hoverLayers.update(latestEval, hoverIdx);
    };

    // ── Training Loop & Controls ─────────────────────────────────────────────
    const setCutsDraggable = (enabled: boolean, immediate = false) => {
      cutH1View.setInteractive(enabled, immediate);
      cutH2View.setInteractive(enabled, immediate);
      outCutView.setInteractive(enabled, immediate);
    };

    const stopTraining = (immediateHandles = false) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      isTraining = false;
      stepAccum = 0;
      trainBtn.setRunning(false);
      if (!isClosed) {
        setCutsDraggable(true, immediateHandles);
      }
    };

    const tickTraining = (nowMs: number) => {
      if (!isTraining || isClosed) return;

      const dtSec = lastRafMs > 0 ? Math.min(0.05, (nowMs - lastRafMs) / 1000) : 1 / 60;
      lastRafMs = nowMs;

      stepAccum += dtSec * TARGET_STEPS_PER_SEC;
      const stepsToRun = Math.min(3, Math.floor(stepAccum));

      if (stepsToRun > 0) {
        stepAccum -= stepsToRun;
        const m = stepAdam(trainer, stepsToRun);

        // Smoothly adapt Hidden Space framing (fixed for tanh, gentle glide for ReLU)
        const targetBounds = computeTargetHiddenBounds(activation, trainer.weights);
        curBounds = {
          cx: lerp(curBounds.cx, targetBounds.cx, 0.16),
          cy: lerp(curBounds.cy, targetBounds.cy, 0.16),
          half: lerp(curBounds.half, targetBounds.half, 0.16),
        };

        renderAll(true, true);

        // Auto-pause cleanly once 100% holds & loss < 0.05 so learner admires the finished fold
        if (m.correctCount === m.total && m.loss < CONVERGED_LOSS_THRESHOLD) {
          isAutoConverged = true;
          stopTraining(false);
          return;
        }
      }

      rafId = requestAnimationFrame(tickTraining);
    };

    const startTraining = () => {
      if (isClosed) return;
      transitionTween?.kill();
      isTransitioning = false;
      clearHover();

      // If already cleanly converged and user presses Train again, start a fresh fold automatically
      if (isAutoConverged && trainer.metrics.correctCount === trainer.metrics.total && trainer.metrics.loss < CONVERGED_LOSS_THRESHOLD) {
        scrambleSeed += 1;
        trainer = createAdamTrainer(activation, scrambleSeed);
        curBounds = computeTargetHiddenBounds(activation, trainer.weights);
        cachedCorrect = null;
        isAutoConverged = false;
        renderAll(false, true);
      }

      isTraining = true;
      lastRafMs = 0;
      stepAccum = 1; // Take first step immediately on click for crisp tactile response
      trainBtn.setRunning(true);
      setCutsDraggable(false, false);
      rafId = requestAnimationFrame(tickTraining);
    };

    const toggleTraining = () => {
      if (isClosed) return;
      if (isTraining) {
        stopTraining(false);
      } else {
        startTraining();
      }
    };

    const handleManualStep = () => {
      if (isClosed) return;
      if (isTraining) stopTraining(false);
      transitionTween?.kill();
      isTransitioning = false;
      isAutoConverged = false;

      stepAdam(trainer, MANUAL_STEP_NUDGE);
      const targetBounds = computeTargetHiddenBounds(activation, trainer.weights);
      curBounds = {
        cx: lerp(curBounds.cx, targetBounds.cx, 0.45),
        cy: lerp(curBounds.cy, targetBounds.cy, 0.45),
        half: lerp(curBounds.half, targetBounds.half, 0.45),
      };
      renderAll(true, true);
    };

    const tweenToWeights = (
      nextAct: TrainActivation,
      nextWeights: MlpWeights,
      duration: number
    ) => {
      transitionTween?.kill();
      clearHover();
      isTransitioning = true;

      const startW = cloneWeights(trainer.weights);
      const startB = { ...curBounds };
      const targetB = computeTargetHiddenBounds(nextAct, nextWeights);

      activation = nextAct;
      hiddenSubtitle.textContent = `h₁ × h₂  ·  ${nextAct === 'relu' ? 'ReLU' : 'tanh'}`;
      topBar.setActivation(nextAct, false);

      trainer = createAdamTrainer(nextAct, scrambleSeed, nextWeights);
      // Display intermediate interpolation smoothly during the brief scramble glide
      const proxy = { t: 0 };
      transitionTween = gsap.to(proxy, {
        t: 1,
        duration,
        ease: 'power3.out',
        onUpdate: () => {
          const p = proxy.t;
          trainer.weights.w11 = lerp(startW.w11, nextWeights.w11, p);
          trainer.weights.w12 = lerp(startW.w12, nextWeights.w12, p);
          trainer.weights.b1 = lerp(startW.b1, nextWeights.b1, p);
          trainer.weights.w21 = lerp(startW.w21, nextWeights.w21, p);
          trainer.weights.w22 = lerp(startW.w22, nextWeights.w22, p);
          trainer.weights.b2 = lerp(startW.b2, nextWeights.b2, p);
          trainer.weights.v1 = lerp(startW.v1, nextWeights.v1, p);
          trainer.weights.v2 = lerp(startW.v2, nextWeights.v2, p);
          trainer.weights.c = lerp(startW.c, nextWeights.c, p);

          curBounds = {
            cx: lerp(startB.cx, targetB.cx, p),
            cy: lerp(startB.cy, targetB.cy, p),
            half: lerp(startB.half, targetB.half, p),
          };
          renderAll(false, true);
        },
        onComplete: () => {
          trainer = createAdamTrainer(nextAct, scrambleSeed, nextWeights);
          curBounds = { ...targetB };
          isTransitioning = false;
          isAutoConverged = false;
          renderAll(false, true);
        },
      });
    };

    const handleScramble = () => {
      if (isClosed) return;
      if (isTraining) stopTraining(false);
      scrambleSeed += 1;
      const nextW = createScrambledWeights(activation, scrambleSeed);
      tweenToWeights(activation, nextW, 0.3);
    };

    const switchActivation = (nextAct: TrainActivation) => {
      if (isTraining) stopTraining(false);
      scrambleSeed += 1;
      const nextW = createScrambledWeights(nextAct, scrambleSeed);
      tweenToWeights(nextAct, nextW, 0.36);
    };

    // ── Continue → / Re-open ↺ State ─────────────────────────────────────────
    const enterClosedState = () => {
      if (isClosed) return;
      stopTraining(false);
      transitionTween?.kill();
      isTransitioning = false;
      isClosed = true;
      clearHover();

      auroraCue.setInteractive(false, false);
      setCutsDraggable(false, false);
      topBar.setControlsLocked(true, false);

      capsuleG.setAttribute('pointer-events', 'none');
      gsap.to(capsuleG, { opacity: 0.36, duration: 0.24, ease: 'power2.out' });
      gsap.to(hintText, { opacity: 0.3, duration: 0.24, ease: 'power2.out' });

      continueBtn.setVisible(false);
      reopenBtn.setVisible(true);
      options.setCaption(CAPTION_CLOSED);
    };

    const reopenInteractive = () => {
      if (!isClosed) return;
      isClosed = false;

      auroraCue.setInteractive(true, false);
      setCutsDraggable(true, false);
      topBar.setControlsLocked(false, false);

      capsuleG.setAttribute('pointer-events', 'auto');
      gsap.to(capsuleG, { opacity: 1, duration: 0.24, ease: 'power2.out' });
      gsap.to(hintText, { opacity: 1, duration: 0.24, ease: 'power2.out' });

      reopenBtn.setVisible(false);
      continueBtn.setVisible(true);
      continueBtn.setTone(latestEval.correctCount === latestEval.total ? 'success' : 'primary');
      options.setCaption(CAPTION_OPEN);
    };

    // ── Initial Mount / Replay ───────────────────────────────────────────────
    const resetSlice = (playEntrance: boolean) => {
      stopTraining(true);
      transitionTween?.kill();
      entranceTl?.kill();

      activation = 'relu';
      scrambleSeed = 1;
      isClosed = false;
      isAutoConverged = false;
      isTransitioning = false;
      isDragging = false;
      hoverIdx = null;
      cachedCorrect = null;

      trainer = createAdamTrainer(activation, scrambleSeed);
      curBounds = computeTargetHiddenBounds(activation, trainer.weights);

      topBar.setActivation(activation, true);
      topBar.setControlsLocked(false, true);
      hiddenSubtitle.textContent = 'h₁ × h₂  ·  ReLU';

      capsuleG.setAttribute('pointer-events', 'auto');
      gsap.set([capsuleG, hintText], { opacity: 1 });
      continueBtn.setVisible(true);
      continueBtn.setTone('primary');
      reopenBtn.setVisible(false);
      setCutsDraggable(true, true);

      options.setCaption(CAPTION_OPEN);
      renderAll(false, true);

      if (playEntrance) {
        auroraCue.setInteractive(false, true);
        gsap.set([topBar.group, planesGroup, cutsLayer, hidHandlesLayer, bottomBarG], {
          opacity: 0,
        });
        const tl = gsap.timeline();
        entranceTl = tl;
        tl.to(planesGroup, { opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.04)
          .to([cutsLayer, hidHandlesLayer], { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.16)
          .to([topBar.group, bottomBarG], { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.22)
          .call(() => auroraCue.setInteractive(true, false), undefined, 0.26);
      } else {
        gsap.set([topBar.group, planesGroup, cutsLayer, hidHandlesLayer, bottomBarG], {
          opacity: 1,
        });
        auroraCue.setInteractive(true, false);
      }
    };

    resetSlice(true);

    return {
      replay() {
        resetSlice(true);
      },
      setVariant() {
        // Single focused live gradient descent view
      },
      destroy() {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        isTraining = false;
        transitionTween?.kill();
        entranceTl?.kill();
        auroraCue.destroy();
        svg.remove();
      },
    };
  },
};
