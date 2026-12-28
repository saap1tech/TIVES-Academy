import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

// ── Visual Tokens (Exact Continuity with Locked Beat 2.1 Sculpted Flow) ──────

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const SLATE_EDGE = '#64748B';
const SLATE_NODE_STROKE = '#3F3F46';
const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';

type VariantId = 'left-pivot-rail' | 'right-column-card' | 'left-term-extract';

interface VariantHandle {
  replay(): void;
  destroy(): void;
}

// ── Calm, First-Person Narrator Captions ─────────────────────────────────────

const CAPTION_STRIP =
  'Let me strip the network back down to one neuron for a moment.';
const CAPTION_FORMULA =
  'Everything that neuron does boils down to one clean formula.';
const CAPTION_DOCK =
  'I’ll tuck it vertically on the side so we can watch what it actually draws.';

// ── Settled 2 → 3 → 2 → 1 Network Spec (Exact Match with 2.1b / 2.1c) ────────

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  biasLabel: string;
  outputLabel: string;
}

interface EdgeSpec {
  fromLayer: 'in' | 'h1' | 'h2';
  fromIdx: number;
  toIdx: number;
  weight: number;
  color: string;
}

const NET = {
  temp: { x: 360, y: 390, s: 0.94 },
  rain: { x: 360, y: 690, s: 0.94 },
  h1X: 780,
  h2X: 1170,
  outX: 1560,
  outY: 540,
  nodeR: 44,
  outR: 48,
  heroH1Idx: 1,
} as const;

const H1_SPECS: NodeSpec[] = [
  { id: 'h1-0', x: NET.h1X, y: 290, biasLabel: 'b −12', outputLabel: '+8' },
  { id: 'h1-1', x: NET.h1X, y: 540, biasLabel: 'b −15', outputLabel: '+4' },
  { id: 'h1-2', x: NET.h1X, y: 790, biasLabel: 'b −7', outputLabel: '+6' },
];

const H2_SPECS: NodeSpec[] = [
  { id: 'h2-0', x: NET.h2X, y: 415, biasLabel: 'b −2', outputLabel: '+6' },
  { id: 'h2-1', x: NET.h2X, y: 665, biasLabel: 'b −3', outputLabel: '+4' },
];

const OUT_SPEC: NodeSpec = {
  id: 'out',
  x: NET.outX,
  y: NET.outY,
  biasLabel: 'b −2',
  outputLabel: '+4',
};

const IN_H1_EDGES: EdgeSpec[] = [
  { fromLayer: 'in', fromIdx: 0, toIdx: 0, weight: 0.25, color: colors.orange },
  { fromLayer: 'in', fromIdx: 0, toIdx: 1, weight: 0.5, color: colors.orange },
  { fromLayer: 'in', fromIdx: 0, toIdx: 2, weight: 0.25, color: colors.orange },
  { fromLayer: 'in', fromIdx: 1, toIdx: 0, weight: 0.2, color: colors.cobalt },
  { fromLayer: 'in', fromIdx: 1, toIdx: 1, weight: 0.1, color: colors.cobalt },
  { fromLayer: 'in', fromIdx: 1, toIdx: 2, weight: 0.1, color: colors.cobalt },
];

const H1_H2_EDGES: EdgeSpec[] = [
  { fromLayer: 'h1', fromIdx: 0, toIdx: 0, weight: 0.5, color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 0, weight: 0.25, color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 0, weight: 0.5, color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 0, toIdx: 1, weight: 0.25, color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 1, weight: 0.5, color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 1, weight: 0.5, color: SLATE_EDGE },
];

const H2_OUT_EDGES: EdgeSpec[] = [
  { fromLayer: 'h2', fromIdx: 0, toIdx: 0, weight: 0.5, color: colors.green },
  { fromLayer: 'h2', fromIdx: 1, toIdx: 0, weight: 0.75, color: colors.green },
];

// ── Zero-Drift SVG Geometry Helpers ──────────────────────────────────────────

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

function cubicHorizPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.44
): string {
  const dx = (x2 - x1) * tension;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function cubicVertPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.46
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

function weightToStrokeWidth(w: number): number {
  const mag = Math.abs(w);
  if (mag >= 0.7) return 6.4;
  if (mag >= 0.45) return 5.2;
  if (mag >= 0.24) return 3.6;
  if (mag >= 0.18) return 3.0;
  return 2.3;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ── Shared Sculpted Flow Vector Marks (Local 0,0) ────────────────────────────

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
      stdDeviation: 10,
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

// ── Shared Intrinsic Rim-Docked Violet Bias Pill ─────────────────────────────

interface BiasPillEl {
  group: SVGGElement;
  rect: SVGRectElement;
  label: SVGTextElement;
  pulseRing: SVGRectElement;
}

function createBiasPill(parent: Element, text: string): BiasPillEl {
  const group = svgEl('g', { class: 'intrinsic-bias-pill' }, parent);
  const w = 66;
  const h = 24;
  const pulseRing = svgEl(
    'rect',
    {
      x: -w / 2 - 4,
      y: -h / 2 - 4,
      width: w + 8,
      height: h + 8,
      rx: (h + 8) / 2,
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 2.2,
      opacity: 0,
    },
    group
  );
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
      'stroke-width': 1.9,
    },
    group
  );
  const label = svgText(
    text,
    {
      x: 0,
      y: 4.5,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
    },
    group
  );
  return { group, rect, label, pulseRing };
}

function setBiasPillWidth(pill: BiasPillEl, w: number, h: number): void {
  pill.rect.setAttribute('x', (-w / 2).toFixed(1));
  pill.rect.setAttribute('y', (-h / 2).toFixed(1));
  pill.rect.setAttribute('width', w.toFixed(1));
  pill.rect.setAttribute('height', h.toFixed(1));
  pill.rect.setAttribute('rx', (h / 2).toFixed(1));
  pill.pulseRing.setAttribute('x', (-w / 2 - 4).toFixed(1));
  pill.pulseRing.setAttribute('y', (-h / 2 - 4).toFixed(1));
  pill.pulseRing.setAttribute('width', (w + 8).toFixed(1));
  pill.pulseRing.setAttribute('height', (h + 8).toFixed(1));
  pill.pulseRing.setAttribute('rx', ((h + 8) / 2).toFixed(1));
}

// ── Shared Weight / Threshold Pill Badge ─────────────────────────────────────

interface PillBadge {
  group: SVGGElement;
  rect: SVGRectElement;
  label: SVGTextElement;
}

function createPillBadge(
  parent: Element,
  text: string,
  accent: string,
  w: number,
  h: number,
  fontSize: number,
  shadowId: string,
  bg = '#FFFFFF'
): PillBadge {
  const group = svgEl('g', {}, parent);
  const rect = svgEl(
    'rect',
    {
      x: -w / 2,
      y: -h / 2,
      width: w,
      height: h,
      rx: h / 2,
      fill: bg,
      stroke: accent,
      'stroke-width': 2.2,
      filter: `url(#${shadowId})`,
    },
    group
  );
  const label = svgText(
    text,
    {
      x: 0,
      y: fontSize * 0.34,
      'text-anchor': 'middle',
      fill: accent,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    group
  );
  return { group, rect, label };
}

// ── Shared Color-Coded Formula Builder (Local 0,0) ───────────────────────────

interface FormulaBar {
  group: SVGGElement;
  bgRect?: SVGRectElement;
  termT: SVGGElement;
  plus1: SVGTextElement;
  termR: SVGGElement;
  plus2: SVGTextElement;
  termB: SVGGElement;
  termOut: SVGGElement;
  subLabels?: SVGGElement;
  slotUnderlines?: SVGGElement;
}

interface FormulaBarOpts {
  withCard?: boolean;
  cardFill?: string;
  withSubLabels?: boolean;
  withSlotUnderlines?: boolean;
  shadowId?: string;
}

function createFormulaBar(parent: Element, opts: FormulaBarOpts = {}): FormulaBar {
  const group = svgEl('g', { class: 'formula-bar' }, parent);

  let bgRect: SVGRectElement | undefined;
  if (opts.withCard) {
    bgRect = svgEl(
      'rect',
      {
        x: -286,
        y: -40,
        width: 572,
        height: 80,
        rx: 20,
        fill: opts.cardFill ?? '#FFFFFF',
        stroke: colors.border,
        'stroke-width': 1.5,
        filter: opts.shadowId ? `url(#${opts.shadowId})` : undefined,
      },
      group
    );
  }

  // Exact horizontal slots centered around x = 0 (total span ~490px at scale 1):
  //   w₁ · T   +   w₂ · R   +   b   > 0
  //    -178   -102  -26    +50  +92  +182
  const fontSize = 31;

  const termT = svgEl('g', {}, group);
  svgText(
    'w₁ · T',
    {
      x: -178,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    termT
  );

  const plus1 = svgText(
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
    group
  );

  const termR = svgEl('g', {}, group);
  svgText(
    'w₂ · R',
    {
      x: -24,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    termR
  );

  const plus2 = svgText(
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
    group
  );

  const termB = svgEl('g', {}, group);
  svgText(
    'b',
    {
      x: 96,
      y: 11,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    termB
  );

  const termOut = svgEl('g', {}, group);
  svgText(
    '> 0',
    {
      x: 184,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': fontSize,
      'font-weight': 700,
    },
    termOut
  );

  let subLabels: SVGGElement | undefined;
  if (opts.withSubLabels) {
    subLabels = svgEl('g', { class: 'formula-sublabels' }, group);
    const items: Array<{ x: number; text: string; color: string }> = [
      { x: -178, text: 'TEMP WEIGHT', color: colors.orange },
      { x: -24, text: 'RAIN WEIGHT', color: colors.cobalt },
      { x: 96, text: 'BIAS', color: VIOLET },
      { x: 184, text: 'GOOD YIELD', color: colors.green },
    ];
    items.forEach((it) => {
      svgText(
        it.text,
        {
          x: it.x,
          y: 62,
          'text-anchor': 'middle',
          fill: it.color,
          'font-family': fonts.mono,
          'font-size': 12.5,
          'font-weight': 600,
          'letter-spacing': '0.09em',
          opacity: 0.85,
        },
        subLabels
      );
    });
  }

  let slotUnderlines: SVGGElement | undefined;
  if (opts.withSlotUnderlines) {
    slotUnderlines = svgEl('g', { class: 'formula-underlines' }, group);
    // Crisp parameter underlines beneath w₁, w₂, b (ready for live values / sliders in 2.2b)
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
          opacity: 0.55,
        },
        slotUnderlines
      );
    });
  }

  return {
    group,
    bgRect,
    termT,
    plus1,
    termR,
    plus2,
    termB,
    termOut,
    subLabels,
    slotUnderlines,
  };
}

// ── Shared Settled 2 → 3 → 2 → 1 Network + Strip-Down Foundation ─────────────

interface ExtraNeuronEl {
  spec: NodeSpec;
  group: SVGGElement;
}

interface NetworkEdgeEl {
  spec: EdgeSpec;
  path: SVGPathElement;
  ambientDot: SVGPathElement;
  baseWidth: number;
}

interface SharedStage {
  root: SVGGElement;
  defs: SVGDefsElement;
  shadowId: string;
  bgLayer: SVGGElement;
  headersLayer: SVGGElement;
  edgesLayer: SVGGElement;
  nodesLayer: SVGGElement;
  overlayLayer: SVGGElement;

  multiHeaders: SVGGElement;
  singleHeader: SVGGElement;
  singleHeaderText: SVGTextElement;

  extraNeurons: ExtraNeuronEl[];
  retiringEdges: NetworkEdgeEl[];
  allAmbientDots: SVGPathElement[];

  // Surviving 4 core actors
  tempNode: SVGGElement;
  tempRing: SVGCircleElement;
  tempPulse: SVGCircleElement;
  tempRays: SVGGElement;
  tempHorizLabel: SVGGElement;
  tempValText: SVGTextElement;
  tempSymText: SVGTextElement;
  tempVertLabel: SVGGElement;

  rainNode: SVGGElement;
  rainRing: SVGCircleElement;
  rainPulse: SVGCircleElement;
  rainHorizLabel: SVGGElement;
  rainValText: SVGTextElement;
  rainSymText: SVGTextElement;
  rainVertLabel: SVGGElement;

  heroGroup: SVGGElement;
  heroHalo: SVGCircleElement;
  heroRing: SVGCircleElement;
  heroPulse: SVGCircleElement;
  heroMultiVal: SVGTextElement;
  heroInnerRing: SVGCircleElement;
  heroSigma: SVGTextElement;
  heroBiasPill: BiasPillEl;

  yieldNode: SVGGElement;
  yieldHalo: SVGCircleElement;
  yieldRing: SVGCircleElement;
  yieldPulse: SVGCircleElement;
  yieldBiasPill: BiasPillEl;
  yieldGoodBadge: SVGGElement;
  yieldHorizLabel: SVGGElement;
  yieldHorizSub: SVGTextElement;
  yieldVertLabel: SVGGElement;

  // Surviving ribbons (Temp -> Hero, Rain -> Hero) & Single-Neuron Output Arrow
  survEdgeTemp: NetworkEdgeEl;
  survEdgeRain: NetworkEdgeEl;
  w1Badge: PillBadge;
  w2Badge: PillBadge;

  outArrowGroup: SVGGElement;
  outArrowPath: SVGPathElement;
  outArrowAmbient: SVGPathElement;
  outArrowHead: SVGPathElement;
  outThreshBadge: PillBadge;

  startAmbient(ambientAnims: gsap.core.Animation[]): void;
  resetToSettledMulti(): void;
  scheduleStripToHorizontal(
    tl: gsap.core.Timeline,
    startT: number,
    target: {
      tempX: number;
      tempY: number;
      rainX: number;
      rainY: number;
      heroX: number;
      heroY: number;
      heroR: number;
      yieldX: number;
      yieldY: number;
      headerX: number;
      headerY: number;
      showHeader?: boolean;
    },
    proxy: MorphProxy,
    syncHoriz: () => void
  ): void;
}

interface MorphProxy {
  tx: number;
  ty: number;
  ts: number;
  rx: number;
  ry: number;
  rs: number;
  nx: number;
  ny: number;
  nr: number;
  yx: number;
  yy: number;
  ys: number;
  biasAngleDeg: number; // -90 = top rim, 0 = right rim, -180 = left rim
  biasScale: number;
  biasW: number;
  biasH: number;
}

interface VerticalLabelPositions {
  tempLabelY: number; // e.g., +66 (below) or -74 (above)
  tempSymY: number;
  rainLabelY: number;
  rainSymY: number;
  yieldLabelY: number; // e.g., -66 (above) or +68 (below)
}

function buildSharedStage(
  svg: SVGSVGElement,
  prefix: string,
  vertLabels: VerticalLabelPositions
): SharedStage {
  const root = svgEl('g', { class: `s22a-${prefix}` }, svg);
  const defs = svgEl('defs', {}, root);
  const shadowId = `s22a-${prefix}-shadow`;
  createSoftShadowDef(defs, shadowId);

  const bgLayer = svgEl('g', { class: 'bg-layer' }, root);
  const headersLayer = svgEl('g', { class: 'headers-layer' }, root);
  const edgesLayer = svgEl('g', { class: 'edges-layer' }, root);
  const nodesLayer = svgEl('g', { class: 'nodes-layer' }, root);
  const overlayLayer = svgEl('g', { class: 'overlay-layer' }, root);

  // ── Column Headers (Settled 2 → 3 → 2 → 1)
  const multiHeaders = svgEl('g', { class: 'multi-headers' }, headersLayer);
  const colDefs = [
    { x: NET.temp.x, text: 'INPUTS' },
    { x: NET.h1X, text: 'LAYER 1' },
    { x: NET.h2X, text: 'LAYER 2' },
    { x: NET.outX, text: 'OUTPUT' },
  ];
  colDefs.forEach((c) => {
    svgText(
      c.text,
      {
        x: c.x,
        y: 148,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 600,
        'letter-spacing': '0.14em',
      },
      multiHeaders
    );
  });

  const singleHeader = svgEl('g', { class: 'single-header', opacity: 0 }, headersLayer);
  const singleHeaderText = svgText(
    'SINGLE NEURON',
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    singleHeader
  );

  // ── Build Network Edges (Exact Color-Corrected Style from Beat 2.1)
  const makeNetEdge = (
    spec: EdgeSpec,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): NetworkEdgeEl => {
    const baseWidth = weightToStrokeWidth(spec.weight);
    const d = cubicHorizPath(x1, y1, x2, y2, 0.44);
    const restOpacity = spec.fromLayer === 'h1' ? 0.42 : 0.5;
    const path = svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: spec.color,
        'stroke-width': baseWidth.toFixed(2),
        'stroke-opacity': restOpacity,
        'stroke-linecap': 'round',
      },
      edgesLayer
    );
    const ambientDot = svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': Math.max(1.8, baseWidth * 0.44).toFixed(2),
        'stroke-dasharray': '1 26',
        'stroke-linecap': 'round',
        opacity: 0.5,
      },
      edgesLayer
    );
    return { spec, path, ambientDot, baseWidth };
  };

  const inH1Edges = IN_H1_EDGES.map((spec) => {
    const src = spec.fromIdx === 0 ? NET.temp : NET.rain;
    const dst = H1_SPECS[spec.toIdx];
    return makeNetEdge(spec, src.x + 39 * src.s, src.y, dst.x - NET.nodeR - 2, dst.y);
  });
  const h1H2Edges = H1_H2_EDGES.map((spec) => {
    const src = H1_SPECS[spec.fromIdx];
    const dst = H2_SPECS[spec.toIdx];
    return makeNetEdge(spec, src.x + NET.nodeR + 2, src.y, dst.x - NET.nodeR - 2, dst.y);
  });
  const h2OutEdges = H2_OUT_EDGES.map((spec) => {
    const src = H2_SPECS[spec.fromIdx];
    return makeNetEdge(
      spec,
      src.x + NET.nodeR + 2,
      src.y,
      NET.outX - NET.outR - 2,
      NET.outY
    );
  });

  const survEdgeTemp = inH1Edges[1]; // Temp -> H1-1
  const survEdgeRain = inH1Edges[4]; // Rain -> H1-1
  const retiringEdges: NetworkEdgeEl[] = [
    inH1Edges[0],
    inH1Edges[2],
    inH1Edges[3],
    inH1Edges[5],
    ...h1H2Edges,
    ...h2OutEdges,
  ];
  const allAmbientDots = [
    ...inH1Edges.map((e) => e.ambientDot),
    ...h1H2Edges.map((e) => e.ambientDot),
    ...h2OutEdges.map((e) => e.ambientDot),
  ];

  // ── Single-Neuron Output Arrow (Hero -> Yield)
  const outArrowGroup = svgEl('g', { class: 'single-out-arrow', opacity: 0 }, edgesLayer);
  const outArrowPath = svgEl(
    'path',
    {
      d: 'M 0 0 L 100 0',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.8,
      'stroke-linecap': 'round',
    },
    outArrowGroup
  );
  const outArrowAmbient = svgEl(
    'path',
    {
      d: 'M 0 0 L 100 0',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.9,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0.55,
    },
    outArrowGroup
  );
  const outArrowHead = svgEl(
    'path',
    {
      d: 'M -13 -9 L 2 0 L -13 9',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    outArrowGroup
  );
  allAmbientDots.push(outArrowAmbient);

  // ── Input Nodes (Temperature & Rainfall)
  const tempNode = svgEl('g', { class: 'node-temp' }, nodesLayer);
  const tempPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 44,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      opacity: 0,
    },
    tempNode
  );
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.orangeSoft }, tempNode);
  const tempRing = svgEl(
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

  const tempHorizLabel = svgEl('g', { class: 'temp-horiz-label' }, tempNode);
  svgText(
    'Temperature',
    {
      x: -64,
      y: -5,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempHorizLabel
  );
  const tempValText = svgText(
    '24 °C',
    {
      x: -64,
      y: 25,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    tempHorizLabel
  );
  const tempSymText = svgText(
    'T',
    {
      x: -64,
      y: 25,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
      opacity: 0,
    },
    tempHorizLabel
  );

  const tempVertLabel = svgEl(
    'g',
    { class: 'temp-vert-label', opacity: 0 },
    tempNode
  );
  svgText(
    'Temperature',
    {
      x: 0,
      y: vertLabels.tempLabelY,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempVertLabel
  );
  svgText(
    'T',
    {
      x: 0,
      y: vertLabels.tempSymY,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 700,
    },
    tempVertLabel
  );

  const rainNode = svgEl('g', { class: 'node-rain' }, nodesLayer);
  const rainPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 44,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      opacity: 0,
    },
    rainNode
  );
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.cobaltSoft }, rainNode);
  const rainRing = svgEl(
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

  const rainHorizLabel = svgEl('g', { class: 'rain-horiz-label' }, rainNode);
  svgText(
    'Rainfall',
    {
      x: -64,
      y: -5,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainHorizLabel
  );
  const rainValText = svgText(
    '70 mm',
    {
      x: -64,
      y: 25,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    rainHorizLabel
  );
  const rainSymText = svgText(
    'R',
    {
      x: -64,
      y: 25,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
      opacity: 0,
    },
    rainHorizLabel
  );

  const rainVertLabel = svgEl(
    'g',
    { class: 'rain-vert-label', opacity: 0 },
    rainNode
  );
  svgText(
    'Rainfall',
    {
      x: 0,
      y: vertLabels.rainLabelY,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainVertLabel
  );
  svgText(
    'R',
    {
      x: 0,
      y: vertLabels.rainSymY,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 700,
    },
    rainVertLabel
  );

  // ── Non-Surviving Hidden Neurons (h1-0, h1-2, h2-0, h2-1)
  const buildExtraNeuron = (spec: NodeSpec): ExtraNeuronEl => {
    const group = svgEl('g', { class: `extra-neuron-${spec.id}` }, nodesLayer);
    svgEl('circle', { cx: 0, cy: 0, r: NET.nodeR + 11, fill: SLATE_HALO }, group);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: NET.nodeR,
        fill: '#FFFFFF',
        stroke: SLATE_NODE_STROKE,
        'stroke-width': 2.5,
        filter: `url(#${shadowId})`,
      },
      group
    );
    svgText(
      spec.outputLabel,
      {
        x: 0,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 700,
      },
      group
    );
    const pill = createBiasPill(group, spec.biasLabel);
    setTransform(pill.group, 0, -NET.nodeR, 1);
    setTransform(group, spec.x, spec.y, 1);
    return { spec, group };
  };

  const extraNeurons: ExtraNeuronEl[] = [
    buildExtraNeuron(H1_SPECS[0]),
    buildExtraNeuron(H1_SPECS[2]),
    buildExtraNeuron(H2_SPECS[0]),
    buildExtraNeuron(H2_SPECS[1]),
  ];

  // ── Surviving Hero Neuron (h1-1 → Single Neuron Σ)
  const heroGroup = svgEl('g', { class: 'hero-neuron' }, nodesLayer);
  const heroPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.nodeR + 6,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      opacity: 0,
    },
    heroGroup
  );
  const heroHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: NET.nodeR + 11, fill: SLATE_HALO },
    heroGroup
  );
  const heroRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.nodeR,
      fill: '#FFFFFF',
      stroke: SLATE_NODE_STROKE,
      'stroke-width': 2.5,
      filter: `url(#${shadowId})`,
    },
    heroGroup
  );
  const heroInnerRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 68,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 6',
      opacity: 0,
    },
    heroGroup
  );
  const heroMultiVal = svgText(
    '+4',
    {
      x: 0,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    heroGroup
  );
  const heroSigma = svgText(
    'Σ',
    {
      x: 0,
      y: 16,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 46,
      'font-weight': 600,
      opacity: 0,
    },
    heroGroup
  );
  const heroBiasPill = createBiasPill(heroGroup, H1_SPECS[1].biasLabel);

  // ── Yield Output Neuron
  const yieldNode = svgEl('g', { class: 'node-yield' }, nodesLayer);
  const yieldPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.outR + 5,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3,
      opacity: 0,
    },
    yieldNode
  );
  const yieldHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 68, fill: colors.greenSoft },
    yieldNode
  );
  const yieldRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.outR,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 3.0,
      filter: `url(#${shadowId})`,
    },
    yieldNode
  );
  drawSproutMark(yieldNode, 1.12);

  const yieldBiasPill = createBiasPill(yieldNode, OUT_SPEC.biasLabel);
  setTransform(yieldBiasPill.group, 0, -NET.outR, 1);

  const yieldHorizLabel = svgEl('g', { class: 'yield-horiz-label' }, yieldNode);
  svgText(
    'Yield',
    {
      x: 68,
      y: -4,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldHorizLabel
  );
  const yieldHorizSub = svgText(
    'Good / Poor',
    {
      x: 68,
      y: 24,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 500,
    },
    yieldHorizLabel
  );

  const yieldVertLabel = svgEl(
    'g',
    { class: 'yield-vert-label', opacity: 0 },
    yieldNode
  );
  svgText(
    'Yield',
    {
      x: 0,
      y: vertLabels.yieldLabelY,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 25,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldVertLabel
  );

  const yieldGoodBadge = svgEl('g', {}, yieldNode);
  svgEl(
    'rect',
    { x: -70, y: 66, width: 140, height: 36, rx: 18, fill: colors.green },
    yieldGoodBadge
  );
  svgText(
    'GOOD · +4',
    {
      x: 0,
      y: 89,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.05em',
    },
    yieldGoodBadge
  );

  // ── Single-Neuron Weight & Output Threshold Badges
  const w1Badge = createPillBadge(
    overlayLayer,
    'w₁',
    colors.orange,
    56,
    34,
    18,
    shadowId
  );
  const w2Badge = createPillBadge(
    overlayLayer,
    'w₂',
    colors.cobalt,
    56,
    34,
    18,
    shadowId
  );
  const outThreshBadge = createPillBadge(
    overlayLayer,
    '> 0',
    colors.green,
    62,
    32,
    16.5,
    shadowId
  );

  // ── Ambient Animations
  const startAmbient = (ambientAnims: gsap.core.Animation[]) => {
    const sunRot = { deg: 0 };
    ambientAnims.push(
      gsap.to(sunRot, {
        deg: 360,
        duration: 44,
        repeat: -1,
        ease: 'none',
        onUpdate: () =>
          tempRays.setAttribute('transform', `rotate(${sunRot.deg.toFixed(2)})`),
      })
    );
    ambientAnims.push(
      gsap.to(allAmbientDots, {
        strokeDashoffset: -27,
        duration: 1.75,
        repeat: -1,
        ease: 'none',
      })
    );
  };

  // ── Reset to Exact Settled 2 → 3 → 2 → 1 Network
  const resetToSettledMulti = () => {
    gsap.set(multiHeaders, { opacity: 1 });
    gsap.set(singleHeader, { opacity: 0 });

    setTransform(tempNode, NET.temp.x, NET.temp.y, NET.temp.s);
    setTransform(rainNode, NET.rain.x, NET.rain.y, NET.rain.s);
    setTransform(heroGroup, H1_SPECS[1].x, H1_SPECS[1].y, 1);
    setTransform(yieldNode, NET.outX, NET.outY, 1);

    gsap.set([tempHorizLabel, rainHorizLabel, yieldHorizLabel], { opacity: 1 });
    gsap.set([tempVertLabel, rainVertLabel, yieldVertLabel], { opacity: 0 });
    gsap.set([tempValText, rainValText], { opacity: 1 });
    gsap.set([tempSymText, rainSymText], { opacity: 0 });
    gsap.set([tempPulse, rainPulse, heroPulse, yieldPulse], { opacity: 0 });

    gsap.set(heroRing, {
      attr: { r: NET.nodeR, stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 },
    });
    gsap.set(heroHalo, { attr: { r: NET.nodeR + 11, fill: SLATE_HALO } });
    gsap.set(heroInnerRing, { opacity: 0, attr: { r: 68 } });
    gsap.set(heroMultiVal, { opacity: 1 });
    gsap.set(heroSigma, { opacity: 0, attr: { 'font-size': 46, y: 16 } });

    heroBiasPill.label.textContent = H1_SPECS[1].biasLabel;
    setBiasPillWidth(heroBiasPill, 66, 24);
    gsap.set(heroBiasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 } });
    gsap.set(heroBiasPill.label, { attr: { fill: VIOLET, 'font-size': 13, y: 4.5 } });
    gsap.set(heroBiasPill.pulseRing, { opacity: 0 });
    setTransform(heroBiasPill.group, 0, -NET.nodeR, 1);

    gsap.set(yieldBiasPill.group, { opacity: 1 });
    gsap.set(yieldGoodBadge, { opacity: 1 });
    gsap.set(yieldHorizSub, { opacity: 1 });
    gsap.set(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.0 } });

    extraNeurons.forEach((n) => {
      setTransform(n.group, n.spec.x, n.spec.y, 1);
      gsap.set(n.group, { opacity: 1 });
    });

    // Restore all edges to settled 2.1 state
    [...retiringEdges, survEdgeTemp, survEdgeRain].forEach((e) => {
      e.path.style.strokeDasharray = 'none';
      e.path.style.strokeDashoffset = '0';
      const restOpacity = e.spec.fromLayer === 'h1' ? 0.42 : 0.5;
      gsap.set(e.path, {
        opacity: 1,
        attr: {
          'stroke-width': e.baseWidth.toFixed(2),
          'stroke-opacity': restOpacity,
        },
      });
      gsap.set(e.ambientDot, { opacity: 0.5 });
    });

    // Reset surviving edges geometry to exact 2.1 settled endpoints
    const dT0 = cubicHorizPath(
      NET.temp.x + 39 * NET.temp.s,
      NET.temp.y,
      H1_SPECS[1].x - NET.nodeR - 2,
      H1_SPECS[1].y,
      0.44
    );
    const dR0 = cubicHorizPath(
      NET.rain.x + 39 * NET.rain.s,
      NET.rain.y,
      H1_SPECS[1].x - NET.nodeR - 2,
      H1_SPECS[1].y,
      0.44
    );
    survEdgeTemp.path.setAttribute('d', dT0);
    survEdgeTemp.ambientDot.setAttribute('d', dT0);
    survEdgeRain.path.setAttribute('d', dR0);
    survEdgeRain.ambientDot.setAttribute('d', dR0);

    gsap.set([outArrowGroup, w1Badge.group, w2Badge.group, outThreshBadge.group], {
      opacity: 0,
    });
    gsap.set([w1Badge.rect, w2Badge.rect, outThreshBadge.rect], {
      attr: { fill: '#FFFFFF' },
    });
    gsap.set(w1Badge.label, { attr: { fill: colors.orange } });
    gsap.set(w2Badge.label, { attr: { fill: colors.cobalt } });
    gsap.set(outThreshBadge.label, { attr: { fill: colors.green } });
  };

  // ── Shared Phase 1 Choreography: Strip 2→3→2→1 Back to 1 Horizontal Neuron
  const scheduleStripToHorizontal = (
    tl: gsap.core.Timeline,
    startT: number,
    target: {
      tempX: number;
      tempY: number;
      rainX: number;
      rainY: number;
      heroX: number;
      heroY: number;
      heroR: number;
      yieldX: number;
      yieldY: number;
      headerX: number;
      headerY: number;
      showHeader?: boolean;
    },
    proxy: MorphProxy,
    syncHoriz: () => void
  ) => {
    // 1. Fade out multi-layer headers, Yield bias pill, GOOD badge, and extra edges
    tl.to(
      [multiHeaders, yieldBiasPill.group, yieldGoodBadge],
      { opacity: 0, duration: 0.42, ease: 'power2.out' },
      startT
    );

    tl.to(
      retiringEdges.map((e) => e.ambientDot),
      { opacity: 0, duration: 0.25, ease: 'power2.out' },
      startT
    );
    tl.to(
      retiringEdges.map((e) => e.path),
      { opacity: 0, duration: 0.48, stagger: 0.018, ease: 'power2.inOut' },
      startT + 0.04
    );

    // 2. Contract & fade out sibling H1 and H2 neurons
    extraNeurons.forEach((n, idx) => {
      const sp = { s: 1 };
      const t = startT + 0.12 + idx * 0.055;
      tl.to(n.group, { opacity: 0, duration: 0.42, ease: 'power2.in' }, t);
      tl.to(
        sp,
        {
          s: 0.62,
          duration: 0.42,
          ease: 'power2.in',
          onUpdate: () => setTransform(n.group, n.spec.x, n.spec.y, sp.s),
        },
        t
      );
    });

    // 3. Glide surviving 4 nodes cleanly into centered horizontal single neuron
    tl.to(
      proxy,
      {
        tx: target.tempX,
        ty: target.tempY,
        ts: 1.0,
        rx: target.rainX,
        ry: target.rainY,
        rs: 1.0,
        nx: target.heroX,
        ny: target.heroY,
        nr: target.heroR,
        yx: target.yieldX,
        yy: target.yieldY,
        ys: 1.0,
        biasScale: 1.08,
        biasW: 54,
        biasH: 28,
        duration: 1.08,
        ease: 'power3.inOut',
        onUpdate: syncHoriz,
      },
      startT + 0.34
    );

    // Elevate surviving ribbon presence cleanly
    tl.to(
      survEdgeTemp.path,
      { attr: { 'stroke-width': 5.6, 'stroke-opacity': 0.86 }, duration: 0.72 },
      startT + 0.55
    );
    tl.to(
      survEdgeRain.path,
      { attr: { 'stroke-width': 4.4, 'stroke-opacity': 0.86 }, duration: 0.72 },
      startT + 0.55
    );

    // Transition concrete 2.1 numbers → clean symbolic neuron (T, R, Σ, b)
    tl.to(heroMultiVal, { opacity: 0, duration: 0.28 }, startT + 0.72)
      .to(heroInnerRing, { opacity: 1, duration: 0.44 }, startT + 0.92)
      .to(heroSigma, { opacity: 1, duration: 0.44 }, startT + 0.96)
      .to(
        heroRing,
        { attr: { stroke: colors.textPrimary, 'stroke-width': 2.8 }, duration: 0.5 },
        startT + 0.85
      )
      .to([tempValText, rainValText], { opacity: 0, duration: 0.26 }, startT + 0.95)
      .to([tempSymText, rainSymText], { opacity: 1, duration: 0.34 }, startT + 1.12)
      .call(
        () => {
          heroBiasPill.label.textContent = 'b';
          heroBiasPill.label.setAttribute('font-size', '16');
          heroBiasPill.label.setAttribute('y', '5.5');
        },
        undefined,
        startT + 1.05
      );

    // Draw horizontal output arrow (Hero -> Yield) + reveal badges
    tl.call(
      () => {
        const ax1 = target.heroX + target.heroR + 6;
        const ax2 = target.yieldX - NET.outR - 10;
        const ay = target.heroY;
        const dOut = `M ${ax1.toFixed(1)} ${ay.toFixed(1)} L ${ax2.toFixed(1)} ${ay.toFixed(1)}`;
        outArrowPath.setAttribute('d', dOut);
        outArrowAmbient.setAttribute('d', dOut);
        setTransformRot(outArrowHead, ax2, ay, 0, 1);
        prepStrokeDraw(outArrowPath);
        gsap.set(outArrowAmbient, { opacity: 0 });
        gsap.set(outArrowHead, { opacity: 0 });
        setTransform(outThreshBadge.group, (ax1 + ax2) / 2, ay - 30, 0.82);
      },
      undefined,
      startT + 1.18
    )
      .set(outArrowGroup, { opacity: 1 }, startT + 1.2)
      .to(
        outArrowPath,
        { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' },
        startT + 1.22
      )
      .to(outArrowHead, { opacity: 1, duration: 0.22 }, startT + 1.56)
      .to(outArrowAmbient, { opacity: 0.52, duration: 0.3 }, startT + 1.6);

    // Pop w₁, w₂, > 0 badges cleanly onto the horizontal neuron
    const popBadge = (badge: PillBadge, x: number, y: number, at: number) => {
      const s = { v: 0.72 };
      tl.set(badge.group, { opacity: 0 }, at)
        .to(badge.group, { opacity: 1, duration: 0.3, ease: 'power2.out' }, at)
        .to(
          s,
          {
            v: 1,
            duration: 0.38,
            ease: 'back.out(1.7)',
            onUpdate: () => setTransform(badge.group, x, y, s.v),
          },
          at
        );
    };

    const pW1 = cubicPoint(
      target.tempX + 39,
      target.tempY,
      target.tempX + 39 + (target.heroX - target.heroR - 2 - (target.tempX + 39)) * 0.44,
      target.tempY,
      target.heroX - target.heroR - 2 - (target.heroX - target.heroR - 2 - (target.tempX + 39)) * 0.44,
      target.heroY - 22,
      target.heroX - target.heroR - 2,
      target.heroY - 22,
      0.48
    );
    const pW2 = cubicPoint(
      target.rainX + 39,
      target.rainY,
      target.rainX + 39 + (target.heroX - target.heroR - 2 - (target.rainX + 39)) * 0.44,
      target.rainY,
      target.heroX - target.heroR - 2 - (target.heroX - target.heroR - 2 - (target.rainX + 39)) * 0.44,
      target.heroY + 22,
      target.heroX - target.heroR - 2,
      target.heroY + 22,
      0.48
    );
    const outMidX = (target.heroX + target.heroR + 6 + target.yieldX - NET.outR - 10) / 2;

    popBadge(w1Badge, pW1.x, pW1.y, startT + 1.18);
    popBadge(w2Badge, pW2.x, pW2.y, startT + 1.28);
    popBadge(outThreshBadge, outMidX, target.heroY - 30, startT + 1.48);

    if (target.showHeader !== false) {
      setTransform(singleHeader, target.headerX, target.headerY, 1);
      tl.to(singleHeader, { opacity: 1, duration: 0.45, ease: 'power2.out' }, startT + 1.15);
    }
  };

  return {
    root,
    defs,
    shadowId,
    bgLayer,
    headersLayer,
    edgesLayer,
    nodesLayer,
    overlayLayer,
    multiHeaders,
    singleHeader,
    singleHeaderText,
    extraNeurons,
    retiringEdges,
    allAmbientDots,
    tempNode,
    tempRing,
    tempPulse,
    tempRays,
    tempHorizLabel,
    tempValText,
    tempSymText,
    tempVertLabel,
    rainNode,
    rainRing,
    rainPulse,
    rainHorizLabel,
    rainValText,
    rainSymText,
    rainVertLabel,
    heroGroup,
    heroHalo,
    heroRing,
    heroPulse,
    heroMultiVal,
    heroInnerRing,
    heroSigma,
    heroBiasPill,
    yieldNode,
    yieldHalo,
    yieldRing,
    yieldPulse,
    yieldBiasPill,
    yieldGoodBadge,
    yieldHorizLabel,
    yieldHorizSub,
    yieldVertLabel,
    survEdgeTemp,
    survEdgeRain,
    w1Badge,
    w2Badge,
    outArrowGroup,
    outArrowPath,
    outArrowAmbient,
    outArrowHead,
    outThreshBadge,
    startAmbient,
    resetToSettledMulti,
    scheduleStripToHorizontal,
  };
}

// ── Shared Visual Pulse Helpers (Connect Horizontal Neuron ↔ Formula Terms) ──

function scheduleRingPulse(
  tl: gsap.core.Timeline,
  pulseCircle: SVGCircleElement,
  startR: number,
  endR: number,
  at: number
): void {
  tl.set(pulseCircle, { opacity: 0.85, attr: { r: startR } }, at).to(
    pulseCircle,
    { opacity: 0, attr: { r: endR }, duration: 0.62, ease: 'power2.out' },
    at + 0.02
  );
}

function scheduleBadgePulse(
  tl: gsap.core.Timeline,
  badge: PillBadge,
  accent: string,
  at: number
): void {
  tl.to(badge.rect, { attr: { fill: accent }, duration: 0.16, ease: 'power2.out' }, at)
    .to(badge.label, { attr: { fill: '#FFFFFF' }, duration: 0.14 }, at)
    .to(badge.rect, { attr: { fill: '#FFFFFF' }, duration: 0.36, ease: 'power2.out' }, at + 0.32)
    .to(badge.label, { attr: { fill: accent }, duration: 0.3 }, at + 0.32);
}

function scheduleBiasPulse(
  tl: gsap.core.Timeline,
  pill: BiasPillEl,
  at: number
): void {
  tl.to(pill.rect, { attr: { fill: VIOLET }, duration: 0.16, ease: 'power2.out' }, at)
    .to(pill.label, { attr: { fill: '#FFFFFF' }, duration: 0.14 }, at)
    .set(pill.pulseRing, { opacity: 0.78 }, at)
    .to(pill.pulseRing, { opacity: 0, duration: 0.55, ease: 'power2.out' }, at + 0.08)
    .to(pill.rect, { attr: { fill: VIOLET_BG }, duration: 0.36, ease: 'power2.out' }, at + 0.32)
    .to(pill.label, { attr: { fill: VIOLET }, duration: 0.3 }, at + 0.32);
}

function createMorphProxy(): MorphProxy {
  return {
    tx: NET.temp.x,
    ty: NET.temp.y,
    ts: NET.temp.s,
    rx: NET.rain.x,
    ry: NET.rain.y,
    rs: NET.rain.s,
    nx: H1_SPECS[1].x,
    ny: H1_SPECS[1].y,
    nr: NET.nodeR,
    yx: NET.outX,
    yy: NET.outY,
    ys: 1.0,
    biasAngleDeg: -90,
    biasScale: 1.0,
    biasW: 66,
    biasH: 24,
  };
}

function applyHorizontalMorph(shared: SharedStage, p: MorphProxy): void {
  setTransform(shared.tempNode, p.tx, p.ty, p.ts);
  setTransform(shared.rainNode, p.rx, p.ry, p.rs);
  setTransform(shared.heroGroup, p.nx, p.ny, 1);
  setTransform(shared.yieldNode, p.yx, p.yy, p.ys);

  shared.heroRing.setAttribute('r', p.nr.toFixed(2));
  const haloExtra = 11 + ((p.nr - NET.nodeR) / (82 - NET.nodeR)) * 13;
  shared.heroHalo.setAttribute('r', (p.nr + haloExtra).toFixed(2));
  shared.heroInnerRing.setAttribute('r', Math.max(24, p.nr - 14).toFixed(2));

  setBiasPillWidth(shared.heroBiasPill, p.biasW, p.biasH);
  const bRad = (p.biasAngleDeg * Math.PI) / 180;
  setTransform(
    shared.heroBiasPill.group,
    p.nr * Math.cos(bRad),
    p.nr * Math.sin(bRad),
    p.biasScale
  );

  const tStartX = p.tx + 39 * p.ts;
  const rStartX = p.rx + 39 * p.rs;
  const nEndX = p.nx - p.nr - 2;
  const spread = Math.max(0, ((p.nr - NET.nodeR) / (82 - NET.nodeR)) * 22);

  const dT = cubicHorizPath(tStartX, p.ty, nEndX, p.ny - spread, 0.44);
  const dR = cubicHorizPath(rStartX, p.ry, nEndX, p.ny + spread, 0.44);
  shared.survEdgeTemp.path.setAttribute('d', dT);
  shared.survEdgeTemp.ambientDot.setAttribute('d', dT);
  shared.survEdgeRain.path.setAttribute('d', dR);
  shared.survEdgeRain.ambientDot.setAttribute('d', dR);
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT A — Left Pivot Rail (Continuous 90° CCW Orbital Pivot · Bottom-to-Top)
 *   • Docks neatly on the LEFT (x: 80..515) with a whisper-light fading hairline
 *     at x = 575, leaving ~68% pure white space on the right for the 2D plot.
 *   • True crossing-free 90° counter-clockwise orbital pivot: Temp lands bottom-left,
 *     Rain lands bottom-right (matching w₁·T + w₂·R left-to-right!), Yield rises
 *     to the top, ribbons bend continuously every frame, labels stay 100% upright.
 *   • Formula appears centered below the horizontal neuron with brief alignment
 *     ticks, then glides down-left into a compact pill beneath the vertical neuron.
 * ════════════════════════════════════════════════════════════════════════════ */

function renderLeftPivotRail(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const shared = buildSharedStage(svg, 'a', {
    tempLabelY: 82,
    tempSymY: 108,
    rainLabelY: 82,
    rainSymY: 108,
    yieldLabelY: -78,
  });

  // Subtle fading vertical hairline divider on left dock (x = 575)
  const hairGrad = svgEl(
    'linearGradient',
    { id: 's22a-a-hair-grad', x1: '0', y1: '0', x2: '0', y2: '1' },
    shared.defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': colors.border, 'stop-opacity': 0 }, hairGrad);
  svgEl('stop', { offset: '14%', 'stop-color': colors.border, 'stop-opacity': 1 }, hairGrad);
  svgEl('stop', { offset: '86%', 'stop-color': colors.border, 'stop-opacity': 1 }, hairGrad);
  svgEl('stop', { offset: '100%', 'stop-color': colors.border, 'stop-opacity': 0 }, hairGrad);

  const dockHairline = svgEl(
    'line',
    {
      x1: 575,
      y1: 112,
      x2: 575,
      y2: 910,
      stroke: 'url(#s22a-a-hair-grad)',
      'stroke-width': 1.4,
      opacity: 0,
    },
    shared.bgLayer
  );

  // Brief soft dashed alignment connectors (Horizontal neuron → centered formula below)
  const calloutGroup = svgEl('g', { class: 'formula-callouts' }, shared.bgLayer);
  const calloutLines = [
    { x1: 682, y1: 425, x2: 782, y2: 695, color: colors.orange },
    { x1: 682, y1: 530, x2: 936, y2: 695, color: colors.cobalt },
    { x1: 960, y1: 525, x2: 1056, y2: 695, color: VIOLET },
    { x1: 1240, y1: 465, x2: 1144, y2: 695, color: colors.green },
  ].map((c) =>
    svgEl(
      'line',
      {
        x1: c.x1,
        y1: c.y1,
        x2: c.x2,
        y2: c.y2,
        stroke: c.color,
        'stroke-width': 1.5,
        'stroke-dasharray': '4 6',
        'stroke-opacity': 0.35,
        opacity: 0,
      },
      calloutGroup
    )
  );

  // Formula bar (centered below horizontal neuron → glides to compact pill on left dock)
  const formula = createFormulaBar(shared.overlayLayer, {
    withCard: true,
    cardFill: '#FFFFFF',
    withSlotUnderlines: true,
    shadowId: shared.shadowId,
  });

  const horiz = {
    tempX: 420,
    tempY: 310,
    rainX: 420,
    rainY: 560,
    heroX: 960,
    heroY: 435,
    heroR: 82,
    yieldX: 1490,
    yieldY: 435,
    headerX: 960,
    headerY: 126,
  };

  // Docked vertical Bottom-to-Top target geometry on LEFT (cx = 295)
  const dock = {
    cx: 295,
    heroY: 430,
    heroR: 56,
    tempX: 192,
    tempY: 642,
    rainX: 398,
    rainY: 642,
    yieldX: 295,
    yieldY: 222,
    formulaX: 295,
    formulaY: 848,
    formulaS: 0.77,
    headerX: 295,
    headerY: 102,
  };

  // Precompute polar coordinates relative to hero center for true crossing-free 90° CCW pivot!
  const relPolar = (x: number, y: number, cx: number, cy: number) => ({
    r: Math.hypot(x - cx, y - cy),
    a: (Math.atan2(y - cy, x - cx) * 180) / Math.PI,
  });

  const tStartPol = relPolar(horiz.tempX, horiz.tempY, horiz.heroX, horiz.heroY); // ~193° (wrap to +193°)
  const tStartDeg = tStartPol.a < 0 ? tStartPol.a + 360 : tStartPol.a; // 193°
  const tEndPol = relPolar(dock.tempX, dock.tempY, dock.cx, dock.heroY); // 116°

  const rStartPol = relPolar(horiz.rainX, horiz.rainY, horiz.heroX, horiz.heroY); // 167°
  const rEndPol = relPolar(dock.rainX, dock.rainY, dock.cx, dock.heroY); // 64°

  const yStartPol = relPolar(horiz.yieldX, horiz.yieldY, horiz.heroX, horiz.heroY); // 0°
  const yEndPol = relPolar(dock.yieldX, dock.yieldY, dock.cx, dock.heroY); // -90°

  const proxy = createMorphProxy();
  const formulaProxy = { x: 960, y: 745, s: 1.0 };
  const headerProxy = { x: horiz.headerX, y: horiz.headerY };
  const pivotProxy = { v: 0 };

  // Continuous 90° CCW Orbital Pivot Synchronizer (zero crossing, 100% upright labels!)
  const syncOrbitalPivot = () => {
    const v = pivotProxy.v;
    const nx = lerp(horiz.heroX, dock.cx, v);
    const ny = lerp(horiz.heroY, dock.heroY, v);
    const nr = lerp(horiz.heroR, dock.heroR, v);

    const tDist = lerp(tStartPol.r, tEndPol.r, v);
    const tDeg = lerp(tStartDeg, tEndPol.a, v);
    const tx = nx + tDist * Math.cos((tDeg * Math.PI) / 180);
    const ty = ny + tDist * Math.sin((tDeg * Math.PI) / 180);
    const ts = lerp(1.0, 0.82, v);

    const rDist = lerp(rStartPol.r, rEndPol.r, v);
    const rDeg = lerp(rStartPol.a, rEndPol.a, v);
    const rx = nx + rDist * Math.cos((rDeg * Math.PI) / 180);
    const ry = ny + rDist * Math.sin((rDeg * Math.PI) / 180);
    const rs = lerp(1.0, 0.82, v);

    const yDist = lerp(yStartPol.r, yEndPol.r, v);
    const yDeg = lerp(yStartPol.a, yEndPol.a, v);
    const yx = nx + yDist * Math.cos((yDeg * Math.PI) / 180);
    const yy = ny + yDist * Math.sin((yDeg * Math.PI) / 180);
    const ys = lerp(1.0, 0.85, v);

    setTransform(shared.tempNode, tx, ty, ts);
    setTransform(shared.rainNode, rx, ry, rs);
    setTransform(shared.heroGroup, nx, ny, 1);
    setTransform(shared.yieldNode, yx, yy, ys);

    shared.heroRing.setAttribute('r', nr.toFixed(2));
    shared.heroHalo.setAttribute('r', (nr + lerp(24, 14, v)).toFixed(2));
    shared.heroInnerRing.setAttribute('r', (nr - lerp(14, 11, v)).toFixed(2));
    const sigSize = lerp(46, 36, v);
    shared.heroSigma.setAttribute('font-size', sigSize.toFixed(1));
    shared.heroSigma.setAttribute('y', (sigSize * 0.35).toFixed(1));

    // Intrinsic violet bias pill orbits cleanly CCW: -90° (top) → -180° (left rim)
    const bDeg = lerp(-90, -180, v);
    const bRad = (bDeg * Math.PI) / 180;
    const bScale = lerp(1.08, 0.92, v);
    setTransform(shared.heroBiasPill.group, nr * Math.cos(bRad), nr * Math.sin(bRad), bScale);

    // Smoothly rotating flow tangent direction φ: 0° (right) → -90° (up)
    const phi = (-v * Math.PI) / 2;
    const fx = Math.cos(phi);
    const fy = Math.sin(phi);

    // Temp → Hero smooth rotating cubic Bezier
    const rInT = 39 * ts;
    const tp0x = tx + rInT * fx;
    const tp0y = ty + rInT * fy;
    const tEntryRad = (lerp(196, 112, v) * Math.PI) / 180;
    const tp3x = nx + (nr + 2) * Math.cos(tEntryRad);
    const tp3y = ny + (nr + 2) * Math.sin(tEntryRad);
    const tLen = Math.hypot(tp3x - tp0x, tp3y - tp0y) * 0.44;
    const tc1x = tp0x + tLen * fx;
    const tc1y = tp0y + tLen * fy;
    const tc2x = tp3x - tLen * fx;
    const tc2y = tp3y - tLen * fy;
    const dT = `M ${tp0x.toFixed(1)} ${tp0y.toFixed(1)} C ${tc1x.toFixed(1)} ${tc1y.toFixed(1)}, ${tc2x.toFixed(1)} ${tc2y.toFixed(1)}, ${tp3x.toFixed(1)} ${tp3y.toFixed(1)}`;
    shared.survEdgeTemp.path.setAttribute('d', dT);
    shared.survEdgeTemp.ambientDot.setAttribute('d', dT);
    const w1Pt = cubicPoint(tp0x, tp0y, tc1x, tc1y, tc2x, tc2y, tp3x, tp3y, 0.48);
    setTransform(shared.w1Badge.group, w1Pt.x, w1Pt.y, lerp(1.0, 0.84, v));

    // Rain → Hero smooth rotating cubic Bezier
    const rInR = 39 * rs;
    const rp0x = rx + rInR * fx;
    const rp0y = ry + rInR * fy;
    const rEntryRad = (lerp(164, 68, v) * Math.PI) / 180;
    const rp3x = nx + (nr + 2) * Math.cos(rEntryRad);
    const rp3y = ny + (nr + 2) * Math.sin(rEntryRad);
    const rLen = Math.hypot(rp3x - rp0x, rp3y - rp0y) * 0.44;
    const rc1x = rp0x + rLen * fx;
    const rc1y = rp0y + rLen * fy;
    const rc2x = rp3x - rLen * fx;
    const rc2y = rp3y - rLen * fy;
    const dR = `M ${rp0x.toFixed(1)} ${rp0y.toFixed(1)} C ${rc1x.toFixed(1)} ${rc1y.toFixed(1)}, ${rc2x.toFixed(1)} ${rc2y.toFixed(1)}, ${rp3x.toFixed(1)} ${rp3y.toFixed(1)}`;
    shared.survEdgeRain.path.setAttribute('d', dR);
    shared.survEdgeRain.ambientDot.setAttribute('d', dR);
    const w2Pt = cubicPoint(rp0x, rp0y, rc1x, rc1y, rc2x, rc2y, rp3x, rp3y, 0.48);
    setTransform(shared.w2Badge.group, w2Pt.x, w2Pt.y, lerp(1.0, 0.84, v));

    // Hero → Yield smooth rotating straight output arrow
    const ox1 = nx + (nr + 5) * fx;
    const oy1 = ny + (nr + 5) * fy;
    const ox2 = yx - (NET.outR * ys + 8) * fx;
    const oy2 = yy - (NET.outR * ys + 8) * fy;
    const dOut = `M ${ox1.toFixed(1)} ${oy1.toFixed(1)} L ${ox2.toFixed(1)} ${oy2.toFixed(1)}`;
    shared.outArrowPath.setAttribute('d', dOut);
    shared.outArrowAmbient.setAttribute('d', dOut);
    shared.outArrowPath.style.strokeDasharray = 'none';
    shared.outArrowPath.style.strokeDashoffset = '0';
    setTransformRot(shared.outArrowHead, ox2, oy2, -v * 90, lerp(1.0, 0.88, v));

    // Keep green > 0 badge upright, gliding cleanly to the right side of the vertical arrow
    const omx = (ox1 + ox2) / 2;
    const omy = (oy1 + oy2) / 2;
    const badgeOffX = lerp(0, 48, v);
    const badgeOffY = lerp(-30, 0, v);
    setTransform(shared.outThreshBadge.group, omx + badgeOffX, omy + badgeOffY, lerp(1.0, 0.84, v));
  };

  let mainTl: gsap.core.Timeline | null = null;
  let ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    ambientAnims.forEach((a) => a.kill());
    ambientAnims = [];
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    // Reset state
    Object.assign(proxy, createMorphProxy());
    pivotProxy.v = 0;
    formulaProxy.x = 960;
    formulaProxy.y = 745;
    formulaProxy.s = 1.0;
    headerProxy.x = horiz.headerX;
    headerProxy.y = horiz.headerY;

    shared.resetToSettledMulti();
    setTransform(formula.group, formulaProxy.x, formulaProxy.y, formulaProxy.s);
    gsap.set(formula.group, { opacity: 0 });
    gsap.set(
      [
        formula.termT,
        formula.plus1,
        formula.termR,
        formula.plus2,
        formula.termB,
        formula.termOut,
      ],
      { opacity: 0 }
    );
    if (formula.slotUnderlines) gsap.set(formula.slotUnderlines, { opacity: 0 });
    gsap.set(calloutLines, { opacity: 0 });
    gsap.set(dockHairline, { opacity: 0 });

    setCaption(CAPTION_STRIP);
    shared.startAmbient(ambientAnims);

    mainTl = gsap.timeline();

    // Phase 1 (0.85s → 2.55s): Strip 2 → 3 → 2 → 1 down to centered horizontal neuron
    shared.scheduleStripToHorizontal(mainTl, 0.85, horiz, proxy, () =>
      applyHorizontalMorph(shared, proxy)
    );

    // Phase 2 (2.85s → 6.05s): Formula reveal while horizontal & centered
    mainTl.call(() => setCaption(CAPTION_FORMULA), undefined, 2.85);
    mainTl.to(formula.group, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 2.95);

    // Term 1: w₁ · T + orange pulse + alignment tick
    mainTl
      .to(formula.termT, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 3.22)
      .to(calloutLines[0], { opacity: 1, duration: 0.25 }, 3.22)
      .to(calloutLines[0], { opacity: 0, duration: 0.55 }, 3.72);
    scheduleRingPulse(mainTl, shared.tempPulse, 40, 66, 3.22);
    scheduleBadgePulse(mainTl, shared.w1Badge, colors.orange, 3.22);

    // Term 2: + w₂ · R + cobalt pulse + alignment tick
    mainTl
      .to([formula.plus1, formula.termR], { opacity: 1, duration: 0.36, ease: 'power2.out' }, 3.92)
      .to(calloutLines[1], { opacity: 1, duration: 0.25 }, 3.92)
      .to(calloutLines[1], { opacity: 0, duration: 0.55 }, 4.42);
    scheduleRingPulse(mainTl, shared.rainPulse, 40, 66, 3.92);
    scheduleBadgePulse(mainTl, shared.w2Badge, colors.cobalt, 3.92);

    // Term 3: + b + violet bias pill pulse + alignment tick
    mainTl
      .to([formula.plus2, formula.termB], { opacity: 1, duration: 0.36, ease: 'power2.out' }, 4.62)
      .to(calloutLines[2], { opacity: 1, duration: 0.25 }, 4.62)
      .to(calloutLines[2], { opacity: 0, duration: 0.55 }, 5.12);
    scheduleBiasPulse(mainTl, shared.heroBiasPill, 4.62);

    // Term 4: > 0 + green output pulse + alignment tick
    mainTl
      .to(formula.termOut, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 5.32)
      .to(calloutLines[3], { opacity: 1, duration: 0.25 }, 5.32)
      .to(calloutLines[3], { opacity: 0, duration: 0.55 }, 5.82);
    scheduleRingPulse(mainTl, shared.yieldPulse, 48, 76, 5.32);
    scheduleBadgePulse(mainTl, shared.outThreshBadge, colors.green, 5.32);

    // Phase 3 (6.55s → 8.55s): Continuous 90° CCW orbital pivot & left dock!
    mainTl.call(() => setCaption(CAPTION_DOCK), undefined, 6.55);

    // Crossfade horizontal labels → upright vertical labels cleanly mid-pivot
    mainTl
      .to(
        [shared.tempHorizLabel, shared.rainHorizLabel, shared.yieldHorizLabel],
        { opacity: 0, duration: 0.32, ease: 'power2.out' },
        6.82
      )
      .to(
        [shared.tempVertLabel, shared.rainVertLabel, shared.yieldVertLabel],
        { opacity: 1, duration: 0.38, ease: 'power2.out' },
        7.62
      );

    // Drive continuous 90° CCW orbital pivot
    mainTl.to(
      pivotProxy,
      {
        v: 1,
        duration: 1.55,
        ease: 'power3.inOut',
        onUpdate: syncOrbitalPivot,
      },
      6.8
    );

    // Glide header & formula neatly into the left dock
    mainTl.to(
      headerProxy,
      {
        x: dock.headerX,
        y: dock.headerY,
        duration: 1.35,
        ease: 'power3.inOut',
        onUpdate: () => setTransform(shared.singleHeader, headerProxy.x, headerProxy.y, 1),
      },
      6.85
    );

    mainTl.to(
      formulaProxy,
      {
        x: dock.formulaX,
        y: dock.formulaY,
        s: dock.formulaS,
        duration: 1.4,
        ease: 'power3.inOut',
        onUpdate: () =>
          setTransform(formula.group, formulaProxy.x, formulaProxy.y, formulaProxy.s),
      },
      6.92
    );

    if (formula.slotUnderlines) {
      mainTl.to(formula.slotUnderlines, { opacity: 1, duration: 0.45 }, 8.15);
    }

    // Whisper-light vertical hairline reveals right as the dock settles
    mainTl.to(dockHairline, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 7.95);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      shared.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT B — Right Floating Column (Formula Crown · Top-to-Bottom)
 *   • Docks neatly on the RIGHT (x: 1365..1845) inside an ultra-light gallery
 *     plaque (#FAFAFC, 1.4px #EAEAEF), leaving ~68% pure white open canvas on
 *     the LEFT for the 2D scatter plot in 2.2b!
 *   • Reveals the formula ABOVE the horizontal neuron as an architectural
 *     Formula Crown with brief micro role tags (TEMP WEIGHT · RAIN WEIGHT ·
 *     BIAS · GOOD YIELD).
 *   • Glides rightward into a Top-to-Bottom vertical neuron (Temp left, Rain
 *     right → Σ middle with violet b on LEFT rim facing the plot → Yield bottom),
 *     with Formula Crown docked right at the top of the right column.
 * ════════════════════════════════════════════════════════════════════════════ */

function renderRightColumnCard(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const shared = buildSharedStage(svg, 'b', {
    tempLabelY: -92,
    tempSymY: -66,
    rainLabelY: -92,
    rainSymY: -66,
    yieldLabelY: 88,
  });

  // Ultra-light floating gallery plaque on the RIGHT
  const plaqueGroup = svgEl('g', { class: 'right-plaque', opacity: 0 }, shared.bgLayer);
  svgEl(
    'rect',
    {
      x: 1365,
      y: 96,
      width: 480,
      height: 816,
      rx: 24,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    plaqueGroup
  );
  svgEl(
    'line',
    {
      x1: 1408,
      y1: 262,
      x2: 1802,
      y2: 262,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    plaqueGroup
  );

  // Formula Crown (starts centered ABOVE horizontal neuron, docks at top of right plaque!)
  const formula = createFormulaBar(shared.overlayLayer, {
    withCard: true,
    cardFill: '#FFFFFF',
    withSubLabels: true,
    withSlotUnderlines: true,
    shadowId: shared.shadowId,
  });

  // Dedicated vertical top-to-bottom ribbons (drawn cleanly as nodes land on right)
  const vertRibbonsGroup = svgEl('g', { class: 'vert-ribbons', opacity: 0 }, shared.edgesLayer);
  const dock = {
    cx: 1605,
    tempX: 1502,
    tempY: 392,
    rainX: 1708,
    rainY: 392,
    heroX: 1605,
    heroY: 598,
    heroR: 56,
    yieldX: 1605,
    yieldY: 794,
    formulaX: 1605,
    formulaY: 204,
    formulaS: 0.74,
    headerX: 1605,
    headerY: 140,
  };

  const dVertT = cubicVertPath(
    dock.tempX,
    dock.tempY + 39 * 0.82,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2,
    0.48
  );
  const dVertR = cubicVertPath(
    dock.rainX,
    dock.rainY + 39 * 0.82,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2,
    0.48
  );
  const dVertOut = `M ${dock.heroX} ${(dock.heroY + dock.heroR + 5).toFixed(1)} L ${dock.yieldX} ${(dock.yieldY - NET.outR * 0.85 - 9).toFixed(1)}`;

  const vertTempPath = svgEl(
    'path',
    {
      d: dVertT,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 5.2,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertTempAmbient = svgEl(
    'path',
    {
      d: dVertT,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.1,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertRainPath = svgEl(
    'path',
    {
      d: dVertR,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.2,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertRainAmbient = svgEl(
    'path',
    {
      d: dVertR,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.9,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertOutPath = svgEl(
    'path',
    {
      d: dVertOut,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertOutAmbient = svgEl(
    'path',
    {
      d: dVertOut,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.8,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertOutHead = svgEl(
    'path',
    {
      d: 'M -11 -8 L 2 0 L -11 8',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  setTransformRot(vertOutHead, dock.yieldX, dock.yieldY - NET.outR * 0.85 - 9, 90, 1);

  shared.allAmbientDots.push(vertTempAmbient, vertRainAmbient, vertOutAmbient);

  // Midpoints on vertical top-to-bottom ribbons for upright w₁, w₂, > 0 badges
  const vw1Pt = cubicPoint(
    dock.tempX,
    dock.tempY + 39 * 0.82,
    dock.tempX,
    dock.tempY + 39 * 0.82 + (dock.heroY - dock.heroR - 2 - (dock.tempY + 39 * 0.82)) * 0.48,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2 - (dock.heroY - dock.heroR - 2 - (dock.tempY + 39 * 0.82)) * 0.48,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2,
    0.5
  );
  const vw2Pt = cubicPoint(
    dock.rainX,
    dock.rainY + 39 * 0.82,
    dock.rainX,
    dock.rainY + 39 * 0.82 + (dock.heroY - dock.heroR - 2 - (dock.rainY + 39 * 0.82)) * 0.48,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2 - (dock.heroY - dock.heroR - 2 - (dock.rainY + 39 * 0.82)) * 0.48,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2,
    0.5
  );
  const vOutMidY = (dock.heroY + dock.heroR + 5 + dock.yieldY - NET.outR * 0.85 - 9) / 2;

  const horiz = {
    tempX: 420,
    tempY: 470,
    rainX: 420,
    rainY: 720,
    heroX: 960,
    heroY: 595,
    heroR: 82,
    yieldX: 1490,
    yieldY: 595,
    headerX: 960,
    headerY: 128,
  };

  const proxy = createMorphProxy();
  const formulaProxy = { x: 960, y: 218, s: 1.0 };
  const headerProxy = { x: horiz.headerX, y: horiz.headerY };

  const syncNodesOnly = () => {
    setTransform(shared.tempNode, proxy.tx, proxy.ty, proxy.ts);
    setTransform(shared.rainNode, proxy.rx, proxy.ry, proxy.rs);
    setTransform(shared.heroGroup, proxy.nx, proxy.ny, 1);
    setTransform(shared.yieldNode, proxy.yx, proxy.yy, proxy.ys);

    shared.heroRing.setAttribute('r', proxy.nr.toFixed(2));
    const tDock = Math.max(0, Math.min(1, (82 - proxy.nr) / (82 - dock.heroR)));
    shared.heroHalo.setAttribute('r', (proxy.nr + lerp(24, 14, tDock)).toFixed(2));
    shared.heroInnerRing.setAttribute('r', (proxy.nr - lerp(14, 11, tDock)).toFixed(2));
    const sigSize = lerp(46, 36, tDock);
    shared.heroSigma.setAttribute('font-size', sigSize.toFixed(1));
    shared.heroSigma.setAttribute('y', (sigSize * 0.35).toFixed(1));

    const bRad = (proxy.biasAngleDeg * Math.PI) / 180;
    setTransform(
      shared.heroBiasPill.group,
      proxy.nr * Math.cos(bRad),
      proxy.nr * Math.sin(bRad),
      proxy.biasScale
    );
  };

  let mainTl: gsap.core.Timeline | null = null;
  let ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    ambientAnims.forEach((a) => a.kill());
    ambientAnims = [];
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    Object.assign(proxy, createMorphProxy());
    formulaProxy.x = 960;
    formulaProxy.y = 218;
    formulaProxy.s = 1.0;
    headerProxy.x = horiz.headerX;
    headerProxy.y = horiz.headerY;

    shared.resetToSettledMulti();
    setTransform(formula.group, formulaProxy.x, formulaProxy.y, formulaProxy.s);
    gsap.set(formula.group, { opacity: 0 });
    gsap.set(
      [
        formula.termT,
        formula.plus1,
        formula.termR,
        formula.plus2,
        formula.termB,
        formula.termOut,
      ],
      { opacity: 0 }
    );
    if (formula.subLabels) gsap.set(formula.subLabels, { opacity: 0 });
    if (formula.slotUnderlines) gsap.set(formula.slotUnderlines, { opacity: 0 });
    gsap.set(plaqueGroup, { opacity: 0 });
    gsap.set(vertRibbonsGroup, { opacity: 0 });
    gsap.set([vertTempAmbient, vertRainAmbient, vertOutAmbient, vertOutHead], { opacity: 0 });

    setCaption(CAPTION_STRIP);
    shared.startAmbient(ambientAnims);

    mainTl = gsap.timeline();

    // Phase 1 (0.85s → 2.55s): Strip down to centered horizontal neuron (lowered for Formula Crown above)
    shared.scheduleStripToHorizontal(mainTl, 0.85, horiz, proxy, () =>
      applyHorizontalMorph(shared, proxy)
    );

    // Phase 2 (2.85s → 6.05s): Formula Crown reveal ABOVE the horizontal neuron
    mainTl.call(() => setCaption(CAPTION_FORMULA), undefined, 2.85);
    mainTl.to(formula.group, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 2.95);

    mainTl.to(formula.termT, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 3.22);
    scheduleRingPulse(mainTl, shared.tempPulse, 40, 66, 3.22);
    scheduleBadgePulse(mainTl, shared.w1Badge, colors.orange, 3.22);

    mainTl.to([formula.plus1, formula.termR], { opacity: 1, duration: 0.36, ease: 'power2.out' }, 3.92);
    scheduleRingPulse(mainTl, shared.rainPulse, 40, 66, 3.92);
    scheduleBadgePulse(mainTl, shared.w2Badge, colors.cobalt, 3.92);

    mainTl.to([formula.plus2, formula.termB], { opacity: 1, duration: 0.36, ease: 'power2.out' }, 4.62);
    scheduleBiasPulse(mainTl, shared.heroBiasPill, 4.62);

    mainTl.to(formula.termOut, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 5.32);
    scheduleRingPulse(mainTl, shared.yieldPulse, 48, 76, 5.32);
    scheduleBadgePulse(mainTl, shared.outThreshBadge, colors.green, 5.32);

    if (formula.subLabels) {
      mainTl.to(formula.subLabels, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 5.45);
    }

    // Phase 3 (6.55s → 8.8s): Clean ribbon clear → glide rightward into Top-to-Bottom Gallery Column
    mainTl.call(() => setCaption(CAPTION_DOCK), undefined, 6.55);

    if (formula.subLabels) {
      mainTl.to(formula.subLabels, { opacity: 0, duration: 0.32, ease: 'power2.out' }, 6.62);
    }

    // Smoothly clear horizontal ribbons & badges so there is zero crossing during re-routing
    mainTl.to(
      [
        shared.survEdgeTemp.path,
        shared.survEdgeTemp.ambientDot,
        shared.survEdgeRain.path,
        shared.survEdgeRain.ambientDot,
        shared.outArrowGroup,
        shared.w1Badge.group,
        shared.w2Badge.group,
        shared.outThreshBadge.group,
      ],
      { opacity: 0, duration: 0.32, ease: 'power2.out' },
      6.68
    );

    // Crossfade horizontal labels → upright vertical labels
    mainTl
      .to(
        [shared.tempHorizLabel, shared.rainHorizLabel, shared.yieldHorizLabel],
        { opacity: 0, duration: 0.3, ease: 'power2.out' },
        6.78
      )
      .to(
        [shared.tempVertLabel, shared.rainVertLabel, shared.yieldVertLabel],
        { opacity: 1, duration: 0.38, ease: 'power2.out' },
        7.55
      );

    // Reveal right floating gallery plaque
    mainTl.to(plaqueGroup, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 6.85);

    // Glide all 4 nodes into Top-to-Bottom vertical stack on RIGHT, violet b glides to LEFT rim (-180°, facing plot!)
    mainTl.to(
      proxy,
      {
        tx: dock.tempX,
        ty: dock.tempY,
        ts: 0.82,
        rx: dock.rainX,
        ry: dock.rainY,
        rs: 0.82,
        nx: dock.heroX,
        ny: dock.heroY,
        nr: dock.heroR,
        yx: dock.yieldX,
        yy: dock.yieldY,
        ys: 0.85,
        biasAngleDeg: -180,
        biasScale: 0.92,
        duration: 1.32,
        ease: 'power3.inOut',
        onUpdate: syncNodesOnly,
      },
      6.82
    );

    // Glide Formula Crown & header cleanly into the top of the right plaque
    mainTl.to(
      headerProxy,
      {
        x: dock.headerX,
        y: dock.headerY,
        duration: 1.25,
        ease: 'power3.inOut',
        onUpdate: () => setTransform(shared.singleHeader, headerProxy.x, headerProxy.y, 1),
      },
      6.82
    );
    mainTl.to(
      formulaProxy,
      {
        x: dock.formulaX,
        y: dock.formulaY,
        s: dock.formulaS,
        duration: 1.28,
        ease: 'power3.inOut',
        onUpdate: () =>
          setTransform(formula.group, formulaProxy.x, formulaProxy.y, formulaProxy.s),
      },
      6.85
    );

    // Draw vertical top-to-bottom ribbons + pop upright w₁, w₂, > 0 badges
    mainTl
      .call(
        () => {
          prepStrokeDraw(vertTempPath);
          prepStrokeDraw(vertRainPath);
          prepStrokeDraw(vertOutPath);
          setTransform(shared.w1Badge.group, vw1Pt.x, vw1Pt.y, 0.72);
          setTransform(shared.w2Badge.group, vw2Pt.x, vw2Pt.y, 0.72);
          setTransform(shared.outThreshBadge.group, dock.cx + 48, vOutMidY, 0.72);
        },
        undefined,
        7.85
      )
      .set(vertRibbonsGroup, { opacity: 1 }, 7.86)
      .to(
        [vertTempPath, vertRainPath],
        { strokeDashoffset: 0, duration: 0.52, stagger: 0.06, ease: 'power2.out' },
        7.88
      )
      .to(
        vertOutPath,
        { strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' },
        8.08
      )
      .to(vertOutHead, { opacity: 1, duration: 0.22 }, 8.38)
      .to(
        [vertTempAmbient, vertRainAmbient, vertOutAmbient],
        { opacity: 0.52, duration: 0.35 },
        8.42
      );

    // Pop badges cleanly onto the vertical ribbons
    const popVertBadge = (badge: PillBadge, x: number, y: number, at: number) => {
      const s = { v: 0.68 };
      mainTl!
        .to(badge.group, { opacity: 1, duration: 0.28, ease: 'power2.out' }, at)
        .to(
          s,
          {
            v: 0.84,
            duration: 0.36,
            ease: 'back.out(1.7)',
            onUpdate: () => setTransform(badge.group, x, y, s.v),
          },
          at
        );
    };
    popVertBadge(shared.w1Badge, vw1Pt.x, vw1Pt.y, 8.12);
    popVertBadge(shared.w2Badge, vw2Pt.x, vw2Pt.y, 8.18);
    popVertBadge(shared.outThreshBadge, dock.cx + 48, vOutMidY, 8.32);

    if (formula.slotUnderlines) {
      mainTl.to(formula.slotUnderlines, { opacity: 1, duration: 0.45 }, 8.2);
    }
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      shared.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT C — Left Borderless Spine (Term Extraction · Pure Whitespace)
 *   • 100% borderless pure-white Gallery Minimal purist: zero card, zero
 *     divider line — leaves ~69% open white space on the right for 2.2b!
 *   • Physical Term Extraction reveal: color-coded terms (w₁·T, w₂·R, b, > 0)
 *     materialize right next to their corresponding neuron parts while horizontal,
 *     then physically glide down and lock together into one unified typographic
 *     equation!
 *   • Smoothly cascades leftward into a crisp Top-to-Bottom vertical spine
 *     (Temp left, Rain right → Σ middle with violet b on RIGHT rim facing the
 *     open plot → Yield bottom), with open borderless formula bar underneath.
 * ════════════════════════════════════════════════════════════════════════════ */

function renderLeftTermExtract(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const shared = buildSharedStage(svg, 'c', {
    tempLabelY: -92,
    tempSymY: -66,
    rainLabelY: -92,
    rainSymY: -66,
    yieldLabelY: 88,
  });

  // Borderless open typographic formula (each term independently animatable for physical extraction!)
  const formulaGroup = svgEl('g', { class: 'borderless-formula' }, shared.overlayLayer);

  const makeExtractTerm = (text: string, color: string) => {
    const g = svgEl('g', { opacity: 0 }, formulaGroup);
    svgText(
      text,
      {
        x: 0,
        y: 11,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 31,
        'font-weight': 700,
      },
      g
    );
    return g;
  };

  const extT = makeExtractTerm('w₁ · T', colors.orange);
  const extR = makeExtractTerm('w₂ · R', colors.cobalt);
  const extB = makeExtractTerm('b', VIOLET);
  const extOut = makeExtractTerm('> 0', colors.green);

  const plus1 = svgText(
    '+',
    {
      x: -102,
      y: 10,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
      opacity: 0,
    },
    formulaGroup
  );
  const plus2 = svgText(
    '+',
    {
      x: 52,
      y: 10,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
      opacity: 0,
    },
    formulaGroup
  );

  // Subtle color-coded parameter underlines beneath w₁, w₂, b + quiet mono sub-caption
  const underlinesGroup = svgEl('g', { opacity: 0 }, formulaGroup);
  [
    { x: -232, w: 38, color: colors.orange },
    { x: -78, w: 38, color: colors.cobalt },
    { x: 83, w: 26, color: VIOLET },
  ].forEach((s) => {
    svgEl(
      'rect',
      { x: s.x, y: 22, width: s.w, height: 3.4, rx: 1.7, fill: s.color, opacity: 0.6 },
      underlinesGroup
    );
  });
  const formulaMicro = svgText(
    'WEIGHTS & BIAS',
    {
      x: 0,
      y: 52,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.14em',
      opacity: 0,
    },
    formulaGroup
  );

  const horiz = {
    tempX: 420,
    tempY: 310,
    rainX: 420,
    rainY: 560,
    heroX: 960,
    heroY: 435,
    heroR: 82,
    yieldX: 1490,
    yieldY: 435,
    headerX: 960,
    headerY: 126,
  };

  // Docked Top-to-Bottom borderless left spine (cx = 290)
  const dock = {
    cx: 290,
    tempX: 188,
    tempY: 262,
    rainX: 392,
    rainY: 262,
    heroX: 290,
    heroY: 468,
    heroR: 56,
    yieldX: 290,
    yieldY: 662,
    formulaX: 290,
    formulaY: 828,
    formulaS: 0.78,
    headerX: 290,
    headerY: 120,
  };

  // Dedicated vertical top-to-bottom ribbons on left spine
  const vertRibbonsGroup = svgEl('g', { class: 'vert-ribbons', opacity: 0 }, shared.edgesLayer);
  const dVertT = cubicVertPath(
    dock.tempX,
    dock.tempY + 39 * 0.82,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2,
    0.48
  );
  const dVertR = cubicVertPath(
    dock.rainX,
    dock.rainY + 39 * 0.82,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2,
    0.48
  );
  const dVertOut = `M ${dock.heroX} ${(dock.heroY + dock.heroR + 5).toFixed(1)} L ${dock.yieldX} ${(dock.yieldY - NET.outR * 0.85 - 9).toFixed(1)}`;

  const vertTempPath = svgEl(
    'path',
    {
      d: dVertT,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 5.2,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertTempAmbient = svgEl(
    'path',
    {
      d: dVertT,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.1,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertRainPath = svgEl(
    'path',
    {
      d: dVertR,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.2,
      'stroke-opacity': 0.88,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertRainAmbient = svgEl(
    'path',
    {
      d: dVertR,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.9,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertOutPath = svgEl(
    'path',
    {
      d: dVertOut,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    vertRibbonsGroup
  );
  const vertOutAmbient = svgEl(
    'path',
    {
      d: dVertOut,
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.8,
      'stroke-dasharray': '1 26',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  const vertOutHead = svgEl(
    'path',
    {
      d: 'M -11 -8 L 2 0 L -11 8',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    vertRibbonsGroup
  );
  setTransformRot(vertOutHead, dock.yieldX, dock.yieldY - NET.outR * 0.85 - 9, 90, 1);

  shared.allAmbientDots.push(vertTempAmbient, vertRainAmbient, vertOutAmbient);

  const vw1Pt = cubicPoint(
    dock.tempX,
    dock.tempY + 39 * 0.82,
    dock.tempX,
    dock.tempY + 39 * 0.82 + (dock.heroY - dock.heroR - 2 - (dock.tempY + 39 * 0.82)) * 0.48,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2 - (dock.heroY - dock.heroR - 2 - (dock.tempY + 39 * 0.82)) * 0.48,
    dock.heroX - 21,
    dock.heroY - dock.heroR - 2,
    0.5
  );
  const vw2Pt = cubicPoint(
    dock.rainX,
    dock.rainY + 39 * 0.82,
    dock.rainX,
    dock.rainY + 39 * 0.82 + (dock.heroY - dock.heroR - 2 - (dock.rainY + 39 * 0.82)) * 0.48,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2 - (dock.heroY - dock.heroR - 2 - (dock.rainY + 39 * 0.82)) * 0.48,
    dock.heroX + 21,
    dock.heroY - dock.heroR - 2,
    0.5
  );
  const vOutMidY = (dock.heroY + dock.heroR + 5 + dock.yieldY - NET.outR * 0.85 - 9) / 2;

  const proxy = createMorphProxy();
  const formulaProxy = { x: 960, y: 745, s: 1.0 };
  const headerProxy = { x: horiz.headerX, y: horiz.headerY };

  const syncNodesOnly = () => {
    setTransform(shared.tempNode, proxy.tx, proxy.ty, proxy.ts);
    setTransform(shared.rainNode, proxy.rx, proxy.ry, proxy.rs);
    setTransform(shared.heroGroup, proxy.nx, proxy.ny, 1);
    setTransform(shared.yieldNode, proxy.yx, proxy.yy, proxy.ys);

    shared.heroRing.setAttribute('r', proxy.nr.toFixed(2));
    const tDock = Math.max(0, Math.min(1, (82 - proxy.nr) / (82 - dock.heroR)));
    shared.heroHalo.setAttribute('r', (proxy.nr + lerp(24, 14, tDock)).toFixed(2));
    shared.heroInnerRing.setAttribute('r', (proxy.nr - lerp(14, 11, tDock)).toFixed(2));
    const sigSize = lerp(46, 36, tDock);
    shared.heroSigma.setAttribute('font-size', sigSize.toFixed(1));
    shared.heroSigma.setAttribute('y', (sigSize * 0.35).toFixed(1));

    const bRad = (proxy.biasAngleDeg * Math.PI) / 180;
    setTransform(
      shared.heroBiasPill.group,
      proxy.nr * Math.cos(bRad),
      proxy.nr * Math.sin(bRad),
      proxy.biasScale
    );
  };

  let mainTl: gsap.core.Timeline | null = null;
  let ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    ambientAnims.forEach((a) => a.kill());
    ambientAnims = [];
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    Object.assign(proxy, createMorphProxy());
    formulaProxy.x = 960;
    formulaProxy.y = 745;
    formulaProxy.s = 1.0;
    headerProxy.x = horiz.headerX;
    headerProxy.y = horiz.headerY;

    shared.resetToSettledMulti();
    setTransform(formulaGroup, formulaProxy.x, formulaProxy.y, formulaProxy.s);
    gsap.set([extT, extR, extB, extOut, plus1, plus2, underlinesGroup, formulaMicro], {
      opacity: 0,
    });
    gsap.set(vertRibbonsGroup, { opacity: 0 });
    gsap.set([vertTempAmbient, vertRainAmbient, vertOutAmbient, vertOutHead], { opacity: 0 });

    // Place extraction terms initially right beside their source parts in formulaGroup local coords
    // (formulaGroup starts centered at 960, 745)
    const pExtT = { x: -300, y: -380, s: 0.85 }; // near w₁ / orange ribbon
    const pExtR = { x: -300, y: -230, s: 0.85 }; // near w₂ / cobalt ribbon
    const pExtB = { x: 0, y: -395, s: 0.85 }; // right on violet bias pill b
    const pExtOut = { x: 280, y: -340, s: 0.85 }; // near green > 0 arrow

    setTransform(extT, pExtT.x, pExtT.y, pExtT.s);
    setTransform(extR, pExtR.x, pExtR.y, pExtR.s);
    setTransform(extB, pExtB.x, pExtB.y, pExtB.s);
    setTransform(extOut, pExtOut.x, pExtOut.y, pExtOut.s);

    setCaption(CAPTION_STRIP);
    shared.startAmbient(ambientAnims);

    mainTl = gsap.timeline();

    // Phase 1 (0.85s → 2.55s): Strip down to centered horizontal neuron
    shared.scheduleStripToHorizontal(mainTl, 0.85, horiz, proxy, () =>
      applyHorizontalMorph(shared, proxy)
    );

    // Phase 2 (2.85s → 6.1s): Physical Term Extraction straight out of the horizontal neuron!
    mainTl.call(() => setCaption(CAPTION_FORMULA), undefined, 2.85);

    const extract = (
      el: SVGGElement,
      p: { x: number; y: number; s: number },
      tx: number,
      at: number
    ) => {
      mainTl!
        .to(el, { opacity: 1, duration: 0.24, ease: 'power2.out' }, at)
        .to(
          p,
          {
            x: tx,
            y: 0,
            s: 1.0,
            duration: 0.68,
            ease: 'power3.inOut',
            onUpdate: () => setTransform(el, p.x, p.y, p.s),
          },
          at + 0.08
        );
    };

    // 1. Extract w₁ · T from orange ribbon
    extract(extT, pExtT, -178, 3.12);
    scheduleRingPulse(mainTl, shared.tempPulse, 40, 66, 3.12);
    scheduleBadgePulse(mainTl, shared.w1Badge, colors.orange, 3.12);

    // 2. Extract w₂ · R from cobalt ribbon + fade '+' between them
    extract(extR, pExtR, -24, 3.82);
    mainTl.to(plus1, { opacity: 1, duration: 0.3 }, 4.22);
    scheduleRingPulse(mainTl, shared.rainPulse, 40, 66, 3.82);
    scheduleBadgePulse(mainTl, shared.w2Badge, colors.cobalt, 3.82);

    // 3. Extract b from violet rim-docked bias pill + fade '+'
    extract(extB, pExtB, 96, 4.52);
    mainTl.to(plus2, { opacity: 1, duration: 0.3 }, 4.92);
    scheduleBiasPulse(mainTl, shared.heroBiasPill, 4.52);

    // 4. Extract > 0 from green output arrow
    extract(extOut, pExtOut, 184, 5.22);
    scheduleRingPulse(mainTl, shared.yieldPulse, 48, 76, 5.22);
    scheduleBadgePulse(mainTl, shared.outThreshBadge, colors.green, 5.22);

    mainTl.to(underlinesGroup, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 5.78);

    // Phase 3 (6.55s → 8.8s): Borderless Top-to-Bottom Cascade on LEFT!
    mainTl.call(() => setCaption(CAPTION_DOCK), undefined, 6.55);

    mainTl.to(
      [
        shared.survEdgeTemp.path,
        shared.survEdgeTemp.ambientDot,
        shared.survEdgeRain.path,
        shared.survEdgeRain.ambientDot,
        shared.outArrowGroup,
        shared.w1Badge.group,
        shared.w2Badge.group,
        shared.outThreshBadge.group,
      ],
      { opacity: 0, duration: 0.32, ease: 'power2.out' },
      6.68
    );

    mainTl
      .to(
        [shared.tempHorizLabel, shared.rainHorizLabel, shared.yieldHorizLabel],
        { opacity: 0, duration: 0.3, ease: 'power2.out' },
        6.78
      )
      .to(
        [shared.tempVertLabel, shared.rainVertLabel, shared.yieldVertLabel],
        { opacity: 1, duration: 0.38, ease: 'power2.out' },
        7.55
      );

    // Glide all 4 nodes into borderless left Top-to-Bottom spine; violet b glides to RIGHT rim (0°, facing plot!)
    mainTl.to(
      proxy,
      {
        tx: dock.tempX,
        ty: dock.tempY,
        ts: 0.82,
        rx: dock.rainX,
        ry: dock.rainY,
        rs: 0.82,
        nx: dock.heroX,
        ny: dock.heroY,
        nr: dock.heroR,
        yx: dock.yieldX,
        yy: dock.yieldY,
        ys: 0.85,
        biasAngleDeg: 0,
        biasScale: 0.92,
        duration: 1.32,
        ease: 'power3.inOut',
        onUpdate: syncNodesOnly,
      },
      6.82
    );

    // Glide header & open typographic formula into borderless left spine
    mainTl.to(
      headerProxy,
      {
        x: dock.headerX,
        y: dock.headerY,
        duration: 1.25,
        ease: 'power3.inOut',
        onUpdate: () => setTransform(shared.singleHeader, headerProxy.x, headerProxy.y, 1),
      },
      6.84
    );
    mainTl.to(
      formulaProxy,
      {
        x: dock.formulaX,
        y: dock.formulaY,
        s: dock.formulaS,
        duration: 1.32,
        ease: 'power3.inOut',
        onUpdate: () =>
          setTransform(formulaGroup, formulaProxy.x, formulaProxy.y, formulaProxy.s),
      },
      6.88
    );
    mainTl.to(formulaMicro, { opacity: 1, duration: 0.42 }, 8.1);

    // Draw vertical top-to-bottom ribbons + pop upright w₁, w₂, > 0 badges
    mainTl
      .call(
        () => {
          prepStrokeDraw(vertTempPath);
          prepStrokeDraw(vertRainPath);
          prepStrokeDraw(vertOutPath);
          setTransform(shared.w1Badge.group, vw1Pt.x, vw1Pt.y, 0.72);
          setTransform(shared.w2Badge.group, vw2Pt.x, vw2Pt.y, 0.72);
          setTransform(shared.outThreshBadge.group, dock.cx + 48, vOutMidY, 0.72);
        },
        undefined,
        7.82
      )
      .set(vertRibbonsGroup, { opacity: 1 }, 7.83)
      .to(
        [vertTempPath, vertRainPath],
        { strokeDashoffset: 0, duration: 0.52, stagger: 0.06, ease: 'power2.out' },
        7.85
      )
      .to(
        vertOutPath,
        { strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' },
        8.05
      )
      .to(vertOutHead, { opacity: 1, duration: 0.22 }, 8.35)
      .to(
        [vertTempAmbient, vertRainAmbient, vertOutAmbient],
        { opacity: 0.52, duration: 0.35 },
        8.4
      );

    const popVertBadge = (badge: PillBadge, x: number, y: number, at: number) => {
      const s = { v: 0.68 };
      mainTl!
        .to(badge.group, { opacity: 1, duration: 0.28, ease: 'power2.out' }, at)
        .to(
          s,
          {
            v: 0.84,
            duration: 0.36,
            ease: 'back.out(1.7)',
            onUpdate: () => setTransform(badge.group, x, y, s.v),
          },
          at
        );
    };
    popVertBadge(shared.w1Badge, vw1Pt.x, vw1Pt.y, 8.1);
    popVertBadge(shared.w2Badge, vw2Pt.x, vw2Pt.y, 8.16);
    popVertBadge(shared.outThreshBadge, dock.cx + 48, vOutMidY, 8.3);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      shared.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.2a Formula Reveal & Vertical Side Dock (3-Way Compare)
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_2a_vertical_dock: SliceDefinition = {
  id: '2.2a',
  code: '2.2a',
  title: 'Slice 2.2a — Formula & Vertical Dock',
  narration: CAPTION_STRIP,
  defaultVariant: 'left-pivot-rail',
  variants: [
    { id: 'left-pivot-rail', label: 'A: Left Pivot (Bottom-Up)' },
    { id: 'right-column-card', label: 'B: Right Plaque (Crown)' },
    { id: 'left-term-extract', label: 'C: Left Borderless (Extract)' },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Multi-layer neural network strips back to one neuron, reveals its color-coded formula, and rotates vertically to dock on the side',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as VariantId;
      if (id === 'right-column-card') {
        activeHandle = renderRightColumnCard(svg, options.setCaption);
      } else if (id === 'left-term-extract') {
        activeHandle = renderLeftTermExtract(svg, options.setCaption);
      } else {
        activeHandle = renderLeftPivotRail(svg, options.setCaption);
      }
    };

    renderVariant(options.variantId);

    return {
      replay() {
        activeHandle?.replay();
      },
      setVariant(variantId: string) {
        renderVariant(variantId);
      },
      destroy() {
        activeHandle?.destroy();
        svg.remove();
      },
    };
  },
};
