import gsap from 'gsap';
import { apiUrl, playerLocale } from '../api';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ── Visual Tokens (Harmonized with Gallery Minimal + Aurora Rim) ─────────────

const VIOLET = '#9333EA';
const VIOLET_BG = '#FAF5FF';
const SLATE_EDGE = '#64748B';
const SLATE_EDGE_ACTIVE = '#334155';
const SLATE_NODE_STROKE = '#3F3F46';
const SLATE_HALO = 'rgba(17, 17, 20, 0.042)';
const TEAL = '#0D9488';
const TEAL_SOFT = 'rgba(13, 148, 136, 0.11)';

type VariantId = 'side-rail' | 'bottom-ribbon' | 'floating-sheet' | 'ribbon-to-rail';
type VariantDPhase = 'none' | 'ribbon' | 'rail';
type StageTargetId = 'inputs' | 'weights' | 'bias' | 'layer-1' | 'layer-2' | 'output';

const VALID_TARGETS = new Set<StageTargetId>([
  'inputs',
  'weights',
  'bias',
  'layer-1',
  'layer-2',
  'output',
]);

const TARGET_LABELS: Record<StageTargetId, string> = {
  inputs: 'Inputs',
  weights: 'Weights',
  bias: 'Bias pills',
  'layer-1': 'Layer 1',
  'layer-2': 'Layer 2',
  output: 'Yield output',
};

const TARGET_ACCENTS: Record<StageTargetId, string> = {
  inputs: colors.orange,
  weights: SLATE_EDGE_ACTIVE,
  bias: VIOLET,
  'layer-1': colors.cobalt,
  'layer-2': TEAL,
  output: colors.green,
};

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  targets?: StageTargetId[];
  offline?: boolean;
}

interface TutorAction {
  type: string;
  target?: string;
  durationMs?: number;
}

interface TutorAskResponse {
  replyText?: string;
  spokenText?: string;
  actions?: TutorAction[];
}

const CAPTION_SETTLED =
  'Layer 2 feeds the final Yield neuron, turning those combined signals into a Good harvest.';
const CAPTION_PAUSED =
  'Pause here — ask anything about this network, or click Continue when you’re ready.';
const CAPTION_CONTINUED = 'Continuing to Beat 2.2 →';

const STARTER_QUESTIONS = [
  'What does the bias do?',
  'Why have multiple layers?',
  'How are weights chosen?',
] as const;

const REQUEST_TIMEOUT_MS = 14000;

// ── Exact Settled 2 → 3 → 2 → 1 Network Spec (Color-Corrected) ───────────────
// Inputs: Temperature = 24 °C, Rainfall = 70 mm
// H1-0: 24×0.25 (+6) + 70×0.2 (+14) − 12 = +8
// H1-1: 24×0.5  (+12) + 70×0.1 (+7)  − 15 = +4
// H1-2: 24×0.25 (+6) + 70×0.1 (+7)  − 7  = +6
// H2-0: 8×0.5 (+4) + 4×0.25 (+1) + 6×0.5 (+3) − 2 = +6
// H2-1: 8×0.25 (+2) + 4×0.5 (+2) + 6×0.5 (+3) − 3 = +4
// Out : 6×0.5 (+3) + 4×0.75 (+3) − 2 = +4 (> 0 → GOOD)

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
  weightLabel: string;
  color: string;
  tagT?: number;
  showTagOnWeightsSpotlight?: boolean;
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

// Color correction:
// - Input ribbons: warm orange (Temperature) / cobalt (Rainfall)
// - Hidden-layer connections (Layer 1 → Layer 2): clean neutral charcoal/slate
// - Final output connections (Layer 2 → Yield): ONLY these are green (#16A34A)
const IN_H1_EDGES: EdgeSpec[] = [
  { fromLayer: 'in', fromIdx: 0, toIdx: 0, weight: 0.25, weightLabel: '×0.25', color: colors.orange, tagT: 0.48, showTagOnWeightsSpotlight: true },
  { fromLayer: 'in', fromIdx: 0, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: colors.orange, tagT: 0.42, showTagOnWeightsSpotlight: true },
  { fromLayer: 'in', fromIdx: 0, toIdx: 2, weight: 0.25, weightLabel: '×0.25', color: colors.orange },
  { fromLayer: 'in', fromIdx: 1, toIdx: 0, weight: 0.2, weightLabel: '×0.2', color: colors.cobalt },
  { fromLayer: 'in', fromIdx: 1, toIdx: 1, weight: 0.1, weightLabel: '×0.1', color: colors.cobalt, tagT: 0.56, showTagOnWeightsSpotlight: true },
  { fromLayer: 'in', fromIdx: 1, toIdx: 2, weight: 0.1, weightLabel: '×0.1', color: colors.cobalt, tagT: 0.5, showTagOnWeightsSpotlight: true },
];

const H1_H2_EDGES: EdgeSpec[] = [
  { fromLayer: 'h1', fromIdx: 0, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: SLATE_EDGE, tagT: 0.48, showTagOnWeightsSpotlight: true },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 0, weight: 0.25, weightLabel: '×0.25', color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 0, toIdx: 1, weight: 0.25, weightLabel: '×0.25', color: SLATE_EDGE },
  { fromLayer: 'h1', fromIdx: 1, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: SLATE_EDGE, tagT: 0.5, showTagOnWeightsSpotlight: true },
  { fromLayer: 'h1', fromIdx: 2, toIdx: 1, weight: 0.5, weightLabel: '×0.5', color: SLATE_EDGE, tagT: 0.52, showTagOnWeightsSpotlight: true },
];

const H2_OUT_EDGES: EdgeSpec[] = [
  { fromLayer: 'h2', fromIdx: 0, toIdx: 0, weight: 0.5, weightLabel: '×0.5', color: colors.green, tagT: 0.48, showTagOnWeightsSpotlight: true },
  { fromLayer: 'h2', fromIdx: 1, toIdx: 0, weight: 0.75, weightLabel: '×0.75', color: colors.green, tagT: 0.48, showTagOnWeightsSpotlight: true },
];

// ── Live API Payload Metadata ────────────────────────────────────────────────

const BEAT_CONTEXT =
  'The learner just watched a single neuron expand into a 2 → 3 → 2 → 1 multi-layer neural network predicting farm crop yield from Temperature (24 °C) and Rainfall (70 mm). Every neuron multiplies its inputs by weights, adds its own bias (shown in the violet pill docked on top of each neuron), and passes its output to the next layer. We are paused at an open Q&A checkpoint right before Beat 2.2 (how neural networks learn weights from data).';

const SCENE_STATE = {
  architecture: '2 -> 3 -> 2 -> 1',
  inputs: {
    temperature: { value: 24, unit: '°C', ribbonColor: 'orange' },
    rainfall: { value: 70, unit: 'mm', ribbonColor: 'cobalt' },
  },
  layer1: [
    { id: 'h1-0', weights: { temp: 0.25, rain: 0.2 }, bias: -12, computation: '24*0.25 + 70*0.2 - 12 = +8', output: 8 },
    { id: 'h1-1', weights: { temp: 0.5, rain: 0.1 }, bias: -15, computation: '24*0.5 + 70*0.1 - 15 = +4', output: 4 },
    { id: 'h1-2', weights: { temp: 0.25, rain: 0.1 }, bias: -7, computation: '24*0.25 + 70*0.1 - 7 = +6', output: 6 },
  ],
  layer2: [
    { id: 'h2-0', weights: [0.5, 0.25, 0.5], bias: -2, computation: '8*0.5 + 4*0.25 + 6*0.5 - 2 = +6', output: 6 },
    { id: 'h2-1', weights: [0.25, 0.5, 0.5], bias: -3, computation: '8*0.25 + 4*0.5 + 6*0.5 - 3 = +4', output: 4 },
  ],
  output: {
    id: 'out',
    label: 'Yield',
    weights: [0.5, 0.75],
    bias: -2,
    computation: '6*0.5 + 4*0.75 - 2 = +4',
    score: 4,
    prediction: 'GOOD',
    rule: 'score > 0 -> Good harvest',
  },
  visualLegend: {
    inputWeights: 'orange ribbons from Temperature, cobalt ribbons from Rainfall (thicker = larger weight)',
    hiddenWeights: 'neutral slate ribbons connecting Layer 1 to Layer 2',
    outputWeights: 'green ribbons feeding into the final Yield output neuron',
    biasPills: 'violet pills docked on the top rim of every neuron',
  },
};

const STAGE_SURFACE = {
  targets: [
    { id: 'inputs', description: 'Temperature (24 °C) and Rainfall (70 mm) input nodes on the left' },
    { id: 'weights', description: 'Weighted connection ribbons between layers (orange/cobalt inputs, neutral hidden, green output)' },
    { id: 'bias', description: 'Rim-docked violet bias pills on top of every neuron (b -12, b -15, b -7, b -2, b -3, b -2)' },
    { id: 'layer-1', description: 'Hidden Layer 1 neurons (+8, +4, +6)' },
    { id: 'layer-2', description: 'Hidden Layer 2 neurons (+6, +4)' },
    { id: 'output', description: 'Final Yield output neuron (+4, GOOD badge) on the right' },
  ],
};

// ── Zero-Drift SVG Helpers ───────────────────────────────────────────────────

function setTransform(el: Element, x: number, y: number, scale = 1): void {
  el.setAttribute(
    'transform',
    `translate(${x.toFixed(2)}, ${y.toFixed(2)}) scale(${scale.toFixed(4)})`
  );
}

function setCameraTransform(el: Element, cx: number, cy: number, scale: number): void {
  el.setAttribute(
    'transform',
    `translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) scale(${scale.toFixed(4)}) translate(-960, -540)`
  );
}

function polarToSvg(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function cubicPath(x1: number, y1: number, x2: number, y2: number, tension = 0.44): string {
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

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const aurora = BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim');
  if (aurora) {
    return aurora.create(underlay, overlay, shell);
  }
  return {
    setInteractive() {},
    destroy() {},
  };
}

// ── Shared Sculpted Flow Vector Marks ────────────────────────────────────────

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

// ── Settled 2 → 3 → 2 → 1 Network Stage + Camera + 6-Target Spotlight ───────

interface BiasPillEl {
  group: SVGGElement;
  pulseRing: SVGRectElement;
  rect: SVGRectElement;
  label: SVGTextElement;
  anchorY: number;
  scaleProxy: { s: number };
}

interface HiddenNeuronEl {
  spec: NodeSpec;
  group: SVGGElement;
  bodyGroup: SVGGElement;
  pulseRing: SVGCircleElement;
  halo: SVGCircleElement;
  ring: SVGCircleElement;
  biasPill: BiasPillEl;
}

interface EdgeEl {
  spec: EdgeSpec;
  path: SVGPathElement;
  ambientDotPath: SVGPathElement;
  baseWidth: number;
  weightTag?: SVGGElement;
}

interface NetworkStageController {
  setCamera: (cx: number, cy: number, scale: number, immediate?: boolean) => void;
  spotlight: (targets: StageTargetId[], durationMs?: number) => void;
  clearSpotlight: (immediate?: boolean) => void;
  destroy: () => void;
}

function buildSettledNetworkStage(
  parentLayer: SVGGElement,
  onSpotlightChange: (targets: StageTargetId[]) => void
): NetworkStageController {
  const defs = svgEl('defs', {}, parentLayer);
  const shadowId = 's21c-node-shadow';
  const filter = svgEl(
    'filter',
    { id: shadowId, x: '-30%', y: '-30%', width: '160%', height: '160%' },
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

  const cameraGroup = svgEl('g', { class: 's21c-network-camera' }, parentLayer);
  const headersLayer = svgEl('g', { class: 's21c-headers' }, cameraGroup);
  const edgesLayer = svgEl('g', { class: 's21c-edges' }, cameraGroup);
  const nodesLayer = svgEl('g', { class: 's21c-nodes' }, cameraGroup);
  const weightTagsLayer = svgEl('g', { class: 's21c-weight-tags', 'pointer-events': 'none' }, cameraGroup);

  // ── Column Headers & Spotlight Pips
  const colDefs: Array<{ x: number; text: string; target: StageTargetId }> = [
    { x: NET.temp.x, text: 'INPUTS', target: 'inputs' },
    { x: NET.h1X, text: 'LAYER 1', target: 'layer-1' },
    { x: NET.h2X, text: 'LAYER 2', target: 'layer-2' },
    { x: NET.outX, text: 'OUTPUT', target: 'output' },
  ];
  const headerGroups = new Map<StageTargetId, { group: SVGGElement; pip: SVGRectElement; label: SVGTextElement }>();

  colDefs.forEach((h) => {
    const group = svgEl('g', {}, headersLayer);
    const label = svgText(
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
      group
    );
    const pip = svgEl(
      'rect',
      {
        x: h.x - 18,
        y: 160,
        width: 36,
        height: 3.5,
        rx: 2,
        fill: TARGET_ACCENTS[h.target],
        opacity: 0,
      },
      group
    );
    headerGroups.set(h.target, { group, pip, label });
  });

  // ── Helper: Intrinsic Rim-Docked Violet Bias Pill
  const createBiasPill = (parent: Element, text: string, anchorY: number): BiasPillEl => {
    const group = svgEl('g', { class: 's21c-bias-pill' }, parent);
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
        'stroke-width': 1.85,
      },
      group
    );
    const label = svgText(
      text,
      {
        x: 0,
        y: 4.4,
        'text-anchor': 'middle',
        fill: VIOLET,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
      },
      group
    );
    setTransform(group, 0, anchorY, 1);
    return { group, pulseRing, rect, label, anchorY, scaleProxy: { s: 1 } };
  };

  // ── Build Weighted Edges (Color-Corrected)
  const makeEdge = (spec: EdgeSpec, x1: number, y1: number, x2: number, y2: number): EdgeEl => {
    const baseWidth = weightToStrokeWidth(spec.weight);
    const d = cubicPath(x1, y1, x2, y2, 0.44);
    const restOpacity = spec.fromLayer === 'h1' ? 0.42 : 0.48;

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

    const ambientDotPath = svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': Math.max(1.8, baseWidth * 0.44).toFixed(2),
        'stroke-dasharray': '1 26',
        'stroke-linecap': 'round',
        opacity: 0.52,
      },
      edgesLayer
    );

    let weightTag: SVGGElement | undefined;
    if (spec.showTagOnWeightsSpotlight) {
      const pt = cubicPointAt(x1, y1, x2, y2, spec.tagT ?? 0.5, 0.44);
      weightTag = svgEl('g', { opacity: 0 }, weightTagsLayer);
      setTransform(weightTag, pt.x, pt.y, 1);
      const tagColor = spec.fromLayer === 'h1' ? SLATE_EDGE_ACTIVE : spec.color;
      svgEl(
        'rect',
        {
          x: -29,
          y: -12.5,
          width: 58,
          height: 25,
          rx: 12.5,
          fill: '#FFFFFF',
          stroke: tagColor,
          'stroke-width': 1.75,
        },
        weightTag
      );
      svgText(
        spec.weightLabel,
        {
          x: 0,
          y: 4.3,
          'text-anchor': 'middle',
          fill: tagColor,
          'font-family': fonts.mono,
          'font-size': 12.5,
          'font-weight': 600,
        },
        weightTag
      );
    }

    return { spec, path, ambientDotPath, baseWidth, weightTag };
  };

  const inH1Edges: EdgeEl[] = IN_H1_EDGES.map((spec) => {
    const src = spec.fromIdx === 0 ? NET.temp : NET.rain;
    const dst = H1_SPECS[spec.toIdx];
    return makeEdge(spec, src.x + 39 * src.s, src.y, dst.x - NET.nodeR - 2, dst.y);
  });

  const h1H2Edges: EdgeEl[] = H1_H2_EDGES.map((spec) => {
    const src = H1_SPECS[spec.fromIdx];
    const dst = H2_SPECS[spec.toIdx];
    return makeEdge(spec, src.x + NET.nodeR + 2, src.y, dst.x - NET.nodeR - 2, dst.y);
  });

  const h2OutEdges: EdgeEl[] = H2_OUT_EDGES.map((spec) => {
    const src = H2_SPECS[spec.fromIdx];
    return makeEdge(spec, src.x + NET.nodeR + 2, src.y, NET.outX - NET.outR - 2, NET.outY);
  });

  const allEdges = [...inH1Edges, ...h1H2Edges, ...h2OutEdges];

  // ── Input Nodes (Temperature & Rainfall)
  const tempNode = svgEl('g', { class: 's21c-node-temp' }, nodesLayer);
  setTransform(tempNode, NET.temp.x, NET.temp.y, NET.temp.s);
  const tempPulse = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 44, fill: 'none', stroke: colors.orange, 'stroke-width': 2.6, opacity: 0 },
    tempNode
  );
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

  const rainNode = svgEl('g', { class: 's21c-node-rain' }, nodesLayer);
  setTransform(rainNode, NET.rain.x, NET.rain.y, NET.rain.s);
  const rainPulse = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 44, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.6, opacity: 0 },
    rainNode
  );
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

  // ── Hidden Layer 1 & Layer 2 Neurons (bodyGroup + biasPill separated for crisp bias spotlights!)
  const buildHiddenNeuron = (spec: NodeSpec, pulseColor: string): HiddenNeuronEl => {
    const group = svgEl('g', { class: `s21c-neuron-${spec.id}` }, nodesLayer);
    setTransform(group, spec.x, spec.y, 1);

    const bodyGroup = svgEl('g', { class: 's21c-neuron-body' }, group);
    const pulseRing = svgEl(
      'circle',
      { cx: 0, cy: 0, r: NET.nodeR + 4, fill: 'none', stroke: pulseColor, 'stroke-width': 2.6, opacity: 0 },
      bodyGroup
    );
    const halo = svgEl(
      'circle',
      { cx: 0, cy: 0, r: NET.nodeR + 11, fill: SLATE_HALO },
      bodyGroup
    );
    const ring = svgEl(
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
      bodyGroup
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
      bodyGroup
    );

    const biasPill = createBiasPill(group, spec.biasLabel, -NET.nodeR);

    return { spec, group, bodyGroup, pulseRing, halo, ring, biasPill };
  };

  const h1Nodes = H1_SPECS.map((spec) => buildHiddenNeuron(spec, colors.cobalt));
  const h2Nodes = H2_SPECS.map((spec) => buildHiddenNeuron(spec, TEAL));

  // ── Yield Output Neuron
  const yieldNode = svgEl('g', { class: 's21c-node-yield' }, nodesLayer);
  setTransform(yieldNode, NET.outX, NET.outY, 1);

  const yieldBody = svgEl('g', { class: 's21c-yield-body' }, yieldNode);
  const yieldPulse = svgEl(
    'circle',
    { cx: 0, cy: 0, r: NET.outR + 4, fill: 'none', stroke: colors.green, 'stroke-width': 2.8, opacity: 0 },
    yieldBody
  );
  const yieldHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 68, fill: colors.greenSoft },
    yieldBody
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
    yieldBody
  );
  drawSproutMark(yieldBody, 1.12);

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
    yieldBody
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
    yieldBody
  );

  const yieldGoodBadge = svgEl('g', {}, yieldBody);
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

  const yieldBiasPill = createBiasPill(yieldNode, OUT_SPEC.biasLabel, -NET.outR);
  const allBiasPills: BiasPillEl[] = [
    ...h1Nodes.map((n) => n.biasPill),
    ...h2Nodes.map((n) => n.biasPill),
    yieldBiasPill,
  ];

  // ── Camera State & Smooth Glide
  const cam = { x: 960, y: 540, s: 0.9 };
  setCameraTransform(cameraGroup, cam.x, cam.y, cam.s);
  let camTween: gsap.core.Tween | null = null;

  const setCamera = (cx: number, cy: number, scale: number, immediate = false) => {
    camTween?.kill();
    if (immediate) {
      cam.x = cx;
      cam.y = cy;
      cam.s = scale;
      setCameraTransform(cameraGroup, cam.x, cam.y, cam.s);
      return;
    }
    camTween = gsap.to(cam, {
      x: cx,
      y: cy,
      s: scale,
      duration: 0.62,
      ease: 'power3.inOut',
      onUpdate: () => setCameraTransform(cameraGroup, cam.x, cam.y, cam.s),
    });
  };

  // ── Ambient Gentle Motion (Sun Rotation + Soft Flow Dots)
  const ambientAnims: gsap.core.Animation[] = [];
  const sunRot = { deg: 0 };
  ambientAnims.push(
    gsap.to(sunRot, {
      deg: 360,
      duration: 44,
      repeat: -1,
      ease: 'none',
      onUpdate: () => tempRays.setAttribute('transform', `rotate(${sunRot.deg.toFixed(2)})`),
    })
  );
  ambientAnims.push(
    gsap.to(
      allEdges.map((e) => e.ambientDotPath),
      {
        strokeDashoffset: -27,
        duration: 1.75,
        repeat: -1,
        ease: 'none',
      }
    )
  );

  // ── 6-Target Stage Spotlight Engine
  let restoreTimer: gsap.core.Tween | null = null;
  let pulseAnims: gsap.core.Animation[] = [];
  let spotlightTl: gsap.core.Timeline | null = null;

  const stopPulses = () => {
    pulseAnims.forEach((a) => a.kill());
    pulseAnims = [];
  };

  const clearSpotlight = (immediate = false) => {
    restoreTimer?.kill();
    restoreTimer = null;
    spotlightTl?.kill();
    spotlightTl = null;
    stopPulses();

    onSpotlightChange([]);

    const dur = immediate ? 0 : 0.48;
    const tl = gsap.timeline();
    spotlightTl = tl;

    // Restore nodes
    tl.to([tempNode, rainNode], { opacity: 1, duration: dur, ease: 'power2.out' }, 0);
    tl.to(
      [...h1Nodes.map((n) => n.bodyGroup), ...h2Nodes.map((n) => n.bodyGroup), yieldBody],
      { opacity: 1, duration: dur, ease: 'power2.out' },
      0
    );

    // Restore rings & halos
    h1Nodes.forEach((n) => {
      tl.to(n.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: dur }, 0);
      tl.to(n.halo, { attr: { fill: SLATE_HALO, r: NET.nodeR + 11 }, duration: dur }, 0);
    });
    h2Nodes.forEach((n) => {
      tl.to(n.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: dur }, 0);
      tl.to(n.halo, { attr: { fill: SLATE_HALO, r: NET.nodeR + 11 }, duration: dur }, 0);
    });
    tl.to(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.0 }, duration: dur }, 0);
    tl.to(yieldHalo, { attr: { r: 68, fill: colors.greenSoft }, duration: dur }, 0);

    // Hide all pulse rings
    const allNodePulses = [
      tempPulse,
      rainPulse,
      ...h1Nodes.map((n) => n.pulseRing),
      ...h2Nodes.map((n) => n.pulseRing),
      yieldPulse,
    ];
    tl.to(allNodePulses, { opacity: 0, duration: Math.min(dur, 0.25) }, 0);

    // Restore bias pills
    allBiasPills.forEach((p) => {
      tl.to(p.group, { opacity: 1, duration: dur }, 0);
      tl.to(p.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.85 }, duration: dur }, 0);
      tl.to(p.label, { attr: { fill: VIOLET }, duration: dur }, 0);
      tl.to(p.pulseRing, { opacity: 0, duration: Math.min(dur, 0.22) }, 0);
      tl.to(
        p.scaleProxy,
        {
          s: 1,
          duration: dur,
          ease: 'power2.out',
          onUpdate: () => setTransform(p.group, 0, p.anchorY, p.scaleProxy.s),
        },
        0
      );
    });

    // Restore edges & hide weight tags
    allEdges.forEach((e) => {
      const restOpacity = e.spec.fromLayer === 'h1' ? 0.42 : 0.48;
      tl.to(
        e.path,
        {
          attr: {
            stroke: e.spec.color,
            'stroke-opacity': restOpacity,
            'stroke-width': e.baseWidth.toFixed(2),
          },
          duration: dur,
          ease: 'power2.out',
        },
        0
      );
      tl.to(e.ambientDotPath, { opacity: 0.52, duration: dur }, 0);
      if (e.weightTag) {
        tl.to(e.weightTag, { opacity: 0, duration: Math.min(dur, 0.28) }, 0);
      }
    });

    // Restore headers & pips
    headerGroups.forEach(({ group, pip, label }) => {
      tl.to(group, { opacity: 1, duration: dur }, 0);
      tl.to(pip, { opacity: 0, duration: Math.min(dur, 0.25) }, 0);
      tl.to(label, { attr: { fill: colors.textSubtle }, duration: dur }, 0);
    });
  };

  const addCirclePulse = (el: SVGCircleElement, rStart: number, rEnd: number, delay = 0) => {
    const anim = gsap.fromTo(
      el,
      { opacity: 0.72, attr: { r: rStart } },
      {
        opacity: 0,
        attr: { r: rEnd },
        duration: 1.45,
        delay,
        repeat: -1,
        repeatDelay: 0.35,
        ease: 'power2.out',
      }
    );
    pulseAnims.push(anim);
  };

  const spotlight = (rawTargets: StageTargetId[], durationMs = 4500) => {
    const targets = rawTargets.filter((t) => VALID_TARGETS.has(t));
    if (targets.length === 0) return;

    restoreTimer?.kill();
    spotlightTl?.kill();
    stopPulses();

    const set = new Set(targets);
    onSpotlightChange(targets);

    const isInputs = set.has('inputs');
    const isWeights = set.has('weights');
    const isBias = set.has('bias');
    const isL1 = set.has('layer-1');
    const isL2 = set.has('layer-2');
    const isOutput = set.has('output');

    const tl = gsap.timeline();
    spotlightTl = tl;

    // 1. Headers
    headerGroups.forEach(({ group, pip, label }, key) => {
      const active = set.has(key);
      tl.to(group, { opacity: active ? 1 : 0.3, duration: 0.36, ease: 'power2.out' }, 0);
      tl.to(pip, { opacity: active ? 1 : 0, duration: 0.32 }, 0);
      tl.to(label, { attr: { fill: active ? TARGET_ACCENTS[key] : colors.textSubtle }, duration: 0.32 }, 0);
    });

    // 2. Inputs (Temp & Rain)
    const inputsOpacity = isInputs ? 1 : isWeights ? 0.42 : 0.24;
    tl.to([tempNode, rainNode], { opacity: inputsOpacity, duration: 0.38, ease: 'power2.out' }, 0);
    if (isInputs) {
      addCirclePulse(tempPulse, 41, 68, 0.05);
      addCirclePulse(rainPulse, 41, 68, 0.22);
    } else {
      tl.to([tempPulse, rainPulse], { opacity: 0, duration: 0.2 }, 0);
    }

    // 3. Hidden Layer 1 & Layer 2 Bodies
    const l1BodyOp = isL1 ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;
    const l2BodyOp = isL2 ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;
    h1Nodes.forEach((n, idx) => {
      tl.to(n.bodyGroup, { opacity: l1BodyOp, duration: 0.38, ease: 'power2.out' }, 0);
      tl.to(
        n.ring,
        {
          attr: {
            stroke: isL1 ? colors.cobalt : SLATE_NODE_STROKE,
            'stroke-width': isL1 ? 3.1 : 2.5,
          },
          duration: 0.36,
        },
        0
      );
      tl.to(
        n.halo,
        {
          attr: {
            fill: isL1 ? colors.cobaltSoft : SLATE_HALO,
            r: isL1 ? NET.nodeR + 17 : NET.nodeR + 11,
          },
          duration: 0.38,
        },
        0
      );
      if (isL1) {
        addCirclePulse(n.pulseRing, NET.nodeR + 2, NET.nodeR + 27, idx * 0.14);
      } else {
        tl.to(n.pulseRing, { opacity: 0, duration: 0.2 }, 0);
      }
    });

    h2Nodes.forEach((n, idx) => {
      tl.to(n.bodyGroup, { opacity: l2BodyOp, duration: 0.38, ease: 'power2.out' }, 0);
      tl.to(
        n.ring,
        {
          attr: {
            stroke: isL2 ? TEAL : SLATE_NODE_STROKE,
            'stroke-width': isL2 ? 3.1 : 2.5,
          },
          duration: 0.36,
        },
        0
      );
      tl.to(
        n.halo,
        {
          attr: {
            fill: isL2 ? TEAL_SOFT : SLATE_HALO,
            r: isL2 ? NET.nodeR + 17 : NET.nodeR + 11,
          },
          duration: 0.38,
        },
        0
      );
      if (isL2) {
        addCirclePulse(n.pulseRing, NET.nodeR + 2, NET.nodeR + 27, idx * 0.16);
      } else {
        tl.to(n.pulseRing, { opacity: 0, duration: 0.2 }, 0);
      }
    });

    // 4. Output Yield Node
    const outBodyOp = isOutput ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;
    tl.to(yieldBody, { opacity: outBodyOp, duration: 0.38, ease: 'power2.out' }, 0);
    tl.to(
      yieldRing,
      { attr: { stroke: colors.green, 'stroke-width': isOutput ? 3.5 : 3.0 }, duration: 0.36 },
      0
    );
    tl.to(
      yieldHalo,
      { attr: { r: isOutput ? 78 : 68, fill: colors.greenSoft }, duration: 0.38 },
      0
    );
    if (isOutput) {
      addCirclePulse(yieldPulse, NET.outR + 3, NET.outR + 32, 0.08);
    } else {
      tl.to(yieldPulse, { opacity: 0, duration: 0.2 }, 0);
    }

    // 5. Violet Rim-Docked Bias Pills
    allBiasPills.forEach((p, idx) => {
      const ownerActive =
        isBias ||
        (isL1 && idx < 3) ||
        (isL2 && idx >= 3 && idx < 5) ||
        (isOutput && idx === 5);

      const pillOp = isBias ? 1 : ownerActive ? 0.92 : isWeights ? 0.28 : 0.22;
      tl.to(p.group, { opacity: pillOp, duration: 0.36 }, 0);

      if (isBias) {
        tl.to(p.rect, { attr: { fill: VIOLET, 'stroke-width': 2.2 }, duration: 0.28 }, 0.04);
        tl.to(p.label, { attr: { fill: '#FFFFFF' }, duration: 0.24 }, 0.04);
        tl.to(
          p.scaleProxy,
          {
            s: 1.24,
            duration: 0.42,
            ease: 'back.out(2.1)',
            onUpdate: () => setTransform(p.group, 0, p.anchorY, p.scaleProxy.s),
          },
          idx * 0.035
        );
        const pulse = gsap.fromTo(
          p.pulseRing,
          { opacity: 0.78 },
          {
            opacity: 0.14,
            duration: 1.05,
            delay: idx * 0.09,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          }
        );
        pulseAnims.push(pulse);
      } else {
        tl.to(p.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.85 }, duration: 0.28 }, 0);
        tl.to(p.label, { attr: { fill: VIOLET }, duration: 0.24 }, 0);
        tl.to(p.pulseRing, { opacity: 0, duration: 0.2 }, 0);
        tl.to(
          p.scaleProxy,
          {
            s: 1,
            duration: 0.32,
            onUpdate: () => setTransform(p.group, 0, p.anchorY, p.scaleProxy.s),
          },
          0
        );
      }
    });

    // 6. Weighted Connection Ribbons
    allEdges.forEach((e, idx) => {
      const edgeConnectedToOutput = isOutput && e.spec.fromLayer === 'h2';
      const edgeConnectedToInputs = isInputs && e.spec.fromLayer === 'in';
      const edgeActive = isWeights || edgeConnectedToOutput || edgeConnectedToInputs;

      const targetOpacity = isWeights
        ? 0.94
        : edgeConnectedToOutput
          ? 0.85
          : edgeConnectedToInputs
            ? 0.72
            : 0.14;
      const targetWidth = isWeights ? e.baseWidth + 1.15 : e.baseWidth;
      const targetColor =
        isWeights && e.spec.fromLayer === 'h1' ? SLATE_EDGE_ACTIVE : e.spec.color;

      tl.to(
        e.path,
        {
          attr: {
            stroke: targetColor,
            'stroke-opacity': targetOpacity,
            'stroke-width': targetWidth.toFixed(2),
          },
          duration: 0.38,
          ease: 'power2.out',
        },
        0
      );
      tl.to(e.ambientDotPath, { opacity: edgeActive ? 0.88 : 0.12, duration: 0.35 }, 0);

      if (e.weightTag) {
        tl.to(
          e.weightTag,
          { opacity: isWeights ? 1 : 0, duration: 0.32, ease: 'power2.out' },
          isWeights ? 0.1 + idx * 0.025 : 0
        );
      }
    });

    const clampedMs = Math.max(1800, Math.min(12000, durationMs));
    restoreTimer = gsap.delayedCall(clampedMs / 1000, () => clearSpotlight(false));
  };

  return {
    setCamera,
    spotlight,
    clearSpotlight,
    destroy() {
      camTween?.kill();
      restoreTimer?.kill();
      spotlightTl?.kill();
      stopPulses();
      ambientAnims.forEach((a) => a.kill());
      cameraGroup.remove();
      defs.remove();
    },
  };
}

// ── Live /api/tutor/ask Client + Graceful Offline Fallback ───────────────────

function buildOfflineFallback(question: string): { replyText: string; targets: StageTargetId[] } {
  const q = question.toLowerCase();
  if (q.includes('bias') || q.includes('violet') || q.includes('pill') || q.includes('-12') || q.includes('-15')) {
    return {
      replyText:
        'Each neuron’s **bias** (the violet pill docked on top, like `b −12` or `b −15`) shifts its activation threshold up or down before outputting a number. Without bias, a neuron could only check weighted sums around zero — bias lets each neuron set its own tipping point.',
      targets: ['bias'],
    };
  }
  if (q.includes('layer') || q.includes('deep') || q.includes('hidden') || q.includes('multiple')) {
    return {
      replyText:
        'A single neuron can only draw one straight cut across Temperature and Rainfall. Stacking **Layer 1** (`+8`, `+4`, `+6`) into **Layer 2** (`+6`, `+4`) lets later neurons combine earlier patterns into curved pockets, rings, and islands that one line could never separate.',
      targets: ['layer-1', 'layer-2'],
    };
  }
  if (q.includes('weight') || q.includes('chosen') || q.includes('ribbon') || q.includes('thick')) {
    return {
      replyText:
        'Right now these **weights** (the connection ribbons — thicker means stronger influence) are shown already set. In the next beat, the network starts with random weights and automatically nudges them over many examples until its harvest predictions match the real farm data.',
      targets: ['weights'],
    };
  }
  if (q.includes('input') || q.includes('temp') || q.includes('rain') || q.includes('24') || q.includes('70')) {
    return {
      replyText:
        'The two **inputs** on the left feed this farm’s measurements into the network: **Temperature** (`24 °C`, orange) and **Rainfall** (`70 mm`, cobalt). Both numbers fan out to every neuron in Layer 1.',
      targets: ['inputs'],
    };
  }
  if (q.includes('yield') || q.includes('output') || q.includes('good') || q.includes('poor') || q.includes('+4')) {
    return {
      replyText:
        'The final **Yield** neuron combines Layer 2’s outputs through the green weights (`6 × 0.5 + 4 × 0.75 − 2 = +4`). Because `+4` is above zero, the network predicts a **GOOD** harvest.',
      targets: ['output'],
    };
  }
  return {
    replyText:
      'Signals move left to right through this `2 → 3 → 2 → 1` network: Temperature (`24 °C`) and Rainfall (`70 mm`) pass through weighted ribbons into Layer 1, then Layer 2, and finally into the Yield neuron (`+4`, **GOOD**). Ask about any part — weights, bias, or layers — and I’ll highlight it on stage.',
    targets: ['weights'],
  };
}

async function askTutorLive(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
}): Promise<{ replyText: string; targets: StageTargetId[]; durationMs: number; offline: boolean }> {
  const timeoutCtrl = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), REQUEST_TIMEOUT_MS);

  const onParentAbort = () => timeoutCtrl.abort();
  params.signal.addEventListener('abort', onParentAbort, { once: true });

  try {
    const res = await fetch(apiUrl('/api/tutor/ask'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: timeoutCtrl.signal,
      body: JSON.stringify({
        unitId: 'neural-networks-from-farms',
        chapterId: 'rock-chapter-2',
        partId: 'rock-one-neuron',
        locale: playerLocale(),
        courseId: 'neural-networks-from-farms',
        lessonId: 'rock-one-neuron',
        beatId: 'beat-2.1c',
        beatTitle: 'Multi-Layer Neural Network — Open Q&A Checkpoint',
        beatContext: BEAT_CONTEXT,
        question: params.question,
        history: params.history.slice(-6),
        recentTranscript: [CAPTION_SETTLED, CAPTION_PAUSED],
        sceneState: SCENE_STATE,
        stageSurface: STAGE_SURFACE,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as TutorAskResponse;
    const replyText = (data.replyText || data.spokenText || '').trim();
    if (!replyText) {
      throw new Error('Empty tutor response');
    }

    const targets: StageTargetId[] = [];
    let durationMs = 4500;
    if (Array.isArray(data.actions)) {
      for (const act of data.actions) {
        if (
          act &&
          act.type === 'highlight' &&
          typeof act.target === 'string' &&
          VALID_TARGETS.has(act.target as StageTargetId)
        ) {
          const t = act.target as StageTargetId;
          if (!targets.includes(t)) targets.push(t);
          if (typeof act.durationMs === 'number' && act.durationMs > 0) {
            durationMs = act.durationMs;
          }
        }
      }
    }

    return { replyText, targets, durationMs, offline: false };
  } catch (err) {
    if (params.signal.aborted) {
      throw err;
    }
    const fb = buildOfflineFallback(params.question);
    return {
      replyText: fb.replyText,
      targets: fb.targets,
      durationMs: 4500,
      offline: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', onParentAbort);
  }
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

function appendFormattedText(container: HTMLElement, text: string): void {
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
      code.className = 's21c-inline-code';
      code.textContent = tok.slice(1, -1);
      container.appendChild(code);
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      const math = document.createElement('span');
      math.className = 's21c-inline-math';
      math.textContent = prettyMath(tok.slice(1, -1));
      container.appendChild(math);
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

// ── Crisp Minimal Vector Icons (HTML-safe SVG) ───────────────────────────────

function makeIconSvg(paths: string[], viewBox = '0 0 24 24'): SVGSVGElement {
  const svg = svgEl('svg', { viewBox, 'aria-hidden': 'true' });
  paths.forEach((d) => {
    svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      svg
    );
  });
  return svg;
}

const iconSend = () => makeIconSvg(['M12 19V5', 'M6 11l6-6 6 6']);
const iconArrowRight = () => makeIconSvg(['M5 12h14', 'M13 6l6 6-6 6']);
const iconChat = () =>
  makeIconSvg([
    'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  ]);
const iconChevronDown = () => makeIconSvg(['M6 9l6 6 6-6']);
const iconChevronUp = () => makeIconSvg(['M18 15l-6-6-6 6']);
const iconReopen = () => makeIconSvg(['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5']);
const iconClose = () => makeIconSvg(['M18 6L6 18', 'M6 6l12 12']);

// ── Scoped CSS (Gallery Minimal, cqw-Scaled to 16:9 Stage) ───────────────────

function mountScopedStyle(css: string): () => void {
  const existing = document.querySelector<HTMLStyleElement>('style[data-rock-s21c="true"]');
  existing?.remove();
  const style = document.createElement('style');
  style.setAttribute('data-rock-s21c', 'true');
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

const S21C_STYLES = `
.s21c-overlay {
  position: absolute;
  inset: 0;
  z-index: 5;
  pointer-events: none;
  container-type: inline-size;
  font-family: var(--font-ui);
  color: var(--ink);
  overflow: hidden;
}

.s21c-overlay *,
.s21c-overlay *::before,
.s21c-overlay *::after {
  box-sizing: border-box;
}

/* ── Spotlight Status Badge (Top-Left of Stage) ──────────────────────────── */

.s21c-spotlight-pill {
  position: absolute;
  left: 2.4%;
  top: 4.2%;
  display: inline-flex;
  align-items: center;
  gap: 0.45cqw;
  padding: 0.36cqw 0.78cqw 0.36cqw 0.56cqw;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #d8e8e5;
  box-shadow: 0 8px 24px -14px rgba(15, 118, 110, 0.22);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  font-family: var(--font-mono);
  font-size: clamp(10px, 0.68cqw, 13px);
  font-weight: 600;
  color: #0f766e;
  letter-spacing: 0.02em;
  pointer-events: auto;
  opacity: 0;
  transform: translateY(-6px);
  transition: opacity 260ms var(--ease-default), transform 260ms var(--ease-default);
}

.s21c-spotlight-pill.is-visible {
  opacity: 1;
  transform: translateY(0);
}

.s21c-spotlight-dot {
  width: 0.48cqw;
  height: 0.48cqw;
  min-width: 6px;
  min-height: 6px;
  border-radius: 999px;
  background: #0d9488;
  flex-shrink: 0;
}

.s21c-spotlight-clear {
  appearance: none;
  border: none;
  background: transparent;
  color: #71717a;
  width: 1.1cqw;
  height: 1.1cqw;
  min-width: 16px;
  min-height: 16px;
  padding: 0;
  margin-left: 0.1cqw;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  cursor: pointer;
}

.s21c-spotlight-clear:hover {
  background: #f4f4f5;
  color: #111114;
}

.s21c-spotlight-clear svg {
  width: 72%;
  height: 72%;
}

/* ── Shared Typography, Messages, Chips & Buttons ────────────────────────── */

.s21c-inline-code {
  font-family: var(--font-mono);
  font-size: 0.9em;
  background: #f4f4f6;
  color: #111114;
  padding: 0.08em 0.34em;
  border-radius: 5px;
}

.s21c-inline-math {
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: #0f766e;
  font-weight: 500;
}

.s21c-msg-list {
  display: flex;
  flex-direction: column;
  gap: 0.65cqw;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #dcdce2 transparent;
}

.s21c-msg-list::-webkit-scrollbar {
  width: 5px;
}

.s21c-msg-list::-webkit-scrollbar-thumb {
  background: #dcdce2;
  border-radius: 999px;
}

.s21c-msg {
  display: flex;
  flex-direction: column;
  gap: 0.28cqw;
  animation: s21cFadeSlide 240ms var(--ease-default) both;
}

@keyframes s21cFadeSlide {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.s21c-msg.is-user {
  align-items: flex-end;
}

.s21c-msg.is-assistant {
  align-items: flex-start;
}

.s21c-bubble {
  font-size: clamp(11.5px, 0.79cqw, 15px);
  line-height: 1.48;
  letter-spacing: -0.008em;
  word-break: break-word;
}

.s21c-msg.is-user .s21c-bubble {
  max-width: 88%;
  background: #f0fdfa;
  border: 1px solid #cceee8;
  color: #0f3d39;
  padding: 0.48cqw 0.78cqw;
  border-radius: 0.85cqw 0.85cqw 0.24cqw 0.85cqw;
  font-weight: 500;
}

.s21c-msg.is-assistant .s21c-bubble {
  max-width: 96%;
  background: #ffffff;
  border: 1px solid #ececf1;
  color: #18181b;
  padding: 0.56cqw 0.82cqw;
  border-radius: 0.24cqw 0.85cqw 0.85cqw 0.85cqw;
}

.s21c-msg-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35cqw;
  padding-left: 0.15cqw;
}

.s21c-target-btn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 0.28cqw;
  padding: 0.18cqw 0.52cqw;
  border-radius: 999px;
  border: 1px solid #e2e8f0;
  background: #ffffff;
  color: #334155;
  font-family: var(--font-mono);
  font-size: clamp(9.5px, 0.62cqw, 11.5px);
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 160ms var(--ease-default),
    background-color 160ms var(--ease-default),
    transform 120ms var(--ease-default);
}

.s21c-target-btn:hover {
  background: #f8fafc;
  border-color: #94a3b8;
  transform: translateY(-1px);
}

.s21c-target-dot {
  width: 0.38cqw;
  height: 0.38cqw;
  min-width: 5px;
  min-height: 5px;
  border-radius: 999px;
}

.s21c-offline-tag {
  font-family: var(--font-mono);
  font-size: clamp(9px, 0.58cqw, 11px);
  color: #a1a1aa;
  letter-spacing: 0.02em;
}

/* Thinking indicator */
.s21c-thinking {
  display: inline-flex;
  align-items: center;
  gap: 0.3cqw;
  padding: 0.45cqw 0.72cqw;
  border-radius: 0.75cqw;
  background: #fafafa;
  border: 1px solid #ececf1;
  color: #71717a;
  font-size: clamp(11px, 0.72cqw, 13.5px);
}

.s21c-dots {
  display: inline-flex;
  gap: 3px;
}

.s21c-dots span {
  width: 4.5px;
  height: 4.5px;
  border-radius: 999px;
  background: #0d9488;
  opacity: 0.35;
  animation: s21cDotPulse 1.15s ease-in-out infinite;
}

.s21c-dots span:nth-child(2) {
  animation-delay: 0.16s;
}

.s21c-dots span:nth-child(3) {
  animation-delay: 0.32s;
}

@keyframes s21cDotPulse {
  0%, 80%, 100% {
    opacity: 0.28;
    transform: scale(0.86);
  }
  40% {
    opacity: 1;
    transform: scale(1.1);
  }
}

/* Starter question chips */
.s21c-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.42cqw;
}

.s21c-chip {
  appearance: none;
  border: 1px solid #dfece9;
  background: rgba(255, 255, 255, 0.92);
  color: #27272a;
  font-family: var(--font-ui);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  line-height: 1.2;
  padding: 0.38cqw 0.72cqw;
  border-radius: 999px;
  cursor: pointer;
  transition:
    background-color 160ms var(--ease-default),
    border-color 160ms var(--ease-default),
    color 160ms var(--ease-default),
    transform 120ms var(--ease-default);
  text-align: left;
}

.s21c-chip:hover:not(:disabled) {
  background: #f0fdfa;
  border-color: #5eead4;
  color: #0f766e;
  transform: translateY(-1px);
}

.s21c-chip:disabled {
  opacity: 0.5;
  cursor: default;
}

/* Shared input & send button */
.s21c-composer {
  display: flex;
  align-items: center;
  gap: 0.42cqw;
  background: #ffffff;
  border: 1.4px solid #d8e5e2;
  border-radius: 999px;
  padding: 0.28cqw 0.32cqw 0.28cqw 0.85cqw;
  transition: border-color 180ms var(--ease-default), box-shadow 200ms var(--ease-default);
}

.s21c-composer:focus-within {
  border-color: #0d9488;
  box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.s21c-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #111114;
  font-family: var(--font-ui);
  font-size: clamp(11.5px, 0.8cqw, 15px);
  font-weight: 450;
  line-height: 1.3;
  padding: 0.22cqw 0;
}

.s21c-input::placeholder {
  color: #9ca3af;
}

.s21c-send-btn {
  appearance: none;
  border: none;
  width: 1.88cqw;
  height: 1.88cqw;
  min-width: 28px;
  min-height: 28px;
  border-radius: 999px;
  background: #0d9488;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  cursor: pointer;
  transition:
    background-color 160ms var(--ease-default),
    transform 120ms var(--ease-default),
    opacity 160ms var(--ease-default);
}

.s21c-send-btn:hover:not(:disabled) {
  background: #0f766e;
  transform: scale(1.04);
}

.s21c-send-btn:disabled {
  background: #e4e4e7;
  color: #a1a1aa;
  cursor: default;
}

.s21c-send-btn svg {
  width: 54%;
  height: 54%;
}

/* Prominent-yet-calm Continue button */
.s21c-continue-btn {
  appearance: none;
  border: 1px solid #111114;
  background: #111114;
  color: #ffffff;
  font-family: var(--font-ui);
  font-size: clamp(11.5px, 0.8cqw, 15px);
  font-weight: 600;
  letter-spacing: -0.01em;
  padding: 0.56cqw 1.05cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.42cqw;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 160ms var(--ease-default),
    transform 130ms var(--ease-default),
    box-shadow 180ms var(--ease-default);
}

.s21c-continue-btn:hover {
  background: #232329;
  box-shadow: 0 8px 20px -12px rgba(17, 17, 20, 0.45);
  transform: translateY(-1px);
}

.s21c-continue-btn:active {
  transform: scale(0.985);
}

.s21c-continue-btn svg {
  width: 0.95cqw;
  height: 0.95cqw;
  min-width: 13px;
  min-height: 13px;
  transition: transform 180ms var(--ease-default);
}

.s21c-continue-btn:hover svg {
  transform: translateX(2px);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * VARIANT A — Side Studio Rail (Right Editorial Column)
 * ═══════════════════════════════════════════════════════════════════════════ */

.s21c-rail {
  position: absolute;
  right: 2.3%;
  top: 7.4%;
  bottom: 6.2%;
  width: 31.2%;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid #d9eae6;
  border-radius: 1.25cqw;
  box-shadow:
    0 18px 42px -26px rgba(15, 118, 110, 0.24),
    0 2px 10px -4px rgba(17, 17, 20, 0.05);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow: hidden;
}

.s21c-rail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6cqw;
  padding: 0.95cqw 1.15cqw 0.82cqw;
  border-bottom: 1px solid #eef2f1;
}

.s21c-rail-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.48cqw;
}

.s21c-status-dot {
  width: 0.48cqw;
  height: 0.48cqw;
  min-width: 7px;
  min-height: 7px;
  border-radius: 999px;
  background: #0d9488;
}

.s21c-rail-title {
  font-size: clamp(12.5px, 0.88cqw, 16.5px);
  font-weight: 600;
  color: #111114;
  letter-spacing: -0.015em;
}

.s21c-rail-badge {
  font-family: var(--font-mono);
  font-size: clamp(9.5px, 0.62cqw, 11.5px);
  font-weight: 600;
  color: #0f766e;
  background: #f0fdfa;
  border: 1px solid #cceee8;
  padding: 0.18cqw 0.48cqw;
  border-radius: 999px;
  letter-spacing: 0.04em;
}

.s21c-rail-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.38cqw;
}

.s21c-rail-reset-btn {
  appearance: none;
  border: 1px solid #e4e4ea;
  background: #ffffff;
  color: #71717a;
  font-family: var(--font-ui);
  font-size: clamp(9.5px, 0.64cqw, 12px);
  font-weight: 500;
  padding: 0.18cqw 0.54cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.24cqw;
  cursor: pointer;
  transition:
    background-color 150ms var(--ease-default),
    border-color 150ms var(--ease-default),
    color 150ms var(--ease-default);
}

.s21c-rail-reset-btn:hover {
  background: #f4f4f6;
  border-color: #d4d4dc;
  color: #111114;
}

.s21c-rail-reset-btn svg {
  width: 0.72cqw;
  height: 0.72cqw;
  min-width: 10px;
  min-height: 10px;
}

.s21c-rail-body {
  flex: 1;
  min-height: 0;
  padding: 0.92cqw 1.05cqw;
  display: flex;
  flex-direction: column;
  gap: 0.72cqw;
}

.s21c-rail-empty {
  margin-top: auto;
  margin-bottom: auto;
  display: flex;
  flex-direction: column;
  gap: 0.72cqw;
  padding: 0.35cqw 0.1cqw;
}

.s21c-rail-empty-note {
  font-size: clamp(11.5px, 0.8cqw, 15px);
  line-height: 1.5;
  color: #52525b;
  margin: 0;
}

.s21c-rail-empty .s21c-chips {
  flex-direction: column;
  align-items: stretch;
}

.s21c-rail-empty .s21c-chip {
  border-radius: 0.72cqw;
  padding: 0.52cqw 0.78cqw;
}

.s21c-rail-footer {
  padding: 0.78cqw 1.05cqw 0.95cqw;
  border-top: 1px solid #eef2f1;
  background: rgba(250, 252, 252, 0.86);
  display: flex;
  flex-direction: column;
  gap: 0.68cqw;
}

.s21c-rail-footer .s21c-continue-btn {
  width: 100%;
  padding: 0.64cqw 1.05cqw;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * VARIANT B — Bottom Conversation Ribbon (Centered Horizontal Dock + Tray)
 * ═══════════════════════════════════════════════════════════════════════════ */

.s21c-ribbon-wrap {
  position: absolute;
  left: 50%;
  bottom: 4.4%;
  transform: translateX(-50%);
  width: 71%;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.58cqw;
}

.s21c-ribbon-wrap.is-compact {
  width: 64%;
}

.s21c-ribbon-pending-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.52cqw;
  max-width: 100%;
  padding: 0.4cqw 0.85cqw;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid #d9eae6;
  box-shadow:
    0 12px 28px -20px rgba(15, 118, 110, 0.24),
    0 2px 8px -4px rgba(17, 17, 20, 0.05);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  font-size: clamp(11px, 0.74cqw, 14px);
  color: #52525b;
  animation: s21cFadeSlide 220ms var(--ease-default) both;
}

.s21c-ribbon-pending-q {
  color: #0f3d39;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 34cqw;
}

.s21c-ribbon-pending-sep {
  color: #cbd5e1;
}

.s21c-ribbon-tray {
  width: 100%;
  pointer-events: auto;
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid #d9eae6;
  border-radius: 1.15cqw;
  box-shadow:
    0 14px 34px -22px rgba(15, 118, 110, 0.24),
    0 2px 8px -4px rgba(17, 17, 20, 0.05);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.s21c-ribbon-tray-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.44cqw 0.9cqw;
  border-bottom: 1px solid #eef2f1;
  background: rgba(248, 252, 251, 0.82);
}

.s21c-ribbon-tray-label {
  display: inline-flex;
  align-items: center;
  gap: 0.4cqw;
  font-family: var(--font-mono);
  font-size: clamp(9.5px, 0.64cqw, 12px);
  font-weight: 600;
  color: #0f766e;
  letter-spacing: 0.04em;
}

.s21c-icon-toggle {
  appearance: none;
  border: none;
  background: transparent;
  color: #71717a;
  font-family: var(--font-ui);
  font-size: clamp(10px, 0.68cqw, 12.5px);
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 0.22cqw;
  padding: 0.16cqw 0.42cqw;
  border-radius: 999px;
  cursor: pointer;
}

.s21c-icon-toggle:hover {
  background: #eef2f1;
  color: #111114;
}

.s21c-icon-toggle svg {
  width: 0.85cqw;
  height: 0.85cqw;
  min-width: 12px;
  min-height: 12px;
}

.s21c-ribbon-messages {
  max-height: 11.4cqw;
  padding: 0.68cqw 0.92cqw;
}

.s21c-ribbon-chips-row {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.45cqw;
}

.s21c-ribbon-bar {
  width: 100%;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 0.62cqw;
  background: rgba(255, 255, 255, 0.96);
  border: 1.4px solid #cce5df;
  border-radius: 999px;
  padding: 0.36cqw 0.38cqw 0.36cqw 0.56cqw;
  box-shadow:
    0 12px 30px -20px rgba(15, 118, 110, 0.26),
    0 0 0 3px rgba(13, 148, 136, 0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.s21c-ribbon-bar .s21c-composer {
  flex: 1;
  border-color: transparent;
  background: transparent;
  padding: 0.12cqw 0.24cqw 0.12cqw 0.45cqw;
  box-shadow: none;
}

.s21c-ribbon-bar .s21c-composer:focus-within {
  border-color: transparent;
  box-shadow: none;
}

.s21c-ribbon-divider {
  width: 1px;
  height: 1.65cqw;
  min-height: 20px;
  background: #e4e4e9;
  flex-shrink: 0;
}

.s21c-ribbon-history-pill {
  appearance: none;
  border: 1px solid #d9eae6;
  background: #f0fdfa;
  color: #0f766e;
  font-family: var(--font-mono);
  font-size: clamp(9.5px, 0.65cqw, 12px);
  font-weight: 600;
  padding: 0.32cqw 0.62cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.28cqw;
  cursor: pointer;
  flex-shrink: 0;
}

.s21c-ribbon-history-pill:hover {
  background: #ccfbf1;
}

.s21c-ribbon-history-pill svg {
  width: 0.8cqw;
  height: 0.8cqw;
  min-width: 11px;
  min-height: 11px;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * VARIANT C — Floating Popover Sheet (Full-Canvas + On-Demand Sheet)
 * ═══════════════════════════════════════════════════════════════════════════ */

.s21c-sheet-card {
  position: absolute;
  right: 2.5%;
  bottom: 13.8%;
  width: 31.5%;
  height: 67.5%;
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid #d5e8e4;
  border-radius: 1.25cqw;
  box-shadow:
    0 24px 54px -26px rgba(15, 118, 110, 0.30),
    0 4px 14px -6px rgba(17, 17, 20, 0.08);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  overflow: hidden;
  transform-origin: bottom right;
}

.s21c-sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.82cqw 0.95cqw 0.74cqw 1.05cqw;
  border-bottom: 1px solid #eef2f1;
}

.s21c-sheet-close {
  appearance: none;
  border: 1px solid #eaeaef;
  background: #ffffff;
  color: #52525b;
  width: 1.65cqw;
  height: 1.65cqw;
  min-width: 24px;
  min-height: 24px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 150ms var(--ease-default), color 150ms var(--ease-default);
}

.s21c-sheet-close:hover {
  background: #f4f4f6;
  color: #111114;
}

.s21c-sheet-close svg {
  width: 58%;
  height: 58%;
}

.s21c-sheet-body {
  flex: 1;
  min-height: 0;
  padding: 0.85cqw 0.98cqw;
  display: flex;
  flex-direction: column;
  gap: 0.65cqw;
}

.s21c-sheet-footer {
  padding: 0.68cqw 0.92cqw 0.82cqw;
  border-top: 1px solid #eef2f1;
  background: rgba(250, 252, 252, 0.86);
}

.s21c-sheet-dock {
  position: absolute;
  left: 50%;
  bottom: 4.6%;
  transform: translateX(-50%);
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.56cqw;
}

.s21c-sheet-dock.is-shifted {
  left: auto;
  right: 2.5%;
  transform: none;
  align-items: flex-end;
}

.s21c-action-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.42cqw;
  padding: 0.36cqw;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.96);
  border: 1.4px solid #cce5df;
  box-shadow:
    0 14px 32px -20px rgba(15, 118, 110, 0.28),
    0 0 0 3px rgba(13, 148, 136, 0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.s21c-ask-trigger {
  appearance: none;
  border: 1px solid #cceee8;
  background: #f0fdfa;
  color: #0f766e;
  font-family: var(--font-ui);
  font-size: clamp(11.5px, 0.8cqw, 15px);
  font-weight: 600;
  letter-spacing: -0.01em;
  padding: 0.54cqw 0.98cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.46cqw;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 160ms var(--ease-default),
    border-color 160ms var(--ease-default),
    color 160ms var(--ease-default),
    transform 120ms var(--ease-default);
}

.s21c-ask-trigger:hover {
  background: #ccfbf1;
  border-color: #5eead4;
}

.s21c-ask-trigger.is-open {
  background: #0d9488;
  border-color: #0d9488;
  color: #ffffff;
}

.s21c-ask-trigger svg {
  width: 0.92cqw;
  height: 0.92cqw;
  min-width: 13px;
  min-height: 13px;
}

.s21c-count-badge {
  font-family: var(--font-mono);
  font-size: clamp(9.5px, 0.62cqw, 11.5px);
  font-weight: 700;
  padding: 0.1cqw 0.42cqw;
  border-radius: 999px;
  background: rgba(15, 118, 110, 0.14);
  color: inherit;
}

.s21c-ask-trigger.is-open .s21c-count-badge {
  background: rgba(255, 255, 255, 0.24);
}

/* ── Continued State Quiet Pill + Subtle Re-open Button ──────────────────── */

.s21c-continued-bar {
  position: absolute;
  left: 50%;
  bottom: 5.2%;
  transform: translateX(-50%);
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.72cqw;
  padding: 0.48cqw 0.58cqw 0.48cqw 1.05cqw;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid #e4e4ea;
  box-shadow: 0 12px 28px -20px rgba(17, 17, 20, 0.24);
}

.s21c-continued-text {
  font-family: var(--font-mono);
  font-size: clamp(11px, 0.74cqw, 14px);
  font-weight: 500;
  color: #52525b;
  letter-spacing: 0.01em;
}

.s21c-reopen-btn {
  appearance: none;
  border: 1px solid #e4e4ea;
  background: #f5f5f7;
  color: #27272a;
  font-family: var(--font-ui);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  padding: 0.34cqw 0.74cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.32cqw;
  cursor: pointer;
  transition: background-color 150ms var(--ease-default), border-color 150ms var(--ease-default);
}

.s21c-reopen-btn:hover {
  background: #ececf0;
  border-color: #d4d4dc;
}

.s21c-reopen-btn svg {
  width: 0.78cqw;
  height: 0.78cqw;
  min-width: 11px;
  min-height: 11px;
}
`;

// ── Camera Presets per Layout ────────────────────────────────────────────────

function resolveVariantId(id: string | undefined): VariantId {
  if (
    id === 'side-rail' ||
    id === 'bottom-ribbon' ||
    id === 'floating-sheet' ||
    id === 'ribbon-to-rail'
  ) {
    return id;
  }
  return 'ribbon-to-rail';
}

function getCameraForLayout(
  variant: VariantId,
  opts: { ready: boolean; continued: boolean; sheetOpen: boolean; messageCount: number }
): { x: number; y: number; s: number } {
  if (!opts.ready || opts.continued) {
    return { x: 960, y: 540, s: 0.92 };
  }
  switch (variant) {
    case 'side-rail':
      return { x: 632, y: 536, s: 0.70 };
    case 'bottom-ribbon':
      return { x: 960, y: 382, s: 0.71 };
    case 'floating-sheet':
      return opts.sheetOpen
        ? { x: 632, y: 510, s: 0.70 }
        : { x: 960, y: 492, s: 0.87 };
    case 'ribbon-to-rail':
      return opts.messageCount > 1
        ? { x: 632, y: 536, s: 0.70 }
        : { x: 960, y: 472, s: 0.86 };
  }
}

// ── Main Slice Definition ────────────────────────────────────────────────────

export const s2_1c_qa: SliceDefinition = {
  id: '2.1c',
  code: '2.1c',
  title: 'Slice 2.1c — Q&A Checkpoint',
  narration: CAPTION_SETTLED,
  defaultVariant: 'ribbon-to-rail',
  variants: [
    { id: 'side-rail', label: 'A: Side Studio Rail' },
    { id: 'bottom-ribbon', label: 'B: Bottom Ribbon' },
    { id: 'floating-sheet', label: 'C: Floating Sheet' },
    { id: 'ribbon-to-rail', label: 'D: Ribbon → Rail' },
  ],

  mount(container, options): SliceInstance {
    container.replaceChildren();
    const removeStyle = mountScopedStyle(S21C_STYLES);

    // ── Base 1920×1080 SVG Stage
    const svg = svgEl(
      'svg',
      {
        viewBox: `0 0 ${stage.width} ${stage.height}`,
        preserveAspectRatio: 'xMidYMid meet',
        role: 'img',
        'aria-label': 'Settled 2-3-2-1 neural network paused for open Q&A',
      },
      container
    );

    const cueUnderlay = svgEl('g', { class: 's21c-cue-underlay' }, svg);
    const networkLayer = svgEl('g', { class: 's21c-network-layer' }, svg);
    const cueOverlay = svgEl('g', { class: 's21c-cue-overlay' }, svg);

    // Locked Aurora Rim (`tidal-aurora-rim`)
    const aurora = createAuroraRimController(cueUnderlay, cueOverlay, options.shell);
    aurora.setInteractive(false, true);

    // HTML Overlay (16:9 cqw-scaled inside stage-frame)
    const overlayEl = document.createElement('div');
    overlayEl.className = 's21c-overlay';
    container.appendChild(overlayEl);

    // Top-left Spotlight Status Pill
    const spotlightPill = document.createElement('div');
    spotlightPill.className = 's21c-spotlight-pill';
    const spotlightDot = document.createElement('span');
    spotlightDot.className = 's21c-spotlight-dot';
    const spotlightText = document.createElement('span');
    const spotlightClearBtn = document.createElement('button');
    spotlightClearBtn.type = 'button';
    spotlightClearBtn.className = 's21c-spotlight-clear';
    spotlightClearBtn.title = 'Clear highlight';
    spotlightClearBtn.appendChild(iconClose());
    spotlightPill.append(spotlightDot, spotlightText, spotlightClearBtn);
    overlayEl.appendChild(spotlightPill);

    const uiMount = document.createElement('div');
    overlayEl.appendChild(uiMount);

    // ── Shared Live State (Preserved across A / B / C / D Variant Switches!)
    let currentVariant: VariantId = resolveVariantId(options.variantId);
    let variantDPhase: VariantDPhase = 'none';

    const state = {
      messages: [] as ChatMessage[],
      isPending: false,
      isContinued: false,
      checkpointReady: false,
      sheetOpen: false,
      ribbonExpanded: true,
      draftText: '',
    };

    let activeAbort: AbortController | null = null;
    let settleTimer: gsap.core.Tween | null = null;
    let uiEnterTween: gsap.core.Tween | null = null;
    let morphTl: gsap.core.Timeline | null = null;
    let exitingEl: HTMLElement | null = null;
    let msgCounter = 1;
    let destroyed = false;

    const cleanupTransition = () => {
      morphTl?.kill();
      morphTl = null;
      uiEnterTween?.kill();
      uiEnterTween = null;
      if (exitingEl) {
        exitingEl.remove();
        exitingEl = null;
      }
    };

    const network = buildSettledNetworkStage(networkLayer, (targets) => {
      if (targets.length === 0) {
        spotlightPill.classList.remove('is-visible');
        return;
      }
      const label = targets.map((t) => TARGET_LABELS[t]).join(' + ');
      spotlightText.textContent = `Spotlighting · ${label}`;
      spotlightDot.style.background = TARGET_ACCENTS[targets[0]];
      spotlightPill.classList.add('is-visible');
    });

    spotlightClearBtn.addEventListener('click', () => {
      network.clearSpotlight(false);
    });

    const syncCamera = (immediate = false) => {
      const target = getCameraForLayout(currentVariant, {
        ready: state.checkpointReady,
        continued: state.isContinued,
        sheetOpen: state.sheetOpen,
        messageCount: state.messages.length,
      });
      network.setCamera(target.x, target.y, target.s, immediate);
    };

    // ── Question Submission Flow
    const submitQuestion = async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || state.isPending || state.isContinued || destroyed) return;

      // Ensure conversation surface is visible when asking
      if (currentVariant === 'floating-sheet' && !state.sheetOpen) {
        state.sheetOpen = true;
        syncCamera(false);
      }
      if (currentVariant === 'bottom-ribbon') {
        state.ribbonExpanded = true;
      }

      const priorHistory = state.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      state.messages.push({
        id: `m-${msgCounter++}`,
        role: 'user',
        content: question,
      });
      state.draftText = '';
      state.isPending = true;
      renderUI(false, true, false);

      activeAbort?.abort();
      activeAbort = new AbortController();

      try {
        const result = await askTutorLive({
          question,
          history: priorHistory,
          signal: activeAbort.signal,
        });
        if (destroyed) return;

        state.messages.push({
          id: `m-${msgCounter++}`,
          role: 'assistant',
          content: result.replyText,
          targets: result.targets.length > 0 ? result.targets : undefined,
          offline: result.offline,
        });
        state.isPending = false;
        renderUI(false, true, currentVariant === 'ribbon-to-rail');

        if (result.targets.length > 0) {
          network.spotlight(result.targets, result.durationMs);
        }
      } catch {
        if (destroyed) return;
        state.isPending = false;
        renderUI(false, false, false);
      }
    };

    // ── Continue / Re-open / Reset Checkpoint Flows
    const handleContinue = () => {
      if (state.isContinued) return;
      activeAbort?.abort();
      state.isPending = false;
      state.isContinued = true;
      variantDPhase = 'none';
      network.clearSpotlight(false);
      aurora.setInteractive(false, false);
      options.setCaption(CAPTION_CONTINUED);
      syncCamera(false);
      renderUI(true, false, false);
    };

    const handleReopen = () => {
      if (!state.isContinued) return;
      state.isContinued = false;
      state.checkpointReady = true;
      variantDPhase = 'none';
      aurora.setInteractive(true, false);
      options.setCaption(CAPTION_PAUSED);
      syncCamera(false);
      renderUI(true, state.messages.length > 0, false);
    };

    const handleClearChat = () => {
      activeAbort?.abort();
      state.messages = [];
      state.isPending = false;
      state.draftText = '';
      network.clearSpotlight(false);
      syncCamera(false);
      renderUI(false, false, false);
    };

    // ── Shared Sub-Component Builders
    const buildMessageList = (extraClass = ''): HTMLDivElement => {
      const list = document.createElement('div');
      list.className = `s21c-msg-list ${extraClass}`.trim();

      for (const msg of state.messages) {
        const row = document.createElement('div');
        row.className = `s21c-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`;

        const bubble = document.createElement('div');
        bubble.className = 's21c-bubble';
        if (msg.role === 'assistant') {
          appendFormattedText(bubble, msg.content);
        } else {
          bubble.textContent = msg.content;
        }
        row.appendChild(bubble);

        if (msg.role === 'assistant' && ((msg.targets && msg.targets.length > 0) || msg.offline)) {
          const meta = document.createElement('div');
          meta.className = 's21c-msg-meta';
          if (msg.targets) {
            for (const target of msg.targets) {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 's21c-target-btn';
              btn.title = `Highlight ${TARGET_LABELS[target]} on stage`;
              const dot = document.createElement('span');
              dot.className = 's21c-target-dot';
              dot.style.background = TARGET_ACCENTS[target];
              btn.append(dot, document.createTextNode(TARGET_LABELS[target]));
              btn.addEventListener('click', () => {
                network.spotlight([target], 4500);
              });
              meta.appendChild(btn);
            }
          }
          if (msg.offline) {
            const tag = document.createElement('span');
            tag.className = 's21c-offline-tag';
            tag.textContent = 'offline preview';
            meta.appendChild(tag);
          }
          row.appendChild(meta);
        }

        list.appendChild(row);
      }

      if (state.isPending) {
        const pendingWrap = document.createElement('div');
        pendingWrap.className = 's21c-msg is-assistant';
        const badge = document.createElement('div');
        badge.className = 's21c-thinking';
        const dots = document.createElement('span');
        dots.className = 's21c-dots';
        dots.append(
          document.createElement('span'),
          document.createElement('span'),
          document.createElement('span')
        );
        badge.append(dots, document.createTextNode('Thinking…'));
        pendingWrap.appendChild(badge);
        list.appendChild(pendingWrap);
      }

      return list;
    };

    const buildStarterChips = (): HTMLDivElement => {
      const wrap = document.createElement('div');
      wrap.className = 's21c-chips';
      for (const q of STARTER_QUESTIONS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 's21c-chip';
        chip.disabled = state.isPending;
        chip.textContent = q;
        chip.addEventListener('click', () => void submitQuestion(q));
        wrap.appendChild(chip);
      }
      return wrap;
    };

    const buildComposer = (placeholder: string): { form: HTMLFormElement; input: HTMLInputElement } => {
      const form = document.createElement('form');
      form.className = 's21c-composer';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 's21c-input';
      input.placeholder = placeholder;
      input.value = state.draftText;
      input.disabled = state.isPending;
      input.setAttribute('aria-label', 'Ask a question about this neural network');

      const sendBtn = document.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 's21c-send-btn';
      sendBtn.title = 'Send question';
      sendBtn.disabled = state.isPending || !state.draftText.trim();
      sendBtn.appendChild(iconSend());

      input.addEventListener('input', () => {
        state.draftText = input.value;
        sendBtn.disabled = state.isPending || !input.value.trim();
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          input.blur();
        }
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        void submitQuestion(input.value);
      });

      form.append(input, sendBtn);
      return { form, input };
    };

    const buildContinueButton = (label: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 's21c-continue-btn';
      btn.append(document.createTextNode(label), iconArrowRight());
      btn.addEventListener('click', handleContinue);
      return btn;
    };

    const buildSideRail = (opts: { showClear?: boolean } = {}): {
      rail: HTMLElement;
      msgListEl: HTMLDivElement | null;
      input: HTMLInputElement;
    } => {
      const rail = document.createElement('aside');
      rail.className = 's21c-rail';
      rail.setAttribute('aria-label', 'Q&A Tutor Panel');

      const header = document.createElement('div');
      header.className = 's21c-rail-header';
      const titleWrap = document.createElement('div');
      titleWrap.className = 's21c-rail-title-wrap';
      const dot = document.createElement('span');
      dot.className = 's21c-status-dot';
      const title = document.createElement('span');
      title.className = 's21c-rail-title';
      title.textContent = 'Ask about this network';
      titleWrap.append(dot, title);

      const badge = document.createElement('span');
      badge.className = 's21c-rail-badge';
      badge.textContent = 'Q&A';

      if (opts.showClear && state.messages.length > 0) {
        const actions = document.createElement('div');
        actions.className = 's21c-rail-header-actions';

        const resetBtn = document.createElement('button');
        resetBtn.type = 'button';
        resetBtn.className = 's21c-rail-reset-btn';
        resetBtn.title = 'Clear conversation and return to Bottom Ribbon';
        resetBtn.append(iconReopen(), document.createTextNode('Clear'));
        resetBtn.addEventListener('click', handleClearChat);

        actions.append(resetBtn, badge);
        header.append(titleWrap, actions);
      } else {
        header.append(titleWrap, badge);
      }

      const body = document.createElement('div');
      body.className = 's21c-rail-body';

      let msgListEl: HTMLDivElement | null = null;
      if (state.messages.length === 0 && !state.isPending) {
        const empty = document.createElement('div');
        empty.className = 's21c-rail-empty';
        const note = document.createElement('p');
        note.className = 's21c-rail-empty-note';
        note.textContent =
          'Curious how the weights, bias pills, or hidden layers work together? Ask anything — or pick a starter below.';
        empty.append(note, buildStarterChips());
        body.appendChild(empty);
      } else {
        msgListEl = buildMessageList();
        msgListEl.style.flex = '1';
        body.appendChild(msgListEl);
      }

      const footer = document.createElement('div');
      footer.className = 's21c-rail-footer';
      const { form, input } = buildComposer('Ask a question…');
      footer.append(form, buildContinueButton('Continue to Beat 2.2'));

      rail.append(header, body, footer);
      return { rail, msgListEl, input };
    };

    const buildCompactRibbon = (): { wrap: HTMLElement; input: HTMLInputElement } => {
      const wrap = document.createElement('section');
      wrap.className = 's21c-ribbon-wrap is-compact';
      wrap.setAttribute('aria-label', 'Q&A Conversation Dock');

      if (state.messages.length === 1) {
        const pill = document.createElement('div');
        pill.className = 's21c-ribbon-pending-pill';

        const qSpan = document.createElement('span');
        qSpan.className = 's21c-ribbon-pending-q';
        qSpan.textContent = `“${state.messages[0].content}”`;
        pill.appendChild(qSpan);

        if (state.isPending) {
          const sep = document.createElement('span');
          sep.className = 's21c-ribbon-pending-sep';
          sep.textContent = '·';

          const dots = document.createElement('span');
          dots.className = 's21c-dots';
          dots.append(
            document.createElement('span'),
            document.createElement('span'),
            document.createElement('span')
          );
          pill.append(sep, dots, document.createTextNode('Thinking…'));
        }
        wrap.appendChild(pill);
      }

      const bar = document.createElement('div');
      bar.className = 's21c-ribbon-bar';

      const { form, input } = buildComposer('Ask anything about weights, layers, or bias…');
      const divider = document.createElement('div');
      divider.className = 's21c-ribbon-divider';

      bar.append(form, divider, buildContinueButton('Continue'));
      wrap.appendChild(bar);
      return { wrap, input };
    };

    // ── Render Active Variant UI
    const renderUI = (animateEntrance = false, scrollToBottom = false, focusInput = false) => {
      // Capture any live Variant D surface before clearing so B ↔ A morphs glide smoothly
      const isVariantDMorphReady =
        currentVariant === 'ribbon-to-rail' && state.checkpointReady && !state.isContinued;
      const wantDPhase: VariantDPhase = state.messages.length > 1 ? 'rail' : 'ribbon';
      const prevRibbonEl =
        isVariantDMorphReady && variantDPhase === 'ribbon' && wantDPhase === 'rail'
          ? uiMount.querySelector<HTMLElement>('.s21c-ribbon-wrap')
          : null;
      const prevRailEl =
        isVariantDMorphReady && variantDPhase === 'rail' && wantDPhase === 'ribbon'
          ? uiMount.querySelector<HTMLElement>('.s21c-rail')
          : null;

      cleanupTransition();
      uiMount.replaceChildren();

      if (!state.checkpointReady && !state.isContinued) {
        variantDPhase = 'none';
        return;
      }

      // Quiet "Continuing to Beat 2.2 →" + Re-open ↺ note
      if (state.isContinued) {
        variantDPhase = 'none';
        const bar = document.createElement('div');
        bar.className = 's21c-continued-bar';

        const text = document.createElement('span');
        text.className = 's21c-continued-text';
        text.textContent = 'Continuing to Beat 2.2 →';

        const reopenBtn = document.createElement('button');
        reopenBtn.type = 'button';
        reopenBtn.className = 's21c-reopen-btn';
        reopenBtn.append(iconReopen(), document.createTextNode('Re-open'));
        reopenBtn.addEventListener('click', handleReopen);

        bar.append(text, reopenBtn);
        uiMount.appendChild(bar);

        if (animateEntrance) {
          uiEnterTween = gsap.fromTo(
            bar,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }
          );
        }
        return;
      }

      let msgListEl: HTMLDivElement | null = null;

      if (currentVariant === 'ribbon-to-rail') {
        // ── VARIANT D: Bottom Ribbon (<= 1 msg) → Side Studio Rail (> 1 msg)
        if (wantDPhase === 'rail') {
          const { rail, msgListEl: railList, input } = buildSideRail({ showClear: true });
          msgListEl = railList;
          variantDPhase = 'rail';

          if (prevRibbonEl) {
            // Smooth choreographed B → A morph!
            exitingEl = prevRibbonEl;
            exitingEl.style.pointerEvents = 'none';
            uiMount.append(exitingEl, rail);
            syncCamera(false);

            morphTl = gsap.timeline();
            morphTl.to(
              exitingEl,
              {
                opacity: 0,
                y: 26,
                xPercent: -50,
                scale: 0.985,
                duration: 0.34,
                ease: 'power2.in',
                onComplete: () => {
                  exitingEl?.remove();
                  exitingEl = null;
                },
              },
              0
            );
            morphTl.fromTo(
              rail,
              { opacity: 0, x: 42 },
              {
                opacity: 1,
                x: 0,
                duration: 0.52,
                ease: 'power3.out',
                onComplete: () => {
                  if (!destroyed && !state.isPending) {
                    input.focus({ preventScroll: true });
                  }
                },
              },
              0.14
            );
          } else {
            uiMount.appendChild(rail);
            if (animateEntrance) {
              uiEnterTween = gsap.fromTo(
                rail,
                { opacity: 0, x: 24 },
                { opacity: 1, x: 0, duration: 0.46, ease: 'power3.out' }
              );
            }
            if (focusInput && !state.isPending) {
              requestAnimationFrame(() => {
                if (!destroyed) input.focus({ preventScroll: true });
              });
            }
          }
        } else {
          const { wrap } = buildCompactRibbon();
          variantDPhase = 'ribbon';

          if (prevRailEl) {
            // Smooth reverse A → B morph when clearing chat!
            exitingEl = prevRailEl;
            exitingEl.style.pointerEvents = 'none';
            uiMount.append(exitingEl, wrap);
            syncCamera(false);

            morphTl = gsap.timeline();
            morphTl.to(
              exitingEl,
              {
                opacity: 0,
                x: 36,
                duration: 0.32,
                ease: 'power2.in',
                onComplete: () => {
                  exitingEl?.remove();
                  exitingEl = null;
                },
              },
              0
            );
            morphTl.fromTo(
              wrap,
              { opacity: 0, y: 20, xPercent: -50 },
              { opacity: 1, y: 0, xPercent: -50, duration: 0.44, ease: 'power3.out' },
              0.16
            );
          } else {
            uiMount.appendChild(wrap);
            if (animateEntrance) {
              uiEnterTween = gsap.fromTo(
                wrap,
                { opacity: 0, y: 18, xPercent: -50 },
                { opacity: 1, y: 0, xPercent: -50, duration: 0.46, ease: 'power3.out' }
              );
            }
          }
        }
      } else if (currentVariant === 'side-rail') {
        // ── VARIANT A: Side Studio Rail
        variantDPhase = 'none';
        const { rail, msgListEl: railList } = buildSideRail({ showClear: false });
        msgListEl = railList;
        uiMount.appendChild(rail);

        if (animateEntrance) {
          uiEnterTween = gsap.fromTo(
            rail,
            { opacity: 0, x: 24 },
            { opacity: 1, x: 0, duration: 0.46, ease: 'power3.out' }
          );
        }
      } else if (currentVariant === 'bottom-ribbon') {
        // ── VARIANT B: Bottom Conversation Ribbon
        variantDPhase = 'none';
        const wrap = document.createElement('section');
        wrap.className = 's21c-ribbon-wrap';
        wrap.setAttribute('aria-label', 'Q&A Conversation Dock');

        const hasThread = state.messages.length > 0 || state.isPending;

        if (hasThread && state.ribbonExpanded) {
          const tray = document.createElement('div');
          tray.className = 's21c-ribbon-tray';

          const head = document.createElement('div');
          head.className = 's21c-ribbon-tray-head';
          const lbl = document.createElement('span');
          lbl.className = 's21c-ribbon-tray-label';
          const dot = document.createElement('span');
          dot.className = 's21c-status-dot';
          lbl.append(dot, document.createTextNode('Q&A THREAD'));

          const hideBtn = document.createElement('button');
          hideBtn.type = 'button';
          hideBtn.className = 's21c-icon-toggle';
          hideBtn.append(document.createTextNode('Hide'), iconChevronDown());
          hideBtn.addEventListener('click', () => {
            state.ribbonExpanded = false;
            renderUI(false, false, false);
          });

          head.append(lbl, hideBtn);
          msgListEl = buildMessageList('s21c-ribbon-messages');
          tray.append(head, msgListEl);
          wrap.appendChild(tray);
        } else if (!hasThread) {
          const chipsRow = document.createElement('div');
          chipsRow.className = 's21c-ribbon-chips-row';
          chipsRow.appendChild(buildStarterChips());
          wrap.appendChild(chipsRow);
        }

        const bar = document.createElement('div');
        bar.className = 's21c-ribbon-bar';

        if (hasThread && !state.ribbonExpanded) {
          const showBtn = document.createElement('button');
          showBtn.type = 'button';
          showBtn.className = 's21c-ribbon-history-pill';
          showBtn.append(
            iconChevronUp(),
            document.createTextNode(`${state.messages.length} msg`)
          );
          showBtn.addEventListener('click', () => {
            state.ribbonExpanded = true;
            renderUI(false, true, false);
          });
          bar.appendChild(showBtn);
        }

        const { form } = buildComposer('Ask anything about weights, layers, or bias…');
        const divider = document.createElement('div');
        divider.className = 's21c-ribbon-divider';

        bar.append(form, divider, buildContinueButton('Continue'));
        wrap.appendChild(bar);
        uiMount.appendChild(wrap);

        if (animateEntrance) {
          uiEnterTween = gsap.fromTo(
            wrap,
            { opacity: 0, y: 18 },
            { opacity: 1, y: 0, duration: 0.46, ease: 'power3.out' }
          );
        }
      } else {
        // ── VARIANT C: Floating Popover Sheet
        variantDPhase = 'none';
        if (state.sheetOpen) {
          const card = document.createElement('aside');
          card.className = 's21c-sheet-card';
          card.setAttribute('aria-label', 'Q&A Popover Sheet');

          const header = document.createElement('div');
          header.className = 's21c-sheet-header';
          const titleWrap = document.createElement('div');
          titleWrap.className = 's21c-rail-title-wrap';
          const dot = document.createElement('span');
          dot.className = 's21c-status-dot';
          const title = document.createElement('span');
          title.className = 's21c-rail-title';
          title.textContent = 'Ask the tutor';
          titleWrap.append(dot, title);

          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 's21c-sheet-close';
          closeBtn.title = 'Minimize Q&A sheet';
          closeBtn.appendChild(iconChevronDown());
          closeBtn.addEventListener('click', () => {
            state.sheetOpen = false;
            syncCamera(false);
            renderUI(false, false, false);
          });

          header.append(titleWrap, closeBtn);

          const body = document.createElement('div');
          body.className = 's21c-sheet-body';

          if (state.messages.length === 0 && !state.isPending) {
            const empty = document.createElement('div');
            empty.className = 's21c-rail-empty';
            const note = document.createElement('p');
            note.className = 's21c-rail-empty-note';
            note.textContent =
              'Ask anything about this 2 → 3 → 2 → 1 network. I can point to parts right on stage as I explain.';
            empty.append(note, buildStarterChips());
            body.appendChild(empty);
          } else {
            msgListEl = buildMessageList();
            msgListEl.style.flex = '1';
            body.appendChild(msgListEl);
          }

          const footer = document.createElement('div');
          footer.className = 's21c-sheet-footer';
          const { form } = buildComposer('Type a question…');
          footer.appendChild(form);

          card.append(header, body, footer);
          uiMount.appendChild(card);

          if (animateEntrance) {
            uiEnterTween = gsap.fromTo(
              card,
              { opacity: 0, y: 16, scale: 0.96 },
              { opacity: 1, y: 0, scale: 1, duration: 0.38, ease: 'power3.out' }
            );
          }
        }

        const dock = document.createElement('div');
        dock.className = `s21c-sheet-dock ${state.sheetOpen ? 'is-shifted' : ''}`.trim();

        // When collapsed & no messages yet, show quiet floating starter chips above the split pill
        if (!state.sheetOpen && state.messages.length === 0) {
          const chipsRow = document.createElement('div');
          chipsRow.className = 's21c-ribbon-chips-row';
          chipsRow.appendChild(buildStarterChips());
          dock.appendChild(chipsRow);
        }

        const pill = document.createElement('div');
        pill.className = 's21c-action-pill';

        const askBtn = document.createElement('button');
        askBtn.type = 'button';
        askBtn.className = `s21c-ask-trigger ${state.sheetOpen ? 'is-open' : ''}`.trim();
        askBtn.append(
          iconChat(),
          document.createTextNode(state.sheetOpen ? 'Hide Q&A' : 'Ask a question')
        );
        if (state.messages.length > 0) {
          const cnt = document.createElement('span');
          cnt.className = 's21c-count-badge';
          cnt.textContent = String(state.messages.length);
          askBtn.appendChild(cnt);
        }
        askBtn.addEventListener('click', () => {
          state.sheetOpen = !state.sheetOpen;
          syncCamera(false);
          renderUI(state.sheetOpen, state.sheetOpen, false);
        });

        pill.append(askBtn, buildContinueButton('Continue'));
        dock.appendChild(pill);
        uiMount.appendChild(dock);

        if (animateEntrance && !state.sheetOpen) {
          uiEnterTween = gsap.fromTo(
            dock,
            { opacity: 0, y: 16 },
            { opacity: 1, y: 0, duration: 0.44, ease: 'power3.out' }
          );
        }
      }

      if (scrollToBottom && msgListEl) {
        requestAnimationFrame(() => {
          if (msgListEl) {
            msgListEl.scrollTop = msgListEl.scrollHeight;
          }
        });
      }
    };

    // ── Checkpoint Entrance Choreography (~0.5s calm settle → Aurora Rim + Q&A)
    const startEntrance = () => {
      settleTimer?.kill();
      cleanupTransition();
      variantDPhase = 'none';
      state.isContinued = false;
      state.checkpointReady = false;
      network.clearSpotlight(true);
      aurora.setInteractive(false, true);
      options.setCaption(CAPTION_SETTLED);
      syncCamera(true);
      renderUI(false, false, false);

      settleTimer = gsap.delayedCall(0.5, () => {
        if (destroyed) return;
        state.checkpointReady = true;
        // If returning to Variant C with an existing conversation, keep sheet open for easy comparison
        if (currentVariant === 'floating-sheet' && state.messages.length > 0) {
          state.sheetOpen = true;
        }
        aurora.setInteractive(true, false);
        options.setCaption(CAPTION_PAUSED);
        syncCamera(false);
        renderUI(true, state.messages.length > 0, false);
      });
    };

    startEntrance();

    return {
      replay() {
        activeAbort?.abort();
        state.messages = [];
        state.isPending = false;
        state.draftText = '';
        state.sheetOpen = false;
        state.ribbonExpanded = true;
        variantDPhase = 'none';
        startEntrance();
      },

      setVariant(nextId: string) {
        const next = resolveVariantId(nextId);
        if (next === currentVariant) return;
        currentVariant = next;
        variantDPhase = 'none';

        // Keep conversation thread & checkpoint state seamlessly intact across A / B / C / D!
        if (currentVariant === 'floating-sheet' && state.messages.length > 0) {
          state.sheetOpen = true;
        }
        if (currentVariant === 'bottom-ribbon' && state.messages.length > 0) {
          state.ribbonExpanded = true;
        }

        // Preserve accurate caption for current checkpoint state (overriding workbench's default reset)
        options.setCaption(
          state.isContinued
            ? CAPTION_CONTINUED
            : state.checkpointReady
              ? CAPTION_PAUSED
              : CAPTION_SETTLED
        );

        syncCamera(false);
        renderUI(true, state.messages.length > 0, false);
      },

      destroy() {
        destroyed = true;
        activeAbort?.abort();
        settleTimer?.kill();
        cleanupTransition();
        network.destroy();
        aurora.destroy();
        overlayEl.remove();
        svg.remove();
        removeStyle();
      },
    };
  },
};
