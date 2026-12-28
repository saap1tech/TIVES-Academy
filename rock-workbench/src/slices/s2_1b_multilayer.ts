import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const VIOLET_SOFT = 'rgba(147, 51, 234, 0.09)';
const COBALT_FILL = 'rgba(0, 102, 255, 0.14)';
const TEAL_FILL = 'rgba(13, 148, 136, 0.15)';
const GREEN_FILL = 'rgba(22, 163, 74, 0.17)';

type VariantId = 'neuron-spotlight' | 'column-bands' | 'luminous-wave';

interface VariantHandle {
  replay(): void;
  destroy(): void;
}

// ── Shared Captions (Calm, First-Person Narrator Sync) ───────────────────────

const CAPTION_SINGLE =
  'One neuron multiplies its inputs by weights, adds its own bias, and outputs a single number.';
const CAPTION_EXPAND =
  'Now let me scale that up — arranging neurons into layers so they can combine richer patterns.';
const CAPTION_L1_SPOTLIGHT =
  'Every neuron runs the exact same rule: inputs flow through weights, add its bias, and produce an output.';
const CAPTION_L1_SWEEP =
  'Temperature and Rainfall fan out to Layer 1 — each neuron weights them, adds its own bias, and outputs a value.';
const CAPTION_L2 =
  'Those Layer 1 outputs immediately become the inputs for Layer 2 — repeating the exact same rule.';
const CAPTION_OUT =
  'Layer 2 feeds the final Yield neuron, turning those combined signals into a Good harvest.';

// ── Concrete Exact Multi-Layer Math (2 → 3 → 2 → 1) ─────────────────────────
// Inputs: Temperature = 24 °C, Rainfall = 70 mm
// H1-0: 24×0.25 (+6) + 70×0.2 (+14) − 12 = +8
// H1-1: 24×0.5  (+12) + 70×0.1 (+7)  − 15 = +4   (Exact hero neuron from 2.1a!)
// H1-2: 24×0.25 (+6) + 70×0.1 (+7)  − 7  = +6
// H2-0: 8×0.5 (+4) + 4×0.25 (+1) + 6×0.5 (+3) − 2 = +6
// H2-1: 8×0.25 (+2) + 4×0.5 (+2) + 6×0.5 (+3) − 3 = +4
// Out : 6×0.5 (+3) + 4×0.75 (+3) − 2 = +4 (> 0 → GOOD)

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  bias: number;
  biasLabel: string;
  output: number;
  outputLabel: string;
  /** Pre-bias and post-bias vessel fill levels [0..1] for Variant C */
  fillPre: number;
  fillPost: number;
  equation: string;
}

interface EdgeSpec {
  fromLayer: 'in' | 'h1' | 'h2';
  fromIdx: number;
  toIdx: number;
  weight: number;
  weightLabel: string;
  color: string;
}

const LAYOUT = {
  single: {
    temp: { x: 385, y: 380, s: 1.04 },
    rain: { x: 385, y: 680, s: 1.04 },
    hero: { x: 960, y: 530, r: 92 },
    out: { x: 1540, y: 530, s: 1.04 },
  },
  multi: {
    temp: { x: 360, y: 390, s: 0.94 },
    rain: { x: 360, y: 690, s: 0.94 },
    h1X: 780,
    h2X: 1170,
    outX: 1560,
    outY: 540,
    outS: 1.0,
    nodeR: 44,
    outR: 48,
    heroH1Idx: 1,
  },
} as const;

const H1_SPECS: NodeSpec[] = [
  {
    id: 'h1-0',
    x: LAYOUT.multi.h1X,
    y: 290,
    bias: -12,
    biasLabel: 'b −12',
    output: 8,
    outputLabel: '+8',
    fillPre: 0.92,
    fillPost: 0.78,
    equation: '6 + 14 − 12 = +8',
  },
  {
    id: 'h1-1',
    x: LAYOUT.multi.h1X,
    y: 540,
    bias: -15,
    biasLabel: 'b −15',
    output: 4,
    outputLabel: '+4',
    fillPre: 0.86,
    fillPost: 0.48,
    equation: '12 + 7 − 15 = +4',
  },
  {
    id: 'h1-2',
    x: LAYOUT.multi.h1X,
    y: 790,
    bias: -7,
    biasLabel: 'b −7',
    output: 6,
    outputLabel: '+6',
    fillPre: 0.82,
    fillPost: 0.64,
    equation: '6 + 7 − 7 = +6',
  },
];

const H2_SPECS: NodeSpec[] = [
  {
    id: 'h2-0',
    x: LAYOUT.multi.h2X,
    y: 415,
    bias: -2,
    biasLabel: 'b −2',
    output: 6,
    outputLabel: '+6',
    fillPre: 0.84,
    fillPost: 0.68,
    equation: '4 + 1 + 3 − 2 = +6',
  },
  {
    id: 'h2-1',
    x: LAYOUT.multi.h2X,
    y: 665,
    bias: -3,
    biasLabel: 'b −3',
    output: 4,
    outputLabel: '+4',
    fillPre: 0.74,
    fillPost: 0.50,
    equation: '2 + 2 + 3 − 3 = +4',
  },
];

const OUT_SPEC: NodeSpec = {
  id: 'out',
  x: LAYOUT.multi.outX,
  y: LAYOUT.multi.outY,
  bias: -2,
  biasLabel: 'b −2',
  output: 4,
  outputLabel: '+4',
  fillPre: 0.84,
  fillPost: 0.70,
  equation: '3 + 3 − 2 = +4',
};

const IN_H1_EDGES: EdgeSpec[] = [
  // Temperature (idx 0) → H1[0..2]
  { fromLayer: 'in', fromIdx: 0, toIdx: 0, weight: 0.25, weightLabel: '×0.25', color: colors.orange },
  { fromLayer: 'in', fromIdx: 0, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: colors.orange },
  { fromLayer: 'in', fromIdx: 0, toIdx: 2, weight: 0.25, weightLabel: '×0.25', color: colors.orange },
  // Rainfall (idx 1) → H1[0..2]
  { fromLayer: 'in', fromIdx: 1, toIdx: 0, weight: 0.2, weightLabel: '×0.2', color: colors.cobalt },
  { fromLayer: 'in', fromIdx: 1, toIdx: 1, weight: 0.1, weightLabel: '×0.1', color: colors.cobalt },
  { fromLayer: 'in', fromIdx: 1, toIdx: 2, weight: 0.1, weightLabel: '×0.1', color: colors.cobalt },
];

const H1_H2_EDGES: EdgeSpec[] = [
  { fromLayer: 'h1', fromIdx: 0, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: colors.cobalt },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 0, weight: 0.25, weightLabel: '×0.25', color: colors.cobalt },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: colors.cobalt },
  { fromLayer: 'h1', fromIdx: 0, toIdx: 1, weight: 0.25, weightLabel: '×0.25', color: colors.teal },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: colors.teal },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: colors.teal },
];

const H2_OUT_EDGES: EdgeSpec[] = [
  { fromLayer: 'h2', fromIdx: 0, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: colors.green },
  { fromLayer: 'h2', fromIdx: 1, toIdx: 0, weight: 0.75, weightLabel: '×0.75', color: colors.green },
];

// ── Zero-Drift SVG Geometry Helpers ──────────────────────────────────────────

function setTransform(el: Element, x: number, y: number, scale = 1): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

function polarToSvg(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function cubicPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.44
): string {
  const dx = (x2 - x1) * tension;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + dx).toFixed(1)} ${y1.toFixed(1)}, ${(x2 - dx).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function cubicPointAt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
  tension = 0.44
): { x: number; y: number } {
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

function weightToStrokeWidth(w: number): number {
  const mag = Math.abs(w);
  if (mag >= 0.7) return 6.4;
  if (mag >= 0.45) return 5.2;
  if (mag >= 0.24) return 3.6;
  if (mag >= 0.18) return 3.0;
  return 2.3;
}

// ── Shared Sculpted Flow Vector Emblems (Local 0,0) ──────────────────────────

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

// ── Intrinsic Rim-Docked Violet Bias Pill (Locked Style Refinement!) ─────────

interface BiasPillEl {
  group: SVGGElement;
  rect: SVGRectElement;
  label: SVGTextElement;
  baseStrokeWidth: number;
}

function createIntrinsicBiasPill(
  parent: Element,
  text: string,
  compact = true
): BiasPillEl {
  const group = svgEl('g', { class: 'intrinsic-bias-pill' }, parent);
  const w = compact ? 66 : 86;
  const h = compact ? 24 : 30;
  const baseStrokeWidth = compact ? 1.85 : 2.3;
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
      'stroke-width': baseStrokeWidth,
    },
    group
  );
  const label = svgText(
    text,
    {
      x: 0,
      y: compact ? 4.4 : 5.5,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': compact ? 12.5 : 15.5,
      'font-weight': 700,
    },
    group
  );
  return { group, rect, label, baseStrokeWidth };
}

/** Tactile violet pulse on a neuron's docked bias pill */
function pulseBiasPill(
  tl: gsap.core.Timeline,
  pill: BiasPillEl,
  anchorY: number,
  baseScale: number,
  at: number
): void {
  const sProxy = { s: baseScale };
  tl.to(
    pill.rect,
    {
      attr: { fill: VIOLET, 'stroke-width': pill.baseStrokeWidth + 0.6 },
      duration: 0.16,
      ease: 'power2.out',
    },
    at
  )
    .to(pill.label, { attr: { fill: '#FFFFFF' }, duration: 0.14 }, at)
    .to(
      sProxy,
      {
        s: baseScale * 1.16,
        duration: 0.18,
        ease: 'back.out(2.2)',
        onUpdate: () => setTransform(pill.group, 0, anchorY, sProxy.s),
      },
      at
    )
    .to(
      pill.rect,
      {
        attr: { fill: VIOLET_BG, 'stroke-width': pill.baseStrokeWidth },
        duration: 0.34,
        ease: 'power2.out',
      },
      at + 0.32
    )
    .to(pill.label, { attr: { fill: VIOLET }, duration: 0.28 }, at + 0.32)
    .to(
      sProxy,
      {
        s: baseScale,
        duration: 0.34,
        ease: 'power2.out',
        onUpdate: () => setTransform(pill.group, 0, anchorY, sProxy.s),
      },
      at + 0.32
    );
}

// ── Shared Multi-Layer Sculpted Flow Base Stage ──────────────────────────────

interface EdgeRuntime {
  spec: EdgeSpec;
  path: SVGPathElement;
  glowPath?: SVGPathElement;
  corePath?: SVGPathElement;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  baseWidth: number;
}

interface NeuronRuntime {
  spec: NodeSpec;
  group: SVGGElement;
  halo: SVGCircleElement;
  ring: SVGCircleElement;
  idleDot: SVGCircleElement;
  valueText: SVGTextElement;
  biasPill: BiasPillEl;
  ripple?: SVGCircleElement;
  vesselRect?: SVGRectElement;
  isHero?: boolean;
}

interface BaseStage {
  root: SVGGElement;
  defs: SVGDefsElement;
  bgLayer: SVGGElement;
  headersLayer: SVGGElement;
  edgesLayer: SVGGElement;
  nodesLayer: SVGGElement;
  overlayLayer: SVGGElement;

  singleHeader: SVGGElement;
  multiHeaders: SVGGElement;
  headerPips: SVGRectElement[];

  tempNode: SVGGElement;
  rainNode: SVGGElement;
  tempRays: SVGGElement;

  heroInner: SVGGElement;
  heroBiasPill: BiasPillEl;
  w1Lens: SVGGElement;
  w2Lens: SVGGElement;
  singleOutGroup: SVGGElement;
  singleOutPath: SVGPathElement;
  singleOutArrow: SVGPathElement;

  h1Nodes: NeuronRuntime[];
  h2Nodes: NeuronRuntime[];

  yieldNode: SVGGElement;
  yieldHalo: SVGCircleElement;
  yieldRing: SVGCircleElement;
  yieldBiasPill: BiasPillEl;
  yieldMlpLabel: SVGGElement;
  yieldGoodBadge: SVGGElement;
  yieldRipple?: SVGCircleElement;
  yieldVesselRect?: SVGRectElement;
  yieldZeroLine?: SVGLineElement;

  inH1Edges: EdgeRuntime[];
  h1H2Edges: EdgeRuntime[];
  h2OutEdges: EdgeRuntime[];
  survEdgeTemp: EdgeRuntime;
  survEdgeRain: EdgeRuntime;

  morph: {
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
  };

  syncMorph(): void;
  resetToSingle(): void;
  scheduleExpansion(tl: gsap.core.Timeline, startT: number): void;
  startAmbientSun(ambientAnims: gsap.core.Animation[]): void;
}

function buildBaseStage(
  svg: SVGSVGElement,
  prefix: string,
  options: { withVessels?: boolean; withLuminousStreams?: boolean } = {}
): BaseStage {
  const root = svgEl('g', { class: `s21b-${prefix}` }, svg);
  const defs = svgEl('defs', {}, root);
  const shadowId = `${prefix}-shadow`;
  createSoftShadowDef(defs, shadowId);

  const bgLayer = svgEl('g', { class: 'bg-layer' }, root);
  const headersLayer = svgEl('g', { class: 'headers-layer' }, root);
  const edgesLayer = svgEl('g', { class: 'edges-layer' }, root);
  const nodesLayer = svgEl('g', { class: 'nodes-layer' }, root);
  const overlayLayer = svgEl('g', { class: 'overlay-layer' }, root);

  // ── Headers
  const singleHeader = svgEl('g', { class: 'single-header' }, headersLayer);
  svgText(
    'SINGLE NEURON',
    {
      x: 960,
      y: 132,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    singleHeader
  );

  const multiHeaders = svgEl('g', { class: 'multi-headers', opacity: 0 }, headersLayer);
  const colHeaders = [
    { x: LAYOUT.multi.temp.x, text: 'INPUTS' },
    { x: LAYOUT.multi.h1X, text: 'LAYER 1' },
    { x: LAYOUT.multi.h2X, text: 'LAYER 2' },
    { x: LAYOUT.multi.outX, text: 'OUTPUT' },
  ];
  const headerPips: SVGRectElement[] = [];
  colHeaders.forEach((h) => {
    svgText(
      h.text,
      {
        x: h.x,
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
    const pip = svgEl(
      'rect',
      {
        x: h.x - 18,
        y: 160,
        width: 36,
        height: 3.5,
        rx: 2,
        fill: colors.cobalt,
        opacity: 0,
      },
      multiHeaders
    );
    headerPips.push(pip);
  });

  // ── Edges (Built Behind Nodes)
  const makeEdgeRuntime = (
    spec: EdgeSpec,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): EdgeRuntime => {
    const baseWidth = weightToStrokeWidth(spec.weight);
    const d = cubicPath(x1, y1, x2, y2, 0.44);
    const path = svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: spec.color,
        'stroke-width': baseWidth.toFixed(2),
        'stroke-opacity': 0.34,
        'stroke-linecap': 'round',
      },
      edgesLayer
    );

    let glowPath: SVGPathElement | undefined;
    let corePath: SVGPathElement | undefined;
    if (options.withLuminousStreams) {
      glowPath = svgEl(
        'path',
        {
          d,
          fill: 'none',
          stroke: spec.color,
          'stroke-width': (baseWidth + 6.5).toFixed(2),
          'stroke-opacity': 0.16,
          'stroke-linecap': 'round',
          opacity: 0,
        },
        edgesLayer
      );
      corePath = svgEl(
        'path',
        {
          d,
          fill: 'none',
          stroke: spec.color,
          'stroke-width': (baseWidth + 0.6).toFixed(2),
          'stroke-opacity': 0.94,
          'stroke-linecap': 'round',
          opacity: 0,
        },
        edgesLayer
      );
    }

    return { spec, path, glowPath, corePath, x1, y1, x2, y2, baseWidth };
  };

  const inH1Edges: EdgeRuntime[] = IN_H1_EDGES.map((spec) => {
    const src = spec.fromIdx === 0 ? LAYOUT.multi.temp : LAYOUT.multi.rain;
    const dst = H1_SPECS[spec.toIdx];
    const x1 = src.x + 39 * src.s;
    const y1 = src.y;
    const x2 = dst.x - LAYOUT.multi.nodeR - 2;
    const y2 = dst.y;
    return makeEdgeRuntime(spec, x1, y1, x2, y2);
  });

  const survEdgeTemp = inH1Edges[1]; // Temp (0) -> H1-1 (1)
  const survEdgeRain = inH1Edges[4]; // Rain (1) -> H1-1 (1)

  const h1H2Edges: EdgeRuntime[] = H1_H2_EDGES.map((spec) => {
    const src = H1_SPECS[spec.fromIdx];
    const dst = H2_SPECS[spec.toIdx];
    return makeEdgeRuntime(
      spec,
      src.x + LAYOUT.multi.nodeR + 2,
      src.y,
      dst.x - LAYOUT.multi.nodeR - 2,
      dst.y
    );
  });

  const h2OutEdges: EdgeRuntime[] = H2_OUT_EDGES.map((spec) => {
    const src = H2_SPECS[spec.fromIdx];
    return makeEdgeRuntime(
      spec,
      src.x + LAYOUT.multi.nodeR + 2,
      src.y,
      LAYOUT.multi.outX - LAYOUT.multi.outR - 2,
      LAYOUT.multi.outY
    );
  });

  // Single-Neuron Output Arrow (Hero -> Yield during Stage 1 only)
  const singleOutGroup = svgEl('g', { class: 'single-out-arrow' }, edgesLayer);
  const singleOutPath = svgEl(
    'path',
    {
      d: `M ${LAYOUT.single.hero.x + 98} 530 L ${LAYOUT.single.out.x - 58} 530`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    },
    singleOutGroup
  );
  const singleOutArrow = svgEl(
    'path',
    {
      d: `M ${LAYOUT.single.out.x - 71} 520 L ${LAYOUT.single.out.x - 56} 530 L ${LAYOUT.single.out.x - 71} 540`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    singleOutGroup
  );
  svgText(
    '+4 > 0',
    {
      x: (LAYOUT.single.hero.x + 98 + LAYOUT.single.out.x - 58) / 2,
      y: 512,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
    },
    singleOutGroup
  );

  // ── Input Nodes (Temperature & Rainfall)
  const tempNode = svgEl('g', { class: 'node-temp' }, nodesLayer);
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
  svgText(
    'Temperature',
    {
      x: -66,
      y: -5,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  svgText(
    '24 °C',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    tempNode
  );

  const rainNode = svgEl('g', { class: 'node-rain' }, nodesLayer);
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
  svgText(
    'Rainfall',
    {
      x: -66,
      y: -5,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  svgText(
    '70 mm',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    rainNode
  );

  // ── Helper to Build Hidden Neurons (with Intrinsic Rim-Docked Bias Pill)
  const buildNeuron = (
    spec: NodeSpec,
    isHero: boolean,
    fillTint: string
  ): { runtime: NeuronRuntime; heroInner?: SVGGElement } => {
    const group = svgEl('g', { class: `neuron-${spec.id}` }, nodesLayer);
    const r = isHero ? LAYOUT.single.hero.r : LAYOUT.multi.nodeR;

    let ripple: SVGCircleElement | undefined;
    if (options.withVessels) {
      ripple = svgEl(
        'circle',
        {
          cx: 0,
          cy: 0,
          r: LAYOUT.multi.nodeR,
          fill: 'none',
          stroke: colors.cobalt,
          'stroke-width': 2.2,
          opacity: 0,
        },
        group
      );
    }

    const halo = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: isHero ? r + 24 : r + 11,
        fill: isHero ? colors.greenSoft : VIOLET_SOFT,
      },
      group
    );

    const ring = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r,
        fill: '#FFFFFF',
        stroke: isHero ? colors.green : colors.borderStrong,
        'stroke-width': isHero ? 3.0 : 2.3,
        filter: `url(#${shadowId})`,
      },
      group
    );

    let vesselRect: SVGRectElement | undefined;
    if (options.withVessels) {
      const clipId = `${prefix}-clip-${spec.id}`;
      const cp = svgEl('clipPath', { id: clipId }, defs);
      svgEl('circle', { cx: 0, cy: 0, r: LAYOUT.multi.nodeR - 2.5 }, cp);
      const clipG = svgEl('g', { 'clip-path': `url(#${clipId})` }, group);
      vesselRect = svgEl(
        'rect',
        {
          x: -LAYOUT.multi.nodeR,
          y: LAYOUT.multi.nodeR + 2,
          width: LAYOUT.multi.nodeR * 2,
          height: LAYOUT.multi.nodeR * 2,
          fill: fillTint,
          opacity: 0,
        },
        clipG
      );
    }

    // Idle core dot (shown after expansion before propagation reaches this neuron)
    const idleDot = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 5.5,
        fill: colors.textSubtle,
        opacity: isHero ? 0 : 1,
      },
      group
    );

    // Expanded computed value text (centered inside r=44 circle)
    const valueText = svgText(
      spec.outputLabel,
      {
        x: 0,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 700,
        opacity: 0,
      },
      group
    );

    // Single-neuron detailed interior (Hero only!)
    let heroInner: SVGGElement | undefined;
    if (isHero) {
      heroInner = svgEl('g', { class: 'hero-inner' }, group);
      svgEl(
        'circle',
        {
          cx: 0,
          cy: 0,
          r: 78,
          fill: 'none',
          stroke: colors.border,
          'stroke-width': 1.5,
          'stroke-dasharray': '4 6',
        },
        heroInner
      );
      svgText(
        'Σ',
        {
          x: 0,
          y: -41,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.ui,
          'font-size': 22,
          'font-weight': 600,
        },
        heroInner
      );
      svgText(
        '+12',
        {
          x: -42,
          y: -5,
          'text-anchor': 'middle',
          fill: colors.orange,
          'font-family': fonts.mono,
          'font-size': 18,
          'font-weight': 600,
        },
        heroInner
      );
      svgText(
        '+7',
        {
          x: 2,
          y: -5,
          'text-anchor': 'middle',
          fill: colors.cobalt,
          'font-family': fonts.mono,
          'font-size': 18,
          'font-weight': 600,
        },
        heroInner
      );
      svgText(
        '−15',
        {
          x: 44,
          y: -5,
          'text-anchor': 'middle',
          fill: VIOLET,
          'font-family': fonts.mono,
          'font-size': 18,
          'font-weight': 600,
        },
        heroInner
      );
      svgEl(
        'line',
        {
          x1: -48,
          y1: 11,
          x2: 48,
          y2: 11,
          stroke: colors.borderStrong,
          'stroke-width': 1.6,
        },
        heroInner
      );
      svgText(
        '+4',
        {
          x: 0,
          y: 51,
          'text-anchor': 'middle',
          fill: colors.green,
          'font-family': fonts.mono,
          'font-size': 40,
          'font-weight': 700,
        },
        heroInner
      );
    }

    // Intrinsic Rim-Docked Violet Bias Pill (bolted onto the neuron's top rim!)
    const biasPill = createIntrinsicBiasPill(group, spec.biasLabel, !isHero);
    setTransform(biasPill.group, 0, -r, 1);

    setTransform(group, spec.x, spec.y, 1);

    return {
      runtime: {
        spec,
        group,
        halo,
        ring,
        idleDot,
        valueText,
        biasPill,
        ripple,
        vesselRect,
        isHero,
      },
      heroInner,
    };
  };

  let heroInner!: SVGGElement;
  let heroBiasPill!: BiasPillEl;

  const h1Nodes: NeuronRuntime[] = H1_SPECS.map((spec, idx) => {
    const isHero = idx === LAYOUT.multi.heroH1Idx;
    const built = buildNeuron(spec, isHero, COBALT_FILL);
    if (isHero) {
      heroInner = built.heroInner!;
      heroBiasPill = built.runtime.biasPill;
    }
    return built.runtime;
  });

  const h2Nodes: NeuronRuntime[] = H2_SPECS.map(
    (spec) => buildNeuron(spec, false, TEAL_FILL).runtime
  );

  // ── Yield Output Neuron (also has its own Intrinsic Bias Pill!)
  const yieldNode = svgEl('g', { class: 'node-yield' }, nodesLayer);

  let yieldRipple: SVGCircleElement | undefined;
  if (options.withVessels) {
    yieldRipple = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: LAYOUT.multi.outR,
        fill: 'none',
        stroke: colors.green,
        'stroke-width': 2.4,
        opacity: 0,
      },
      yieldNode
    );
  }

  const yieldHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 64, fill: colors.greenSoft },
    yieldNode
  );
  const yieldRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: LAYOUT.multi.outR,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.8,
      filter: `url(#${shadowId})`,
    },
    yieldNode
  );

  let yieldVesselRect: SVGRectElement | undefined;
  let yieldZeroLine: SVGLineElement | undefined;
  if (options.withVessels) {
    const outClipId = `${prefix}-clip-out`;
    const cp = svgEl('clipPath', { id: outClipId }, defs);
    svgEl('circle', { cx: 0, cy: 0, r: LAYOUT.multi.outR - 2.5 }, cp);
    const clipG = svgEl('g', { 'clip-path': `url(#${outClipId})` }, yieldNode);
    yieldVesselRect = svgEl(
      'rect',
      {
        x: -LAYOUT.multi.outR,
        y: LAYOUT.multi.outR + 2,
        width: LAYOUT.multi.outR * 2,
        height: LAYOUT.multi.outR * 2,
        fill: GREEN_FILL,
        opacity: 0,
      },
      clipG
    );
    yieldZeroLine = svgEl(
      'line',
      {
        x1: -LAYOUT.multi.outR + 8,
        y1: 10,
        x2: LAYOUT.multi.outR - 8,
        y2: 10,
        stroke: colors.borderStrong,
        'stroke-width': 1.4,
        'stroke-dasharray': '3 4',
        opacity: 0,
      },
      clipG
    );
  }

  drawSproutMark(yieldNode, 1.12);

  // Intrinsic bias pill on Output Yield neuron (appears once expanded)
  const yieldBiasPill = createIntrinsicBiasPill(yieldNode, OUT_SPEC.biasLabel, true);
  setTransform(yieldBiasPill.group, 0, -LAYOUT.multi.outR, 1);

  const yieldMlpLabel = svgEl('g', { opacity: 0 }, yieldNode);
  svgText(
    'Yield',
    {
      x: 70,
      y: -4,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldMlpLabel
  );
  svgText(
    'Good / Poor',
    {
      x: 70,
      y: 24,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 500,
    },
    yieldMlpLabel
  );

  const yieldGoodBadge = svgEl('g', {}, yieldNode);
  svgEl(
    'rect',
    {
      x: -70,
      y: 66,
      width: 140,
      height: 36,
      rx: 18,
      fill: colors.green,
    },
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

  // ── Single-Neuron Weight Lenses (Stage 1 only)
  const w1Pos = cubicPointAt(
    LAYOUT.single.temp.x + 41,
    LAYOUT.single.temp.y,
    LAYOUT.single.hero.x - 94,
    LAYOUT.single.hero.y - 26,
    0.48,
    0.44
  );
  const w1Lens = svgEl('g', { class: 'single-w1-lens' }, overlayLayer);
  setTransform(w1Lens, w1Pos.x, w1Pos.y, 1);
  svgEl(
    'rect',
    {
      x: -64,
      y: -23,
      width: 128,
      height: 46,
      rx: 23,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.3,
      filter: `url(#${shadowId})`,
    },
    w1Lens
  );
  svgText(
    'w₁ = +0.5',
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
    },
    w1Lens
  );

  const w2Pos = cubicPointAt(
    LAYOUT.single.rain.x + 41,
    LAYOUT.single.rain.y,
    LAYOUT.single.hero.x - 94,
    LAYOUT.single.hero.y + 26,
    0.48,
    0.44
  );
  const w2Lens = svgEl('g', { class: 'single-w2-lens' }, overlayLayer);
  setTransform(w2Lens, w2Pos.x, w2Pos.y, 1);
  svgEl(
    'rect',
    {
      x: -64,
      y: -23,
      width: 128,
      height: 46,
      rx: 23,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.3,
      filter: `url(#${shadowId})`,
    },
    w2Lens
  );
  svgText(
    'w₂ = +0.1',
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
    },
    w2Lens
  );

  // ── Morph Proxy & Synchronizer (Zero-Drift!)
  const morph = {
    tx: LAYOUT.single.temp.x as number,
    ty: LAYOUT.single.temp.y as number,
    ts: LAYOUT.single.temp.s as number,
    rx: LAYOUT.single.rain.x as number,
    ry: LAYOUT.single.rain.y as number,
    rs: LAYOUT.single.rain.s as number,
    nx: LAYOUT.single.hero.x as number,
    ny: LAYOUT.single.hero.y as number,
    nr: LAYOUT.single.hero.r as number,
    yx: LAYOUT.single.out.x as number,
    yy: LAYOUT.single.out.y as number,
    ys: LAYOUT.single.out.s as number,
  };

  const heroRuntime = h1Nodes[LAYOUT.multi.heroH1Idx];

  const syncMorph = () => {
    setTransform(tempNode, morph.tx, morph.ty, morph.ts);
    setTransform(rainNode, morph.rx, morph.ry, morph.rs);
    setTransform(heroRuntime.group, morph.nx, morph.ny, 1);

    heroRuntime.ring.setAttribute('r', morph.nr.toFixed(2));
    const haloExtra = 11 + ((morph.nr - LAYOUT.multi.nodeR) / (92 - LAYOUT.multi.nodeR)) * 13;
    heroRuntime.halo.setAttribute('r', (morph.nr + haloExtra).toFixed(2));

    // Keep intrinsic bias pill smoothly riding the top rim of the hero neuron!
    const biasScale =
      0.77 + ((morph.nr - LAYOUT.multi.nodeR) / (92 - LAYOUT.multi.nodeR)) * 0.23;
    setTransform(heroBiasPill.group, 0, -morph.nr, biasScale);

    setTransform(yieldNode, morph.yx, morph.yy, morph.ys);

    const tStartX = morph.tx + 39 * morph.ts;
    const rStartX = morph.rx + 39 * morph.rs;
    const nEndX = morph.nx - morph.nr - 2;
    const spread = Math.max(0, ((morph.nr - LAYOUT.multi.nodeR) / (92 - LAYOUT.multi.nodeR)) * 26);

    const dT = cubicPath(tStartX, morph.ty, nEndX, morph.ny - spread, 0.44);
    const dR = cubicPath(rStartX, morph.ry, nEndX, morph.ny + spread, 0.44);
    survEdgeTemp.path.setAttribute('d', dT);
    survEdgeRain.path.setAttribute('d', dR);
    survEdgeTemp.glowPath?.setAttribute('d', dT);
    survEdgeTemp.corePath?.setAttribute('d', dT);
    survEdgeRain.glowPath?.setAttribute('d', dR);
    survEdgeRain.corePath?.setAttribute('d', dR);
  };

  const resetToSingle = () => {
    morph.tx = LAYOUT.single.temp.x;
    morph.ty = LAYOUT.single.temp.y;
    morph.ts = LAYOUT.single.temp.s;
    morph.rx = LAYOUT.single.rain.x;
    morph.ry = LAYOUT.single.rain.y;
    morph.rs = LAYOUT.single.rain.s;
    morph.nx = LAYOUT.single.hero.x;
    morph.ny = LAYOUT.single.hero.y;
    morph.nr = LAYOUT.single.hero.r;
    morph.yx = LAYOUT.single.out.x;
    morph.yy = LAYOUT.single.out.y;
    morph.ys = LAYOUT.single.out.s;
    syncMorph();

    gsap.set(singleHeader, { opacity: 1 });
    gsap.set(multiHeaders, { opacity: 0 });
    headerPips.forEach((p) => gsap.set(p, { opacity: 0 }));

    gsap.set([tempNode, rainNode, heroRuntime.group, yieldNode], { opacity: 1 });
    gsap.set([w1Lens, w2Lens, singleOutGroup, heroInner, yieldGoodBadge], { opacity: 1 });
    gsap.set(yieldMlpLabel, { opacity: 0 });
    gsap.set(yieldBiasPill.group, { opacity: 0 });
    setTransform(yieldBiasPill.group, 0, -LAYOUT.multi.outR, 0.72);
    gsap.set(yieldHalo, { attr: { r: 64, fill: colors.greenSoft } });
    gsap.set(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 2.8 } });
    if (yieldVesselRect) {
      gsap.set(yieldVesselRect, { opacity: 0, attr: { y: LAYOUT.multi.outR + 2 } });
    }
    if (yieldZeroLine) gsap.set(yieldZeroLine, { opacity: 0 });
    if (yieldRipple) gsap.set(yieldRipple, { opacity: 0, attr: { r: LAYOUT.multi.outR } });

    // Hero neuron starts settled (green ring, interior sum visible)
    gsap.set(heroRuntime.ring, { attr: { stroke: colors.green, 'stroke-width': 3.0 } });
    gsap.set(heroRuntime.halo, { attr: { fill: colors.greenSoft } });
    gsap.set(heroRuntime.idleDot, { opacity: 0 });
    gsap.set(heroRuntime.valueText, { opacity: 0, attr: { fill: colors.textPrimary } });
    gsap.set(heroBiasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 2.3 } });
    gsap.set(heroBiasPill.label, { attr: { fill: VIOLET } });
    if (heroRuntime.vesselRect) {
      gsap.set(heroRuntime.vesselRect, { opacity: 0, attr: { y: LAYOUT.multi.nodeR + 2 } });
    }
    if (heroRuntime.ripple) {
      gsap.set(heroRuntime.ripple, { opacity: 0, attr: { r: LAYOUT.multi.nodeR } });
    }

    // Sibling H1 and H2 nodes hidden initially
    const newNeurons = [h1Nodes[0], h1Nodes[2], ...h2Nodes];
    newNeurons.forEach((n) => {
      setTransform(n.group, n.spec.x, n.spec.y, 0.6);
      gsap.set(n.group, { opacity: 0 });
      gsap.set(n.idleDot, { opacity: 1 });
      gsap.set(n.valueText, { opacity: 0, attr: { fill: colors.textPrimary } });
      gsap.set(n.ring, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.3 } });
      gsap.set(n.halo, { attr: { fill: VIOLET_SOFT, r: LAYOUT.multi.nodeR + 11 } });
      setTransform(n.biasPill.group, 0, -LAYOUT.multi.nodeR, 1);
      gsap.set(n.biasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.85 } });
      gsap.set(n.biasPill.label, { attr: { fill: VIOLET } });
      if (n.vesselRect) {
        gsap.set(n.vesselRect, { opacity: 0, attr: { y: LAYOUT.multi.nodeR + 2 } });
      }
      if (n.ripple) {
        gsap.set(n.ripple, { opacity: 0, attr: { r: LAYOUT.multi.nodeR } });
      }
    });

    // Surviving 2 edges stay visible and continuous (no dasharray!)
    [survEdgeTemp, survEdgeRain].forEach((e) => {
      e.path.style.strokeDasharray = 'none';
      e.path.style.strokeDashoffset = '0';
      gsap.set(e.path, {
        opacity: 1,
        attr: { 'stroke-width': e.baseWidth.toFixed(2), 'stroke-opacity': 0.82 },
      });
    });

    // All newly expanding edges prepped for stroke draw
    const expandingEdges = [
      inH1Edges[0],
      inH1Edges[2],
      inH1Edges[3],
      inH1Edges[5],
      ...h1H2Edges,
      ...h2OutEdges,
    ];
    expandingEdges.forEach((e) => {
      gsap.set(e.path, {
        opacity: 1,
        attr: { 'stroke-width': e.baseWidth.toFixed(2), 'stroke-opacity': 0.34 },
      });
      prepStrokeDraw(e.path);
    });

    // Reset luminous stream overlays if present
    [...inH1Edges, ...h1H2Edges, ...h2OutEdges].forEach((e) => {
      if (e.glowPath) {
        gsap.set(e.glowPath, { opacity: 0 });
        prepStrokeDraw(e.glowPath);
      }
      if (e.corePath) {
        gsap.set(e.corePath, { opacity: 0 });
        prepStrokeDraw(e.corePath);
      }
    });
  };

  const scheduleExpansion = (tl: gsap.core.Timeline, startT: number) => {
    // 1. Retire single-neuron-only decorations smoothly
    tl.to(
      [w1Lens, w2Lens, singleOutGroup, singleHeader, heroInner, yieldGoodBadge],
      { opacity: 0, duration: 0.42, ease: 'power2.out' },
      startT
    );

    // 2. Morph Temp, Rain, Hero Neuron (92 -> 44 into H1-1), and Yield into multi-layer coordinates
    tl.to(
      morph,
      {
        tx: LAYOUT.multi.temp.x,
        ty: LAYOUT.multi.temp.y,
        ts: LAYOUT.multi.temp.s,
        rx: LAYOUT.multi.rain.x,
        ry: LAYOUT.multi.rain.y,
        rs: LAYOUT.multi.rain.s,
        nx: H1_SPECS[1].x,
        ny: H1_SPECS[1].y,
        nr: LAYOUT.multi.nodeR,
        yx: LAYOUT.multi.outX,
        yy: LAYOUT.multi.outY,
        ys: LAYOUT.multi.outS,
        duration: 1.05,
        ease: 'power3.inOut',
        onUpdate: syncMorph,
      },
      startT + 0.14
    )
      // Settle Hero neuron & Yield into calm neutral ready state before propagation begins
      .to(
        heroRuntime.ring,
        { attr: { stroke: colors.borderStrong, 'stroke-width': 2.3 }, duration: 0.55 },
        startT + 0.4
      )
      .to(heroRuntime.halo, { attr: { fill: VIOLET_SOFT }, duration: 0.55 }, startT + 0.4)
      .to(heroRuntime.idleDot, { opacity: 1, duration: 0.35 }, startT + 0.72)
      .to(
        [survEdgeTemp.path, survEdgeRain.path],
        { attr: { 'stroke-opacity': 0.34 }, duration: 0.6 },
        startT + 0.4
      )
      .to(yieldRing, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.4 }, duration: 0.5 }, startT + 0.45)
      .to(yieldHalo, { attr: { r: 58, fill: colors.greenSoft }, duration: 0.5 }, startT + 0.45);

    // 3. Bloom sibling Layer 1 neurons & their incoming edges
    const newInH1 = [inH1Edges[0], inH1Edges[2], inH1Edges[3], inH1Edges[5]];
    tl.to(
      newInH1.map((e) => e.path),
      { strokeDashoffset: 0, duration: 0.62, stagger: 0.04, ease: 'power2.inOut' },
      startT + 0.65
    );

    [h1Nodes[0], h1Nodes[2]].forEach((n, idx) => {
      const sp = { s: 0.62 };
      const t = startT + 0.78 + idx * 0.1;
      tl.to(n.group, { opacity: 1, duration: 0.38, ease: 'power2.out' }, t);
      tl.to(
        sp,
        {
          s: 1,
          duration: 0.48,
          ease: 'back.out(1.6)',
          onUpdate: () => setTransform(n.group, n.spec.x, n.spec.y, sp.s),
        },
        t
      );
    });

    // 4. Draw H1 -> H2 edges & bloom Layer 2 neurons
    tl.to(
      h1H2Edges.map((e) => e.path),
      { strokeDashoffset: 0, duration: 0.62, stagger: 0.035, ease: 'power2.inOut' },
      startT + 0.96
    );
    h2Nodes.forEach((n, idx) => {
      const sp = { s: 0.62 };
      const t = startT + 1.12 + idx * 0.1;
      tl.to(n.group, { opacity: 1, duration: 0.38, ease: 'power2.out' }, t);
      tl.to(
        sp,
        {
          s: 1,
          duration: 0.48,
          ease: 'back.out(1.6)',
          onUpdate: () => setTransform(n.group, n.spec.x, n.spec.y, sp.s),
        },
        t
      );
    });

    // 5. Draw H2 -> Yield edges, reveal Yield intrinsic bias pill & column headers
    tl.to(
      h2OutEdges.map((e) => e.path),
      { strokeDashoffset: 0, duration: 0.55, stagger: 0.06, ease: 'power2.inOut' },
      startT + 1.32
    );

    const ybProxy = { s: 0.72 };
    tl.to(yieldBiasPill.group, { opacity: 1, duration: 0.35 }, startT + 1.44)
      .to(
        ybProxy,
        {
          s: 1,
          duration: 0.42,
          ease: 'back.out(1.8)',
          onUpdate: () => setTransform(yieldBiasPill.group, 0, -LAYOUT.multi.outR, ybProxy.s),
        },
        startT + 1.44
      )
      .to(yieldMlpLabel, { opacity: 1, duration: 0.42, ease: 'power2.out' }, startT + 1.42)
      .to(multiHeaders, { opacity: 1, duration: 0.45, ease: 'power2.out' }, startT + 1.45);

    // Clear strokeDasharray on all base edges after draw completes so resizing/opacity stays clean
    tl.call(
      () => {
        [...inH1Edges, ...h1H2Edges, ...h2OutEdges].forEach((e) => {
          e.path.style.strokeDasharray = 'none';
          e.path.style.strokeDashoffset = '0';
        });
      },
      undefined,
      startT + 1.98
    );
  };

  const startAmbientSun = (ambientAnims: gsap.core.Animation[]) => {
    const sunRot = { deg: 0 };
    ambientAnims.push(
      gsap.to(sunRot, {
        deg: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        onUpdate: () => tempRays.setAttribute('transform', `rotate(${sunRot.deg.toFixed(2)})`),
      })
    );
  };

  return {
    root,
    defs,
    bgLayer,
    headersLayer,
    edgesLayer,
    nodesLayer,
    overlayLayer,
    singleHeader,
    multiHeaders,
    headerPips,
    tempNode,
    rainNode,
    tempRays,
    heroInner,
    heroBiasPill,
    w1Lens,
    w2Lens,
    singleOutGroup,
    singleOutPath,
    singleOutArrow,
    h1Nodes,
    h2Nodes,
    yieldNode,
    yieldHalo,
    yieldRing,
    yieldBiasPill,
    yieldMlpLabel,
    yieldGoodBadge,
    yieldRipple,
    yieldVesselRect,
    yieldZeroLine,
    inH1Edges,
    h1H2Edges,
    h2OutEdges,
    survEdgeTemp,
    survEdgeRain,
    morph,
    syncMorph,
    resetToSingle,
    scheduleExpansion,
    startAmbientSun,
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT A — Neuron Spotlight (Selective Fan-In Focus → Calm Layer Cascade)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderNeuronSpotlight(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const stage = buildBaseStage(svg, 's21b-a');
  const { overlayLayer, edgesLayer } = stage;

  // Compact weight badges & whisper equation pill (only shown on spotlighted neuron!)
  function createInlineWeightTag(text: string, color: string) {
    const g = svgEl('g', { opacity: 0 }, overlayLayer);
    svgEl(
      'rect',
      {
        x: -31,
        y: -13,
        width: 62,
        height: 26,
        rx: 13,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 1.9,
      },
      g
    );
    svgText(
      text,
      {
        x: 0,
        y: 4.5,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 600,
      },
      g
    );
    return g;
  }

  function createWhisperEquation(text: string, accent: string) {
    const g = svgEl('g', { opacity: 0 }, overlayLayer);
    const w = Math.max(150, text.length * 9.8 + 26);
    svgEl(
      'rect',
      {
        x: -w / 2,
        y: -16,
        width: w,
        height: 32,
        rx: 16,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
        filter: 'url(#s21b-a-shadow)',
      },
      g
    );
    svgText(
      text,
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.mono,
        'font-size': 14.5,
        'font-weight': 600,
      },
      g
    );
    return g;
  }

  // Spotlight tags for H1-0 (top)
  const h1SpotEdges = [stage.inH1Edges[0], stage.inH1Edges[3]];
  const h1SpotTags = h1SpotEdges.map((e, i) => {
    const t = i === 0 ? 0.5 : 0.44;
    const pt = cubicPointAt(e.x1, e.y1, e.x2, e.y2, t, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, e.spec.color);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const h1SpotEq = createWhisperEquation(H1_SPECS[0].equation, colors.textPrimary);
  setTransform(h1SpotEq, H1_SPECS[0].x, H1_SPECS[0].y - 84, 1);

  // Spotlight tags for H2-0 (top)
  const h2SpotEdges = stage.h1H2Edges.slice(0, 3);
  const h2SpotTags = h2SpotEdges.map((e, i) => {
    const t = i === 1 ? 0.52 : 0.46;
    const pt = cubicPointAt(e.x1, e.y1, e.x2, e.y2, t, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, e.spec.color);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const h2SpotEq = createWhisperEquation(H2_SPECS[0].equation, colors.textPrimary);
  setTransform(h2SpotEq, H2_SPECS[0].x, H2_SPECS[0].y - 84, 1);

  // Spotlight tags for Yield Output
  const outSpotTags = stage.h2OutEdges.map((e) => {
    const pt = cubicPointAt(e.x1, e.y1, e.x2, e.y2, 0.48, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, e.spec.color);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const outSpotEq = createWhisperEquation(`${OUT_SPEC.equation}  > 0`, colors.green);
  setTransform(outSpotEq, OUT_SPEC.x, OUT_SPEC.y - 90, 1);

  // Reusable smooth pulse dots (one per edge)
  const allEdges = [...stage.inH1Edges, ...stage.h1H2Edges, ...stage.h2OutEdges];
  const pulseDots = allEdges.map((e) => ({
    edge: e,
    dot: svgEl(
      'circle',
      {
        r: Math.max(4.5, e.baseWidth * 0.95),
        fill: e.spec.color,
        stroke: '#FFFFFF',
        'stroke-width': 2,
        opacity: 0,
      },
      overlayLayer
    ),
  }));

  // Subtle ambient white dots over edges at rest
  const ambientDotPaths = allEdges.map((e) =>
    svgEl(
      'path',
      {
        d: cubicPath(e.x1, e.y1, e.x2, e.y2, 0.44),
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': Math.max(1.8, e.baseWidth * 0.46),
        'stroke-dasharray': '1 26',
        'stroke-linecap': 'round',
        opacity: 0,
      },
      edgesLayer
    )
  );

  const glidePulse = (tl: gsap.core.Timeline, edge: EdgeRuntime, at: number, dur = 0.72) => {
    const item = pulseDots.find((p) => p.edge === edge)!;
    const prog = { t: 0 };
    const sync = () => {
      const pt = cubicPointAt(edge.x1, edge.y1, edge.x2, edge.y2, prog.t, 0.44);
      item.dot.setAttribute('cx', pt.x.toFixed(1));
      item.dot.setAttribute('cy', pt.y.toFixed(1));
    };
    tl.call(
      () => {
        prog.t = 0;
        sync();
      },
      undefined,
      at
    )
      .to(item.dot, { opacity: 1, duration: 0.12 }, at)
      .to(prog, { t: 1, duration: dur, ease: 'power2.inOut', onUpdate: sync }, at)
      .to(item.dot, { opacity: 0, duration: 0.14 }, at + dur - 0.12);
  };

  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) ambientAnims.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();
    stage.resetToSingle();
    setCaption(CAPTION_SINGLE);

    gsap.set([...h1SpotTags, h1SpotEq, ...h2SpotTags, h2SpotEq, ...outSpotTags, outSpotEq], {
      opacity: 0,
    });
    pulseDots.forEach((p) => gsap.set(p.dot, { opacity: 0 }));
    ambientDotPaths.forEach((p) => gsap.set(p, { opacity: 0, strokeDashoffset: 0 }));

    mainTl = gsap.timeline();

    // ── Stage 1 (0.0s – 2.2s): Settled single neuron; gentle pulse on intrinsic bias pill
    pulseBiasPill(mainTl, stage.heroBiasPill, -LAYOUT.single.hero.r, 1, 0.85);

    // ── Stage 2 (2.2s – 4.35s): Expand to 2 → 3 → 2 → 1
    mainTl.call(() => setCaption(CAPTION_EXPAND), undefined, 2.2);
    stage.scheduleExpansion(mainTl, 2.25);

    // ── Stage 3a (4.45s – 7.1s): Spotlight Representative Neuron H1-0
    mainTl.call(() => setCaption(CAPTION_L1_SPOTLIGHT), undefined, 4.45);
    mainTl.to(stage.headerPips[1], { opacity: 1, duration: 0.35 }, 4.5);

    // Dim everything except Temp, Rain, H1-0, and H1-0's 2 incoming edges
    const nonH10Edges = allEdges.filter((e) => e !== stage.inH1Edges[0] && e !== stage.inH1Edges[3]);
    mainTl
      .to(
        nonH10Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.11 }, duration: 0.45, ease: 'power2.out' },
        4.55
      )
      .to(
        [stage.h1Nodes[1].group, stage.h1Nodes[2].group, stage.h2Nodes[0].group, stage.h2Nodes[1].group, stage.yieldNode],
        { opacity: 0.22, duration: 0.45, ease: 'power2.out' },
        4.55
      )
      .to(
        h1SpotEdges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.92 }, duration: 0.4, ease: 'power2.out' },
        4.58
      )
      .to(h1SpotTags, { opacity: 1, duration: 0.32, stagger: 0.08, ease: 'power2.out' }, 4.78);

    glidePulse(mainTl, stage.inH1Edges[0], 4.98, 0.78);
    glidePulse(mainTl, stage.inH1Edges[3], 5.14, 0.78);

    // Bias pill pulses on H1-0 → equation appears → H1-0 lights up with +8
    pulseBiasPill(mainTl, stage.h1Nodes[0].biasPill, -LAYOUT.multi.nodeR, 1, 5.75);
    mainTl
      .to(h1SpotEq, { opacity: 1, duration: 0.34, ease: 'power2.out' }, 5.82)
      .to(stage.h1Nodes[0].idleDot, { opacity: 0, duration: 0.2 }, 5.88)
      .to(stage.h1Nodes[0].valueText, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 5.95)
      .to(
        stage.h1Nodes[0].ring,
        { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.35 },
        5.92
      )
      .to(stage.h1Nodes[0].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.35 }, 5.92);

    // ── Stage 3b (6.95s – 8.6s): Open spotlight to sibling Layer 1 neurons (H1-1, H1-2)
    mainTl
      .to([...h1SpotTags, h1SpotEq], { opacity: 0, duration: 0.32 }, 6.9)
      .to(
        [stage.h1Nodes[1].group, stage.h1Nodes[2].group],
        { opacity: 1, duration: 0.38, ease: 'power2.out' },
        6.98
      )
      .to(
        [stage.inH1Edges[1].path, stage.inH1Edges[4].path, stage.inH1Edges[2].path, stage.inH1Edges[5].path],
        { attr: { 'stroke-opacity': 0.82 }, duration: 0.38 },
        7.0
      );

    // Cascade into H1-1 (+4)
    glidePulse(mainTl, stage.inH1Edges[1], 7.12, 0.65);
    glidePulse(mainTl, stage.inH1Edges[4], 7.22, 0.65);
    pulseBiasPill(mainTl, stage.h1Nodes[1].biasPill, -LAYOUT.multi.nodeR, 0.77, 7.72);
    mainTl
      .to(stage.h1Nodes[1].idleDot, { opacity: 0, duration: 0.18 }, 7.78)
      .to(stage.h1Nodes[1].valueText, { opacity: 1, duration: 0.3 }, 7.82)
      .to(
        stage.h1Nodes[1].ring,
        { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.32 },
        7.8
      )
      .to(stage.h1Nodes[1].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.32 }, 7.8);

    // Cascade into H1-2 (+6)
    glidePulse(mainTl, stage.inH1Edges[2], 7.38, 0.68);
    glidePulse(mainTl, stage.inH1Edges[5], 7.48, 0.68);
    pulseBiasPill(mainTl, stage.h1Nodes[2].biasPill, -LAYOUT.multi.nodeR, 1, 8.02);
    mainTl
      .to(stage.h1Nodes[2].idleDot, { opacity: 0, duration: 0.18 }, 8.08)
      .to(stage.h1Nodes[2].valueText, { opacity: 1, duration: 0.3 }, 8.12)
      .to(
        stage.h1Nodes[2].ring,
        { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.32 },
        8.1
      )
      .to(stage.h1Nodes[2].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.32 }, 8.1);

    // ── Stage 4 (8.8s – 12.1s): Layer 1 outputs become Layer 2 inputs (Spotlight H2-0 → Cascade H2-1)
    mainTl.call(() => setCaption(CAPTION_L2), undefined, 8.75);
    mainTl
      .to(stage.headerPips[1], { opacity: 0, duration: 0.25 }, 8.75)
      .to(stage.headerPips[2], { opacity: 1, duration: 0.32 }, 8.85)
      .to(
        stage.inH1Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.16 }, duration: 0.42 },
        8.85
      )
      .to(stage.h2Nodes[0].group, { opacity: 1, duration: 0.4 }, 8.85)
      .to(
        h2SpotEdges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.9 }, duration: 0.4 },
        8.9
      )
      .to(h2SpotTags, { opacity: 1, duration: 0.3, stagger: 0.06 }, 9.05);

    h2SpotEdges.forEach((e, idx) => glidePulse(mainTl!, e, 9.2 + idx * 0.12, 0.72));
    pulseBiasPill(mainTl, stage.h2Nodes[0].biasPill, -LAYOUT.multi.nodeR, 1, 9.95);
    mainTl
      .to(h2SpotEq, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 10.02)
      .to(stage.h2Nodes[0].idleDot, { opacity: 0, duration: 0.18 }, 10.06)
      .to(stage.h2Nodes[0].valueText, { opacity: 1, duration: 0.3 }, 10.12)
      .to(
        stage.h2Nodes[0].ring,
        { attr: { stroke: colors.teal, 'stroke-width': 2.8 }, duration: 0.34 },
        10.1
      )
      .to(stage.h2Nodes[0].halo, { attr: { fill: 'rgba(13, 148, 136, 0.1)' }, duration: 0.34 }, 10.1);

    // Cascade to H2-1 (+4)
    const h21Edges = stage.h1H2Edges.slice(3);
    mainTl
      .to([...h2SpotTags, h2SpotEq], { opacity: 0, duration: 0.3 }, 10.95)
      .to(stage.h2Nodes[1].group, { opacity: 1, duration: 0.36 }, 11.0)
      .to(
        h21Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.85 }, duration: 0.36 },
        11.02
      );

    h21Edges.forEach((e, idx) => glidePulse(mainTl!, e, 11.12 + idx * 0.1, 0.65));
    pulseBiasPill(mainTl, stage.h2Nodes[1].biasPill, -LAYOUT.multi.nodeR, 1, 11.82);
    mainTl
      .to(stage.h2Nodes[1].idleDot, { opacity: 0, duration: 0.18 }, 11.88)
      .to(stage.h2Nodes[1].valueText, { opacity: 1, duration: 0.3 }, 11.92)
      .to(
        stage.h2Nodes[1].ring,
        { attr: { stroke: colors.teal, 'stroke-width': 2.8 }, duration: 0.34 },
        11.9
      )
      .to(stage.h2Nodes[1].halo, { attr: { fill: 'rgba(13, 148, 136, 0.1)' }, duration: 0.34 }, 11.9);

    // ── Stage 5 (12.45s – 15.2s): Layer 2 → Final Yield Output
    mainTl.call(() => setCaption(CAPTION_OUT), undefined, 12.45);
    mainTl
      .to(stage.headerPips[2], { opacity: 0, duration: 0.25 }, 12.45)
      .to(stage.headerPips[3], { opacity: 1, attr: { fill: colors.green }, duration: 0.32 }, 12.55)
      .to(
        stage.h1H2Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.2 }, duration: 0.4 },
        12.55
      )
      .to(stage.yieldNode, { opacity: 1, duration: 0.4 }, 12.55)
      .to(
        stage.h2OutEdges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.92 }, duration: 0.4 },
        12.6
      )
      .to(outSpotTags, { opacity: 1, duration: 0.3, stagger: 0.08 }, 12.75);

    stage.h2OutEdges.forEach((e, idx) => glidePulse(mainTl!, e, 12.9 + idx * 0.14, 0.72));
    pulseBiasPill(mainTl, stage.yieldBiasPill, -LAYOUT.multi.outR, 1, 13.65);

    mainTl
      .to(outSpotEq, { opacity: 1, duration: 0.34, ease: 'power2.out' }, 13.72)
      .to(stage.yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.4 }, 13.75)
      .to(stage.yieldHalo, { attr: { r: 72, fill: colors.greenSoft }, duration: 0.48, ease: 'back.out(1.7)' }, 13.75)
      .to(stage.yieldGoodBadge, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 13.85)
      // Settle whole network into calm harmonious resting view
      .to([...outSpotTags, outSpotEq], { opacity: 0, duration: 0.4 }, 15.0)
      .to(
        allEdges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.48 }, duration: 0.65, ease: 'power2.out' },
        15.0
      )
      .to(ambientDotPaths, { opacity: 0.55, duration: 0.6 }, 15.2);

    stage.startAmbientSun(ambientAnims);
    ambientAnims.push(
      gsap.to(ambientDotPaths, {
        strokeDashoffset: -27,
        duration: 1.5,
        repeat: -1,
        ease: 'none',
      })
    );
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      stage.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT B — Column Bands & Value Chips (Gliding Layer Focus + Number Chips)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderColumnBands(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const stage = buildBaseStage(svg, 's21b-b');
  const { bgLayer, overlayLayer } = stage;

  // Gliding Vertical Layer Focus Band (sits cleanly behind active column)
  const focusBand = svgEl('g', { class: 'focus-band', opacity: 0 }, bgLayer);
  const focusBandRect = svgEl(
    'rect',
    {
      x: -102,
      y: -365,
      width: 204,
      height: 730,
      rx: 28,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.6,
    },
    focusBand
  );
  setTransform(focusBand, LAYOUT.multi.h1X, 540, 1);

  // Crisp Traveling Value Chips (one per edge, carrying actual numeric outputs!)
  interface ChipItem {
    edge: EdgeRuntime;
    g: SVGGElement;
    bg: SVGRectElement;
    label: SVGTextElement;
  }

  function createChip(edge: EdgeRuntime, text: string, bgColor: string): ChipItem {
    const g = svgEl('g', { opacity: 0 }, overlayLayer);
    const bg = svgEl(
      'rect',
      {
        x: -24,
        y: -14,
        width: 48,
        height: 28,
        rx: 14,
        fill: bgColor,
        stroke: '#FFFFFF',
        'stroke-width': 2.2,
      },
      g
    );
    const label = svgText(
      text,
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: '#FFFFFF',
        'font-family': fonts.mono,
        'font-size': 14.5,
        'font-weight': 700,
      },
      g
    );
    return { edge, g, bg, label };
  }

  const inH1Chips: ChipItem[] = stage.inH1Edges.map((e) =>
    createChip(e, e.spec.fromIdx === 0 ? '24' : '70', e.spec.color)
  );
  const h1H2Chips: ChipItem[] = stage.h1H2Edges.map((e) =>
    createChip(e, H1_SPECS[e.spec.fromIdx].outputLabel, colors.cobalt)
  );
  const h2OutChips: ChipItem[] = stage.h2OutEdges.map((e) =>
    createChip(e, H2_SPECS[e.spec.fromIdx].outputLabel, colors.green)
  );

  const glideChip = (tl: gsap.core.Timeline, chip: ChipItem, at: number, dur = 0.92) => {
    const prog = { t: 0.04 };
    const sync = () => {
      const pt = cubicPointAt(
        chip.edge.x1,
        chip.edge.y1,
        chip.edge.x2,
        chip.edge.y2,
        prog.t,
        0.44
      );
      setTransform(chip.g, pt.x, pt.y, 1);
    };
    tl.call(
      () => {
        prog.t = 0.04;
        sync();
      },
      undefined,
      at
    )
      .to(chip.g, { opacity: 1, duration: 0.16 }, at)
      .to(prog, { t: 0.96, duration: dur, ease: 'power2.inOut', onUpdate: sync }, at)
      .to(chip.g, { opacity: 0, duration: 0.16 }, at + dur - 0.14);
  };

  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) ambientAnims.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();
    stage.resetToSingle();
    setCaption(CAPTION_SINGLE);

    const bandPos = { x: LAYOUT.multi.h1X as number };
    setTransform(focusBand, bandPos.x, 540, 1);
    gsap.set(focusBand, { opacity: 0 });
    gsap.set(focusBandRect, { attr: { fill: colors.surface, stroke: colors.border } });

    [...inH1Chips, ...h1H2Chips, ...h2OutChips].forEach((c) => gsap.set(c.g, { opacity: 0 }));

    mainTl = gsap.timeline();

    // ── Stage 1 (0.0s – 2.2s): Settled single neuron with intrinsic bias pulse
    pulseBiasPill(mainTl, stage.heroBiasPill, -LAYOUT.single.hero.r, 1, 0.85);

    // ── Stage 2 (2.2s – 4.35s): Expand to 2 → 3 → 2 → 1
    mainTl.call(() => setCaption(CAPTION_EXPAND), undefined, 2.2);
    stage.scheduleExpansion(mainTl, 2.25);

    // ── Stage 3 (4.45s – 8.0s): Band behind Layer 1 + 24/70 chips flow in
    mainTl.call(() => setCaption(CAPTION_L1_SWEEP), undefined, 4.45);
    mainTl
      .to(focusBand, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 4.5)
      .to(stage.headerPips[1], { opacity: 1, attr: { fill: colors.cobalt }, duration: 0.35 }, 4.52)
      .to(
        stage.inH1Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.85 }, duration: 0.4 },
        4.55
      );

    // Stagger Temp ('24') wave first, then Rain ('70') wave — zero mid-air chip overlap!
    inH1Chips.slice(0, 3).forEach((c, idx) => glideChip(mainTl!, c, 4.78 + idx * 0.14, 0.96));
    inH1Chips.slice(3, 6).forEach((c, idx) => glideChip(mainTl!, c, 5.42 + idx * 0.14, 0.96));

    // As chips arrive at each H1 neuron, pulse intrinsic bias & flip in output value
    stage.h1Nodes.forEach((n, idx) => {
      const arrival = 6.32 + idx * 0.18;
      const bScale = n.isHero ? 0.77 : 1;
      pulseBiasPill(mainTl!, n.biasPill, -LAYOUT.multi.nodeR, bScale, arrival);
      mainTl!
        .to(n.idleDot, { opacity: 0, duration: 0.18 }, arrival + 0.08)
        .to(n.valueText, { opacity: 1, duration: 0.32, ease: 'power2.out' }, arrival + 0.12)
        .to(n.ring, { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.34 }, arrival + 0.1)
        .to(n.halo, { attr: { fill: colors.cobaltSoft }, duration: 0.34 }, arrival + 0.1);
    });

    // ── Stage 4 (8.1s – 11.65s): Band smoothly glides to Layer 2; +8/+4/+6 chips detach & flow!
    mainTl.call(() => setCaption(CAPTION_L2), undefined, 8.05);
    mainTl
      .to(
        bandPos,
        {
          x: LAYOUT.multi.h2X,
          duration: 0.65,
          ease: 'power3.inOut',
          onUpdate: () => setTransform(focusBand, bandPos.x, 540, 1),
        },
        8.12
      )
      .to(stage.headerPips[1], { opacity: 0, duration: 0.25 }, 8.12)
      .to(stage.headerPips[2], { opacity: 1, attr: { fill: colors.teal }, duration: 0.35 }, 8.35)
      .to(
        stage.inH1Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.22 }, duration: 0.45 },
        8.15
      )
      .to(
        stage.h1H2Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.85 }, duration: 0.45 },
        8.25
      );

    // Send +8, +4, +6 chips from Layer 1 into H2-0 then H2-1 cleanly
    h1H2Chips.slice(0, 3).forEach((c, idx) => glideChip(mainTl!, c, 8.6 + idx * 0.18, 0.94));
    h1H2Chips.slice(3, 6).forEach((c, idx) => glideChip(mainTl!, c, 9.15 + idx * 0.18, 0.94));

    stage.h2Nodes.forEach((n, idx) => {
      const arrival = 9.95 + idx * 0.48;
      pulseBiasPill(mainTl!, n.biasPill, -LAYOUT.multi.nodeR, 1, arrival);
      mainTl!
        .to(n.idleDot, { opacity: 0, duration: 0.18 }, arrival + 0.08)
        .to(n.valueText, { opacity: 1, duration: 0.32, ease: 'power2.out' }, arrival + 0.12)
        .to(n.ring, { attr: { stroke: colors.teal, 'stroke-width': 2.8 }, duration: 0.34 }, arrival + 0.1)
        .to(n.halo, { attr: { fill: 'rgba(13, 148, 136, 0.1)' }, duration: 0.34 }, arrival + 0.1);
    });

    // ── Stage 5 (11.75s – 14.8s): Band glides to Output; +6/+4 chips flow into Yield
    mainTl.call(() => setCaption(CAPTION_OUT), undefined, 11.7);
    mainTl
      .to(
        bandPos,
        {
          x: LAYOUT.multi.outX,
          duration: 0.65,
          ease: 'power3.inOut',
          onUpdate: () => setTransform(focusBand, bandPos.x, 540, 1),
        },
        11.75
      )
      .to(
        focusBandRect,
        { attr: { fill: 'rgba(22, 163, 74, 0.055)', stroke: '#BBF7D0' }, duration: 0.55 },
        11.85
      )
      .to(stage.headerPips[2], { opacity: 0, duration: 0.25 }, 11.75)
      .to(stage.headerPips[3], { opacity: 1, attr: { fill: colors.green }, duration: 0.35 }, 11.98)
      .to(
        stage.h1H2Edges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.24 }, duration: 0.45 },
        11.8
      )
      .to(
        stage.h2OutEdges.map((e) => e.path),
        { attr: { 'stroke-opacity': 0.92 }, duration: 0.45 },
        11.9
      );

    h2OutChips.forEach((c, idx) => glideChip(mainTl!, c, 12.28 + idx * 0.22, 0.94));

    pulseBiasPill(mainTl, stage.yieldBiasPill, -LAYOUT.multi.outR, 1, 13.38);
    mainTl
      .to(stage.yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.4 }, 13.48)
      .to(stage.yieldHalo, { attr: { r: 72, fill: colors.greenSoft }, duration: 0.48, ease: 'back.out(1.7)' }, 13.48)
      .to(stage.yieldGoodBadge, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 13.58)
      // Calm resting equilibrium across the full network
      .to(
        [...stage.inH1Edges, ...stage.h1H2Edges].map((e) => e.path),
        { attr: { 'stroke-opacity': 0.42 }, duration: 0.65 },
        14.4
      );

    stage.startAmbientSun(ambientAnims);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      stage.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT C — Luminous Wave & Vessel Fill (Fluid Currents + Bias-Shifted Fill)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderLuminousWave(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const stage = buildBaseStage(svg, 's21b-c', {
    withVessels: true,
    withLuminousStreams: true,
  });

  const vesselYForLevel = (radius: number, level: number): number => {
    const innerH = (radius - 2.5) * 2;
    const clamped = Math.max(0, Math.min(1, level));
    return radius - 2.5 - clamped * innerH;
  };

  const animateStreamWave = (
    tl: gsap.core.Timeline,
    edges: EdgeRuntime[],
    startT: number,
    dur = 1.05,
    stagger = 0.06
  ) => {
    edges.forEach((e, idx) => {
      const t = startT + idx * stagger;
      if (e.glowPath && e.corePath) {
        tl.to([e.glowPath, e.corePath], { opacity: 1, duration: 0.14 }, t)
          .to(
            [e.glowPath, e.corePath],
            { strokeDashoffset: 0, duration: dur, ease: 'power2.inOut' },
            t
          )
          .to(e.glowPath, { opacity: 0.35, duration: 0.5 }, t + dur + 0.15)
          .to(e.corePath, { opacity: 0.45, duration: 0.5 }, t + dur + 0.15);
      }
    });
  };

  const animateVesselFill = (
    tl: gsap.core.Timeline,
    node: NeuronRuntime,
    ringColor: string,
    haloFill: string,
    at: number
  ) => {
    const r = LAYOUT.multi.nodeR;
    const preY = vesselYForLevel(r, node.spec.fillPre);
    const postY = vesselYForLevel(r, node.spec.fillPost);
    const bScale = node.isHero ? 0.77 : 1;

    // 1. Liquid fills up from weighted inputs (pre-bias height)
    if (node.vesselRect) {
      tl.to(node.vesselRect, { opacity: 1, duration: 0.15 }, at)
        .to(
          node.vesselRect,
          { attr: { y: preY.toFixed(1) }, duration: 0.55, ease: 'power2.out' },
          at
        )
        // 2. Intrinsic bias crown pulses & physically shifts the fill height!
        .to(
          node.vesselRect,
          { attr: { y: postY.toFixed(1) }, duration: 0.45, ease: 'power2.inOut' },
          at + 0.62
        );
    }

    pulseBiasPill(tl, node.biasPill, -r, bScale, at + 0.56);

    // 3. Ripple blooms & computed number illuminates
    tl.to(node.idleDot, { opacity: 0, duration: 0.18 }, at + 0.78)
      .to(node.valueText, { opacity: 1, duration: 0.32, ease: 'power2.out' }, at + 0.84)
      .to(node.ring, { attr: { stroke: ringColor, 'stroke-width': 2.8 }, duration: 0.36 }, at + 0.78)
      .to(node.halo, { attr: { fill: haloFill }, duration: 0.36 }, at + 0.78);

    if (node.ripple) {
      tl.set(node.ripple, { attr: { r, stroke: ringColor }, opacity: 0.65 }, at + 0.85)
        .to(
          node.ripple,
          { attr: { r: r + 26 }, opacity: 0, duration: 0.65, ease: 'power2.out' },
          at + 0.85
        );
    }
  };

  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) ambientAnims.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();
    stage.resetToSingle();
    setCaption(CAPTION_SINGLE);

    mainTl = gsap.timeline();

    // ── Stage 1 (0.0s – 2.2s): Settled single neuron with intrinsic bias pulse
    pulseBiasPill(mainTl, stage.heroBiasPill, -LAYOUT.single.hero.r, 1, 0.85);

    // ── Stage 2 (2.2s – 4.35s): Expand to 2 → 3 → 2 → 1
    mainTl.call(() => setCaption(CAPTION_EXPAND), undefined, 2.2);
    stage.scheduleExpansion(mainTl, 2.25);

    // Prep luminous overlay lengths AFTER morph lands (at 4.35s) so survEdgeTemp/Rain lengths are exact!
    mainTl.call(
      () => {
        [...stage.inH1Edges, ...stage.h1H2Edges, ...stage.h2OutEdges].forEach((e) => {
          if (e.glowPath) prepStrokeDraw(e.glowPath);
          if (e.corePath) prepStrokeDraw(e.corePath);
        });
      },
      undefined,
      4.36
    );

    // ── Stage 3 (4.45s – 7.95s): Luminous Wave 1 (Inputs → Layer 1 Vessels)
    mainTl.call(() => setCaption(CAPTION_L1_SWEEP), undefined, 4.45);
    mainTl.to(stage.headerPips[1], { opacity: 1, attr: { fill: colors.cobalt }, duration: 0.35 }, 4.5);

    animateStreamWave(mainTl, stage.inH1Edges, 4.62, 1.05, 0.055);

    stage.h1Nodes.forEach((n, idx) => {
      animateVesselFill(mainTl!, n, colors.cobalt, colors.cobaltSoft, 5.45 + idx * 0.16);
    });

    // ── Stage 4 (8.05s – 11.45s): Luminous Wave 2 (Layer 1 → Layer 2 Vessels)
    mainTl.call(() => setCaption(CAPTION_L2), undefined, 8.0);
    mainTl
      .to(stage.headerPips[1], { opacity: 0, duration: 0.25 }, 8.0)
      .to(stage.headerPips[2], { opacity: 1, attr: { fill: colors.teal }, duration: 0.35 }, 8.15);

    animateStreamWave(mainTl, stage.h1H2Edges, 8.22, 1.02, 0.055);

    stage.h2Nodes.forEach((n, idx) => {
      animateVesselFill(mainTl!, n, colors.teal, 'rgba(13, 148, 136, 0.1)', 9.05 + idx * 0.22);
    });

    // ── Stage 5 (11.55s – 14.8s): Luminous Wave 3 (Layer 2 → Output Vessel Above Zero)
    mainTl.call(() => setCaption(CAPTION_OUT), undefined, 11.5);
    mainTl
      .to(stage.headerPips[2], { opacity: 0, duration: 0.25 }, 11.5)
      .to(stage.headerPips[3], { opacity: 1, attr: { fill: colors.green }, duration: 0.35 }, 11.65);

    if (stage.yieldZeroLine) {
      mainTl.to(stage.yieldZeroLine, { opacity: 0.85, duration: 0.35 }, 11.7);
    }

    animateStreamWave(mainTl, stage.h2OutEdges, 11.75, 0.98, 0.1);

    const outR = LAYOUT.multi.outR;
    const outPreY = vesselYForLevel(outR, OUT_SPEC.fillPre);
    const outPostY = vesselYForLevel(outR, OUT_SPEC.fillPost);

    if (stage.yieldVesselRect) {
      mainTl
        .to(stage.yieldVesselRect, { opacity: 1, duration: 0.16 }, 12.48)
        .to(stage.yieldVesselRect, { attr: { y: outPreY.toFixed(1) }, duration: 0.56, ease: 'power2.out' }, 12.48)
        .to(stage.yieldVesselRect, { attr: { y: outPostY.toFixed(1) }, duration: 0.44, ease: 'power2.inOut' }, 13.12);
    }

    pulseBiasPill(mainTl, stage.yieldBiasPill, -outR, 1, 13.06);

    mainTl
      .to(stage.yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.4 }, 13.22)
      .to(stage.yieldHalo, { attr: { r: 72, fill: colors.greenSoft }, duration: 0.48, ease: 'back.out(1.7)' }, 13.22)
      .to(stage.yieldGoodBadge, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 13.34);

    if (stage.yieldRipple) {
      mainTl
        .set(stage.yieldRipple, { attr: { r: outR }, opacity: 0.7 }, 13.28)
        .to(stage.yieldRipple, { attr: { r: outR + 30 }, opacity: 0, duration: 0.72, ease: 'power2.out' }, 13.28);
    }

    // Gentle living luminous breathing pulse after the wave settles
    mainTl.call(
      () => {
        const layers = [stage.inH1Edges, stage.h1H2Edges, stage.h2OutEdges];
        const breatheTl = gsap.timeline({ repeat: -1, repeatDelay: 1.6 });
        layers.forEach((group, li) => {
          const glows = group.map((e) => e.glowPath).filter(Boolean) as SVGPathElement[];
          const cores = group.map((e) => e.corePath).filter(Boolean) as SVGPathElement[];
          const offset = li * 0.55;
          breatheTl
            .to(glows, { opacity: 0.75, duration: 0.5, ease: 'sine.inOut' }, offset)
            .to(cores, { opacity: 0.92, duration: 0.5, ease: 'sine.inOut' }, offset)
            .to(glows, { opacity: 0.3, duration: 0.65, ease: 'sine.inOut' }, offset + 0.55)
            .to(cores, { opacity: 0.42, duration: 0.65, ease: 'sine.inOut' }, offset + 0.55);
        });
        ambientAnims.push(breatheTl);
      },
      undefined,
      14.4
    );

    stage.startAmbientSun(ambientAnims);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      killAmbient();
      stage.root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.1b Multi-Layer Propagation (3-Way Comparison)
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_1b_multilayer: SliceDefinition = {
  id: '2.1b',
  code: '2.1b',
  title: 'Slice 2.1b — Multi-Layer Propagation',
  narration: CAPTION_SINGLE,
  defaultVariant: 'neuron-spotlight',
  variants: [
    { id: 'neuron-spotlight', label: 'A: Neuron Spotlight' },
    { id: 'column-bands', label: 'B: Column Bands & Chips' },
    { id: 'luminous-wave', label: 'C: Luminous Wave & Fill' },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Single neuron with intrinsic bias smoothly expanding into a 2-3-2-1 multi-layer neural network with layer-by-layer propagation',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as VariantId;
      if (id === 'column-bands') {
        activeHandle = renderColumnBands(svg, options.setCaption);
      } else if (id === 'luminous-wave') {
        activeHandle = renderLuminousWave(svg, options.setCaption);
      } else {
        activeHandle = renderNeuronSpotlight(svg, options.setCaption);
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
