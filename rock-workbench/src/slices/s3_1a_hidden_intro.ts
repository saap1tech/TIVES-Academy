import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import {
  VIOLET,
  VIOLET_BG,
  createSoftShadowDef,
  cubicHorizPath,
  cubicHorizPointAt,
  describeArc,
  diamondPath,
  drawRainMark,
  drawSproutMark,
  drawSunMark,
  polarToSvg,
  setTransform,
} from './ch2_helpers';
import {
  BALANCE_BAND_POINTS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  clamp,
  clipCutToUnitBox,
  createPureSpacePresetCuts,
  evaluatePureSpace,
  lerp,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type Point2D,
} from '../math/spaceFolding';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

// ── Types & Narrator Captions ────────────────────────────────────────────────

type VariantId = 'split-lens' | 'axis-unfold' | 'two-stage-projection';

const COBALT_SOFT = 'rgba(0, 102, 255, 0.09)';
const VIOLET_SOFT = 'rgba(147, 51, 234, 0.095)';
const GOOD_PREVIEW_TINT = 'rgba(22, 163, 74, 0.085)';
const POOR_PREVIEW_TINT = 'rgba(225, 29, 72, 0.048)';

const CAPTION_BEAT1 =
  "Before jumping back to our full regional map, let's look at the simplest pattern one straight line still can't solve: a balanced band trapped between hot-and-dry and cold-and-wet.";
const CAPTION_BEAT2_SINGLE =
  'On its own, our single neuron can only draw one straight cut — never enough to isolate a band in the middle.';
const CAPTION_BEAT2_EXPAND =
  'So let me expand it into a 2 → 2 → 1 network — placing a hidden layer of two neurons, h₁ and h₂, between the inputs and Yield.';

const CAPTION_BEAT3A: Record<VariantId, string> = {
  'split-lens':
    'But what does that look like? First, the hidden layer turns Temperature and Rainfall into just two new numbers: h₁ and h₂.',
  'axis-unfold':
    'But what does that look like? First, the hidden layer maps every weather pair into two new coordinates: h₁ and h₂.',
  'two-stage-projection':
    'But what does that look like? Split the network in two: first, (Temp, Rain) → (h₁, h₂) places two cuts across Input Space.',
};

const CAPTION_BEAT3B: Record<VariantId, string> = {
  'split-lens':
    'The final Yield neuron never sees the weather — it only ever sees (h₁, h₂). So from its point of view, it is still just drawing one straight line inside Hidden Space.',
  'axis-unfold':
    "Because Yield only sees (h₁, h₂), those two outputs become Yield's own 2D axes — where Yield still just draws a single straight line.",
  'two-stage-projection':
    'Second, Yield only ever sees (h₁, h₂) — so underneath that half, Yield is still just drawing one straight line in Hidden Space.',
};

const CAPTION_BEAT4 =
  "Let's open both spaces side by side: Input Space on the left with our two cuts, and Hidden Space on the right — ready to map every point across.";

// ── Shared Coordinate Geometry (Exact Continuity with 1.1c & 3.1b) ───────────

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

const INPUT_RECT = makePlotRect(156, 204, 668, 668);
const HIDDEN_RECT = makePlotRect(1096, 204, 668, 668);

function uvToPx(rect: PlotRect, u: number, v: number): Point2D {
  return {
    x: rect.ox + (u + 1) * 0.5 * rect.w,
    y: rect.oy - (v + 1) * 0.5 * rect.h,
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

function easeOutBack(t: number): number {
  const c1 = 1.5;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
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

// ═════════════════════════════════════════════════════════════════════════════
// BEAT 1 — BALANCE BAND ON LOCKED `D: RULERS + KEY` STAGE
// ═════════════════════════════════════════════════════════════════════════════

interface BalanceBandStage {
  group: SVGGElement;
  sunRays: SVGGElement;
  buildReveal(tl: gsap.core.Timeline, tStart: number): number;
  buildClear(tl: gsap.core.Timeline, tStart: number): number;
}

function buildBalanceBandStage(parent: Element): BalanceBandStage {
  const group = svgEl('g', { class: 's31a-balance-band', opacity: 0 }, parent);

  // Exact D: Rulers + Key geometry from Slice 1.1b / 1.1c
  const ox = 490;
  const oy = 840;
  const plotW = 950;
  const plotH = 620;
  const xEnd = ox + plotW; // 1440
  const yTop = oy - plotH; // 220

  const mapX = (temp: number) => ox + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * plotW;
  const mapY = (rain: number) => oy - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * plotH;

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { 'pointer-events': 'none' }, group);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (ox + (i / 8.5) * plotW).toFixed(1),
          cy: (oy - (j / 5.5) * plotH).toFixed(1),
          r: 2.2,
          fill: colors.borderStrong,
          opacity: 0.58,
        },
        dotMatrix
      );
    }
  }

  // Tactile Ruler Axes
  const axesGroup = svgEl('g', { 'pointer-events': 'none' }, group);
  svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${xEnd} ${oy}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    axesGroup
  );
  svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${ox} ${yTop}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    axesGroup
  );
  svgEl(
    'circle',
    {
      cx: ox,
      cy: oy,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axesGroup
  );

  // Fine ruler ticks
  for (let t = 12; t <= 40; t += 4) {
    const tx = mapX(t);
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx.toFixed(1),
        y1: oy,
        x2: tx.toFixed(1),
        y2: oy + (major ? 10 : 6),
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
          y: oy + 32,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        axesGroup
      );
    }
  }
  for (let r = 20; r <= 100; r += 20) {
    const ry = mapY(r);
    const major = r === 20 || r === 60 || r === 100;
    svgEl(
      'line',
      {
        x1: ox - (major ? 10 : 6),
        y1: ry.toFixed(1),
        x2: ox,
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
          x: ox - 18,
          y: (ry + 5).toFixed(1),
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        axesGroup
      );
    }
  }

  svgText(
    'Temperature',
    {
      x: xEnd,
      y: oy + 72,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );
  svgText(
    'Rainfall (mm)',
    {
      x: ox + 46,
      y: yTop - 42,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );

  // Docked Sun Emblem (X-axis tip)
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${xEnd + 54}, ${oy}) scale(0.43)` },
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

  // Docked Rain Emblem (Y-axis tip)
  const rainGroup = svgEl(
    'g',
    { transform: `translate(${ox}, ${yTop - 52}) scale(0.43)` },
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

  // Top-Right HARVEST Key + Quiet Season Counter
  const keyGroup = svgEl('g', { 'pointer-events': 'none' }, group);
  svgText(
    'HARVEST',
    {
      x: 1502,
      y: 196,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    keyGroup
  );
  svgEl('circle', { cx: 1512, cy: 230, r: 8, fill: colors.green }, keyGroup);
  svgText(
    'Good yield',
    {
      x: 1532,
      y: 236,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    keyGroup
  );
  svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyGroup);
  svgText(
    'Poor yield',
    {
      x: 1532,
      y: 274,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    keyGroup
  );
  svgText(
    `${BALANCE_BAND_POINTS.length} seasons`,
    {
      x: 1502,
      y: 312,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 500,
    },
    keyGroup
  );

  // Quiet region whispers (cold & wet / hot & dry)
  const regionLabels = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
  svgText(
    'COLD & WET',
    {
      x: ox + 36,
      y: yTop + 44,
      fill: colors.rose,
      'fill-opacity': 0.65,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    regionLabels
  );
  svgText(
    'HOT & DRY',
    {
      x: xEnd - 34,
      y: oy - 28,
      'text-anchor': 'end',
      fill: colors.rose,
      'fill-opacity': 0.65,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    regionLabels
  );

  // 150 Balance Band points (strictly local 0,0 inside translated <g>)
  const pointsGroup = svgEl('g', { 'pointer-events': 'none' }, group);
  interface BandDot {
    g: SVGGElement;
    px: number;
    py: number;
    delay: number; // 0..0.68
  }
  const dots: BandDot[] = BALANCE_BAND_POINTS.map((pt) => {
    const px = mapX(pt.temp);
    const py = mapY(pt.rain);
    const g = svgEl('g', { opacity: 0 }, pointsGroup);
    if (pt.isGood) {
      svgEl(
        'circle',
        {
          cx: 0,
          cy: 0,
          r: 5.8,
          fill: colors.green,
          stroke: '#FFFFFF',
          'stroke-width': 1.9,
        },
        g
      );
    } else {
      svgEl(
        'path',
        {
          d: diamondPath(0, 0, 6.7),
          fill: colors.rose,
          stroke: '#FFFFFF',
          'stroke-width': 1.9,
          'stroke-linejoin': 'round',
        },
        g
      );
    }
    setTransform(g, px, py, 0.001);
    // Reveal central balanced band smoothly first, then poor wings right behind it
    const bandOffset = pt.isGood ? 0 : 0.24;
    const sweep = clamp((pt.u + pt.v + 2) / 4, 0, 1) * 0.42;
    return { g, px, py, delay: bandOffset + sweep };
  });

  return {
    group,
    sunRays,
    buildReveal(tl, tStart) {
      const popP = { p: 0 };
      tl.to(group, { opacity: 1, duration: 0.48, ease: 'power2.out' }, tStart)
        .to(
          popP,
          {
            p: 1,
            duration: 1.45,
            ease: 'none',
            onUpdate: () => {
              for (let i = 0; i < dots.length; i++) {
                const d = dots[i];
                const local = clamp((popP.p - d.delay) / 0.3, 0, 1);
                if (local <= 0) {
                  d.g.setAttribute('opacity', '0');
                  setTransform(d.g, d.px, d.py, 0.001);
                } else {
                  d.g.setAttribute('opacity', Math.min(1, local * 2.2).toFixed(3));
                  setTransform(d.g, d.px, d.py, Math.max(0.001, easeOutBack(local)));
                }
              }
            },
          },
          tStart + 0.28
        )
        .to(regionLabels, { opacity: 1, duration: 0.42, ease: 'power2.out' }, tStart + 1.38);

      return tStart + 3.9;
    },
    buildClear(tl, tStart) {
      tl.to(group, { opacity: 0, duration: 0.52, ease: 'power2.inOut' }, tStart);
      return tStart + 0.62;
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// BEAT 2 — SCULPTED FLOW 1-NEURON → 2 → 2 → 1 NETWORK (CONTINUOUS MORPH)
// ═════════════════════════════════════════════════════════════════════════════

interface BiasPillEl {
  group: SVGGElement;
  rect: SVGRectElement;
  label: SVGTextElement;
}

function createIntrinsicBiasPill(parent: Element, text: string, compact = true): BiasPillEl {
  const group = svgEl('g', { class: 's31a-bias-pill' }, parent);
  const w = compact ? 52 : 66;
  const h = compact ? 23 : 27;
  const rect = svgEl(
    'rect',
    {
      x: -w / 2,
      y: -h / 2,
      width: w,
      height: h,
      rx: h / 2,
      fill: VIOLET_BG,
      stroke: VIOLET,
      'stroke-width': compact ? 1.8 : 2.1,
    },
    group
  );
  const label = svgText(
    text,
    {
      x: 0,
      y: compact ? 4.4 : 5,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': compact ? 12.5 : 14,
      'font-weight': 700,
    },
    group
  );
  return { group, rect, label };
}

interface NetworkState {
  tx: number;
  ty: number;
  ts: number;
  rx: number;
  ry: number;
  rs: number;
  h1x: number;
  h1y: number;
  h1s: number;
  h2x: number;
  h2y: number;
  h2s: number;
  yx: number;
  yy: number;
  ys: number;
  /** 0 = single neuron (r=64), 1 = split 2-neuron hidden layer (r=48) */
  splitT: number;
}

const NET_SINGLE: NetworkState = {
  tx: 440,
  ty: 390,
  ts: 1,
  rx: 440,
  ry: 670,
  rs: 1,
  h1x: 960,
  h1y: 530,
  h1s: 1,
  h2x: 960,
  h2y: 530,
  h2s: 1,
  yx: 1480,
  yy: 530,
  ys: 1,
  splitT: 0,
};

const NET_EXPANDED: NetworkState = {
  tx: 440,
  ty: 390,
  ts: 1,
  rx: 440,
  ry: 670,
  rs: 1,
  h1x: 960,
  h1y: 390,
  h1s: 1,
  h2x: 960,
  h2y: 670,
  h2s: 1,
  yx: 1480,
  yy: 530,
  ys: 1,
  splitT: 1,
};

interface NetworkStage {
  group: SVGGElement;
  singleHeader: SVGGElement;
  multiHeaders: SVGGElement;
  leftHalfGroup: SVGGElement;
  rightHalfGroup: SVGGElement;

  tempNode: SVGGElement;
  rainNode: SVGGElement;
  tempLabels: SVGGElement;
  rainLabels: SVGGElement;
  tempRays: SVGGElement;

  h1Node: SVGGElement;
  h2Node: SVGGElement;
  h1BiasPill: BiasPillEl;
  h2BiasPill: BiasPillEl;
  h1Symbol: SVGTextElement;
  h2Symbol: SVGTextElement;
  singleSigma: SVGTextElement;

  yieldNode: SVGGElement;
  yieldLabels: SVGGElement;
  yieldBiasPill: BiasPillEl;

  edgeT1: SVGPathElement;
  edgeT2: SVGPathElement;
  edgeR1: SVGPathElement;
  edgeR2: SVGPathElement;
  edgeH1Y: SVGPathElement;
  edgeH2Y: SVGPathElement;
  singleOutLine: SVGPathElement;
  singleOutArrow: SVGPathElement;

  pulsesLayer: SVGGElement;

  state: NetworkState;
  sync(): void;
  buildBeat2(tl: gsap.core.Timeline, tStart: number, setCaption: (s: string) => void): number;
  schedulePulse(
    tl: gsap.core.Timeline,
    edge: 't1' | 't2' | 'r1' | 'r2' | 'h1y' | 'h2y',
    color: string,
    at: number,
    duration?: number
  ): void;
}

function buildNetworkStage(parent: Element, shadowId: string): NetworkStage {
  const group = svgEl('g', { class: 's31a-network', opacity: 0 }, parent);

  // Headers
  const singleHeader = svgEl('g', {}, group);
  svgText(
    'SINGLE NEURON',
    {
      x: 960,
      y: 142,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    singleHeader
  );

  const multiHeaders = svgEl('g', { opacity: 0 }, group);
  [
    { x: 440, text: 'INPUTS' },
    { x: 960, text: 'HIDDEN LAYER (h₁, h₂)' },
    { x: 1480, text: 'OUTPUT' },
  ].forEach((h) => {
    svgText(
      h.text,
      {
        x: h.x,
        y: 142,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 14.5,
        'font-weight': 600,
        'letter-spacing': '0.13em',
      },
      multiHeaders
    );
  });

  // Edges split cleanly into left-half & right-half groups for spotlighting
  const edgesLayer = svgEl('g', { class: 's31a-edges' }, group);
  const leftEdgesG = svgEl('g', {}, edgesLayer);
  const rightEdgesG = svgEl('g', {}, edgesLayer);

  const makeEdge = (p: Element, color: string, width: number, opacity = 0.56) =>
    svgEl(
      'path',
      {
        d: '',
        fill: 'none',
        stroke: color,
        'stroke-width': width,
        'stroke-opacity': opacity,
        'stroke-linecap': 'round',
      },
      p
    );

  // Input -> Hidden (Orange from Temp, Cobalt from Rain — strictly NEVER green!)
  const edgeT1 = makeEdge(leftEdgesG, colors.orange, 3.8, 0.58);
  const edgeT2 = makeEdge(leftEdgesG, colors.orange, 3.0, 0);
  const edgeR1 = makeEdge(leftEdgesG, colors.cobalt, 3.8, 0.58);
  const edgeR2 = makeEdge(leftEdgesG, colors.cobalt, 3.0, 0);

  // Hidden -> Output (ONLY output-layer weights are green!)
  const edgeH1Y = makeEdge(rightEdgesG, colors.green, 3.8, 0);
  const edgeH2Y = makeEdge(rightEdgesG, colors.green, 3.8, 0);

  // Single-neuron straight output arrow
  const singleOutG = svgEl('g', {}, rightEdgesG);
  const singleOutLine = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
    },
    singleOutG
  );
  const singleOutArrow = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    singleOutG
  );

  // Nodes grouped so left / right halves can dim independently
  const nodesLayer = svgEl('g', { class: 's31a-nodes' }, group);
  const leftHalfGroup = svgEl('g', {}, nodesLayer);
  const hiddenGroup = svgEl('g', {}, nodesLayer);
  const rightHalfGroup = svgEl('g', {}, nodesLayer);

  // Input 1: Temperature (Orange + Sun)
  const tempNode = svgEl('g', { class: 'node-temp' }, leftHalfGroup);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.orangeSoft }, tempNode);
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
  const tempLabels = svgEl('g', {}, tempNode);
  svgText(
    'Temperature',
    {
      x: -66,
      y: 8,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 26,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempLabels
  );

  // Input 2: Rainfall (Cobalt + Droplet)
  const rainNode = svgEl('g', { class: 'node-rain' }, leftHalfGroup);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.cobaltSoft }, rainNode);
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
  const rainLabels = svgEl('g', {}, rainNode);
  svgText(
    'Rainfall',
    {
      x: -66,
      y: 8,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 26,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainLabels
  );

  // Hidden Neuron 2 (Violet #9333EA — emerges smoothly during Beat 2 expansion!)
  const h2Node = svgEl('g', { class: 'node-h2', opacity: 0 }, hiddenGroup);
  svgEl('circle', { cx: 0, cy: 0, r: 62, fill: VIOLET_SOFT }, h2Node);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 46,
      fill: '#FFFFFF',
      stroke: VIOLET,
      'stroke-width': 2.8,
      filter: `url(#${shadowId})`,
    },
    h2Node
  );
  const h2Symbol = svgText(
    'h₂',
    {
      x: 0,
      y: 9,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 700,
    },
    h2Node
  );
  const h2BiasPill = createIntrinsicBiasPill(h2Node, 'b₂', true);
  setTransform(h2BiasPill.group, 0, -46, 1);

  // Hidden Neuron 1 (Starts as Single Neuron Σ, morphs cleanly into h₁ Cobalt #0066FF!)
  const h1Node = svgEl('g', { class: 'node-h1' }, hiddenGroup);
  const h1Halo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 80, fill: 'rgba(17, 17, 20, 0.045)' },
    h1Node
  );
  const h1Ring = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 62,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.8,
      filter: `url(#${shadowId})`,
    },
    h1Node
  );
  const singleSigma = svgText(
    'Σ',
    {
      x: 0,
      y: 12,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
    },
    h1Node
  );
  const h1Symbol = svgText(
    'h₁',
    {
      x: 0,
      y: 9,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 700,
      opacity: 0,
    },
    h1Node
  );
  const h1BiasPill = createIntrinsicBiasPill(h1Node, 'b', true);
  setTransform(h1BiasPill.group, 0, -62, 1);

  // Output Node: Yield (Green #16A34A + Sprout + Rim-Docked Violet Bias Pill)
  const yieldNode = svgEl('g', { class: 'node-yield' }, rightHalfGroup);
  svgEl('circle', { cx: 0, cy: 0, r: 64, fill: colors.greenSoft }, yieldNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 48,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.8,
      filter: `url(#${shadowId})`,
    },
    yieldNode
  );
  drawSproutMark(yieldNode, 1.12);
  const yieldBiasPill = createIntrinsicBiasPill(yieldNode, 'b', true);
  setTransform(yieldBiasPill.group, 0, -48, 1);
  yieldBiasPill.group.setAttribute('opacity', '0');

  const yieldLabels = svgEl('g', {}, yieldNode);
  svgText(
    'Yield',
    {
      x: 70,
      y: -3,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldLabels
  );
  svgText(
    'Good / Poor',
    {
      x: 70,
      y: 25,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
    },
    yieldLabels
  );

  // Reusable pulse layer on top of edges
  const pulsesLayer = svgEl('g', { class: 's31a-pulses', 'pointer-events': 'none' }, group);

  const state: NetworkState = { ...NET_SINGLE };

  const getEndpoints = (edge: 't1' | 't2' | 'r1' | 'r2' | 'h1y' | 'h2y') => {
    const inOff = 40 * state.ts;
    const hR = lerp(62, 46, state.splitT);
    const h1Off = (hR + 2) * state.h1s;
    const h2Off = (46 + 2) * state.h2s;
    const yOff = 50 * state.ys;

    if (edge === 't1') return { x1: state.tx + inOff, y1: state.ty, x2: state.h1x - h1Off, y2: state.h1y };
    if (edge === 't2') return { x1: state.tx + inOff, y1: state.ty, x2: state.h2x - h2Off, y2: state.h2y };
    if (edge === 'r1') return { x1: state.rx + inOff, y1: state.ry, x2: state.h1x - h1Off, y2: state.h1y };
    if (edge === 'r2') return { x1: state.rx + inOff, y1: state.ry, x2: state.h2x - h2Off, y2: state.h2y };
    if (edge === 'h1y') return { x1: state.h1x + h1Off, y1: state.h1y, x2: state.yx - yOff, y2: state.yy };
    return { x1: state.h2x + h2Off, y1: state.h2y, x2: state.yx - yOff, y2: state.yy };
  };

  const sync = () => {
    setTransform(tempNode, state.tx, state.ty, state.ts);
    setTransform(rainNode, state.rx, state.ry, state.rs);
    setTransform(h1Node, state.h1x, state.h1y, state.h1s);
    setTransform(h2Node, state.h2x, state.h2y, state.h2s);
    setTransform(yieldNode, state.yx, state.yy, state.ys);

    const h1R = lerp(62, 46, state.splitT);
    h1Ring.setAttribute('r', h1R.toFixed(2));
    h1Halo.setAttribute('r', (h1R + 16).toFixed(2));
    setTransform(h1BiasPill.group, 0, -h1R, 1);

    const pT1 = getEndpoints('t1');
    const pT2 = getEndpoints('t2');
    const pR1 = getEndpoints('r1');
    const pR2 = getEndpoints('r2');
    const pH1Y = getEndpoints('h1y');
    const pH2Y = getEndpoints('h2y');

    edgeT1.setAttribute('d', cubicHorizPath(pT1.x1, pT1.y1, pT1.x2, pT1.y2, 0.44));
    edgeT2.setAttribute('d', cubicHorizPath(pT2.x1, pT2.y1, pT2.x2, pT2.y2, 0.44));
    edgeR1.setAttribute('d', cubicHorizPath(pR1.x1, pR1.y1, pR1.x2, pR1.y2, 0.44));
    edgeR2.setAttribute('d', cubicHorizPath(pR2.x1, pR2.y1, pR2.x2, pR2.y2, 0.44));
    edgeH1Y.setAttribute('d', cubicHorizPath(pH1Y.x1, pH1Y.y1, pH1Y.x2, pH1Y.y2, 0.44));
    edgeH2Y.setAttribute('d', cubicHorizPath(pH2Y.x1, pH2Y.y1, pH2Y.x2, pH2Y.y2, 0.44));

    const sx1 = state.h1x + h1R + 8;
    const sx2 = state.yx - 58;
    singleOutLine.setAttribute('d', `M ${sx1.toFixed(1)} ${state.yy.toFixed(1)} L ${sx2.toFixed(1)} ${state.yy.toFixed(1)}`);
    singleOutArrow.setAttribute(
      'd',
      `M ${(sx2 - 12).toFixed(1)} ${(state.yy - 9).toFixed(1)} L ${(sx2 + 2).toFixed(1)} ${state.yy.toFixed(1)} L ${(sx2 - 12).toFixed(1)} ${(state.yy + 9).toFixed(1)}`
    );
  };

  sync();

  const schedulePulse = (
    tl: gsap.core.Timeline,
    edge: 't1' | 't2' | 'r1' | 'r2' | 'h1y' | 'h2y',
    color: string,
    at: number,
    duration = 0.62
  ) => {
    const dotG = svgEl('g', { opacity: 0 }, pulsesLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: color, 'fill-opacity': 0.22 }, dotG);
    svgEl('circle', { cx: 0, cy: 0, r: 4.8, fill: color, stroke: '#FFFFFF', 'stroke-width': 1.4 }, dotG);
    const prog = { t: 0 };
    tl.to(dotG, { opacity: 1, duration: 0.12 }, at)
      .to(
        prog,
        {
          t: 1,
          duration,
          ease: 'power2.inOut',
          onUpdate: () => {
            const ep = getEndpoints(edge);
            const pt = cubicHorizPointAt(ep.x1, ep.y1, ep.x2, ep.y2, prog.t, 0.44);
            setTransform(dotG, pt.x, pt.y, 1);
          },
        },
        at
      )
      .to(dotG, { opacity: 0, duration: 0.14 }, at + duration - 0.12);
  };

  return {
    group,
    singleHeader,
    multiHeaders,
    leftHalfGroup: leftEdgesG,
    rightHalfGroup: rightEdgesG,
    tempNode,
    rainNode,
    tempLabels,
    rainLabels,
    tempRays,
    h1Node,
    h2Node,
    h1BiasPill,
    h2BiasPill,
    h1Symbol,
    h2Symbol,
    singleSigma,
    yieldNode,
    yieldLabels,
    yieldBiasPill,
    edgeT1,
    edgeT2,
    edgeR1,
    edgeR2,
    edgeH1Y,
    edgeH2Y,
    singleOutLine,
    singleOutArrow,
    pulsesLayer,
    state,
    sync,
    schedulePulse,

    buildBeat2(tl, tStart, setCaption) {
      // 2a: Single neuron enters cleanly onto pure white stage
      tl.call(() => setCaption(CAPTION_BEAT2_SINGLE), undefined, tStart)
        .to(group, { opacity: 1, duration: 0.56, ease: 'power2.out' }, tStart);

      // Subtle input pulses into single neuron
      schedulePulse(tl, 't1', colors.orange, tStart + 0.55, 0.62);
      schedulePulse(tl, 'r1', colors.cobalt, tStart + 0.65, 0.62);

      // 2b: Expand cleanly into 2 → 2 → 1 (h1 cobalt + h2 violet + green output weights)
      const tExp = tStart + 2.0;
      tl.call(() => setCaption(CAPTION_BEAT2_EXPAND), undefined, tExp)
        .to(singleHeader, { opacity: 0, duration: 0.28, ease: 'power2.out' }, tExp)
        .to(multiHeaders, { opacity: 1, duration: 0.36, ease: 'power2.out' }, tExp + 0.22)
        .to([singleOutLine, singleOutArrow], { opacity: 0, duration: 0.24, ease: 'power2.out' }, tExp)
        .to(singleSigma, { opacity: 0, duration: 0.24 }, tExp)
        .call(
          () => {
            h1BiasPill.label.textContent = 'b₁';
          },
          undefined,
          tExp + 0.26
        )
        .to(h1Ring, { attr: { stroke: colors.cobalt }, duration: 0.45, ease: 'power2.out' }, tExp + 0.16)
        .to(h1Halo, { attr: { fill: COBALT_SOFT }, duration: 0.45, ease: 'power2.out' }, tExp + 0.16)
        .to(h1Symbol, { opacity: 1, duration: 0.32, ease: 'power2.out' }, tExp + 0.34)
        .to(h2Node, { opacity: 1, duration: 0.36, ease: 'power2.out' }, tExp + 0.12)
        .to(
          state,
          {
            h1y: NET_EXPANDED.h1y,
            h2y: NET_EXPANDED.h2y,
            splitT: 1,
            duration: 0.88,
            ease: 'power3.inOut',
            onUpdate: sync,
          },
          tExp + 0.08
        )
        .to(
          [edgeT1, edgeR1],
          { attr: { 'stroke-width': 3.2, 'stroke-opacity': 0.52 }, duration: 0.5 },
          tExp + 0.18
        )
        .to(
          [edgeT2, edgeR2],
          { attr: { 'stroke-opacity': 0.52 }, duration: 0.5, ease: 'power2.out' },
          tExp + 0.32
        )
        .to(
          [edgeH1Y, edgeH2Y],
          { attr: { 'stroke-opacity': 0.64 }, duration: 0.52, ease: 'power2.out' },
          tExp + 0.42
        )
        .to(yieldBiasPill.group, { opacity: 1, duration: 0.32, ease: 'power2.out' }, tExp + 0.54);

      // Crisp forward wave confirming 2 → 2 → 1 flow
      const tWave = tExp + 1.08;
      schedulePulse(tl, 't1', colors.orange, tWave, 0.56);
      schedulePulse(tl, 't2', colors.orange, tWave + 0.05, 0.56);
      schedulePulse(tl, 'r1', colors.cobalt, tWave + 0.08, 0.56);
      schedulePulse(tl, 'r2', colors.cobalt, tWave + 0.12, 0.56);
      schedulePulse(tl, 'h1y', colors.green, tWave + 0.56, 0.52);
      schedulePulse(tl, 'h2y', colors.green, tWave + 0.62, 0.52);

      return tExp + 2.45;
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// BEAT 4 TARGET — EXACT `3.1b` BARE DUAL PHASE SPACES (ZERO CENTER CLUTTER!)
// ═════════════════════════════════════════════════════════════════════════════

interface DualPlanesTarget {
  root: SVGGElement;
  cutKeyG: SVGGElement;
  inputPaneG: SVGGElement;
  hiddenPaneG: SVGGElement;
  inputHeaderG: SVGGElement;
  hiddenHeaderG: SVGGElement;
  inputAxesG: SVGGElement;
  hiddenAxesG: SVGGElement;
  hiddenZeroG: SVGGElement;
  h1CutG: SVGGElement;
  h2CutG: SVGGElement;
  h1Line: SVGLineElement;
  h2Line: SVGLineElement;
  h1Halo: SVGLineElement;
  h2Halo: SVGLineElement;
  h1Ticks: SVGPathElement;
  h2Ticks: SVGPathElement;
  h1Tag: SVGGElement;
  h2Tag: SVGGElement;
  hiddenPreviewG: SVGGElement;
  hiddenPreviewLine: SVGLineElement;
  hiddenPreviewGood: SVGPolygonElement;
  hiddenPreviewPoor: SVGPolygonElement;
  bounds: HiddenViewBounds;
  drawCuts(tl: gsap.core.Timeline, tStart: number): void;
  setHiddenPreviewAngle(deg: number): void;
}

function buildDualPlanesTarget(parent: Element, uid: string): DualPlanesTarget {
  const root = svgEl('g', { class: 's31a-dual-planes' }, parent);

  const preset = createPureSpacePresetCuts();
  const ev = evaluatePureSpace({
    cutH1: preset.h1,
    cutH2: preset.h2,
    actFrom: 'linear',
    actTo: 'linear',
    actT: 1,
  });
  const bounds = ev.bounds;

  // Clip paths for clean interior rendering
  const defs = svgEl('defs', {}, root);
  const inClipId = `s31a-in-clip-${uid}`;
  const hidClipId = `s31a-hid-clip-${uid}`;
  const inClip = svgEl('clipPath', { id: inClipId }, defs);
  svgEl('rect', { x: INPUT_RECT.ox, y: INPUT_RECT.yTop, width: INPUT_RECT.w, height: INPUT_RECT.h }, inClip);
  const hidClip = svgEl('clipPath', { id: hidClipId }, defs);
  svgEl('rect', { x: HIDDEN_RECT.ox, y: HIDDEN_RECT.yTop, width: HIDDEN_RECT.w, height: HIDDEN_RECT.h }, hidClip);

  // Minimal Top-Left Cut Key (Exact 3.1b position: translate(156, 58))
  const cutKeyG = svgEl('g', { transform: 'translate(156, 58)', opacity: 0 }, root);
  svgEl(
    'line',
    { x1: 0, y1: -4, x2: 18, y2: -4, stroke: colors.cobalt, 'stroke-width': 2.8, 'stroke-linecap': 'round' },
    cutKeyG
  );
  svgText(
    'h₁',
    { x: 25, y: 1, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 600 },
    cutKeyG
  );
  svgEl(
    'line',
    { x1: 60, y1: -4, x2: 78, y2: -4, stroke: VIOLET, 'stroke-width': 2.8, 'stroke-linecap': 'round' },
    cutKeyG
  );
  svgText(
    'h₂',
    { x: 85, y: 1, fill: VIOLET, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 600 },
    cutKeyG
  );

  // ── Left Pane: Input Space (x₁ × x₂)
  const inputPaneG = svgEl('g', { class: 's31a-input-pane', opacity: 0 }, root);
  svgEl(
    'rect',
    { x: INPUT_RECT.ox, y: INPUT_RECT.yTop, width: INPUT_RECT.w, height: INPUT_RECT.h, fill: '#FFFFFF' },
    inputPaneG
  );

  const inputHeaderG = svgEl('g', {}, inputPaneG);
  svgText(
    'Input Space',
    {
      x: INPUT_RECT.ox,
      y: INPUT_RECT.yTop - 20,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 16.5,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    inputHeaderG
  );
  svgText(
    'x₁ × x₂',
    {
      x: INPUT_RECT.xEnd,
      y: INPUT_RECT.yTop - 20,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 500,
    },
    inputHeaderG
  );

  // Input Axes (exact 3.1b buildPureInputAxes)
  const inputAxesG = svgEl('g', {}, inputPaneG);
  svgEl(
    'rect',
    {
      x: INPUT_RECT.ox,
      y: INPUT_RECT.yTop,
      width: INPUT_RECT.w,
      height: INPUT_RECT.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    inputAxesG
  );
  svgEl(
    'line',
    { x1: INPUT_RECT.ox, y1: INPUT_RECT.oy, x2: INPUT_RECT.xEnd, y2: INPUT_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 },
    inputAxesG
  );
  svgEl(
    'line',
    { x1: INPUT_RECT.ox, y1: INPUT_RECT.yTop, x2: INPUT_RECT.ox, y2: INPUT_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 },
    inputAxesG
  );

  for (const tv of [-1, -0.5, 0, 0.5, 1]) {
    const px = uvToPx(INPUT_RECT, tv, 0).x;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: INPUT_RECT.oy,
        x2: px.toFixed(1),
        y2: INPUT_RECT.oy + 6,
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      inputAxesG
    );
    svgText(
      formatTickNum(tv),
      {
        x: px.toFixed(1),
        y: INPUT_RECT.oy + 22,
        'text-anchor': 'middle',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      inputAxesG
    );

    const py = uvToPx(INPUT_RECT, 0, tv).y;
    svgEl(
      'line',
      {
        x1: INPUT_RECT.ox - 6,
        y1: py.toFixed(1),
        x2: INPUT_RECT.ox,
        y2: py.toFixed(1),
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      inputAxesG
    );
    svgText(
      formatTickNum(tv),
      {
        x: INPUT_RECT.ox - 12,
        y: (py + 4.2).toFixed(1),
        'text-anchor': 'end',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      inputAxesG
    );
  }

  svgText(
    'x₁',
    {
      x: INPUT_RECT.cx.toFixed(1),
      y: (INPUT_RECT.oy + 49).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    inputAxesG
  );
  svgText(
    'x₂',
    {
      x: (INPUT_RECT.ox - 54).toFixed(1),
      y: (INPUT_RECT.cy + 5).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    inputAxesG
  );

  // Preset h₁ (cobalt) & h₂ (violet) cuts inside Input Space (exact 3.1b Step 1 look)
  const inInner = svgEl('g', { 'clip-path': `url(#${inClipId})` }, inputPaneG);

  const buildStaticCut = (w: HiddenNeuronWeights, label: 'h₁' | 'h₂', color: string) => {
    const g = svgEl('g', { class: `s31a-cut-${label}` }, inInner);
    const seg = clipCutToUnitBox(w);
    const a = seg ? uvToPx(INPUT_RECT, seg[0].u, seg[0].v) : { x: INPUT_RECT.ox, y: INPUT_RECT.cy };
    const b = seg ? uvToPx(INPUT_RECT, seg[1].u, seg[1].v) : { x: INPUT_RECT.xEnd, y: INPUT_RECT.cy };

    const halo = svgEl(
      'line',
      {
        x1: a.x.toFixed(1),
        y1: a.y.toFixed(1),
        x2: b.x.toFixed(1),
        y2: b.y.toFixed(1),
        stroke: '#FFFFFF',
        'stroke-width': 5.6,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.82,
      },
      g
    );
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const rawNx = w.nu / INPUT_RECT.w;
    const rawNy = -w.nv / INPUT_RECT.h;
    const nLen = Math.hypot(rawNx, rawNy) || 1;
    const ticks = svgEl(
      'path',
      {
        d: buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len, 24, 8.5),
        fill: 'none',
        stroke: color,
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.48,
        opacity: 0,
      },
      g
    );
    const line = svgEl(
      'line',
      {
        x1: a.x.toFixed(1),
        y1: a.y.toFixed(1),
        x2: b.x.toFixed(1),
        y2: b.y.toFixed(1),
        stroke: color,
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
      },
      g
    );

    const topEnd = a.y < b.y ? a : b;
    const botEnd = a.y < b.y ? b : a;
    const dLen = Math.hypot(botEnd.x - topEnd.x, botEnd.y - topEnd.y) || 1;
    const tagX = clamp(topEnd.x + ((botEnd.x - topEnd.x) / dLen) * 28, INPUT_RECT.ox + 22, INPUT_RECT.xEnd - 22);
    const tagY = clamp(topEnd.y + ((botEnd.y - topEnd.y) / dLen) * 28, INPUT_RECT.yTop + 18, INPUT_RECT.oy - 18);

    const tag = svgEl('g', { opacity: 0 }, g);
    setTransform(tag, tagX, tagY, 1);
    svgEl(
      'rect',
      { x: -16, y: -12, width: 32, height: 24, rx: 12, fill: '#FFFFFF', stroke: color, 'stroke-width': 1.6 },
      tag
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
      tag
    );

    prepStrokeDraw(halo);
    prepStrokeDraw(line);

    return { g, halo, line, ticks, tag };
  };

  const c1 = buildStaticCut(ev.h1, 'h₁', colors.cobalt);
  const c2 = buildStaticCut(ev.h2, 'h₂', VIOLET);

  // ── Right Pane: Hidden Space (h₁ × h₂) — Exact 3.1b layout, empty interior!
  const hiddenPaneG = svgEl('g', { class: 's31a-hidden-pane', opacity: 0 }, root);
  svgEl(
    'rect',
    { x: HIDDEN_RECT.ox, y: HIDDEN_RECT.yTop, width: HIDDEN_RECT.w, height: HIDDEN_RECT.h, fill: '#FFFFFF' },
    hiddenPaneG
  );

  const hiddenHeaderG = svgEl('g', {}, hiddenPaneG);
  svgText(
    'Hidden Space',
    {
      x: HIDDEN_RECT.ox,
      y: HIDDEN_RECT.yTop - 20,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 16.5,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    hiddenHeaderG
  );
  svgText(
    'h₁ × h₂',
    {
      x: HIDDEN_RECT.xEnd,
      y: HIDDEN_RECT.yTop - 20,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 500,
    },
    hiddenHeaderG
  );

  const hidInner = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, hiddenPaneG);

  // Temporary Yield linear-cut preview inside Hidden Space (used in Step 3b of B & C, cleared in Step 4!)
  const hiddenPreviewG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, hidInner);
  const hiddenPreviewGood = svgEl('polygon', { points: '', fill: GOOD_PREVIEW_TINT }, hiddenPreviewG);
  const hiddenPreviewPoor = svgEl('polygon', { points: '', fill: POOR_PREVIEW_TINT }, hiddenPreviewG);
  const hiddenPreviewLine = svgEl(
    'line',
    {
      x1: HIDDEN_RECT.ox,
      y1: HIDDEN_RECT.oy,
      x2: HIDDEN_RECT.xEnd,
      y2: HIDDEN_RECT.yTop,
      stroke: colors.textPrimary,
      'stroke-width': 2.8,
      'stroke-dasharray': '9 7',
      'stroke-linecap': 'round',
    },
    hiddenPreviewG
  );

  // Dashed zero-axes (cobalt h₁ = 0, violet h₂ = 0)
  const hiddenZeroG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
  const zeroPx = hiddenToPx(HIDDEN_RECT, bounds, 0, 0);
  svgEl(
    'line',
    {
      x1: zeroPx.x.toFixed(1),
      y1: HIDDEN_RECT.yTop,
      x2: zeroPx.x.toFixed(1),
      y2: HIDDEN_RECT.oy,
      stroke: colors.cobalt,
      'stroke-width': 1.25,
      'stroke-dasharray': '4 5',
      'stroke-opacity': 0.36,
    },
    hiddenZeroG
  );
  svgEl(
    'line',
    {
      x1: HIDDEN_RECT.ox,
      y1: zeroPx.y.toFixed(1),
      x2: HIDDEN_RECT.xEnd,
      y2: zeroPx.y.toFixed(1),
      stroke: VIOLET,
      'stroke-width': 1.25,
      'stroke-dasharray': '4 5',
      'stroke-opacity': 0.36,
    },
    hiddenZeroG
  );

  // Hidden Axes (exact 3.1b buildLinearHiddenAxes)
  const hiddenAxesG = svgEl('g', {}, hiddenPaneG);
  svgEl(
    'rect',
    {
      x: HIDDEN_RECT.ox,
      y: HIDDEN_RECT.yTop,
      width: HIDDEN_RECT.w,
      height: HIDDEN_RECT.h,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    hiddenAxesG
  );
  svgEl(
    'line',
    { x1: HIDDEN_RECT.ox, y1: HIDDEN_RECT.oy, x2: HIDDEN_RECT.xEnd, y2: HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 },
    hiddenAxesG
  );
  svgEl(
    'line',
    { x1: HIDDEN_RECT.ox, y1: HIDDEN_RECT.yTop, x2: HIDDEN_RECT.ox, y2: HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 },
    hiddenAxesG
  );

  const minX = bounds.cx - bounds.half;
  const maxX = bounds.cx + bounds.half;
  const minY = bounds.cy - bounds.half;
  const maxY = bounds.cy + bounds.half;

  for (const tv of computeNiceTicks(minX, maxX, 5)) {
    const px = hiddenToPx(HIDDEN_RECT, bounds, tv, bounds.cy).x;
    if (px < HIDDEN_RECT.ox + 8 || px > HIDDEN_RECT.xEnd - 8) continue;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: HIDDEN_RECT.oy,
        x2: px.toFixed(1),
        y2: HIDDEN_RECT.oy + 6,
        stroke: tv === 0 ? colors.cobalt : colors.axisLine,
        'stroke-width': tv === 0 ? 1.8 : 1.3,
      },
      hiddenAxesG
    );
    svgText(
      formatTickNum(tv),
      {
        x: px.toFixed(1),
        y: HIDDEN_RECT.oy + 22,
        'text-anchor': 'middle',
        fill: tv === 0 ? colors.cobalt : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': tv === 0 ? 600 : 500,
      },
      hiddenAxesG
    );
  }
  for (const tv of computeNiceTicks(minY, maxY, 5)) {
    const py = hiddenToPx(HIDDEN_RECT, bounds, bounds.cx, tv).y;
    if (py < HIDDEN_RECT.yTop + 8 || py > HIDDEN_RECT.oy - 8) continue;
    svgEl(
      'line',
      {
        x1: HIDDEN_RECT.ox - 6,
        y1: py.toFixed(1),
        x2: HIDDEN_RECT.ox,
        y2: py.toFixed(1),
        stroke: tv === 0 ? VIOLET : colors.axisLine,
        'stroke-width': tv === 0 ? 1.8 : 1.3,
      },
      hiddenAxesG
    );
    svgText(
      formatTickNum(tv),
      {
        x: HIDDEN_RECT.ox - 12,
        y: (py + 4).toFixed(1),
        'text-anchor': 'end',
        fill: tv === 0 ? VIOLET : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': tv === 0 ? 600 : 500,
      },
      hiddenAxesG
    );
  }

  // Bottom axis label: cobalt dot + h₁
  const h1LabelG = svgEl(
    'g',
    { transform: `translate(${HIDDEN_RECT.cx.toFixed(1)}, ${(HIDDEN_RECT.oy + 48).toFixed(1)})` },
    hiddenAxesG
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1LabelG);
  svgText(
    'h₁',
    { x: -4, y: 1, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 },
    h1LabelG
  );

  // Left axis label: violet dot + h₂
  const h2LabelG = svgEl(
    'g',
    { transform: `translate(${(HIDDEN_RECT.ox - 54).toFixed(1)}, ${HIDDEN_RECT.cy.toFixed(1)})` },
    hiddenAxesG
  );
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2LabelG);
  svgText(
    'h₂',
    { x: -4, y: 1, fill: VIOLET, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 },
    h2LabelG
  );

  const setHiddenPreviewAngle = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const cx = HIDDEN_RECT.cx + 22;
    const cy = HIDDEN_RECT.cy - 18;
    const dx = Math.cos(rad) * 560;
    const dy = Math.sin(rad) * 560;
    const ax = cx - dx;
    const ay = cy - dy;
    const bx = cx + dx;
    const by = cy + dy;
    hiddenPreviewLine.setAttribute('x1', ax.toFixed(1));
    hiddenPreviewLine.setAttribute('y1', ay.toFixed(1));
    hiddenPreviewLine.setAttribute('x2', bx.toFixed(1));
    hiddenPreviewLine.setAttribute('y2', by.toFixed(1));

    // Perpendicular normal pointing to upper-right (+Good) and lower-left (-Poor)
    const nx = Math.sin(rad) * 800;
    const ny = -Math.cos(rad) * 800;
    hiddenPreviewGood.setAttribute(
      'points',
      `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(bx + nx).toFixed(1)},${(by + ny).toFixed(1)} ${(ax + nx).toFixed(1)},${(ay + ny).toFixed(1)}`
    );
    hiddenPreviewPoor.setAttribute(
      'points',
      `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(bx - nx).toFixed(1)},${(by - ny).toFixed(1)} ${(ax - nx).toFixed(1)},${(ay - ny).toFixed(1)}`
    );
  };
  setHiddenPreviewAngle(-38);

  return {
    root,
    cutKeyG,
    inputPaneG,
    hiddenPaneG,
    inputHeaderG,
    hiddenHeaderG,
    inputAxesG,
    hiddenAxesG,
    hiddenZeroG,
    h1CutG: c1.g,
    h2CutG: c2.g,
    h1Line: c1.line,
    h2Line: c2.line,
    h1Halo: c1.halo,
    h2Halo: c2.halo,
    h1Ticks: c1.ticks,
    h2Ticks: c2.ticks,
    h1Tag: c1.tag,
    h2Tag: c2.tag,
    hiddenPreviewG,
    hiddenPreviewLine,
    hiddenPreviewGood,
    hiddenPreviewPoor,
    bounds,
    setHiddenPreviewAngle,
    drawCuts(tl, tStart) {
      tl.to(
        [c1.halo, c1.line],
        { strokeDashoffset: 0, duration: 0.62, ease: 'power3.out' },
        tStart
      )
        .to([c1.ticks, c1.tag], { opacity: 1, duration: 0.32, ease: 'power2.out' }, tStart + 0.34)
        .to(
          [c2.halo, c2.line],
          { strokeDashoffset: 0, duration: 0.62, ease: 'power3.out' },
          tStart + 0.16
        )
        .to([c2.ticks, c2.tag], { opacity: 1, duration: 0.32, ease: 'power2.out' }, tStart + 0.5);
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// CHOREOGRAPHY A (`split-lens`): Optical Spotlight & Expanding Hidden-Space Lens
// ═════════════════════════════════════════════════════════════════════════════

function buildVariantASteps34(
  tl: gsap.core.Timeline,
  tStart: number,
  overlay: SVGGElement,
  net: NetworkStage,
  dual: DualPlanesTarget,
  setCaption: (s: string) => void
): void {
  const fxG = svgEl('g', { class: 's31a-fx-a', 'pointer-events': 'none' }, overlay);

  // Crisp optical spotlight bracket frame (starts around left half)
  const spotG = svgEl('g', { opacity: 0 }, fxG);
  const spotRect = svgEl(
    'rect',
    {
      x: 204,
      y: 266,
      width: 846,
      height: 528,
      rx: 26,
      fill: 'rgba(245, 245, 247, 0.34)',
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
      'stroke-dasharray': '7 6',
    },
    spotG
  );
  const spotBadgeG = svgEl('g', {}, spotG);
  setTransform(spotBadgeG, 627, 266, 1);
  const spotBadgeBg = svgEl(
    'rect',
    { x: -124, y: -15, width: 248, height: 30, rx: 15, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.2 },
    spotBadgeG
  );
  const spotBadgeText = svgText(
    'LAYER 1  ·  TWO NEW NUMBERS',
    {
      x: 0,
      y: 4.5,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 600,
      'letter-spacing': '0.07em',
    },
    spotBadgeG
  );

  // Numeric output badges beside h₁ and h₂ during Step 3a
  const makeNumChip = (label: string, color: string) => {
    const g = svgEl('g', { opacity: 0 }, fxG);
    svgEl(
      'rect',
      { x: -34, y: -15, width: 68, height: 30, rx: 15, fill: '#FFFFFF', stroke: color, 'stroke-width': 1.7 },
      g
    );
    svgText(
      label,
      { x: 0, y: 5, 'text-anchor': 'middle', fill: color, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 700 },
      g
    );
    return g;
  };
  const h1Chip = makeNumChip('h₁ = +0.8', colors.cobalt);
  const h2Chip = makeNumChip('h₂ = +0.5', VIOLET);
  setTransform(h1Chip, 1068, 390, 0.85);
  setTransform(h2Chip, 1068, 670, 0.85);

  // Miniature Hidden-Space Lens beside Yield (expands smoothly into full Hidden Space in Beat 4!)
  const lensConnector = svgEl(
    'path',
    {
      d: 'M 1272 530 L 1344 530',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.6,
      'stroke-dasharray': '5 5',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    fxG
  );

  const lensG = svgEl('g', { opacity: 0 }, fxG);
  const lensBg = svgEl(
    'rect',
    { x: 1348, y: 386, width: 288, height: 288, rx: 12, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.6 },
    lensG
  );
  const lensGoodPoly = svgEl('polygon', { points: '', fill: GOOD_PREVIEW_TINT, opacity: 0 }, lensG);
  const lensPoorPoly = svgEl('polygon', { points: '', fill: POOR_PREVIEW_TINT, opacity: 0 }, lensG);
  const lensZeroV = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.2, 'stroke-dasharray': '4 4', 'stroke-opacity': 0.42 },
    lensG
  );
  const lensZeroH = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 1.2, 'stroke-dasharray': '4 4', 'stroke-opacity': 0.42 },
    lensG
  );
  const lensCutLine = svgEl(
    'line',
    { stroke: colors.textPrimary, 'stroke-width': 2.6, 'stroke-dasharray': '8 6', 'stroke-linecap': 'round', opacity: 0 },
    lensG
  );
  const lensAxisX = svgEl('line', { stroke: colors.cobalt, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, lensG);
  const lensAxisY = svgEl('line', { stroke: VIOLET, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, lensG);
  const lensLblX = svgText(
    'h₁',
    { fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 14.5, 'font-weight': 700, 'text-anchor': 'middle' },
    lensG
  );
  const lensLblY = svgText(
    'h₂',
    { fill: VIOLET, 'font-family': fonts.mono, 'font-size': 14.5, 'font-weight': 700, 'text-anchor': 'end' },
    lensG
  );
  const lensTitle = svgText(
    "YIELD'S VIEW  ·  (h₁, h₂)",
    { fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 11.5, 'font-weight': 600, 'letter-spacing': '0.07em' },
    lensG
  );

  const lensBox = { x: 1348, y: 386, w: 288, h: 288, cutDeg: -36 };
  const syncLens = () => {
    const { x, y, w, h, cutDeg } = lensBox;
    const x2 = x + w;
    const y2 = y + h;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    lensBg.setAttribute('x', x.toFixed(1));
    lensBg.setAttribute('y', y.toFixed(1));
    lensBg.setAttribute('width', w.toFixed(1));
    lensBg.setAttribute('height', h.toFixed(1));

    lensAxisX.setAttribute('x1', x.toFixed(1));
    lensAxisX.setAttribute('y1', y2.toFixed(1));
    lensAxisX.setAttribute('x2', x2.toFixed(1));
    lensAxisX.setAttribute('y2', y2.toFixed(1));

    lensAxisY.setAttribute('x1', x.toFixed(1));
    lensAxisY.setAttribute('y1', y.toFixed(1));
    lensAxisY.setAttribute('x2', x.toFixed(1));
    lensAxisY.setAttribute('y2', y2.toFixed(1));

    lensZeroV.setAttribute('x1', cx.toFixed(1));
    lensZeroV.setAttribute('y1', y.toFixed(1));
    lensZeroV.setAttribute('x2', cx.toFixed(1));
    lensZeroV.setAttribute('y2', y2.toFixed(1));

    lensZeroH.setAttribute('x1', x.toFixed(1));
    lensZeroH.setAttribute('y1', cy.toFixed(1));
    lensZeroH.setAttribute('x2', x2.toFixed(1));
    lensZeroH.setAttribute('y2', cy.toFixed(1));

    lensLblX.setAttribute('x', cx.toFixed(1));
    lensLblX.setAttribute('y', (y2 + 28).toFixed(1));
    lensLblY.setAttribute('x', (x - 14).toFixed(1));
    lensLblY.setAttribute('y', (cy + 5).toFixed(1));
    lensTitle.setAttribute('x', x.toFixed(1));
    lensTitle.setAttribute('y', (y - 14).toFixed(1));

    // Straight line clipped softly inside lens box
    const rad = (cutDeg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const pad = w * 0.44;
    const lx1 = cx - c * pad;
    const ly1 = cy - s * pad;
    const lx2 = cx + c * pad;
    const ly2 = cy + s * pad;
    lensCutLine.setAttribute('x1', lx1.toFixed(1));
    lensCutLine.setAttribute('y1', ly1.toFixed(1));
    lensCutLine.setAttribute('x2', lx2.toFixed(1));
    lensCutLine.setAttribute('y2', ly2.toFixed(1));

    const nx = s * (w * 0.36);
    const ny = -c * (w * 0.36);
    lensGoodPoly.setAttribute(
      'points',
      `${lx1.toFixed(1)},${ly1.toFixed(1)} ${lx2.toFixed(1)},${ly2.toFixed(1)} ${clamp(lx2 + nx, x, x2).toFixed(1)},${clamp(ly2 + ny, y, y2).toFixed(1)} ${clamp(lx1 + nx, x, x2).toFixed(1)},${clamp(ly1 + ny, y, y2).toFixed(1)}`
    );
    lensPoorPoly.setAttribute(
      'points',
      `${lx1.toFixed(1)},${ly1.toFixed(1)} ${lx2.toFixed(1)},${ly2.toFixed(1)} ${clamp(lx2 - nx, x, x2).toFixed(1)},${clamp(ly2 - ny, y, y2).toFixed(1)} ${clamp(lx1 - nx, x, x2).toFixed(1)},${clamp(ly1 - ny, y, y2).toFixed(1)}`
    );
  };
  syncLens();

  // ── Step 3a: Spotlight First Half (Temp, Rain) → (h₁, h₂)
  const t3a = tStart;
  tl.call(() => setCaption(CAPTION_BEAT3A['split-lens']), undefined, t3a)
    .to(spotG, { opacity: 1, duration: 0.45, ease: 'power2.out' }, t3a)
    .to([net.rightHalfGroup, net.yieldNode], { opacity: 0.16, duration: 0.45, ease: 'power2.out' }, t3a)
    .to(net.multiHeaders, { opacity: 0.35, duration: 0.4 }, t3a);

  net.schedulePulse(tl, 't1', colors.orange, t3a + 0.35, 0.56);
  net.schedulePulse(tl, 'r1', colors.cobalt, t3a + 0.42, 0.56);
  net.schedulePulse(tl, 't2', colors.orange, t3a + 0.48, 0.56);
  net.schedulePulse(tl, 'r2', colors.cobalt, t3a + 0.55, 0.56);

  const chipP = { s: 0.8 };
  tl.to([h1Chip, h2Chip], { opacity: 1, duration: 0.34, ease: 'power2.out' }, t3a + 0.88).to(
    chipP,
    {
      s: 1,
      duration: 0.4,
      ease: 'back.out(2)',
      onUpdate: () => {
        setTransform(h1Chip, 1084, 390, chipP.s);
        setTransform(h2Chip, 1084, 670, chipP.s);
      },
    },
    t3a + 0.88
  );

  // ── Step 3b: Glide Spotlight to Second Half (h₁, h₂) → Yield + Miniature (h₁, h₂) Lens
  const t3b = t3a + 2.8;
  const spotMorph = { x: 204, w: 846, bx: 627 };

  tl.call(() => setCaption(CAPTION_BEAT3B['split-lens']), undefined, t3b)
    .to([h1Chip, h2Chip], { opacity: 0, duration: 0.25 }, t3b)
    .to([net.tempNode, net.rainNode, net.leftHalfGroup], { opacity: 0.12, duration: 0.5, ease: 'power2.out' }, t3b)
    .to([net.rightHalfGroup, net.yieldNode], { opacity: 1, duration: 0.48, ease: 'power2.out' }, t3b)
    .to(net.yieldLabels, { opacity: 0, duration: 0.3 }, t3b)
    // Shift graph cleanly left so Yield + miniature (h₁, h₂) lens breathe spaciously
    .to(
      net.state,
      {
        tx: 290,
        rx: 290,
        h1x: 780,
        h2x: 780,
        yx: 1210,
        duration: 0.78,
        ease: 'power3.inOut',
        onUpdate: net.sync,
      },
      t3b + 0.05
    )
    .to(
      spotMorph,
      {
        x: 682,
        w: 1006,
        bx: 1185,
        duration: 0.78,
        ease: 'power3.inOut',
        onUpdate: () => {
          spotRect.setAttribute('x', spotMorph.x.toFixed(1));
          spotRect.setAttribute('width', spotMorph.w.toFixed(1));
          setTransform(spotBadgeG, spotMorph.bx, 266, 1);
        },
      },
      t3b + 0.05
    )
    .call(
      () => {
        spotBadgeBg.setAttribute('x', '-144');
        spotBadgeBg.setAttribute('width', '288');
        spotBadgeText.textContent = 'OUTPUT  ·  ONE LINE IN (h₁, h₂)';
      },
      undefined,
      t3b + 0.42
    )
    .to([lensConnector, lensG], { opacity: 1, duration: 0.48, ease: 'power2.out' }, t3b + 0.58);

  net.schedulePulse(tl, 'h1y', colors.green, t3b + 0.85, 0.5);
  net.schedulePulse(tl, 'h2y', colors.green, t3b + 0.92, 0.5);

  tl.to([lensCutLine, lensGoodPoly, lensPoorPoly], { opacity: 1, duration: 0.42, ease: 'power2.out' }, t3b + 1.25).to(
    lensBox,
    {
      cutDeg: -22,
      duration: 0.9,
      ease: 'sine.inOut',
      onUpdate: syncLens,
    },
    t3b + 1.75
  );

  // ── Beat 4: Expand Miniature Lens into Full Hidden Space + Open Input Space with h₁, h₂ Cuts
  const t4 = t3b + 3.3;
  tl.call(() => setCaption(CAPTION_BEAT4), undefined, t4)
    .to([net.group, spotG, lensConnector, lensTitle], { opacity: 0, duration: 0.48, ease: 'power2.out' }, t4)
    .to([lensCutLine, lensGoodPoly, lensPoorPoly], { opacity: 0, duration: 0.42, ease: 'power2.out' }, t4)
    // Morph miniature lens directly into exact HIDDEN_RECT (1096, 204, 668, 668)
    .to(
      lensBox,
      {
        x: HIDDEN_RECT.ox,
        y: HIDDEN_RECT.yTop,
        w: HIDDEN_RECT.w,
        h: HIDDEN_RECT.h,
        duration: 0.86,
        ease: 'power3.inOut',
        onUpdate: syncLens,
      },
      t4 + 0.1
    )
    .to(lensBg, { attr: { rx: 0, stroke: colors.border }, duration: 0.6 }, t4 + 0.25)
    .to(dual.hiddenPaneG, { opacity: 1, duration: 0.46, ease: 'power2.out' }, t4 + 0.68)
    .to(lensG, { opacity: 0, duration: 0.34, ease: 'power2.out' }, t4 + 0.82)
    // Simultaneously open Input Space on the left and draw h₁ & h₂ cuts
    .to(dual.inputPaneG, { opacity: 1, duration: 0.56, ease: 'power2.out' }, t4 + 0.38)
    .to(dual.cutKeyG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, t4 + 0.65);

  dual.drawCuts(tl, t4 + 0.72);
}

// ═════════════════════════════════════════════════════════════════════════════
// CHOREOGRAPHY B (`axis-unfold`): Physical Unfolding of Neurons into Space Axes
// ═════════════════════════════════════════════════════════════════════════════

function buildVariantBSteps34(
  tl: gsap.core.Timeline,
  tStart: number,
  overlay: SVGGElement,
  net: NetworkStage,
  dual: DualPlanesTarget,
  setCaption: (s: string) => void
): void {
  const fxG = svgEl('g', { class: 's31a-fx-b', 'pointer-events': 'none' }, overlay);

  // Axis-unfold guide rays (extend dynamically from origin as h₁/h₂ and T/R unfold!)
  const hAxisRayX = svgEl(
    'line',
    {
      x1: HIDDEN_RECT.ox,
      y1: HIDDEN_RECT.oy,
      x2: HIDDEN_RECT.ox,
      y2: HIDDEN_RECT.oy,
      stroke: colors.cobalt,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      opacity: 0,
    },
    fxG
  );
  const hAxisRayY = svgEl(
    'line',
    {
      x1: HIDDEN_RECT.ox,
      y1: HIDDEN_RECT.oy,
      x2: HIDDEN_RECT.ox,
      y2: HIDDEN_RECT.oy,
      stroke: VIOLET,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      opacity: 0,
    },
    fxG
  );

  // Subtle coordinate-arrow cues beside h₁ (↔) and h₂ (↕) during Step 3a
  const h1Cue = svgText(
    '↔  horizontal axis',
    {
      x: 1032,
      y: 395,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      opacity: 0,
    },
    fxG
  );
  const h2Cue = svgText(
    '↕  vertical axis',
    {
      x: 1032,
      y: 680,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      opacity: 0,
    },
    fxG
  );

  // Green projection tether from Yield hovering above Hidden Space down onto the single straight cut
  const yieldTether = svgEl(
    'line',
    {
      x1: 1684,
      y1: 158,
      x2: HIDDEN_RECT.cx + 90,
      y2: HIDDEN_RECT.cy - 80,
      stroke: colors.green,
      'stroke-width': 2.2,
      'stroke-dasharray': '5 5',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    fxG
  );

  // ── Step 3a: Highlight h₁ and h₂ as the two new coordinates
  const t3a = tStart;
  tl.call(() => setCaption(CAPTION_BEAT3A['axis-unfold']), undefined, t3a)
    .to(net.multiHeaders, { opacity: 0, duration: 0.35 }, t3a)
    .to([net.edgeH1Y, net.edgeH2Y, net.yieldNode], { opacity: 0.28, duration: 0.45 }, t3a)
    .to([h1Cue, h2Cue], { opacity: 1, duration: 0.4, ease: 'power2.out' }, t3a + 0.45);

  net.schedulePulse(tl, 't1', colors.orange, t3a + 0.3, 0.54);
  net.schedulePulse(tl, 'r2', colors.cobalt, t3a + 0.4, 0.54);

  // ── Step 3b: Kinematic Axis Unfold! h₁ & h₂ physically glide into Hidden Space's axes
  const t3b = t3a + 2.45;
  const rayP = { t: 0 };

  tl.call(() => setCaption(CAPTION_BEAT3B['axis-unfold']), undefined, t3b)
    .to([h1Cue, h2Cue], { opacity: 0, duration: 0.22 }, t3b)
    .to([net.leftHalfGroup, net.rightHalfGroup], { opacity: 0, duration: 0.36, ease: 'power2.out' }, t3b)
    .to(
      [net.h1BiasPill.group, net.h2BiasPill.group, net.yieldBiasPill.group, net.tempLabels, net.rainLabels, net.yieldLabels],
      { opacity: 0, duration: 0.3 },
      t3b
    )
    // Glide h₁ -> bottom of Hidden Space, h₂ -> left of Hidden Space, Yield -> top-right above Hidden Space, T/R -> Input Space margins!
    .to(
      net.state,
      {
        h1x: HIDDEN_RECT.cx,
        h1y: HIDDEN_RECT.oy + 48,
        h1s: 0.42,
        h2x: HIDDEN_RECT.ox - 54,
        h2y: HIDDEN_RECT.cy,
        h2s: 0.42,
        yx: 1684,
        yy: 118,
        ys: 0.62,
        tx: INPUT_RECT.cx,
        ty: INPUT_RECT.oy + 49,
        ts: 0.42,
        rx: INPUT_RECT.ox - 54,
        ry: INPUT_RECT.cy,
        rs: 0.42,
        duration: 1.05,
        ease: 'power3.inOut',
        onUpdate: net.sync,
      },
      t3b + 0.1
    )
    .to(net.yieldNode, { opacity: 1, duration: 0.42 }, t3b + 0.25)
    .to([net.tempNode, net.rainNode], { opacity: 0.26, duration: 0.5 }, t3b + 0.25)
    // Extend cobalt h₁ horizontal axis & violet h₂ vertical axis outward from Hidden Space origin
    .to([hAxisRayX, hAxisRayY], { opacity: 0.9, duration: 0.18 }, t3b + 0.68)
    .to(
      rayP,
      {
        t: 1,
        duration: 0.65,
        ease: 'power3.out',
        onUpdate: () => {
          hAxisRayX.setAttribute('x2', lerp(HIDDEN_RECT.ox, HIDDEN_RECT.xEnd, rayP.t).toFixed(1));
          hAxisRayY.setAttribute('y2', lerp(HIDDEN_RECT.oy, HIDDEN_RECT.yTop, rayP.t).toFixed(1));
        },
      },
      t3b + 0.72
    )
    // Crossfade Hidden Space scaffold cleanly in as h₁ & h₂ nodes land on their exact axis labels
    .to(dual.hiddenPaneG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, t3b + 1.02)
    .to([net.h1Node, net.h2Node], { opacity: 0, duration: 0.36, ease: 'power2.out' }, t3b + 1.15)
    .to([hAxisRayX, hAxisRayY], { opacity: 0, duration: 0.4 }, t3b + 1.25)
    // Yield flashes a clean single straight line across Hidden Space (h₁, h₂)!
    .to([yieldTether, dual.hiddenPreviewG], { opacity: 1, duration: 0.42, ease: 'power2.out' }, t3b + 1.48);

  const angleP = { deg: -44 };
  tl.to(
    angleP,
    {
      deg: -26,
      duration: 1.0,
      ease: 'sine.inOut',
      onUpdate: () => dual.setHiddenPreviewAngle(angleP.deg),
    },
    t3b + 1.95
  );

  // ── Beat 4: Unfurl Input Space on the Left & Clear Yield's Temporary Line for Exact 3.1b Handoff
  const t4 = t3b + 3.45;
  tl.call(() => setCaption(CAPTION_BEAT4), undefined, t4)
    .to([yieldTether, dual.hiddenPreviewG, net.yieldNode], { opacity: 0, duration: 0.48, ease: 'power2.out' }, t4)
    .to(dual.inputPaneG, { opacity: 1, duration: 0.58, ease: 'power2.out' }, t4 + 0.14)
    .to([net.tempNode, net.rainNode], { opacity: 0, duration: 0.38, ease: 'power2.out' }, t4 + 0.32)
    .to(dual.cutKeyG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, t4 + 0.48);

  dual.drawCuts(tl, t4 + 0.52);
}

// ═════════════════════════════════════════════════════════════════════════════
// CHOREOGRAPHY C (`two-stage-projection`): Elevated Top Schematic → Dual Projection
// ═════════════════════════════════════════════════════════════════════════════

function buildVariantCSteps34(
  tl: gsap.core.Timeline,
  tStart: number,
  overlay: SVGGElement,
  net: NetworkStage,
  dual: DualPlanesTarget,
  setCaption: (s: string) => void
): void {
  const fxG = svgEl('g', { class: 's31a-fx-c', 'pointer-events': 'none' }, overlay);

  // Architectural bracket underlines & projection guides beneath the elevated 2 → 2 → 1 schematic
  const leftBracketG = svgEl('g', { opacity: 0 }, fxG);
  svgEl(
    'path',
    {
      d: 'M 250 144 L 250 156 L 916 156 L 916 144',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    leftBracketG
  );
  svgEl(
    'line',
    { x1: 490, y1: 156, x2: 490, y2: 178, stroke: colors.cobalt, 'stroke-width': 1.6, 'stroke-dasharray': '3 4' },
    leftBracketG
  );

  const rightBracketG = svgEl('g', { opacity: 0 }, fxG);
  svgEl(
    'path',
    {
      d: 'M 1004 144 L 1004 156 L 1670 156 L 1670 144',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightBracketG
  );
  const yieldDropRay = svgEl(
    'line',
    { x1: 1430, y1: 156, x2: 1430, y2: 204, stroke: colors.green, 'stroke-width': 2.0, 'stroke-dasharray': '4 4' },
    rightBracketG
  );

  // ── Step 3a: Elevate 2 → 2 → 1 into Sleek Top Schematic & Project Left Half into Input Space
  const t3a = tStart;
  tl.call(() => setCaption(CAPTION_BEAT3A['two-stage-projection']), undefined, t3a)
    .to(net.multiHeaders, { opacity: 0, duration: 0.28 }, t3a)
    .to(
      [net.h1BiasPill.group, net.h2BiasPill.group, net.yieldBiasPill.group, net.tempLabels, net.rainLabels, net.yieldLabels],
      { opacity: 0, duration: 0.26 },
      t3a
    )
    // Glide full network smoothly up into architectural header band (y: 62..120, zero overlap with yTop=204!)
    .to(
      net.state,
      {
        tx: 290,
        ty: 62,
        ts: 0.44,
        rx: 290,
        ry: 120,
        rs: 0.44,
        h1x: 960,
        h1y: 62,
        h1s: 0.48,
        h2x: 960,
        h2y: 120,
        h2s: 0.48,
        yx: 1630,
        yy: 91,
        ys: 0.48,
        duration: 0.92,
        ease: 'power3.inOut',
        onUpdate: net.sync,
      },
      t3a + 0.06
    )
    // Dim right half slightly while projecting left half -> Input Space
    .to([net.rightHalfGroup, net.yieldNode], { opacity: 0.22, duration: 0.42 }, t3a + 0.65)
    .to(leftBracketG, { opacity: 1, duration: 0.36, ease: 'power2.out' }, t3a + 0.88)
    .to(dual.inputPaneG, { opacity: 1, duration: 0.52, ease: 'power2.out' }, t3a + 0.96);

  dual.drawCuts(tl, t3a + 1.24);

  // ── Step 3b: Illuminate Right Half (h₁, h₂) → Yield & Project Hidden Space + Straight Line Underneath
  const t3b = t3a + 3.05;
  tl.call(() => setCaption(CAPTION_BEAT3B['two-stage-projection']), undefined, t3b)
    .to(leftBracketG, { opacity: 0.24, duration: 0.35 }, t3b)
    .to([net.leftHalfGroup, net.tempNode, net.rainNode], { opacity: 0.2, duration: 0.42 }, t3b)
    .to([net.rightHalfGroup, net.yieldNode], { opacity: 1, duration: 0.42 }, t3b)
    .to(rightBracketG, { opacity: 1, duration: 0.38, ease: 'power2.out' }, t3b + 0.25)
    .to(dual.hiddenPaneG, { opacity: 1, duration: 0.54, ease: 'power2.out' }, t3b + 0.36);

  net.schedulePulse(tl, 'h1y', colors.green, t3b + 0.45, 0.48);
  net.schedulePulse(tl, 'h2y', colors.green, t3b + 0.52, 0.48);

  tl.to(dual.hiddenPreviewG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, t3b + 0.86);

  const angleP = { deg: -42 };
  tl.to(
    angleP,
    {
      deg: -28,
      duration: 0.95,
      ease: 'sine.inOut',
      onUpdate: () => dual.setHiddenPreviewAngle(angleP.deg),
    },
    t3b + 1.38
  );

  // ── Beat 4: Lift Architectural Top Curtain & Clear Preview Line -> Exact Bare 3.1b Stage
  const t4 = t3b + 3.0;
  const liftY = { dy: 0 };
  tl.call(() => setCaption(CAPTION_BEAT4), undefined, t4)
    .to([dual.hiddenPreviewG, yieldDropRay], { opacity: 0, duration: 0.45, ease: 'power2.out' }, t4)
    .to([leftBracketG, rightBracketG], { opacity: 0, duration: 0.38, ease: 'power2.out' }, t4)
    .to(
      liftY,
      {
        dy: -34,
        duration: 0.56,
        ease: 'power2.in',
        onUpdate: () => setTransform(net.group, 0, liftY.dy, 1),
      },
      t4 + 0.08
    )
    .to(net.group, { opacity: 0, duration: 0.48, ease: 'power2.out' }, t4 + 0.1)
    .to(dual.cutKeyG, { opacity: 1, duration: 0.44, ease: 'power2.out' }, t4 + 0.48);
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE 3.1a DEFINITION & ORCHESTRATOR
// ═════════════════════════════════════════════════════════════════════════════

export const s3_1a_hidden_intro: SliceDefinition = {
  id: '3.1a',
  code: '3.1a',
  title: 'Slice 3.1a — Balance Band & Hidden Space',
  narration: CAPTION_BEAT1,
  variants: [
    { id: 'split-lens', label: 'A: Split-Lens Reveal' },
    { id: 'axis-unfold', label: 'B: Axis Unfold' },
    { id: 'two-stage-projection', label: 'C: Two-Stage Projection' },
  ],
  defaultVariant: 'split-lens',

  mount(container, options): SliceInstance {
    let activeVariant: VariantId =
      options.variantId === 'axis-unfold' || options.variantId === 'two-stage-projection'
        ? options.variantId
        : 'split-lens';

    let masterTl: gsap.core.Timeline | null = null;
    let ambientAnims: gsap.core.Animation[] = [];

    const teardown = () => {
      if (masterTl) {
        masterTl.kill();
        masterTl = null;
      }
      for (const a of ambientAnims) a.kill();
      ambientAnims = [];
    };

    const renderAndPlay = () => {
      teardown();
      container.replaceChildren();

      const svg = svgEl(
        'svg',
        {
          viewBox: `0 0 ${stage.width} ${stage.height}`,
          width: '100%',
          height: '100%',
          preserveAspectRatio: 'xMidYMid meet',
          style: 'display:block; background:#FFFFFF; user-select:none; -webkit-user-select:none;',
        },
        container
      );

      const defs = svgEl('defs', {}, svg);
      const uid = Math.random().toString(36).slice(2, 7);
      const shadowId = `s31a-shadow-${uid}`;
      createSoftShadowDef(defs, shadowId);

      // Clean layering: Dual Planes backdrop -> Balance Band -> Network -> Choreography FX
      const dualLayer = svgEl('g', { class: 's31a-layer-dual' }, svg);
      const bandLayer = svgEl('g', { class: 's31a-layer-band' }, svg);
      const netLayer = svgEl('g', { class: 's31a-layer-net' }, svg);
      const fxLayer = svgEl('g', { class: 's31a-layer-fx' }, svg);

      const dual = buildDualPlanesTarget(dualLayer, uid);
      const band = buildBalanceBandStage(bandLayer);
      const net = buildNetworkStage(netLayer, shadowId);

      // Gentle ambient rotation on sun rays (strictly local 0,0)
      const bandSunSpin = { deg: 0 };
      ambientAnims.push(
        gsap.to(bandSunSpin, {
          deg: 360,
          duration: 36,
          repeat: -1,
          ease: 'none',
          onUpdate: () => band.sunRays.setAttribute('transform', `rotate(${bandSunSpin.deg.toFixed(1)})`),
        })
      );
      const netSunSpin = { deg: 0 };
      ambientAnims.push(
        gsap.to(netSunSpin, {
          deg: 360,
          duration: 32,
          repeat: -1,
          ease: 'none',
          onUpdate: () => net.tempRays.setAttribute('transform', `rotate(${netSunSpin.deg.toFixed(1)})`),
        })
      );

      const tl = gsap.timeline();
      masterTl = tl;

      // Beat 1: Balance Band Reveal on D: Rulers + Key -> Clear
      options.setCaption(CAPTION_BEAT1);
      const tBandEnd = band.buildReveal(tl, 0.08);
      const tAfterClear = band.buildClear(tl, tBandEnd);

      // Beat 2: 1-Neuron Sculpted Flow -> Expand to 2 → 2 → 1 (h₁ cobalt, h₂ violet, green output weights)
      const tAfterExpand = net.buildBeat2(tl, tAfterClear + 0.06, options.setCaption);

      // Beats 3 → 4: Distinct visual metaphor per variant -> Exact bare 3.1b Dual Planes handoff
      if (activeVariant === 'split-lens') {
        buildVariantASteps34(tl, tAfterExpand, fxLayer, net, dual, options.setCaption);
      } else if (activeVariant === 'axis-unfold') {
        buildVariantBSteps34(tl, tAfterExpand, fxLayer, net, dual, options.setCaption);
      } else {
        buildVariantCSteps34(tl, tAfterExpand, fxLayer, net, dual, options.setCaption);
      }
    };

    renderAndPlay();

    return {
      replay() {
        renderAndPlay();
      },
      setVariant(variantId: string) {
        const next: VariantId =
          variantId === 'axis-unfold' || variantId === 'two-stage-projection'
            ? variantId
            : 'split-lens';
        if (next === activeVariant) {
          renderAndPlay();
          return;
        }
        activeVariant = next;
        renderAndPlay();
      },
      destroy() {
        teardown();
        container.replaceChildren();
      },
    };
  },
};
