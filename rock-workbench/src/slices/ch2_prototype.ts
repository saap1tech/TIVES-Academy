import gsap from 'gsap';
import chapter2Script from '../../../rock-content/chapter-02.json';
import { apiUrl, playerLocale } from '../api';
import { NarratorAudioEngine } from '../audio/narratorAudio';
import { RAIN_MAX, RAIN_MIN, TEMP_MAX, TEMP_MIN } from '../data/complexDatasets';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import { THEME } from '../theme';
import {
  ACC_BAR_W,
  ACC_BAR_Y,
  ATOLL_POINTS,
  CLEAN_DIAGONAL_PARAMS,
  COBALT_BG,
  DIAGONAL_POINTS,
  GOOD_HIGHLIGHT_OPACITY,
  GOOD_SETTLE_OPACITY,
  HANDLE_BOUNDS,
  INITIAL_TRAIN_PARAMS,
  LIMITS,
  MISS_OPACITY,
  ORANGE_BG,
  PLAQUE,
  PLOT,
  POOR_HIGHLIGHT_OPACITY,
  POOR_SETTLE_OPACITY,
  SIDEBAR_X,
  SLATE_EDGE,
  SLATE_EDGE_ACTIVE,
  SLATE_HALO,
  SLATE_NODE_STROKE,
  START_LINE_PARAMS,
  TEAL,
  TEAL_SOFT,
  VIOLET,
  VIOLET_BG,
  VIOLET_SOFT,
  appendFormattedText,
  buildNormalTicksPath,
  clamp,
  clientToSvg,
  clipBoundarySegment,
  clipHalfPlanePath,
  computeHandlesOnSegment,
  constrainHandleAgainstAnchor,
  createSoftShadowDef,
  createSvgPillButton,
  createSvgSlider,
  cubicHorizPath,
  cubicHorizPointAt,
  cubicVertPath,
  cubicVertPointAt,
  describeArc,
  diamondPath,
  drawRainMark,
  drawSproutMark,
  drawSunMark,
  evaluatePoints,
  formatSigned,
  lerp,
  paramsFromHandles,
  perpendicularFootFromCenter,
  polarToSvg,
  rainToPlotY,
  rainToV,
  roundParam,
  setCameraTransform,
  setTransform,
  setTransformRot,
  solveFiveAtollBestCuts,
  stripMarkdownForSpeech,
  tempToPlotX,
  tempToU,
  uToX,
  vToY,
  weightToStrokeWidth,
  type ClippedBoundary,
  type EvalResult,
  type IndexedPoint,
  type NeuronParams,
  type OrientationCut,
  type ScreenPoint,
} from './ch2_helpers';
import {
  createChapter2Transport,
  type Beat2Index,
  type Beat2Meta,
} from './ch2_transport';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ── Single Source of Truth from content/chapter-02.json ──────────────────────

interface ScriptCue {
  id: string;
  text?: string;
  pauseAfterMs?: number;
}

const CUE_MAP = new Map<string, ScriptCue>();
for (const beat of chapter2Script.beats) {
  for (const cue of beat.cues as ScriptCue[]) {
    CUE_MAP.set(cue.id, cue);
  }
}

function getCueText(id: string, fallback = ''): string {
  return CUE_MAP.get(id)?.text ?? fallback;
}

function getCuePauseMs(id: string, fallback = 1400): number {
  const val = CUE_MAP.get(id)?.pauseAfterMs;
  return typeof val === 'number' && val > 0 ? val : fallback;
}

const TRANSPORT_BEATS: Beat2Meta[] = [
  { index: 0, code: '2.1', title: chapter2Script.beats[0]?.title ?? 'One Neuron' },
  { index: 1, code: '2.2', title: chapter2Script.beats[1]?.title ?? 'Train a Neuron' },
  { index: 2, code: '2.3', title: chapter2Script.beats[2]?.title ?? 'Unseen Farms & The Limit' },
  { index: 3, code: '2.4', title: chapter2Script.beats[3]?.title ?? 'Many Neurons' },
];

// ── Network Geometry & Spec (Exact Locked 2 → 3 → 2 → 1 Sculpted Flow) ──────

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

interface NodeSpec {
  id: string;
  x: number;
  y: number;
  biasLabel: string;
  outputLabel: string;
  equation: string;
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
  single: {
    temp: { x: 385, y: 380, s: 1.04 },
    rain: { x: 385, y: 680, s: 1.04 },
    hero: { x: 960, y: 530, r: 92 },
    out: { x: 1480, y: 530, s: 1.04 },
  },
  formula: {
    temp: { x: 420, y: 470, s: 1.0 },
    rain: { x: 420, y: 720, s: 1.0 },
    hero: { x: 960, y: 595, r: 82 },
    out: { x: 1490, y: 595, s: 1.0 },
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
  { id: 'h1-0', x: NET.multi.h1X, y: 290, biasLabel: 'b = −12', outputLabel: '+8', equation: '6 + 14 − 12 = +8' },
  { id: 'h1-1', x: NET.multi.h1X, y: 540, biasLabel: 'b = −15', outputLabel: '+4', equation: '12 + 7 − 15 = +4' },
  { id: 'h1-2', x: NET.multi.h1X, y: 790, biasLabel: 'b = −7', outputLabel: '+6', equation: '6 + 7 − 7 = +6' },
];

const H2_SPECS: NodeSpec[] = [
  { id: 'h2-0', x: NET.multi.h2X, y: 415, biasLabel: 'b = −2', outputLabel: '+6', equation: '4 + 1 + 3 − 2 = +6' },
  { id: 'h2-1', x: NET.multi.h2X, y: 665, biasLabel: 'b = −3', outputLabel: '+4', equation: '2 + 2 + 3 − 3 = +4' },
];

const OUT_SPEC: NodeSpec = {
  id: 'out',
  x: NET.multi.outX,
  y: NET.multi.outY,
  biasLabel: 'b = −2',
  outputLabel: '+4',
  equation: '3 + 3 − 2 = +4',
};

// Color Discipline:
// - Input ribbons: Orange (Temperature) / Cobalt (Rainfall)
// - Hidden-layer ribbons (L1 -> L2): Neutral Slate (#64748B)
// - Final output ribbons (L2 -> Yield): ONLY these are Green (#16A34A)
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

// ── Live Q&A API Metadata (Beat 2.4 Many Neurons Checkpoint) ─────────────────

const QA_BEAT_CONTEXT =
  'The learner learned how a single neuron works, hand-trained it on a diagonal farm map, tested it on unseen farms, hit the straight-line wall on the full 334-farm map, and just watched that single neuron expand into a 2 → 3 → 2 → 1 multi-layer neural network computing farm harvest yield from Temperature (24 °C) and Rainfall (70 mm). Every neuron multiplies its inputs by weights, adds its own bias (violet pill docked on top of each neuron), and passes its output to the next layer. IMPORTANT: never claim stacking linear layers alone creates curved boundaries — explain that wiring layers is step one, and Chapter 3 adds activation functions so hidden layers can fold and bend space.';

const QA_SCENE_STATE = {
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
    prediction: 'Good',
    rule: 'score > 0 -> Good harvest; score <= 0 -> Poor harvest',
  },
  visualLegend: {
    inputWeights: 'orange ribbons from Temperature, cobalt ribbons from Rainfall (thicker = larger weight)',
    hiddenWeights: 'neutral slate ribbons connecting Layer 1 to Layer 2',
    outputWeights: 'green ribbons feeding into the final Yield output neuron',
    biasPills: 'violet pills docked on the top rim of every neuron',
  },
};

const QA_STAGE_SURFACE = {
  targets: [
    { id: 'inputs', description: 'Temperature (24 °C) and Rainfall (70 mm) input nodes on the left' },
    { id: 'weights', description: 'Weighted connection ribbons between layers (orange/cobalt inputs, neutral hidden, green output)' },
    { id: 'bias', description: 'Rim-docked violet bias pills on top of every neuron (b = -12, b = -15, b = -7, b = -2, b = -3, b = -2)' },
    { id: 'layer-1', description: 'Hidden Layer 1 neurons (+8, +4, +6)' },
    { id: 'layer-2', description: 'Hidden Layer 2 neurons (+6, +4)' },
    { id: 'output', description: 'Final Yield output neuron (+4 > 0, Good badge) on the right' },
  ],
};

const QA_REQUEST_TIMEOUT_MS = 14000;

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

function buildOfflineQaFallback(question: string): { replyText: string; targets: StageTargetId[] } {
  const q = question.toLowerCase();
  if (q.includes('bias') || q.includes('violet') || q.includes('pill') || q.includes('-12') || q.includes('-15')) {
    return {
      replyText:
        'Each neuron’s **bias** (the violet pill on top, like `b = −12` or `b = −15`) shifts its tipping point up or down before it passes its score forward.',
      targets: ['bias'],
    };
  }
  if (q.includes('layer') || q.includes('deep') || q.includes('hidden') || q.includes('multiple') || q.includes('curve')) {
    return {
      replyText:
        'Wiring **Layer 1** (`+8`, `+4`, `+6`) into **Layer 2** (`+6`, `+4`) lets later neurons build on earlier scores. Stacking plain linear layers alone still collapses into a straight cut — in Chapter 3, we’ll add the extra twist that lets hidden layers fold and curve around complex farm maps.',
      targets: ['layer-1', 'layer-2'],
    };
  }
  if (q.includes('weight') || q.includes('chosen') || q.includes('ribbon') || q.includes('thick') || q.includes('dash')) {
    return {
      replyText:
        'Each **weight** scales how strongly a connection pulls on the next neuron — thicker ribbons mean a stronger pull, and negative weights turn dashed. Just like we tuned one neuron on the map, training adjusts all of these weights together.',
      targets: ['weights'],
    };
  }
  if (q.includes('input') || q.includes('temp') || q.includes('rain') || q.includes('24') || q.includes('70')) {
    return {
      replyText:
        'The two **inputs** on the left feed this farm’s measurements into the network: **Temperature** (`24 °C`, orange) and **Rainfall** (`70 mm`, cobalt).',
      targets: ['inputs'],
    };
  }
  if (q.includes('yield') || q.includes('output') || q.includes('good') || q.includes('poor') || q.includes('+4')) {
    return {
      replyText:
        'The final **Yield** neuron combines Layer 2 through the green weights (`6 × 0.5 + 4 × 0.75 − 2 = +4`). Since `+4 > 0`, it predicts a **Good** harvest.',
      targets: ['output'],
    };
  }
  return {
    replyText:
      'Signals move left to right through this `2 → 3 → 2 → 1` network: **Temperature** (`24 °C`) and **Rainfall** (`70 mm`) flow through weighted ribbons into **Layer 1**, then **Layer 2**, and finally into **Yield** (`+4 > 0`, **Good**).',
    targets: ['weights'],
  };
}

async function askTutorLive(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
}): Promise<{
  replyText: string;
  spokenText: string;
  targets: StageTargetId[];
  durationMs: number;
  offline: boolean;
}> {
  const timeoutCtrl = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutCtrl.abort(), QA_REQUEST_TIMEOUT_MS);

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
        beatId: 'beat-2.4',
        beatTitle: 'Many Neurons — Open Q&A Checkpoint',
        beatContext: QA_BEAT_CONTEXT,
        question: params.question,
        history: params.history.slice(-6),
        recentTranscript: [
          getCueText('2.4-propagate-layers'),
          getCueText('2.4-qa-handoff'),
        ],
        sceneState: QA_SCENE_STATE,
        stageSurface: QA_STAGE_SURFACE,
      }),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = (await res.json()) as TutorAskResponse;
    const replyText = (data.replyText || data.spokenText || '').trim();
    const spokenText = (data.spokenText || stripMarkdownForSpeech(replyText)).trim();
    if (!replyText) throw new Error('Empty tutor response');

    const targets: StageTargetId[] = [];
    let durationMs = 4800;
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

    return { replyText, spokenText, targets, durationMs, offline: false };
  } catch (err) {
    if (params.signal.aborted) throw err;
    const fb = buildOfflineQaFallback(params.question);
    return {
      replyText: fb.replyText,
      spokenText: stripMarkdownForSpeech(fb.replyText),
      targets: fb.targets,
      durationMs: 4800,
      offline: true,
    };
  } finally {
    window.clearTimeout(timeoutId);
    params.signal.removeEventListener('abort', onParentAbort);
  }
}

// ── Crisp Minimal HTML-safe Vector Icons ─────────────────────────────────────

function makeHtmlIcon(paths: string[], viewBox = '0 0 24 24'): SVGSVGElement {
  const svg = svgEl('svg', { viewBox, 'aria-hidden': 'true' });
  for (const d of paths) {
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
  }
  return svg;
}

const iconSend = () => makeHtmlIcon(['M12 19V5', 'M6 11l6-6 6 6']);
const iconArrowRight = () => makeHtmlIcon(['M5 12h14', 'M13 6l6 6-6 6']);
const iconReopen = () => makeHtmlIcon(['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5']);
const iconClose = () => makeHtmlIcon(['M18 6L6 18', 'M6 6l12 12']);

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const aurora = BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim');
  if (aurora) return aurora.create(underlay, overlay, shell);
  return { setInteractive() {}, destroy() {} };
}

// ── Scoped CSS (Start Screen + Locked 2.1c Variant D Ribbon -> Rail) ─────────

const CH2_STYLES = `
.ch2-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
  container-type: inline-size;
  font-family: var(--font-ui);
  color: var(--ink);
  overflow: hidden;
}

.ch2-overlay *,
.ch2-overlay *::before,
.ch2-overlay *::after {
  box-sizing: border-box;
}

/* Gallery-Minimal Start Screen */
.ch2-start-screen {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1cqw;
  background: rgba(255, 255, 255, 0.985);
  pointer-events: auto;
  z-index: 8;
  transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch2-start-screen.is-hidden {
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
}

.ch2-start-kicker {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #a1a1aa;
}

.ch2-start-btn {
  appearance: none;
  border: 1px solid #111114;
  background: #111114;
  color: #ffffff;
  font-family: var(--font-ui);
  font-size: clamp(14px, 1.05cqw, 19px);
  font-weight: 600;
  letter-spacing: -0.015em;
  padding: clamp(11px, 0.88cqw, 16px) clamp(22px, 1.8cqw, 34px);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.65cqw;
  cursor: pointer;
  box-shadow: 0 10px 26px -14px rgba(17, 17, 20, 0.42);
  transition:
    transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch2-start-btn:hover {
  background: #232329;
  transform: translateY(-2px);
  box-shadow: 0 16px 34px -14px rgba(17, 17, 20, 0.45);
}

.ch2-start-btn:active {
  transform: translateY(0) scale(0.985);
}

.ch2-overlay .ch2-start-btn svg {
  width: clamp(13px, 0.92cqw, 17px);
  height: clamp(13px, 0.92cqw, 17px);
  fill: currentColor;
  display: block;
}

.ch2-start-sub {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  color: #71717a;
  letter-spacing: -0.01em;
}

/* Spotlight Status Badge (Top-Left of Stage during Beat 2.1 Q&A) */
.ch2-spotlight-pill {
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
  pointer-events: none;
  opacity: 0;
  transform: translateY(-6px);
  transition: opacity 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch2-spotlight-pill.is-visible {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}

.ch2-spotlight-dot {
  width: 0.48cqw;
  height: 0.48cqw;
  min-width: 6px;
  min-height: 6px;
  border-radius: 999px;
  background: #0d9488;
  flex-shrink: 0;
}

.ch2-spotlight-clear {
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

.ch2-spotlight-clear:hover {
  background: #f4f4f5;
  color: #111114;
}

.ch2-overlay .ch2-spotlight-clear svg {
  width: 72%;
  height: 72%;
}

/* Locked 2.1c Variant D (Ribbon -> Rail with Clear) */
.ch2-inline-code {
  font-family: var(--font-mono);
  font-size: 0.9em;
  background: #f4f4f6;
  color: #111114;
  padding: 0.08em 0.34em;
  border-radius: 5px;
}

.ch2-inline-math {
  font-family: var(--font-mono);
  font-size: 0.92em;
  color: #0f766e;
  font-weight: 500;
}

.ch2-msg-list {
  display: flex;
  flex-direction: column;
  gap: 0.65cqw;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #dcdce2 transparent;
}

.ch2-msg {
  display: flex;
  flex-direction: column;
  gap: 0.28cqw;
  animation: ch2FadeSlide 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes ch2FadeSlide {
  from { opacity: 0; transform: translateY(5px); }
  to { opacity: 1; transform: translateY(0); }
}

.ch2-msg.is-user { align-items: flex-end; }
.ch2-msg.is-assistant { align-items: flex-start; }

.ch2-bubble {
  font-size: clamp(11.5px, 0.79cqw, 15px);
  line-height: 1.48;
  letter-spacing: -0.008em;
  word-break: break-word;
}

.ch2-msg.is-user .ch2-bubble {
  max-width: 88%;
  background: #f0fdfa;
  border: 1px solid #cceee8;
  color: #0f3d39;
  padding: 0.48cqw 0.78cqw;
  border-radius: 0.85cqw 0.85cqw 0.24cqw 0.85cqw;
  font-weight: 500;
}

.ch2-msg.is-assistant .ch2-bubble {
  max-width: 96%;
  background: #ffffff;
  border: 1px solid #ececf1;
  color: #18181b;
  padding: 0.56cqw 0.82cqw;
  border-radius: 0.24cqw 0.85cqw 0.85cqw 0.85cqw;
}

.ch2-msg-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35cqw;
  padding-left: 0.15cqw;
}

.ch2-target-btn {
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
  transition: border-color 160ms ease, background-color 160ms ease, transform 120ms ease;
}

.ch2-target-btn:hover {
  background: #f8fafc;
  border-color: #94a3b8;
  transform: translateY(-1px);
}

.ch2-target-dot {
  width: 0.38cqw;
  height: 0.38cqw;
  min-width: 5px;
  min-height: 5px;
  border-radius: 999px;
}

.ch2-thinking {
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

.ch2-dots {
  display: inline-flex;
  gap: 3px;
}

.ch2-dots span {
  width: 4.5px;
  height: 4.5px;
  border-radius: 999px;
  background: #0d9488;
  opacity: 0.35;
  animation: ch2DotPulse 1.15s ease-in-out infinite;
}

.ch2-dots span:nth-child(2) { animation-delay: 0.16s; }
.ch2-dots span:nth-child(3) { animation-delay: 0.32s; }

@keyframes ch2DotPulse {
  0%, 80%, 100% { opacity: 0.28; transform: scale(0.86); }
  40% { opacity: 1; transform: scale(1.1); }
}

.ch2-composer {
  display: flex;
  align-items: center;
  gap: 0.42cqw;
  background: #ffffff;
  border: 1.4px solid #d8e5e2;
  border-radius: 999px;
  padding: 0.28cqw 0.32cqw 0.28cqw 0.85cqw;
  transition: border-color 180ms ease, box-shadow 200ms ease;
}

.ch2-composer:focus-within {
  border-color: #0d9488;
  box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.ch2-input {
  flex: 1;
  min-width: 0;
  width: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: #111114;
  font-family: var(--font-ui);
  font-size: clamp(11.5px, 0.8cqw, 15px);
  font-weight: 450;
  line-height: 1.3;
  padding: 0.36cqw 0;
}

.ch2-input::placeholder { color: #9ca3af; }

.ch2-send-btn {
  appearance: none;
  border: none;
  padding: 0;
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
  transition: background-color 160ms ease, transform 120ms ease;
}

.ch2-send-btn:hover:not(:disabled) {
  background: #0f766e;
  transform: scale(1.04);
}

.ch2-send-btn:disabled {
  background: #e4e4e7;
  color: #a1a1aa;
  cursor: default;
}

.ch2-overlay .ch2-send-btn svg {
  width: 54%;
  height: 54%;
  display: block;
}

.ch2-continue-btn {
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
  transition: background-color 160ms ease, transform 130ms ease, box-shadow 180ms ease;
}

.ch2-continue-btn:hover {
  background: #232329;
  box-shadow: 0 8px 20px -12px rgba(17, 17, 20, 0.45);
  transform: translateY(-1px);
}

.ch2-continue-btn:active { transform: scale(0.985); }

.ch2-continue-btn.is-complete {
  background: #16a34a;
  border-color: #16a34a;
}

.ch2-continue-btn.is-complete:hover {
  background: #15803d;
  border-color: #15803d;
}

.ch2-start-btn:focus-visible,
.ch2-continue-btn:focus-visible,
.ch2-send-btn:focus-visible,
.ch2-rail-reset-btn:focus-visible,
.ch2-target-btn:focus-visible,
.ch2-spotlight-clear:focus-visible {
  outline: 2px solid #0066ff;
  outline-offset: 2px;
}

.ch2-overlay .ch2-continue-btn svg {
  width: 0.95cqw;
  height: 0.95cqw;
  min-width: 13px;
  min-height: 13px;
  transition: transform 180ms ease;
}

.ch2-continue-btn:hover svg { transform: translateX(2px); }

/* Bottom Compact Ribbon */
.ch2-ribbon-wrap {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 4.4%;
  margin: 0 auto;
  width: 64%;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.58cqw;
}

.ch2-ribbon-pending-pill {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.52cqw;
  max-width: 100%;
  padding: 0.4cqw 0.85cqw;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  border: 1px solid #d9eae6;
  box-shadow: 0 12px 28px -20px rgba(15, 118, 110, 0.24), 0 2px 8px -4px rgba(17, 17, 20, 0.05);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  font-size: clamp(11px, 0.74cqw, 14px);
  color: #52525b;
  animation: ch2FadeSlide 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.ch2-ribbon-pending-q {
  color: #0f3d39;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 34cqw;
}

.ch2-ribbon-pending-sep { color: #cbd5e1; }

.ch2-ribbon-bar {
  width: 100%;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 0.62cqw;
  background: rgba(255, 255, 255, 0.96);
  border: 1.4px solid #cce5df;
  border-radius: 999px;
  padding: 0.36cqw 0.38cqw 0.36cqw 0.56cqw;
  box-shadow: 0 12px 30px -20px rgba(15, 118, 110, 0.26), 0 0 0 3px rgba(13, 148, 136, 0.06);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.ch2-ribbon-bar .ch2-composer {
  flex: 1;
  border-color: transparent;
  background: transparent;
  padding: 0.12cqw 0.24cqw 0.12cqw 0.45cqw;
  box-shadow: none;
}

.ch2-ribbon-bar .ch2-composer:focus-within {
  border-color: transparent;
  box-shadow: none;
}

.ch2-ribbon-divider {
  width: 1px;
  height: 1.65cqw;
  min-height: 20px;
  background: #e4e4e9;
  flex-shrink: 0;
}

/* Side Studio Rail (Right Editorial Column) */
.ch2-rail {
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
  box-shadow: 0 18px 42px -26px rgba(15, 118, 110, 0.24), 0 2px 10px -4px rgba(17, 17, 20, 0.05);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow: hidden;
}

.ch2-rail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6cqw;
  padding: 0.95cqw 1.15cqw 0.82cqw;
  border-bottom: 1px solid #eef2f1;
}

.ch2-rail-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.48cqw;
}

.ch2-status-dot {
  width: 0.48cqw;
  height: 0.48cqw;
  min-width: 7px;
  min-height: 7px;
  border-radius: 999px;
  background: #0d9488;
}

.ch2-rail-title {
  font-size: clamp(12.5px, 0.88cqw, 16.5px);
  font-weight: 600;
  color: #111114;
  letter-spacing: -0.015em;
}

.ch2-rail-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.38cqw;
}

.ch2-rail-reset-btn {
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
  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease;
}

.ch2-rail-reset-btn:hover {
  background: #f4f4f6;
  border-color: #d4d4dc;
  color: #111114;
}

.ch2-overlay .ch2-rail-reset-btn svg {
  width: 0.72cqw;
  height: 0.72cqw;
  min-width: 10px;
  min-height: 10px;
}

.ch2-rail-badge {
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

.ch2-rail-body {
  flex: 1;
  min-height: 0;
  padding: 0.92cqw 1.05cqw;
  display: flex;
  flex-direction: column;
  gap: 0.72cqw;
}

.ch2-rail-footer {
  padding: 0.78cqw 1.05cqw 0.95cqw;
  border-top: 1px solid #eef2f1;
  background: rgba(250, 252, 252, 0.86);
  display: flex;
  flex-direction: column;
  gap: 0.68cqw;
}

.ch2-rail-footer .ch2-continue-btn {
  width: 100%;
  padding: 0.64cqw 1.05cqw;
}
`;

function mountScopedStyle(css: string): () => void {
  const existing = document.querySelector<HTMLStyleElement>('style[data-rock-ch2="true"]');
  existing?.remove();
  const style = document.createElement('style');
  style.setAttribute('data-rock-ch2', 'true');
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

// ── Unseen Farms for Beat 2.3 (Clearly on Opposite Sides of Trained Diagonal) ─

interface UnseenFarmSpec {
  id: string;
  temp: number;
  rain: number;
  labelOffsetX: number;
  labelOffsetY: number;
}

const UNSEEN_FARMS: UnseenFarmSpec[] = [
  { id: 'unseen-1', temp: 17, rain: 76, labelOffsetX: 0, labelOffsetY: -44 },
  { id: 'unseen-2', temp: 36, rain: 22, labelOffsetX: 0, labelOffsetY: -44 },
];

// ════════════════════════════════════════════════════════════════════════════
// Continuous Single-Stage Chapter 2 Prototype Renderer
// ════════════════════════════════════════════════════════════════════════════

function renderChapter2Prototype(
  container: HTMLElement,
  setCaption: (text: string) => void,
  shell: WorkbenchShellHooks,
  flow?: { autoStart?: boolean; onNextChapter?: () => void }
): SliceInstance {
  const removeScopedStyle = mountScopedStyle(CH2_STYLES);
  const audio = new NarratorAudioEngine();

  // Pre-solve the 5 distinct best-scoring Atoll & Valleys orientations once
  const ATOLL_CUTS: OrientationCut[] = solveFiveAtollBestCuts();

  const svg = svgEl('svg', {
    viewBox: `0 0 ${stage.width} ${stage.height}`,
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label': 'Chapter 2: Inside a Neural Network — interactive prototype with narration',
  });

  const overlay = document.createElement('div');
  overlay.className = 'ch2-overlay';
  container.replaceChildren(svg, overlay);

  // Scoped SVG CSS
  const svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  svgStyle.textContent = `
    .ch2-stage-root text { user-select: none; -webkit-user-select: none; }
    .ch2-stage-root .ch2-pt { transition: opacity 0.16s ease-out; }
    .ch2-slider rect:focus-visible, .ch2-pill-btn:focus-visible {
      outline: 2px solid #0066FF;
      outline-offset: 4px;
      border-radius: 999px;
    }
  `;
  svg.appendChild(svgStyle);

  // Layer Order: Aurora Rim Underlay -> Stage Root -> Aurora Rim Overlay
  const cueUnderlay = svgEl('g', { class: 'ch2-cue-underlay', 'pointer-events': 'none' }, svg);
  const root = svgEl('g', { class: 'ch2-stage-root' }, svg);
  const cueOverlay = svgEl('g', { class: 'ch2-cue-overlay', 'pointer-events': 'none' }, svg);

  const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, shell);
  auroraCue.setInteractive(false, true);

  // Shared SVG Defs
  const defs = svgEl('defs', {}, root);
  const SHADOW_ID = 'ch2-soft-shadow';
  createSoftShadowDef(defs, SHADOW_ID);
  const plotClip = svgEl('clipPath', { id: 'ch2-plot-clip' }, defs);
  svgEl('rect', { x: PLOT.ox, y: PLOT.yTop, width: PLOT.w, height: PLOT.h }, plotClip);

  // Full-stage transparent backdrop
  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

  /* ==========================================================================
   * LIFECYCLE, PAUSE-AWARE TIMING & TRANSPORT STATE
   * ========================================================================== */
  let destroyed = false;
  let started = false;
  let isPaused = false;
  let activeBeat: Beat2Index = 0;
  let isInteractive = false;
  let runSeq = 0;
  const completedBeats = new Set<Beat2Index>();

  const managedAnims = new Set<gsap.core.Animation>();
  const ambientAnims = new Set<gsap.core.Animation>();
  const activeWaits = new Set<{
    remainingMs: number;
    startedAt: number;
    timeoutId: number | null;
    finish: (ok: boolean) => void;
  }>();

  let activeApiCtrl: AbortController | null = null;
  let b22TrainingActive = false;
  let b22WasPerfect = false;
  let b24CompleteAck = false;

  const trackAnim = <T extends gsap.core.Animation>(anim: T): T => {
    managedAnims.add(anim);
    const prevComplete = anim.eventCallback('onComplete');
    anim.eventCallback('onComplete', () => {
      managedAnims.delete(anim);
      if (typeof prevComplete === 'function') prevComplete();
    });
    if (isPaused) anim.pause();
    return anim;
  };

  const killManagedAnims = () => {
    for (const anim of managedAnims) anim.kill();
    managedAnims.clear();
  };

  const clearAllWaits = () => {
    for (const w of activeWaits) {
      if (w.timeoutId !== null) window.clearTimeout(w.timeoutId);
      w.finish(false);
    }
    activeWaits.clear();
  };

  const waitTimeline = (tl: gsap.core.Timeline, myRun: number): Promise<boolean> => {
    trackAnim(tl);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        managedAnims.delete(tl);
        resolve(ok);
      };
      tl.eventCallback('onComplete', () => done(!destroyed && myRun === runSeq));
      tl.eventCallback('onInterrupt', () => done(false));
    });
  };

  const waitPauseable = (ms: number, myRun: number): Promise<boolean> => {
    if (destroyed || myRun !== runSeq) return Promise.resolve(false);
    if (ms <= 0) return Promise.resolve(true);

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const entry = {
        remainingMs: ms,
        startedAt: performance.now(),
        timeoutId: null as number | null,
        finish: (ok: boolean) => {
          if (settled) return;
          settled = true;
          activeWaits.delete(entry);
          resolve(ok && !destroyed && myRun === runSeq);
        },
      };
      activeWaits.add(entry);

      if (!isPaused) {
        entry.timeoutId = window.setTimeout(() => {
          entry.timeoutId = null;
          entry.finish(true);
        }, ms);
      }
    });
  };

  const abortPendingApi = () => {
    if (activeApiCtrl) {
      activeApiCtrl.abort();
      activeApiCtrl = null;
    }
  };

  const syncTransport = () => {
    transport.sync({
      activeBeat,
      completedBeats,
      paused: isPaused,
      muted: audio.isMuted(),
      interactive: isInteractive,
      started,
      completed: completedBeats.has(3),
    });
  };

  const setInteractiveCue = (active: boolean, immediate = false) => {
    isInteractive = active;
    auroraCue.setInteractive(active, immediate);
    syncTransport();
  };

  // Mount slim 4-beat transport bar
  const transport = createChapter2Transport(shell, TRANSPORT_BEATS, {
    onTogglePlayPause: () => togglePlayPause(),
    onSelectBeat: (beat) => jumpToBeat(beat),
    onToggleMute: () => {
      audio.setMuted(!audio.isMuted());
      syncTransport();
    },
  });

  const unsubSpeaking = audio.onSpeakingChange((speaking) => {
    transport.setSpeaking(speaking);
  });

  // ── Serene Gallery Minimal Start Screen
  const startScreen = document.createElement('div');
  startScreen.className = 'ch2-start-screen';

  const startKicker = document.createElement('div');
  startKicker.className = 'ch2-start-kicker';
  startKicker.textContent = 'Chapter 02 · Inside a Neural Network';

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'ch2-start-btn';
  const startIcon = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svgEl('path', { d: 'M 7 5.2 L 19.2 12 L 7 18.8 Z' }, startIcon);
  const startLabel = document.createElement('span');
  startLabel.textContent = 'Start Chapter 2';
  startBtn.append(startIcon, startLabel);

  const startSub = document.createElement('div');
  startSub.className = 'ch2-start-sub';
  startSub.textContent = '~3 min · interactive with audio';

  startScreen.append(startKicker, startBtn, startSub);

  // Q&A Spotlight Pill (suppressed to keep stage uncluttered) + Mount
  const qaSpotlightPill = document.createElement('div');
  qaSpotlightPill.className = 'ch2-spotlight-pill';
  qaSpotlightPill.style.display = 'none';
  const qaSpotDot = document.createElement('span');
  qaSpotDot.className = 'ch2-spotlight-dot';
  const qaSpotText = document.createElement('span');
  const qaSpotClear = document.createElement('button');
  qaSpotClear.type = 'button';
  qaSpotClear.className = 'ch2-spotlight-clear';
  qaSpotClear.title = 'Clear spotlight';
  qaSpotClear.appendChild(iconClose());
  qaSpotlightPill.append(qaSpotDot, qaSpotText, qaSpotClear);

  const qaMount = document.createElement('div');
  qaMount.style.position = 'absolute';
  qaMount.style.inset = '0';
  qaMount.style.pointerEvents = 'none';

  overlay.append(qaSpotlightPill, qaMount, startScreen);

  /* ==========================================================================
   * LAYER 1 — UNIFIED NETWORK STAGE (Beat 2.1 + Beat 2.2a Strip & Dock)
   * ========================================================================== */
  const netCamera = svgEl('g', { class: 'ch2-net-camera' }, root);
  const camProxy = { cx: 960, cy: 540, s: 1 };
  let camTween: gsap.core.Tween | null = null;

  const setNetCamera = (cx: number, cy: number, s: number, immediate = false) => {
    camTween?.kill();
    if (immediate) {
      camProxy.cx = cx;
      camProxy.cy = cy;
      camProxy.s = s;
      setCameraTransform(netCamera, cx, cy, s);
      return;
    }
    camTween = gsap.to(camProxy, {
      cx,
      cy,
      s,
      duration: 0.62,
      ease: 'power3.inOut',
      onUpdate: () => setCameraTransform(netCamera, camProxy.cx, camProxy.cy, camProxy.s),
    });
  };
  setNetCamera(960, 540, 1, true);

  const netBgLayer = svgEl('g', { class: 'ch2-net-bg' }, netCamera);
  const netHeadersLayer = svgEl('g', { class: 'ch2-net-headers' }, netCamera);
  const netEdgesLayer = svgEl('g', { class: 'ch2-net-edges' }, netCamera);
  const netNodesLayer = svgEl('g', { class: 'ch2-net-nodes' }, netCamera);
  const netOverlayLayer = svgEl('g', { class: 'ch2-net-overlay' }, netCamera);

  // Subtle docking plaque preview (fades in smoothly during 2.2-dock right before handoff)
  const dockPlaquePreview = svgEl('g', { opacity: 0 }, netBgLayer);
  svgEl(
    'rect',
    {
      x: PLAQUE.x,
      y: PLAQUE.y,
      width: PLAQUE.w,
      height: PLAQUE.h,
      rx: 24,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    dockPlaquePreview
  );
  svgEl(
    'line',
    {
      x1: 1406,
      y1: 258,
      x2: 1804,
      y2: 258,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    dockPlaquePreview
  );

  // ── Headers (Multi-Layer + Single Neuron)
  const multiHeaders = svgEl('g', { class: 'ch2-multi-headers', opacity: 0 }, netHeadersLayer);
  const colHeaderDefs: Array<{ x: number; text: string; target: StageTargetId }> = [
    { x: NET.multi.temp.x, text: 'INPUTS', target: 'inputs' },
    { x: NET.multi.h1X, text: 'LAYER 1', target: 'layer-1' },
    { x: NET.multi.h2X, text: 'LAYER 2', target: 'layer-2' },
    { x: NET.multi.outX, text: 'OUTPUT', target: 'output' },
  ];
  const headerPips: SVGRectElement[] = [];
  const qaHeaderMap = new Map<
    StageTargetId,
    { group: SVGGElement; pip: SVGRectElement; label: SVGTextElement }
  >();

  colHeaderDefs.forEach((h) => {
    const group = svgEl('g', {}, multiHeaders);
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
    headerPips.push(pip);
    qaHeaderMap.set(h.target, { group, pip, label });
  });

  // Empty placeholder group so single-neuron zoom stays cleanly unannotated
  const singleHeader = svgEl('g', { class: 'ch2-single-header', opacity: 0 }, netHeadersLayer);

  // ── Helper: Intrinsic Rim-Docked Violet Bias Pill
  interface BiasPillEl {
    group: SVGGElement;
    pulseRing: SVGRectElement;
    rect: SVGRectElement;
    label: SVGTextElement;
    anchorY: number;
    baseStrokeWidth: number;
    scaleProxy: { s: number };
  }

  const createBiasPill = (parent: Element, text: string, anchorY: number): BiasPillEl => {
    const group = svgEl('g', { class: 'ch2-bias-pill' }, parent);
    const w = 78;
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
        'font-size': 12.5,
        'font-weight': 700,
      },
      group
    );
    setTransform(group, 0, anchorY, 1);
    return {
      group,
      pulseRing,
      rect,
      label,
      anchorY,
      baseStrokeWidth: 1.9,
      scaleProxy: { s: 1 },
    };
  };

  const setBiasPillSize = (pill: BiasPillEl, w: number, h: number) => {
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
  };

  const scheduleBiasPillPulse = (
    tl: gsap.core.Timeline,
    pill: BiasPillEl,
    anchorY: number,
    baseScale: number,
    at: number,
    boost = 1.18
  ) => {
    const sp = { s: baseScale };
    tl.to(
      pill.rect,
      { attr: { fill: VIOLET, 'stroke-width': pill.baseStrokeWidth + 0.6 }, duration: 0.16, ease: 'power2.out' },
      at
    )
      .to(pill.label, { attr: { fill: '#FFFFFF' }, duration: 0.14 }, at)
      .to(
        sp,
        {
          s: baseScale * boost,
          duration: 0.2,
          ease: 'back.out(2.2)',
          onUpdate: () => setTransform(pill.group, 0, anchorY, sp.s),
        },
        at
      )
      .set(pill.pulseRing, { opacity: 0.85 }, at)
      .to(
        pill.pulseRing,
        { opacity: 0, duration: 0.52, ease: 'power2.out' },
        at + 0.04
      )
      .to(
        pill.rect,
        { attr: { fill: VIOLET_BG, 'stroke-width': pill.baseStrokeWidth }, duration: 0.34, ease: 'power2.out' },
        at + 0.36
      )
      .to(pill.label, { attr: { fill: VIOLET }, duration: 0.28 }, at + 0.36)
      .to(
        sp,
        {
          s: baseScale,
          duration: 0.34,
          ease: 'power2.out',
          onUpdate: () => setTransform(pill.group, 0, anchorY, sp.s),
        },
        at + 0.36
      );
  };

  const scheduleRingPulse = (
    tl: gsap.core.Timeline,
    pulseCircle: SVGCircleElement,
    startR: number,
    endR: number,
    at: number
  ) => {
    tl.set(pulseCircle, { opacity: 0.88, attr: { r: startR } }, at).to(
      pulseCircle,
      { opacity: 0, attr: { r: endR }, duration: 0.6, ease: 'power2.out' },
      at + 0.02
    );
  };

  const schedulePillHighlight = (
    tl: gsap.core.Timeline,
    group: SVGGElement,
    rect: SVGRectElement,
    label: SVGTextElement,
    x: number,
    y: number,
    accent: string,
    at: number
  ) => {
    const sp = { s: 1 };
    tl.to(rect, { attr: { fill: accent }, duration: 0.16, ease: 'power2.out' }, at)
      .to(label, { attr: { fill: '#FFFFFF' }, duration: 0.14 }, at)
      .to(
        sp,
        {
          s: 1.15,
          duration: 0.2,
          ease: 'back.out(2.2)',
          onUpdate: () => setTransform(group, x, y, sp.s),
        },
        at
      )
      .to(rect, { attr: { fill: '#FFFFFF' }, duration: 0.34, ease: 'power2.out' }, at + 0.36)
      .to(label, { attr: { fill: accent }, duration: 0.28 }, at + 0.36)
      .to(
        sp,
        {
          s: 1,
          duration: 0.34,
          ease: 'power2.out',
          onUpdate: () => setTransform(group, x, y, sp.s),
        },
        at + 0.36
      );
  };

  const scheduleRibbonHighlight = (
    tl: gsap.core.Timeline,
    path: SVGPathElement,
    baseWidth: number,
    restOpacity: number,
    at: number
  ) => {
    tl.to(
      path,
      {
        attr: { 'stroke-width': (baseWidth + 3.2).toFixed(2), 'stroke-opacity': 1 },
        duration: 0.18,
        ease: 'power2.out',
      },
      at
    ).to(
      path,
      {
        attr: { 'stroke-width': baseWidth.toFixed(2), 'stroke-opacity': restOpacity },
        duration: 0.36,
        ease: 'power2.out',
      },
      at + 0.36
    );
  };

  // ── Network Weighted Ribbons (Color-Corrected)
  interface NetEdgeEl {
    spec: EdgeSpec;
    path: SVGPathElement;
    ambientDot: SVGPathElement;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    baseWidth: number;
    qaTag?: SVGGElement;
  }

  const qaWeightTagsLayer = svgEl(
    'g',
    { class: 'ch2-qa-weight-tags', 'pointer-events': 'none' },
    netOverlayLayer
  );

  const makeNetEdge = (
    spec: EdgeSpec,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): NetEdgeEl => {
    const baseWidth = weightToStrokeWidth(spec.weight);
    const d = cubicHorizPath(x1, y1, x2, y2, 0.44);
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
      netEdgesLayer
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
        opacity: 0,
      },
      netEdgesLayer
    );

    let qaTag: SVGGElement | undefined;
    if (spec.showTagOnWeightsSpotlight) {
      const pt = cubicHorizPointAt(x1, y1, x2, y2, spec.tagT ?? 0.5, 0.44);
      qaTag = svgEl('g', { opacity: 0 }, qaWeightTagsLayer);
      setTransform(qaTag, pt.x, pt.y, 1);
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
        qaTag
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
        qaTag
      );
    }

    return { spec, path, ambientDot, x1, y1, x2, y2, baseWidth, qaTag };
  };

  const inH1Edges = IN_H1_EDGES.map((spec) => {
    const src = spec.fromIdx === 0 ? NET.multi.temp : NET.multi.rain;
    const dst = H1_SPECS[spec.toIdx];
    return makeNetEdge(spec, src.x + 39 * src.s, src.y, dst.x - NET.multi.nodeR - 2, dst.y);
  });
  const survEdgeTemp = inH1Edges[1];
  const survEdgeRain = inH1Edges[4];

  const h1H2Edges = H1_H2_EDGES.map((spec) => {
    const src = H1_SPECS[spec.fromIdx];
    const dst = H2_SPECS[spec.toIdx];
    return makeNetEdge(
      spec,
      src.x + NET.multi.nodeR + 2,
      src.y,
      dst.x - NET.multi.nodeR - 2,
      dst.y
    );
  });

  const h2OutEdges = H2_OUT_EDGES.map((spec) => {
    const src = H2_SPECS[spec.fromIdx];
    return makeNetEdge(
      spec,
      src.x + NET.multi.nodeR + 2,
      src.y,
      NET.multi.outX - NET.multi.outR - 2,
      NET.multi.outY
    );
  });

  const allNetEdges = [...inH1Edges, ...h1H2Edges, ...h2OutEdges];
  const nonHeroNetEdges = [
    inH1Edges[0],
    inH1Edges[2],
    inH1Edges[3],
    inH1Edges[5],
    ...h1H2Edges,
    ...h2OutEdges,
  ];

  // Ambient dash flow on network edges
  const netFlowAnim = gsap.to(
    allNetEdges.map((e) => e.ambientDot),
    {
      strokeDashoffset: -27,
      duration: 1.55,
      repeat: -1,
      ease: 'none',
    }
  );
  ambientAnims.add(netFlowAnim);

  // Beat 2.1 Single-Neuron Output Flow (Clean Direct Green Arrow + Minimal +4 > 0 Badge)
  const singleOutFlow = svgEl('g', { opacity: 0 }, netEdgesLayer);
  const singleOutLine = svgEl(
    'path',
    {
      d: `M ${NET.single.hero.x + NET.single.hero.r + 6} ${NET.single.hero.y} L ${NET.single.out.x - NET.multi.outR * NET.single.out.s - 12} ${NET.single.out.y}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    singleOutFlow
  );
  const singleOutArrow = svgEl(
    'path',
    {
      d: 'M -11 -8 L 2 0 L -11 8',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    singleOutFlow
  );
  setTransformRot(
    singleOutArrow,
    NET.single.out.x - NET.multi.outR * NET.single.out.s - 12,
    NET.single.out.y,
    0,
    1
  );
  const singleOutBadgeX =
    (NET.single.hero.x + NET.single.hero.r + 6 + NET.single.out.x - NET.multi.outR * NET.single.out.s - 12) / 2;
  const singleOutBadgeY = NET.single.hero.y - 34;
  const singleOutBadge = svgEl('g', { opacity: 0 }, singleOutFlow);
  setTransform(singleOutBadge, singleOutBadgeX, singleOutBadgeY, 1);
  svgEl(
    'rect',
    {
      x: -48,
      y: -17,
      width: 96,
      height: 34,
      rx: 17,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.2,
      filter: `url(#${SHADOW_ID})`,
    },
    singleOutBadge
  );
  svgText(
    '+4 > 0',
    {
      x: 0,
      y: 5.5,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    singleOutBadge
  );

  // Beat 2.2 Horizontal Formula Output Arrow (Hero -> Yield)
  const b22OutArrowGroup = svgEl('g', { opacity: 0 }, netEdgesLayer);
  const b22OutLine = svgEl(
    'path',
    {
      d: `M ${NET.formula.hero.x + NET.formula.hero.r + 5} ${NET.formula.hero.y} L ${NET.formula.out.x - NET.multi.outR - 10} ${NET.formula.out.y}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    b22OutArrowGroup
  );
  const b22OutHead = svgEl(
    'path',
    {
      d: 'M -11 -8 L 2 0 L -11 8',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    b22OutArrowGroup
  );
  setTransformRot(b22OutHead, NET.formula.out.x - NET.multi.outR - 10, NET.formula.out.y, 0, 1);
  const b22OutBadgeX =
    (NET.formula.hero.x + NET.formula.hero.r + 5 + NET.formula.out.x - NET.multi.outR - 10) / 2;
  const b22OutBadgeY = NET.formula.hero.y - 30;
  const b22OutBadge = svgEl('g', {}, b22OutArrowGroup);
  setTransform(b22OutBadge, b22OutBadgeX, b22OutBadgeY, 1);
  const b22OutBadgeRect = svgEl(
    'rect',
    {
      x: -31,
      y: -16,
      width: 62,
      height: 32,
      rx: 16,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.2,
      filter: `url(#${SHADOW_ID})`,
    },
    b22OutBadge
  );
  const b22OutBadgeText = svgText(
    '> 0',
    {
      x: 0,
      y: 5.5,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    b22OutBadge
  );

  // ── Input Nodes (Temperature & Rainfall)
  const tempNode = svgEl('g', { class: 'ch2-node-temp' }, netNodesLayer);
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
      filter: `url(#${SHADOW_ID})`,
    },
    tempNode
  );
  const { raysGroup: netSunRays } = drawSunMark(tempNode, 1.04);
  const tempHorizLabel = svgEl('g', {}, tempNode);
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
    tempHorizLabel
  );
  const tempValText = svgText(
    '24 °C',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    tempHorizLabel
  );
  const tempSymText = svgText(
    'T',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 700,
      opacity: 0,
    },
    tempHorizLabel
  );

  const rainNode = svgEl('g', { class: 'ch2-node-rain' }, netNodesLayer);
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
      filter: `url(#${SHADOW_ID})`,
    },
    rainNode
  );
  drawRainMark(rainNode, 1.05);
  const rainHorizLabel = svgEl('g', {}, rainNode);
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
    rainHorizLabel
  );
  const rainValText = svgText(
    '70 mm',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    rainHorizLabel
  );
  const rainSymText = svgText(
    'R',
    {
      x: -66,
      y: 25,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 700,
      opacity: 0,
    },
    rainHorizLabel
  );

  // Calm sun rotation on network node
  const netSunAngle = { deg: 0 };
  const netSunSpin = gsap.to(netSunAngle, {
    deg: 360,
    duration: 44,
    repeat: -1,
    ease: 'none',
    onUpdate: () => netSunRays.setAttribute('transform', `rotate(${netSunAngle.deg.toFixed(1)})`),
  });
  ambientAnims.add(netSunSpin);

  // ── Hidden Layer 1 & Layer 2 Neurons (With Intrinsic Rim-Docked Bias Pills)
  interface HiddenNodeEl {
    spec: NodeSpec;
    group: SVGGElement;
    bodyGroup: SVGGElement;
    pulseRing: SVGCircleElement;
    halo: SVGCircleElement;
    ring: SVGCircleElement;
    idleDot: SVGCircleElement;
    valueText: SVGTextElement;
    biasPill: BiasPillEl;
    isHero: boolean;
  }

  let heroInner!: SVGGElement;
  let heroInnerDashed!: SVGCircleElement;
  let heroSigmaTop!: SVGTextElement;
  let sumTerm1!: SVGTextElement;
  let sumTerm2!: SVGTextElement;
  let sumTermBias!: SVGTextElement;
  let sumDivider!: SVGLineElement;
  let sumTotalText!: SVGTextElement;
  let heroFormulaSigma!: SVGTextElement;

  const buildHiddenNode = (
    spec: NodeSpec,
    isHero: boolean,
    pulseColor: string
  ): HiddenNodeEl => {
    const group = svgEl('g', { class: `ch2-neuron-${spec.id}` }, netNodesLayer);
    setTransform(group, spec.x, spec.y, 1);

    const bodyGroup = svgEl('g', { class: 'ch2-neuron-body' }, group);
    const pulseRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: NET.multi.nodeR + 4,
        fill: 'none',
        stroke: pulseColor,
        'stroke-width': 2.6,
        opacity: 0,
      },
      bodyGroup
    );
    const halo = svgEl(
      'circle',
      { cx: 0, cy: 0, r: NET.multi.nodeR + 11, fill: SLATE_HALO },
      bodyGroup
    );
    const ring = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: NET.multi.nodeR,
        fill: '#FFFFFF',
        stroke: SLATE_NODE_STROKE,
        'stroke-width': 2.5,
        filter: `url(#${SHADOW_ID})`,
      },
      bodyGroup
    );
    const idleDot = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 5.5, fill: colors.textSubtle, opacity: 1 },
      bodyGroup
    );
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
      bodyGroup
    );

    if (isHero) {
      heroInner = svgEl('g', { class: 'ch2-hero-inner', opacity: 0 }, bodyGroup);
      heroInnerDashed = svgEl(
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
      heroSigmaTop = svgText(
        'Σ',
        {
          x: 0,
          y: -42,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.ui,
          'font-size': 23,
          'font-weight': 600,
        },
        heroInner
      );
      sumTerm1 = svgText(
        '+12',
        {
          x: -42,
          y: -5,
          'text-anchor': 'middle',
          fill: colors.orange,
          'font-family': fonts.mono,
          'font-size': 18.5,
          'font-weight': 600,
          opacity: 0,
        },
        heroInner
      );
      sumTerm2 = svgText(
        '+7',
        {
          x: 2,
          y: -5,
          'text-anchor': 'middle',
          fill: colors.cobalt,
          'font-family': fonts.mono,
          'font-size': 18.5,
          'font-weight': 600,
          opacity: 0,
        },
        heroInner
      );
      sumTermBias = svgText(
        '−15',
        {
          x: 44,
          y: -5,
          'text-anchor': 'middle',
          fill: VIOLET,
          'font-family': fonts.mono,
          'font-size': 18.5,
          'font-weight': 600,
          opacity: 0,
        },
        heroInner
      );
      sumDivider = svgEl(
        'line',
        {
          x1: -48,
          y1: 12,
          x2: 48,
          y2: 12,
          stroke: colors.borderStrong,
          'stroke-width': 1.6,
          opacity: 0,
        },
        heroInner
      );
      sumTotalText = svgText(
        '+4',
        {
          x: 0,
          y: 52,
          'text-anchor': 'middle',
          fill: colors.green,
          'font-family': fonts.mono,
          'font-size': 40,
          'font-weight': 700,
          opacity: 0,
        },
        heroInner
      );
      heroFormulaSigma = svgText(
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
        bodyGroup
      );
    }

    const biasPill = createBiasPill(group, spec.biasLabel, -NET.multi.nodeR);
    return {
      spec,
      group,
      bodyGroup,
      pulseRing,
      halo,
      ring,
      idleDot,
      valueText,
      biasPill,
      isHero,
    };
  };

  const h1Nodes = H1_SPECS.map((spec, idx) =>
    buildHiddenNode(spec, idx === NET.multi.heroH1Idx, colors.cobalt)
  );
  const h2Nodes = H2_SPECS.map((spec) => buildHiddenNode(spec, false, TEAL));
  const heroNode = h1Nodes[NET.multi.heroH1Idx];
  const siblingHiddenNodes = [h1Nodes[0], h1Nodes[2], ...h2Nodes];

  // ── Yield Output Node
  const yieldNode = svgEl('g', { class: 'ch2-node-yield' }, netNodesLayer);
  const yieldBody = svgEl('g', { class: 'ch2-yield-body' }, yieldNode);
  const yieldPulse = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.multi.outR + 4,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.8,
      opacity: 0,
    },
    yieldBody
  );
  const yieldHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 64, fill: colors.greenSoft },
    yieldBody
  );
  const yieldRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: NET.multi.outR,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.8,
      filter: `url(#${SHADOW_ID})`,
    },
    yieldBody
  );
  drawSproutMark(yieldBody, 1.12);

  const yieldBiasPill = createBiasPill(yieldNode, OUT_SPEC.biasLabel, -NET.multi.outR);
  const allBiasPills: BiasPillEl[] = [
    ...h1Nodes.map((n) => n.biasPill),
    ...h2Nodes.map((n) => n.biasPill),
    yieldBiasPill,
  ];

  const yieldMlpLabel = svgEl('g', {}, yieldBody);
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

  const yieldGoodBadge = svgEl('g', { opacity: 0 }, yieldBody);
  svgEl(
    'rect',
    { x: -48, y: 66, width: 96, height: 34, rx: 17, fill: colors.green },
    yieldGoodBadge
  );
  const yieldGoodBadgeText = svgText(
    'Good',
    {
      x: 0,
      y: 88.5,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 700,
      'letter-spacing': '0.02em',
    },
    yieldGoodBadge
  );

  // ── Beat 2.1 Single-Neuron Annotations (Weight Lenses, Threshold Gate, Signal Chips)
  const w1SinglePos = cubicHorizPointAt(
    NET.single.temp.x + 39 * NET.single.temp.s,
    NET.single.temp.y,
    NET.single.hero.x - NET.single.hero.r - 2,
    NET.single.hero.y - 26,
    0.48,
    0.44
  );
  const w1Lens = svgEl('g', { opacity: 0 }, netOverlayLayer);
  setTransform(w1Lens, w1SinglePos.x, w1SinglePos.y, 1);
  const w1LensRect = svgEl(
    'rect',
    {
      x: -66,
      y: -24,
      width: 132,
      height: 48,
      rx: 24,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.4,
      filter: `url(#${SHADOW_ID})`,
    },
    w1Lens
  );
  const w1LensText = svgText(
    'w₁ = +0.5',
    {
      x: 0,
      y: 6.5,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 18.5,
      'font-weight': 600,
    },
    w1Lens
  );
  const w1CalcTag = svgText(
    '24 × 0.5 = +12',
    {
      x: 0,
      y: -36,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    w1Lens
  );

  const w2SinglePos = cubicHorizPointAt(
    NET.single.rain.x + 39 * NET.single.rain.s,
    NET.single.rain.y,
    NET.single.hero.x - NET.single.hero.r - 2,
    NET.single.hero.y + 26,
    0.48,
    0.44
  );
  const w2Lens = svgEl('g', { opacity: 0 }, netOverlayLayer);
  setTransform(w2Lens, w2SinglePos.x, w2SinglePos.y, 1);
  const w2LensRect = svgEl(
    'rect',
    {
      x: -66,
      y: -24,
      width: 132,
      height: 48,
      rx: 24,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.4,
      filter: `url(#${SHADOW_ID})`,
    },
    w2Lens
  );
  const w2LensText = svgText(
    'w₂ = +0.1',
    {
      x: 0,
      y: 6.5,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 18.5,
      'font-weight': 600,
    },
    w2Lens
  );
  const w2CalcTag = svgText(
    '70 × 0.1 = +7',
    {
      x: 0,
      y: 50,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    w2Lens
  );

  // Traveling Signal Chips for Cue 2.1-sum
  const createSignalChip = (color: string, initText: string) => {
    const g = svgEl('g', { opacity: 0 }, netOverlayLayer);
    svgEl('rect', { x: -28, y: -16, width: 56, height: 32, rx: 16, fill: color }, g);
    const label = svgText(
      initText,
      {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        fill: '#FFFFFF',
        'font-family': fonts.mono,
        'font-size': 16.5,
        'font-weight': 600,
      },
      g
    );
    return { g, label };
  };
  const chipTemp = createSignalChip(colors.orange, '24');
  const chipRain = createSignalChip(colors.cobalt, '70');

  // ── Beat 2.1b Neuron Spotlight Inline Tags, Whisper Equations & Pulse Dots
  const createInlineWeightTag = (text: string, color: string) => {
    const g = svgEl('g', { opacity: 0 }, netOverlayLayer);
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
  };

  const createWhisperEquation = (text: string, accent: string) => {
    const g = svgEl('g', { opacity: 0 }, netOverlayLayer);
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
        filter: `url(#${SHADOW_ID})`,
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
  };

  const h1SpotEdges = [inH1Edges[0], inH1Edges[3]];
  const h1SpotTags = h1SpotEdges.map((e, i) => {
    const pt = cubicHorizPointAt(e.x1, e.y1, e.x2, e.y2, i === 0 ? 0.5 : 0.44, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, e.spec.color);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const h1SpotEq = createWhisperEquation(H1_SPECS[0].equation, colors.textPrimary);
  setTransform(h1SpotEq, H1_SPECS[0].x, H1_SPECS[0].y - 84, 1);

  const h2SpotEdges = h1H2Edges.slice(0, 3);
  const h2SpotTags = h2SpotEdges.map((e, i) => {
    const pt = cubicHorizPointAt(e.x1, e.y1, e.x2, e.y2, i === 1 ? 0.52 : 0.46, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, SLATE_EDGE_ACTIVE);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const h2SpotEq = createWhisperEquation(H2_SPECS[0].equation, colors.textPrimary);
  setTransform(h2SpotEq, H2_SPECS[0].x, H2_SPECS[0].y - 84, 1);

  const outSpotTags = h2OutEdges.map((e) => {
    const pt = cubicHorizPointAt(e.x1, e.y1, e.x2, e.y2, 0.48, 0.44);
    const tag = createInlineWeightTag(e.spec.weightLabel, colors.green);
    setTransform(tag, pt.x, pt.y, 1);
    return tag;
  });
  const outSpotEq = createWhisperEquation(`${OUT_SPEC.equation}  > 0`, colors.green);
  setTransform(outSpotEq, OUT_SPEC.x, OUT_SPEC.y - 90, 1);

  const edgePulseDots = allNetEdges.map((e) => ({
    edge: e,
    dot: svgEl(
      'circle',
      {
        r: Math.max(4.5, e.baseWidth * 0.95),
        fill: e.spec.fromLayer === 'h1' ? SLATE_EDGE_ACTIVE : e.spec.color,
        stroke: '#FFFFFF',
        'stroke-width': 2,
        opacity: 0,
      },
      netOverlayLayer
    ),
  }));

  const scheduleEdgePulse = (
    tl: gsap.core.Timeline,
    edge: NetEdgeEl,
    at: number,
    dur = 0.65
  ) => {
    const item = edgePulseDots.find((p) => p.edge === edge)!;
    const prog = { t: 0 };
    const sync = () => {
      const pt = cubicHorizPointAt(edge.x1, edge.y1, edge.x2, edge.y2, prog.t, 0.44);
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
      .to(item.dot, { opacity: 1, duration: 0.1 }, at)
      .to(prog, { t: 1, duration: dur, ease: 'power2.inOut', onUpdate: sync }, at)
      .to(item.dot, { opacity: 0, duration: 0.12 }, at + dur - 0.1);
  };

  // ── Beat 2.2a Architectural Formula Crown (Centered Above -> Docks to Right Plaque)
  const b22FormulaGroup = svgEl('g', { class: 'ch2-b22-formula', opacity: 0 }, netOverlayLayer);
  svgEl(
    'rect',
    {
      x: -292,
      y: -42,
      width: 584,
      height: 84,
      rx: 20,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.5,
      filter: `url(#${SHADOW_ID})`,
    },
    b22FormulaGroup
  );
  const makeFormulaTermHighlight = (cx: number, w: number, fill: string, stroke: string) =>
    svgEl(
      'rect',
      {
        x: cx - w / 2,
        y: -25,
        width: w,
        height: 50,
        rx: 12,
        fill,
        stroke,
        'stroke-opacity': 0.42,
        'stroke-width': 1.6,
        opacity: 0,
      },
      b22FormulaGroup
    );
  const fHiT = makeFormulaTermHighlight(-178, 134, colors.orangeSoft, colors.orange);
  const fHiR = makeFormulaTermHighlight(-24, 134, colors.cobaltSoft, colors.cobalt);
  const fHiB = makeFormulaTermHighlight(96, 52, VIOLET_BG, VIOLET);
  const fHiOut = makeFormulaTermHighlight(184, 86, colors.greenSoft, colors.green);

  const fTermT = svgEl('g', {}, b22FormulaGroup);
  svgText(
    'w₁ · T',
    {
      x: -178,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 31,
      'font-weight': 700,
    },
    fTermT
  );
  const fPlus1 = svgText(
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
    b22FormulaGroup
  );
  const fTermR = svgEl('g', {}, b22FormulaGroup);
  svgText(
    'w₂ · R',
    {
      x: -24,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 31,
      'font-weight': 700,
    },
    fTermR
  );
  const fPlus2 = svgText(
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
    b22FormulaGroup
  );
  const fTermB = svgEl('g', {}, b22FormulaGroup);
  svgText(
    'b',
    {
      x: 96,
      y: 11,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 31,
      'font-weight': 700,
    },
    fTermB
  );
  const fTermOut = svgEl('g', {}, b22FormulaGroup);
  svgText(
    '> 0',
    {
      x: 184,
      y: 11,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 31,
      'font-weight': 700,
    },
    fTermOut
  );
  const fSubLabels = svgEl('g', { opacity: 0 }, b22FormulaGroup);

  // Network Morph State Proxy (Zero-Drift Synchronization)
  const netMorph = {
    tx: NET.multi.temp.x as number,
    ty: NET.multi.temp.y as number,
    ts: NET.multi.temp.s as number,
    rx: NET.multi.rain.x as number,
    ry: NET.multi.rain.y as number,
    rs: NET.multi.rain.s as number,
    nx: H1_SPECS[1].x as number,
    ny: H1_SPECS[1].y as number,
    nr: NET.multi.nodeR as number,
    yx: NET.multi.outX as number,
    yy: NET.multi.outY as number,
    ys: NET.multi.outS as number,
    biasAngleDeg: -90,
    biasScale: 1,
    edgeSpread: 0,
  };

  const syncNetMorph = () => {
    setTransform(tempNode, netMorph.tx, netMorph.ty, netMorph.ts);
    setTransform(rainNode, netMorph.rx, netMorph.ry, netMorph.rs);
    setTransform(heroNode.group, netMorph.nx, netMorph.ny, 1);

    heroNode.ring.setAttribute('r', netMorph.nr.toFixed(2));
    const haloExtra = 11 + Math.max(0, (netMorph.nr - NET.multi.nodeR) / 48) * 13;
    heroNode.halo.setAttribute('r', (netMorph.nr + haloExtra).toFixed(2));
    heroInnerDashed.setAttribute('r', Math.max(20, netMorph.nr - 14).toFixed(1));
    const bRad = (netMorph.biasAngleDeg * Math.PI) / 180;
    setTransform(
      heroNode.biasPill.group,
      netMorph.nr * Math.cos(bRad),
      netMorph.nr * Math.sin(bRad),
      netMorph.biasScale
    );

    setTransform(yieldNode, netMorph.yx, netMorph.yy, netMorph.ys);

    const tStartX = netMorph.tx + 39 * netMorph.ts;
    const rStartX = netMorph.rx + 39 * netMorph.rs;
    const nEndX = netMorph.nx - netMorph.nr - 2;
    const dT = cubicHorizPath(tStartX, netMorph.ty, nEndX, netMorph.ny - netMorph.edgeSpread, 0.44);
    const dR = cubicHorizPath(rStartX, netMorph.ry, nEndX, netMorph.ny + netMorph.edgeSpread, 0.44);
    survEdgeTemp.path.setAttribute('d', dT);
    survEdgeTemp.ambientDot.setAttribute('d', dT);
    survEdgeRain.path.setAttribute('d', dR);
    survEdgeRain.ambientDot.setAttribute('d', dR);
  };

  /* ==========================================================================
   * LAYER 2 — UNIFIED 2D PLOT + RIGHT PLAQUE WORLD (Beat 2.2 -> 2.3 -> 2.4)
   * ========================================================================== */
  const plotWorld = svgEl('g', { class: 'ch2-plot-world', opacity: 0 }, root);
  gsap.set(plotWorld, { opacity: 0, display: 'none' });

  // ── Left 2D Scatter Plot (Locked D: Rulers + Key)
  const plotRoot = svgEl('g', { class: 'ch2-plot-root' }, plotWorld);

  const plotDotMatrix = svgEl('g', { 'pointer-events': 'none' }, plotRoot);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (PLOT.ox + (i / 8.5) * PLOT.w).toFixed(1),
          cy: (PLOT.oy - (j / 5.5) * PLOT.h).toFixed(1),
          r: 2.1,
          fill: colors.borderStrong,
          opacity: 0.58,
        },
        plotDotMatrix
      );
    }
  }

  const regionLayer = svgEl(
    'g',
    { 'clip-path': 'url(#ch2-plot-clip)', 'pointer-events': 'none' },
    plotRoot
  );
  const goodPoly = svgEl('path', { fill: colors.green, opacity: GOOD_SETTLE_OPACITY, d: '' }, regionLayer);
  const poorPoly = svgEl('path', { fill: colors.rose, opacity: POOR_SETTLE_OPACITY, d: '' }, regionLayer);

  // Beat 2.2-line Drafting Under-Line Clipped Layer (dashed b = 0 ghost reference line)
  const draftUnderLineLayer = svgEl(
    'g',
    { class: 'ch2-draft-under', 'clip-path': 'url(#ch2-plot-clip)', 'pointer-events': 'none' },
    plotRoot
  );

  const plotHairlines = svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.yTop} L ${PLOT.xEnd} ${PLOT.oy}`,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.2,
      'pointer-events': 'none',
    },
    plotRoot
  );

  const axesGroup = svgEl('g', { 'pointer-events': 'none' }, plotRoot);
  const xAxisLine = svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.oy} L ${PLOT.xEnd} ${PLOT.oy}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesGroup
  );
  const yAxisLine = svgEl(
    'path',
    {
      d: `M ${PLOT.ox} ${PLOT.oy} L ${PLOT.ox} ${PLOT.yTop}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesGroup
  );
  const axisDecor = svgEl('g', { class: 'ch2-axis-decor' }, axesGroup);
  svgEl(
    'circle',
    {
      cx: PLOT.ox,
      cy: PLOT.oy,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axisDecor
  );

  for (let t = 12; t <= 40; t += 4) {
    const tx = PLOT.ox + ((t - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT.w;
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx.toFixed(1),
        y1: PLOT.oy,
        x2: tx.toFixed(1),
        y2: PLOT.oy + (major ? 10 : 6),
        stroke: colors.orange,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axisDecor
    );
    if (major) {
      svgText(
        `${t}°`,
        {
          x: tx.toFixed(1),
          y: PLOT.oy + 31,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14.5,
        },
        axisDecor
      );
    }
  }

  for (let r = 20; r <= 100; r += 20) {
    const ry = PLOT.oy - ((r - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT.h;
    const major = r === 20 || r === 60 || r === 100;
    svgEl(
      'line',
      {
        x1: PLOT.ox - (major ? 10 : 6),
        y1: ry.toFixed(1),
        x2: PLOT.ox,
        y2: ry.toFixed(1),
        stroke: colors.cobalt,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axisDecor
    );
    if (major) {
      svgText(
        `${r}`,
        {
          x: PLOT.ox - 18,
          y: (ry + 5).toFixed(1),
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14.5,
        },
        axisDecor
      );
    }
  }

  svgText(
    'Temperature',
    {
      x: PLOT.xEnd,
      y: PLOT.oy + 66,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axisDecor
  );
  svgText(
    'Rainfall (mm)',
    {
      x: PLOT.ox + 44,
      y: PLOT.yTop - 40,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axisDecor
  );

  // Docked Sun & Rain Emblems on Plot Axes
  const plotSunG = svgEl(
    'g',
    { transform: `translate(${PLOT.xEnd + 50}, ${PLOT.oy}) scale(0.41)` },
    axisDecor
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(234, 88, 12, 0.065)' }, plotSunG);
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
    plotSunG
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
    plotSunG
  );
  const plotSunRays = svgEl('g', {}, plotSunG);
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
      plotSunRays
    );
  }
  svgEl('circle', { cx: 0, cy: 0, r: 18, fill: colors.orange }, plotSunG);

  const plotRainG = svgEl(
    'g',
    { transform: `translate(${PLOT.ox}, ${PLOT.yTop - 48}) scale(0.41)` },
    axisDecor
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(0, 102, 255, 0.06)' }, plotRainG);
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
    plotRainG
  );
  svgEl(
    'path',
    {
      d: 'M 0 -30 C 0 -30 20 -5 20 8 A 20 20 0 1 1 -20 8 C -20 -5 0 -30 0 -30 Z',
      fill: colors.cobalt,
    },
    plotRainG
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
    plotRainG
  );

  const plotSunAngle = { deg: 0 };
  const plotSunSpin = gsap.to(plotSunAngle, {
    deg: 360,
    duration: 42,
    repeat: -1,
    ease: 'none',
    onUpdate: () => plotSunRays.setAttribute('transform', `rotate(${plotSunAngle.deg.toFixed(1)})`),
  });
  ambientAnims.add(plotSunSpin);

  // ── Plot Margin HUD (Live Accuracy % + HARVEST Key — Individually Staged for 2.2-line -> 2.2b!)
  const plotHudGroup = svgEl('g', { 'pointer-events': 'none' }, plotRoot);
  const plotAccHudGroup = svgEl('g', { class: 'ch2-plot-acc-hud' }, plotHudGroup);
  svgText(
    'ACCURACY',
    {
      x: SIDEBAR_X,
      y: PLOT.yTop + 16,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    plotAccHudGroup
  );
  const accWrap = svgEl('g', { transform: `translate(${SIDEBAR_X}, ${PLOT.yTop + 72})` }, plotAccHudGroup);
  const accPctText = svgText(
    '55%',
    {
      x: 0,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 50,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
      style: 'font-variant-numeric: tabular-nums;',
    },
    accWrap
  );
  svgEl(
    'rect',
    { x: SIDEBAR_X, y: ACC_BAR_Y, width: ACC_BAR_W, height: 5.5, rx: 2.75, fill: '#EAEAEF' },
    plotAccHudGroup
  );
  const accBarFill = svgEl(
    'rect',
    { x: SIDEBAR_X, y: ACC_BAR_Y, width: 0, height: 5.5, rx: 2.75, fill: colors.cobalt },
    plotAccHudGroup
  );
  const accCountText = svgText(
    '0 / 190 correct',
    {
      x: SIDEBAR_X,
      y: PLOT.yTop + 114,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    plotAccHudGroup
  );

  // Beat 2.2 Perfect Split Chip (hidden in Beat 2.4)
  const solvedChip = svgEl(
    'g',
    { transform: `translate(${SIDEBAR_X}, ${PLOT.yTop + 132})`, opacity: 0 },
    plotAccHudGroup
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 132,
      height: 26,
      rx: 13,
      fill: 'rgba(22, 163, 74, 0.11)',
      stroke: 'rgba(22, 163, 74, 0.38)',
      'stroke-width': 1.25,
    },
    solvedChip
  );
  svgText(
    '✓ Perfect split',
    {
      x: 66,
      y: 17.5,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 600,
    },
    solvedChip
  );

  // Compact HARVEST Key (clean — no redundant score > 0 / < 0 or season count)
  const keyY = PLOT.yTop + 216;
  const harvestKeyGroup = svgEl('g', { class: 'ch2-harvest-key' }, plotHudGroup);
  svgText(
    'HARVEST',
    {
      x: SIDEBAR_X,
      y: keyY,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    harvestKeyGroup
  );
  svgEl('circle', { cx: SIDEBAR_X + 9, cy: keyY + 32, r: 7.5, fill: colors.green }, harvestKeyGroup);
  svgText(
    'Good yield',
    {
      x: SIDEBAR_X + 27,
      y: keyY + 38,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    harvestKeyGroup
  );
  svgEl('path', { d: diamondPath(SIDEBAR_X + 9, keyY + 72, 8.5), fill: colors.rose }, harvestKeyGroup);
  svgText(
    'Poor yield',
    {
      x: SIDEBAR_X + 27,
      y: keyY + 78,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 600,
    },
    harvestKeyGroup
  );

  // Dynamic Dataset Points Container
  const pointsGroup = svgEl('g', { class: 'ch2-dataset-points', 'pointer-events': 'none' }, plotRoot);
  interface RenderedPlotPoint {
    introWrap: SVGGElement;
    shapeEl: SVGElement;
  }
  let activeDataset: readonly IndexedPoint[] = DIAGONAL_POINTS;
  let renderedPlotPoints: RenderedPlotPoint[] = [];
  let cachedPointFlags: boolean[] | null = null;

  const rebuildPlotPoints = (dataset: readonly IndexedPoint[], initialScale = 1) => {
    activeDataset = dataset;
    cachedPointFlags = null;
    pointsGroup.replaceChildren();
    renderedPlotPoints = [];

    const isAtoll = dataset === ATOLL_POINTS;
    const goodR = isAtoll ? 4.9 : 5.5;
    const poorR = isAtoll ? 5.65 : 6.3;
    const strokeW = isAtoll ? 1.6 : 1.85;

    for (const item of dataset) {
      const posG = svgEl(
        'g',
        { transform: `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})` },
        pointsGroup
      );
      const introWrap = svgEl('g', { transform: `scale(${initialScale})` }, posG);
      const shapeEl: SVGElement = item.isGood
        ? svgEl(
            'circle',
            {
              class: 'ch2-pt',
              cx: 0,
              cy: 0,
              r: goodR,
              fill: colors.green,
              stroke: colors.stageBg,
              'stroke-width': strokeW,
            },
            introWrap
          )
        : svgEl(
            'path',
            {
              class: 'ch2-pt',
              d: diamondPath(0, 0, poorR),
              fill: colors.rose,
              stroke: colors.stageBg,
              'stroke-width': strokeW,
              'stroke-linejoin': 'round',
            },
            introWrap
          );
      shapeEl.style.opacity = '1';
      renderedPlotPoints.push({ introWrap, shapeEl });
    }
  };

  // Clipped Ghost Afterimages Layer (Beat 2.4)
  const ghostLayer = svgEl(
    'g',
    { 'clip-path': 'url(#ch2-plot-clip)', 'pointer-events': 'none' },
    plotRoot
  );

  // Clipped Live Boundary Line + Emerald Normal Ticks
  const lineLayer = svgEl(
    'g',
    { 'clip-path': 'url(#ch2-plot-clip)', 'pointer-events': 'none' },
    plotRoot
  );
  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 1.75,
      'stroke-opacity': 0.58,
      'stroke-linecap': 'round',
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
    },
    lineLayer
  );
  const lineStroke = svgEl(
    'line',
    { stroke: '#111114', 'stroke-width': 3.2, 'stroke-linecap': 'round' },
    lineLayer
  );

  // ── Beat 2.2-line Locked Drafting Overlay (Rise/Run · Boxless 54px Angle · Bias Caliper)
  const draftOverLineLayer = svgEl(
    'g',
    { class: 'ch2-draft-over', 'clip-path': 'url(#ch2-plot-clip)', 'pointer-events': 'none' },
    plotRoot
  );
  const draftUnclippedLayer = svgEl(
    'g',
    { class: 'ch2-draft-unclipped', 'pointer-events': 'none' },
    plotRoot
  );

  const makeDraftMiniPill = (parent: Element, accent: string, bg: string, w: number) => {
    const g = svgEl('g', {}, parent);
    svgEl(
      'rect',
      {
        x: -w / 2,
        y: -11.5,
        width: w,
        height: 23,
        rx: 11.5,
        fill: bg,
        stroke: accent,
        'stroke-width': 1.5,
      },
      g
    );
    const label = svgText(
      '',
      {
        x: 0,
        y: 4.2,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
        style: 'font-variant-numeric: tabular-nums;',
      },
      g
    );
    return { g, label };
  };

  // Slope Rise/Run Triangle
  const draftTriGroup = svgEl('g', { class: 'ch2-draft-slope-tri', opacity: 0 }, draftOverLineLayer);
  const draftTriFill = svgEl('path', { d: '', fill: 'rgba(17, 17, 20, 0.032)', stroke: 'none' }, draftTriGroup);
  const draftRunLine = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-dasharray': '7 5' },
    draftTriGroup
  );
  const draftRiseLine = svgEl(
    'line',
    { stroke: colors.orange, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-dasharray': '7 5' },
    draftTriGroup
  );
  const draftRightAngle = svgEl(
    'path',
    { d: '', fill: 'none', stroke: colors.textSubtle, 'stroke-width': 1.5 },
    draftTriGroup
  );
  const draftHypHighlight = svgEl(
    'line',
    { stroke: colors.textPrimary, 'stroke-width': 4.2, 'stroke-linecap': 'round' },
    draftTriGroup
  );
  const draftPinCenter = svgEl(
    'circle',
    { cx: PLOT.cx, cy: PLOT.cy, r: 5, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.4 },
    draftTriGroup
  );
  const draftPinEnd = svgEl(
    'circle',
    { cx: PLOT.cx, cy: PLOT.cy, r: 5, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.4 },
    draftTriGroup
  );

  // Clean Top-Right Lock Note During 2× Lockstep Weight Doubling (No Misleading Degree Readout)
  const draftSlopeLockLabel = svgText(
    '2× weights · same slope',
    {
      x: PLOT.xEnd - 20,
      y: PLOT.yTop + 34,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
      opacity: 0,
    },
    draftUnclippedLayer
  );

  // Dashed b = 0 Ghost Reference Line + Violet Perpendicular Offset Caliper Ruler
  const draftBiasGroup = svgEl('g', { class: 'ch2-draft-bias-ghost', opacity: 0 }, draftUnderLineLayer);
  const draftGhostLine = svgEl(
    'line',
    { stroke: colors.textSubtle, 'stroke-width': 2.0, 'stroke-dasharray': '7 7', 'stroke-opacity': 0.58 },
    draftBiasGroup
  );
  const draftGhostTagG = svgEl('g', {}, draftBiasGroup);
  svgEl(
    'rect',
    { x: -32, y: -11, width: 64, height: 22, rx: 11, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.2 },
    draftGhostTagG
  );
  svgText(
    'b = 0',
    { x: 0, y: 4, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 11.5, 'font-weight': 600 },
    draftGhostTagG
  );

  const draftRulerOver = svgEl('g', { class: 'ch2-draft-bias-caliper', opacity: 0 }, draftOverLineLayer);
  const draftCaliperShaft = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 2.8, 'stroke-linecap': 'round' },
    draftRulerOver
  );
  const draftCaliperStartBar = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 2.2, 'stroke-linecap': 'round' },
    draftRulerOver
  );
  const draftCaliperEndBar = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 2.2, 'stroke-linecap': 'round' },
    draftRulerOver
  );
  const draftCaliperSq = svgEl(
    'path',
    { d: '', fill: 'none', stroke: VIOLET, 'stroke-width': 1.5, 'stroke-opacity': 0.72 },
    draftRulerOver
  );
  const draftCaliperFootDot = svgEl(
    'circle',
    { r: 5, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 2 },
    draftRulerOver
  );
  const draftBiasPill = makeDraftMiniPill(draftRulerOver, VIOLET, VIOLET_BG, 98);

  const DRAFT_TRI_K = 0.3;
  const updateDraftingOverlay = (params: NeuronParams, seg: ClippedBoundary | null) => {
    // 1) Rise/Run slope triangle (strictly anchored on the line at plot center when b = 0)
    const du = DRAFT_TRI_K * params.w2;
    const dv = -DRAFT_TRI_K * params.w1;
    const x0 = PLOT.cx;
    const y0 = PLOT.cy;
    const xCorner = uToX(du);
    const yCorner = y0;
    const xEnd = xCorner;
    const yEnd = vToY(dv);
    const dx = xCorner - x0;
    const dy = yEnd - yCorner;

    draftTriFill.setAttribute(
      'd',
      `M ${x0.toFixed(1)} ${y0.toFixed(1)} L ${xCorner.toFixed(1)} ${yCorner.toFixed(1)} L ${xEnd.toFixed(1)} ${yEnd.toFixed(1)} Z`
    );
    draftRunLine.setAttribute('x1', x0.toFixed(1));
    draftRunLine.setAttribute('y1', y0.toFixed(1));
    draftRunLine.setAttribute('x2', xCorner.toFixed(1));
    draftRunLine.setAttribute('y2', yCorner.toFixed(1));
    draftRiseLine.setAttribute('x1', xCorner.toFixed(1));
    draftRiseLine.setAttribute('y1', yCorner.toFixed(1));
    draftRiseLine.setAttribute('x2', xEnd.toFixed(1));
    draftRiseLine.setAttribute('y2', yEnd.toFixed(1));
    draftHypHighlight.setAttribute('x1', x0.toFixed(1));
    draftHypHighlight.setAttribute('y1', y0.toFixed(1));
    draftHypHighlight.setAttribute('x2', xEnd.toFixed(1));
    draftHypHighlight.setAttribute('y2', yEnd.toFixed(1));
    draftPinCenter.setAttribute('cx', x0.toFixed(1));
    draftPinCenter.setAttribute('cy', y0.toFixed(1));
    draftPinEnd.setAttribute('cx', xEnd.toFixed(1));
    draftPinEnd.setAttribute('cy', yEnd.toFixed(1));

    const sq = 12;
    const sx = dx >= 0 ? -sq : sq;
    const sy = dy >= 0 ? sq : -sq;
    if (Math.abs(dx) > 18 && Math.abs(dy) > 18) {
      draftRightAngle.setAttribute(
        'd',
        `M ${(xCorner + sx).toFixed(1)} ${yCorner.toFixed(1)} L ${(xCorner + sx).toFixed(1)} ${(yCorner + sy).toFixed(1)} L ${xCorner.toFixed(1)} ${(yCorner + sy).toFixed(1)}`
      );
    } else {
      draftRightAngle.setAttribute('d', '');
    }

    // 2) Dashed b = 0 ghost reference line & violet perpendicular caliper ruler
    const zeroSeg = clipBoundarySegment(params.w1, params.w2, 0);
    if (zeroSeg) {
      draftGhostLine.setAttribute('x1', zeroSeg.ax.toFixed(1));
      draftGhostLine.setAttribute('y1', zeroSeg.ay.toFixed(1));
      draftGhostLine.setAttribute('x2', zeroSeg.bx.toFixed(1));
      draftGhostLine.setAttribute('y2', zeroSeg.by.toFixed(1));
      const gx = zeroSeg.ax + zeroSeg.screenTx * Math.min(110, zeroSeg.lenPx * 0.2);
      const gy = zeroSeg.ay + zeroSeg.screenTy * Math.min(110, zeroSeg.lenPx * 0.2);
      setTransform(draftGhostTagG, gx, gy, 1);
    }

    if (seg) {
      const foot = perpendicularFootFromCenter(params.w1, params.w2, params.b);
      const fdx = foot.x - PLOT.cx;
      const fdy = foot.y - PLOT.cy;
      const dist = Math.hypot(fdx, fdy);

      draftCaliperShaft.setAttribute('x1', PLOT.cx.toFixed(1));
      draftCaliperShaft.setAttribute('y1', PLOT.cy.toFixed(1));
      draftCaliperShaft.setAttribute('x2', foot.x.toFixed(1));
      draftCaliperShaft.setAttribute('y2', foot.y.toFixed(1));

      const barHalf = 9;
      draftCaliperStartBar.setAttribute('x1', (PLOT.cx - seg.screenTx * barHalf).toFixed(1));
      draftCaliperStartBar.setAttribute('y1', (PLOT.cy - seg.screenTy * barHalf).toFixed(1));
      draftCaliperStartBar.setAttribute('x2', (PLOT.cx + seg.screenTx * barHalf).toFixed(1));
      draftCaliperStartBar.setAttribute('y2', (PLOT.cy + seg.screenTy * barHalf).toFixed(1));

      draftCaliperEndBar.setAttribute('x1', (foot.x - seg.screenTx * barHalf).toFixed(1));
      draftCaliperEndBar.setAttribute('y1', (foot.y - seg.screenTy * barHalf).toFixed(1));
      draftCaliperEndBar.setAttribute('x2', (foot.x + seg.screenTx * barHalf).toFixed(1));
      draftCaliperEndBar.setAttribute('y2', (foot.y + seg.screenTy * barHalf).toFixed(1));

      draftCaliperFootDot.setAttribute('cx', foot.x.toFixed(1));
      draftCaliperFootDot.setAttribute('cy', foot.y.toFixed(1));

      if (dist > 22) {
        const ux = -fdx / dist;
        const uy = -fdy / dist;
        const s = 11;
        const p1x = foot.x + seg.screenTx * s;
        const p1y = foot.y + seg.screenTy * s;
        const p2x = p1x + ux * s;
        const p2y = p1y + uy * s;
        const p3x = foot.x + ux * s;
        const p3y = foot.y + uy * s;
        draftCaliperSq.setAttribute(
          'd',
          `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)} L ${p3x.toFixed(1)} ${p3y.toFixed(1)}`
        );
      } else {
        draftCaliperSq.setAttribute('d', '');
      }

      const midX = (PLOT.cx + foot.x) * 0.5;
      const midY = (PLOT.cy + foot.y) * 0.5;
      setTransform(draftBiasPill.g, midX + seg.screenTx * 62, midY + seg.screenTy * 62, 1);
      draftBiasPill.label.textContent = `b = ${formatSigned(params.b, 2)}`;
    }
  };

  // Unclipped Interactive Free-2D Handles Layer (Beat 2.2 only)
  const handlesLayer = svgEl('g', { class: 'ch2-handles-layer' }, plotRoot);
  const lineHit = svgEl(
    'line',
    { stroke: 'transparent', 'stroke-width': 28, 'stroke-linecap': 'round', cursor: 'grab' },
    handlesLayer
  );

  const makeDiamondHandle = () => {
    const g = svgEl('g', { cursor: 'grab' }, handlesLayer);
    const halo = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 21, fill: 'rgba(17, 17, 20, 0.09)', opacity: 0 },
      g
    );
    svgEl(
      'rect',
      {
        x: -9.5,
        y: -9.5,
        width: 19,
        height: 19,
        rx: 5.5,
        fill: '#FFFFFF',
        stroke: '#111114',
        'stroke-width': 2.6,
        transform: 'rotate(45)',
        filter: `url(#${SHADOW_ID})`,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.9, fill: colors.cobalt, 'pointer-events': 'none' }, g);
    svgEl('circle', { cx: 0, cy: 0, r: 26, fill: 'transparent' }, g);
    return { g, halo };
  };
  const handleA = makeDiamondHandle();
  const handleB = makeDiamondHandle();

  // Unseen Mystery Farms Layer (Beat 2.3)
  const unseenLayer = svgEl('g', { class: 'ch2-unseen-layer', 'pointer-events': 'none' }, plotRoot);

  // Unclipped Afterimage Perimeter Tags Layer (Beat 2.4)
  const afterimageTagsLayer = svgEl(
    'g',
    { class: 'ch2-afterimage-tags', 'pointer-events': 'none' },
    plotRoot
  );

  // ── Right Plaque (Shared Across Beat 2.2 Training -> 2.3 Display -> 2.4 Limit)
  const plaqueGroup = svgEl('g', { class: 'ch2-right-plaque' }, plotWorld);
  svgEl(
    'rect',
    {
      class: 'ch2-plaque-rect',
      x: PLAQUE.x,
      y: PLAQUE.y,
      width: PLAQUE.w,
      height: PLAQUE.h,
      rx: 24,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    plaqueGroup
  );
  const plaqueTitleEl = svgText(
    'SINGLE NEURON',
    {
      x: PLAQUE.cx,
      y: 148,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    plaqueGroup
  );

  // Symbolic Formula Crown (w₁·T + w₂·R + b > 0; Scrubbable in Beat 2.2, Display-Only in Beat 2.3)
  const crownOuter = svgEl('g', { class: 'ch2-plaque-crown' }, plaqueGroup);
  setTransform(crownOuter, PLAQUE.cx, 204, 0.76);
  const crownInner = svgEl('g', {}, crownOuter);
  const crownCardRect = svgEl(
    'rect',
    {
      x: -258,
      y: -42,
      width: 516,
      height: 84,
      rx: 20,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.5,
      filter: `url(#${SHADOW_ID})`,
    },
    crownInner
  );
  const crownHlOut = svgEl(
    'rect',
    {
      x: 134,
      y: -25,
      width: 92,
      height: 46,
      rx: 10,
      fill: colors.greenSoft,
      stroke: colors.green,
      'stroke-width': 1.8,
      opacity: 0,
    },
    crownInner
  );

  let currentParams: NeuronParams = { ...INITIAL_TRAIN_PARAMS };
  let currentHandles: { h1: ScreenPoint; h2: ScreenPoint } | null = null;
  let crownInteractive = false;

  const makeCrownToken = (
    cx: number,
    w: number,
    color: string,
    softBg: string,
    key: keyof NeuronParams,
    symbolText: string,
    suffix?: string
  ) => {
    const tg = svgEl('g', { cursor: 'default' }, crownInner);
    const pillBg = svgEl(
      'rect',
      {
        x: cx - w / 2,
        y: -25,
        width: w,
        height: 46,
        rx: 10,
        fill: softBg,
        stroke: color,
        'stroke-opacity': 0.28,
        'stroke-width': 1.4,
      },
      tg
    );
    const valEl = svgText(
      symbolText,
      {
        x: cx,
        y: 8,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 27,
        'font-weight': 700,
      },
      tg
    );
    svgEl(
      'rect',
      {
        x: cx - w / 2 + 8,
        y: 22,
        width: w - 16,
        height: 3.2,
        rx: 1.6,
        fill: color,
        opacity: 0.55,
      },
      tg
    );
    if (suffix) {
      svgText(
        suffix,
        {
          x: cx + w / 2 + 20,
          y: 8,
          'text-anchor': 'middle',
          fill: color,
          'font-family': fonts.mono,
          'font-size': 27,
          'font-weight': 700,
          opacity: 0.78,
        },
        crownInner
      );
    }

    let scrubbing = false;
    let startX = 0;
    let startVal = 0;
    const lim = LIMITS[key];

    tg.addEventListener('pointerenter', () => {
      if (crownInteractive) pillBg.setAttribute('stroke-opacity', '0.68');
    });
    tg.addEventListener('pointerleave', () => {
      if (!scrubbing) pillBg.setAttribute('stroke-opacity', '0.28');
    });
    tg.addEventListener('pointerdown', (e) => {
      if (!crownInteractive) return;
      e.preventDefault();
      scrubbing = true;
      tg.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startVal = currentParams[key];
      pillBg.setAttribute('stroke-opacity', '0.95');
    });
    tg.addEventListener('pointermove', (e) => {
      if (!scrubbing || !crownInteractive) return;
      const dx = e.clientX - startX;
      const next = roundParam(clamp(startVal + dx * 0.012, lim.min, lim.max));
      applyInteractiveNeuronUpdate({ ...currentParams, [key]: next }, { allowCelebrate: true });
    });
    const end = (e: PointerEvent) => {
      if (!scrubbing) return;
      scrubbing = false;
      try {
        tg.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      pillBg.setAttribute('stroke-opacity', '0.28');
    };
    tg.addEventListener('pointerup', end);
    tg.addEventListener('pointercancel', end);

    return {
      tg,
      pillBg,
      valEl,
      setInteractive(on: boolean) {
        tg.setAttribute('cursor', on ? 'ew-resize' : 'default');
      },
    };
  };

  const tokW1 = makeCrownToken(-190, 58, colors.orange, colors.orangeSoft, 'w1', 'w₁', '·T');
  svgText(
    '+',
    {
      x: -102,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 500,
    },
    crownInner
  );
  const tokW2 = makeCrownToken(-46, 58, colors.cobalt, colors.cobaltSoft, 'w2', 'w₂', '·R');
  svgText(
    '+',
    {
      x: 42,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 500,
    },
    crownInner
  );
  const tokB = makeCrownToken(88, 48, VIOLET, VIOLET_BG, 'b', 'b');

  const crownEqText = svgText(
    '= 0',
    {
      x: 180,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 27,
      'font-weight': 700,
      opacity: 0,
    },
    crownInner
  );
  const crownLtText = svgText(
    '≤ 0',
    {
      x: 180,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 27,
      'font-weight': 700,
      opacity: 0,
    },
    crownInner
  );
  const crownGtText = svgText(
    '> 0',
    {
      x: 180,
      y: 8,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 27,
      'font-weight': 700,
      opacity: 1,
    },
    crownInner
  );

  // Hairline separator below Formula Crown
  svgEl(
    'line',
    { x1: 1406, y1: 258, x2: 1804, y2: 258, stroke: colors.border, 'stroke-width': 1.25 },
    plaqueGroup
  );

  // ── Morphable Vertical Single Neuron Inside Right Plaque
  // Airy, mirror-symmetric around PLAQUE.cx (1605), terminating cleanly in the > 0 decision pill!
  const DOCK_NEURON = {
    cx: PLAQUE.cx, // 1605
    tempX: PLAQUE.cx - 110, // 1495
    rainX: PLAQUE.cx + 110, // 1715
    trainTempY: 368,
    trainHeroY: 626,
    trainHeroR: 48,
    trainInS: 0.74,
    dispTempY: 384,
    dispHeroY: 616,
    dispHeroR: 54,
    dispInS: 0.78,
  } as const;

  const vEdgesLayer = svgEl('g', {}, plaqueGroup);
  const vNodesLayer = svgEl('g', {}, plaqueGroup);
  const vDisplayPillsLayer = svgEl('g', {}, plaqueGroup);
  const vInlineSlidersLayer = svgEl('g', {}, plaqueGroup);

  const vTempGlow = svgEl(
    'path',
    { fill: 'none', stroke: colors.orange, 'stroke-width': 16, 'stroke-opacity': 0, 'stroke-linecap': 'round' },
    vEdgesLayer
  );
  const vRainGlow = svgEl(
    'path',
    { fill: 'none', stroke: colors.cobalt, 'stroke-width': 16, 'stroke-opacity': 0, 'stroke-linecap': 'round' },
    vEdgesLayer
  );
  const vTempPath = svgEl(
    'path',
    { fill: 'none', stroke: colors.orange, 'stroke-width': 4.8, 'stroke-opacity': 0.88, 'stroke-linecap': 'round' },
    vEdgesLayer
  );
  const vTempAmbient = svgEl(
    'path',
    { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.0, 'stroke-dasharray': '1 26', 'stroke-linecap': 'round', opacity: 0.55 },
    vEdgesLayer
  );
  const vRainPath = svgEl(
    'path',
    { fill: 'none', stroke: colors.cobalt, 'stroke-width': 4.8, 'stroke-opacity': 0.88, 'stroke-linecap': 'round' },
    vEdgesLayer
  );
  const vRainAmbient = svgEl(
    'path',
    { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.0, 'stroke-dasharray': '1 26', 'stroke-linecap': 'round', opacity: 0.55 },
    vEdgesLayer
  );
  const vOutPath = svgEl(
    'path',
    { fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round' },
    vEdgesLayer
  );
  const vOutAmbient = svgEl(
    'path',
    { fill: 'none', stroke: '#FFFFFF', 'stroke-width': 1.8, 'stroke-dasharray': '1 26', 'stroke-linecap': 'round', opacity: 0.55 },
    vEdgesLayer
  );
  const vOutHead = svgEl(
    'path',
    { fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', d: 'M -10 -7.5 L 2 0 L -10 7.5' },
    vEdgesLayer
  );

  const plaqueFlowAnim = gsap.to([vTempAmbient, vRainAmbient, vOutAmbient], {
    strokeDashoffset: -108,
    duration: 3.4,
    repeat: -1,
    ease: 'none',
  });
  ambientAnims.add(plaqueFlowAnim);

  // Vertical Temp Node
  const vTempNode = svgEl('g', { class: 'ch2-plaque-temp' }, vNodesLayer);
  const vTempPulse = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 40, fill: 'none', stroke: colors.orange, 'stroke-width': 3, opacity: 0 },
    vTempNode
  );
  svgEl('circle', { cx: 0, cy: 0, r: 53, fill: colors.orangeSoft }, vTempNode);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 39, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.6, filter: `url(#${SHADOW_ID})` },
    vTempNode
  );
  const { raysGroup: vSunRays } = drawSunMark(vTempNode, 1.04);
  svgText(
    'Temperature',
    { x: 0, y: -84, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 21, 'font-weight': 600, 'letter-spacing': '-0.02em' },
    vTempNode
  );
  svgText(
    'T',
    { x: 0, y: -60, 'text-anchor': 'middle', fill: colors.orange, 'font-family': fonts.mono, 'font-size': 19, 'font-weight': 700 },
    vTempNode
  );

  const vSunAngle = { deg: 0 };
  const vSunSpin = gsap.to(vSunAngle, {
    deg: 360,
    duration: 46,
    repeat: -1,
    ease: 'none',
    onUpdate: () => vSunRays.setAttribute('transform', `rotate(${vSunAngle.deg.toFixed(1)})`),
  });
  ambientAnims.add(vSunSpin);

  // Vertical Rain Node
  const vRainNode = svgEl('g', { class: 'ch2-plaque-rain' }, vNodesLayer);
  const vRainPulse = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 40, fill: 'none', stroke: colors.cobalt, 'stroke-width': 3, opacity: 0 },
    vRainNode
  );
  svgEl('circle', { cx: 0, cy: 0, r: 53, fill: colors.cobaltSoft }, vRainNode);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 39, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.6, filter: `url(#${SHADOW_ID})` },
    vRainNode
  );
  drawRainMark(vRainNode, 1.05);
  svgText(
    'Rainfall',
    { x: 0, y: -84, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 21, 'font-weight': 600, 'letter-spacing': '-0.02em' },
    vRainNode
  );
  svgText(
    'R',
    { x: 0, y: -60, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 19, 'font-weight': 700 },
    vRainNode
  );

  // Vertical Hero Σ Neuron
  const vHeroNode = svgEl('g', { class: 'ch2-plaque-hero' }, vNodesLayer);
  const vHeroHalo = svgEl('circle', { cx: 0, cy: 0, r: 61, fill: SLATE_HALO }, vHeroNode);
  const vHeroRing = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 48, fill: '#FFFFFF', stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5, filter: `url(#${SHADOW_ID})` },
    vHeroNode
  );
  const vHeroInnerRing = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 38, fill: 'none', stroke: colors.border, 'stroke-width': 1.5, 'stroke-dasharray': '4 6' },
    vHeroNode
  );
  const vHeroSigma = svgText(
    'Σ',
    { x: 0, y: 12, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 33, 'font-weight': 600 },
    vHeroNode
  );

  // Centered Output Decision Pill (> 0 green / ≤ 0 rose during negative half-plane beat)
  const vOutBadge = svgEl('g', {}, vNodesLayer);
  const vOutPulse = svgEl(
    'rect',
    { x: -42, y: -22, width: 84, height: 44, rx: 22, fill: 'none', stroke: colors.green, 'stroke-width': 2.6, opacity: 0 },
    vOutBadge
  );
  const vOutBadgeRect = svgEl(
    'rect',
    { x: -35, y: -16, width: 70, height: 32, rx: 16, fill: '#FFFFFF', stroke: colors.green, 'stroke-width': 2.1, filter: `url(#${SHADOW_ID})` },
    vOutBadge
  );
  const vOutBadgeText = svgText(
    '> 0',
    { x: 0, y: 5.5, 'text-anchor': 'middle', fill: colors.green, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 700 },
    vOutBadge
  );

  // Display-Only Numeric Pills on Ribbons & Σ Rim (Shown in Beat 2.2-line & Beat 2.3)
  const makeDisplayPill = (accent: string, bg: string, w: number, withPulseRing = false) => {
    const g = svgEl('g', {}, vDisplayPillsLayer);
    const pulseRing = withPulseRing
      ? svgEl(
          'rect',
          {
            x: -w / 2 - 5,
            y: -18.5,
            width: w + 10,
            height: 37,
            rx: 18.5,
            fill: 'none',
            stroke: accent,
            'stroke-width': 2.4,
            opacity: 0,
          },
          g
        )
      : null;
    const rect = svgEl(
      'rect',
      { x: -w / 2, y: -15, width: w, height: 30, rx: 15, fill: bg, stroke: accent, 'stroke-width': 1.9, filter: `url(#${SHADOW_ID})` },
      g
    );
    const label = svgText(
      '+0.00',
      { x: 0, y: 5, 'text-anchor': 'middle', fill: accent, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 700, style: 'font-variant-numeric: tabular-nums;' },
      g
    );
    return { g, rect, label, pulseRing };
  };
  const dispW1Pill = makeDisplayPill(colors.orange, ORANGE_BG, 112);
  const dispW2Pill = makeDisplayPill(colors.cobalt, COBALT_BG, 112);
  const dispBPill = makeDisplayPill(VIOLET, VIOLET_BG, 106, true);

  // Airy Borderless Inline Sliders for Beat 2.2 Training Mode (no heavy boxed cards!)
  const makeInlineSlider = (
    cx: number,
    cy: number,
    slotW: number,
    accent: string,
    softFill: string,
    symbol: string,
    min: number,
    max: number,
    onChange: (v: number) => void,
    padX = 12
  ) => {
    const slotH = 52;
    const cardG = svgEl('g', {}, vInlineSlidersLayer);
    svgEl(
      'rect',
      {
        x: cx - slotW / 2,
        y: cy - slotH / 2,
        width: slotW,
        height: slotH,
        rx: 12,
        fill: 'rgba(250, 250, 252, 0.94)',
        stroke: 'none',
      },
      cardG
    );
    const slider = createSvgSlider({
      svg,
      parent: cardG,
      x: cx - slotW / 2 + padX,
      y: cy - 5,
      width: slotW - padX * 2,
      min,
      max,
      accent,
      softFill,
      symbol,
      compact: true,
      onChange,
    });
    return { cardG, slider };
  };

  const w1Inline = makeInlineSlider(
    DOCK_NEURON.tempX,
    492,
    174,
    colors.orange,
    colors.orangeSoft,
    'w₁',
    LIMITS.w1.min,
    LIMITS.w1.max,
    (w1) => applyInteractiveNeuronUpdate({ ...currentParams, w1 }, { allowCelebrate: true })
  );
  const w2Inline = makeInlineSlider(
    DOCK_NEURON.rainX,
    492,
    174,
    colors.cobalt,
    colors.cobaltSoft,
    'w₂',
    LIMITS.w2.min,
    LIMITS.w2.max,
    (w2) => applyInteractiveNeuronUpdate({ ...currentParams, w2 }, { allowCelebrate: true })
  );
  // Subtle violet stem docking compact b slider cleanly into centered Σ's left rim
  const bCardRight = DOCK_NEURON.cx - DOCK_NEURON.trainHeroR - 18; // 1539
  const bCardW = 152; // spans 1387..1539
  const bCardCx = bCardRight - bCardW / 2; // 1463
  svgEl(
    'line',
    {
      x1: bCardRight,
      y1: DOCK_NEURON.trainHeroY,
      x2: DOCK_NEURON.cx - DOCK_NEURON.trainHeroR,
      y2: DOCK_NEURON.trainHeroY,
      stroke: VIOLET,
      'stroke-width': 2.0,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    vInlineSlidersLayer
  );
  svgEl(
    'circle',
    {
      cx: DOCK_NEURON.cx - DOCK_NEURON.trainHeroR,
      cy: DOCK_NEURON.trainHeroY,
      r: 4.5,
      fill: VIOLET_BG,
      stroke: VIOLET,
      'stroke-width': 2.0,
    },
    vInlineSlidersLayer
  );
  const bInline = makeInlineSlider(
    bCardCx,
    DOCK_NEURON.trainHeroY,
    bCardW,
    VIOLET,
    'rgba(147, 51, 234, 0.12)',
    'b',
    LIMITS.b.min,
    LIMITS.b.max,
    (b) => applyInteractiveNeuronUpdate({ ...currentParams, b }, { allowCelebrate: true }),
    10
  );

  // Morphable Vertical Plaque Layout Proxy (0 = Training Mode, 1 = Display Mode; strictly symmetric at PLAQUE.cx = 1605)
  const plaqueMode = { t: 0 };
  const syncPlaqueLayout = () => {
    const t = plaqueMode.t;
    const tempX = DOCK_NEURON.tempX;
    const tempY = lerp(DOCK_NEURON.trainTempY, DOCK_NEURON.dispTempY, t);
    const rainX = DOCK_NEURON.rainX;
    const rainY = tempY;
    const heroX = DOCK_NEURON.cx;
    const heroY = lerp(DOCK_NEURON.trainHeroY, DOCK_NEURON.dispHeroY, t);
    const heroR = lerp(DOCK_NEURON.trainHeroR, DOCK_NEURON.dispHeroR, t);
    const inS = lerp(DOCK_NEURON.trainInS, DOCK_NEURON.dispInS, t);

    setTransform(vTempNode, tempX, tempY, inS);
    setTransform(vRainNode, rainX, rainY, inS);
    setTransform(vHeroNode, heroX, heroY, 1);

    vHeroRing.setAttribute('r', heroR.toFixed(1));
    vHeroHalo.setAttribute('r', (heroR + 13).toFixed(1));
    vHeroInnerRing.setAttribute('r', (heroR - 10).toFixed(1));
    vHeroSigma.setAttribute('font-size', Math.round(heroR * 0.66).toFixed(0));
    vHeroSigma.setAttribute('y', (heroR * 0.24).toFixed(1));

    const inR = 39 * inS;
    const dT = cubicVertPath(tempX, tempY + inR, heroX - 20, heroY - heroR - 2, 0.48);
    const dR = cubicVertPath(rainX, rainY + inR, heroX + 20, heroY - heroR - 2, 0.48);
    const outY1 = heroY + heroR + 6;
    const outBadgeY = heroY + heroR + 82;
    const outY2 = outBadgeY - 24;
    const dOut = `M ${heroX.toFixed(1)} ${outY1.toFixed(1)} L ${heroX.toFixed(1)} ${outY2.toFixed(1)}`;

    vTempGlow.setAttribute('d', dT);
    vRainGlow.setAttribute('d', dR);
    vTempPath.setAttribute('d', dT);
    vTempAmbient.setAttribute('d', dT);
    vRainPath.setAttribute('d', dR);
    vRainAmbient.setAttribute('d', dR);
    vOutPath.setAttribute('d', dOut);
    vOutAmbient.setAttribute('d', dOut);
    setTransformRot(vOutHead, heroX, outY2, 90, 1);
    setTransform(vOutBadge, heroX, outBadgeY, 1);

    const w1Pt = cubicVertPointAt(tempX, tempY + inR, heroX - 20, heroY - heroR - 2, 0.48, 0.48);
    const w2Pt = cubicVertPointAt(rainX, rainY + inR, heroX + 20, heroY - heroR - 2, 0.48, 0.48);
    setTransform(dispW1Pill.g, w1Pt.x - 18, w1Pt.y, 1);
    setTransform(dispW2Pill.g, w2Pt.x + 18, w2Pt.y, 1);
    setTransform(dispBPill.g, heroX - heroR - 62, heroY, 1);
  };
  syncPlaqueLayout();

  const stylePlaqueRibbon = (path: SVGPathElement, ambient: SVGPathElement, w: number) => {
    const mag = Math.abs(w);
    const sw = 1.8 + (Math.min(2, mag) / 2) * 6.2;
    const op = mag < 0.06 ? 0.25 : 0.45 + (Math.min(2, mag) / 2) * 0.46;
    path.setAttribute('stroke-width', sw.toFixed(2));
    path.setAttribute('stroke-opacity', op.toFixed(2));
    if (w < -0.005) path.setAttribute('stroke-dasharray', '9 7');
    else path.removeAttribute('stroke-dasharray');
    ambient.setAttribute('opacity', mag < 0.12 ? '0.12' : '0.52');
  };

  const syncPlaqueValues = (params: NeuronParams) => {
    dispW1Pill.label.textContent = `w₁ = ${formatSigned(params.w1, 2)}`;
    dispW2Pill.label.textContent = `w₂ = ${formatSigned(params.w2, 2)}`;
    dispBPill.label.textContent = `b = ${formatSigned(params.b, 2)}`;
    stylePlaqueRibbon(vTempPath, vTempAmbient, params.w1);
    stylePlaqueRibbon(vRainPath, vRainAmbient, params.w2);
    w1Inline.slider.setValue(params.w1);
    w2Inline.slider.setValue(params.w2);
    bInline.slider.setValue(params.b);
  };

  type LineHighlightTarget =
    | 'none'
    | 'equation'
    | 'weights'
    | 'bias'
    | 'split-neg'
    | 'split-pos'
    | 'split-settle';
  type CrownSignMode = 'eq' | 'lt' | 'gt';

  const setCrownSignMode = (mode: CrownSignMode, immediate = false) => {
    if (immediate) {
      gsap.set(crownEqText, { opacity: mode === 'eq' ? 1 : 0 });
      gsap.set(crownLtText, { opacity: mode === 'lt' ? 1 : 0 });
      gsap.set(crownGtText, { opacity: mode === 'gt' ? 1 : 0 });
      return;
    }
    trackAnim(gsap.to(crownEqText, { opacity: mode === 'eq' ? 1 : 0, duration: 0.26, overwrite: 'auto' }));
    trackAnim(gsap.to(crownLtText, { opacity: mode === 'lt' ? 1 : 0, duration: 0.28, overwrite: 'auto' }));
    trackAnim(gsap.to(crownGtText, { opacity: mode === 'gt' ? 1 : 0, duration: 0.28, overwrite: 'auto' }));
  };

  const setPlaqueLineHighlight = (target: LineHighlightTarget, immediate = false) => {
    const isWeights = target === 'weights';
    const isBias = target === 'bias';
    const isSplitNeg = target === 'split-neg';
    const isSplitPos = target === 'split-pos';
    const isSplitActive = isSplitNeg || isSplitPos;
    const outAccent = isSplitNeg ? colors.rose : colors.green;
    const outSoft = isSplitNeg ? colors.roseSoft : colors.greenSoft;

    vOutBadgeText.textContent = isSplitNeg ? '≤ 0' : '> 0';

    const apply = (el: gsap.TweenTarget, vars: gsap.TweenVars, dur: number) => {
      if (immediate) {
        gsap.set(el, vars);
      } else {
        trackAnim(gsap.to(el, { ...vars, duration: dur, overwrite: 'auto' }));
      }
    };

    apply(
      crownCardRect,
      { attr: { stroke: target === 'equation' ? '#111114' : colors.border } },
      0.32
    );
    apply(
      tokW1.pillBg,
      { attr: { 'stroke-opacity': isWeights ? 0.95 : 0.28, 'stroke-width': isWeights ? 2.1 : 1.4 } },
      0.28
    );
    apply(
      tokW2.pillBg,
      { attr: { 'stroke-opacity': isWeights ? 0.95 : 0.28, 'stroke-width': isWeights ? 2.1 : 1.4 } },
      0.28
    );
    apply(
      tokB.pillBg,
      {
        attr: {
          fill: isBias ? VIOLET_SOFT : VIOLET_BG,
          'stroke-opacity': isBias ? 0.95 : 0.28,
          'stroke-width': isBias ? 2.1 : 1.4,
        },
      },
      0.28
    );
    apply(
      crownHlOut,
      { opacity: isSplitActive ? 1 : 0, attr: { fill: outSoft, stroke: outAccent } },
      0.3
    );

    apply(vTempGlow, { attr: { 'stroke-opacity': isWeights ? 0.16 : 0 } }, 0.35);
    apply(vRainGlow, { attr: { 'stroke-opacity': isWeights ? 0.16 : 0 } }, 0.35);

    // Solid-fill highlight on BOTH weight badges during slope step (matching violet solid-fill on bias!)
    apply(dispW1Pill.rect, { attr: { fill: isWeights ? colors.orange : ORANGE_BG } }, 0.26);
    apply(dispW1Pill.label, { attr: { fill: isWeights ? '#FFFFFF' : colors.orange } }, 0.24);
    apply(dispW2Pill.rect, { attr: { fill: isWeights ? colors.cobalt : COBALT_BG } }, 0.26);
    apply(dispW2Pill.label, { attr: { fill: isWeights ? '#FFFFFF' : colors.cobalt } }, 0.24);
    apply(dispBPill.rect, { attr: { fill: isBias ? VIOLET : VIOLET_BG } }, 0.26);
    apply(dispBPill.label, { attr: { fill: isBias ? '#FFFFFF' : VIOLET } }, 0.24);

    // Output decision pill & arrow tone (rose for ≤ 0 Poor beat, green for > 0 Good / settled)
    apply(
      vOutBadgeRect,
      { attr: { fill: isSplitActive ? outAccent : '#FFFFFF', stroke: outAccent } },
      0.28
    );
    apply(vOutBadgeText, { attr: { fill: isSplitActive ? '#FFFFFF' : outAccent } }, 0.24);
    apply(
      vOutPath,
      { attr: { stroke: outAccent, 'stroke-opacity': isSplitActive || target === 'split-settle' || target === 'none' ? 1 : 0.65 } },
      0.3
    );
    apply(vOutHead, { attr: { stroke: outAccent } }, 0.3);
  };

  const pulsePlaqueWeights = () => {
    trackAnim(
      gsap.fromTo(
        vTempPulse,
        { opacity: 0.85, attr: { r: 40 } },
        { opacity: 0, attr: { r: 68 }, duration: 0.65, ease: 'power2.out', overwrite: 'auto' }
      )
    );
    trackAnim(
      gsap.fromTo(
        vRainPulse,
        { opacity: 0.85, attr: { r: 40 } },
        { opacity: 0, attr: { r: 68 }, duration: 0.65, ease: 'power2.out', overwrite: 'auto' }
      )
    );
  };

  const pulsePlaqueBias = () => {
    if (!dispBPill.pulseRing) return;
    trackAnim(
      gsap.fromTo(
        dispBPill.pulseRing,
        { opacity: 0.85 },
        { opacity: 0, duration: 0.68, ease: 'power2.out', overwrite: 'auto' }
      )
    );
  };

  const pulsePlaqueOutput = (tone: 'rose' | 'green') => {
    vOutPulse.setAttribute('stroke', tone === 'rose' ? colors.rose : colors.green);
    trackAnim(
      gsap.fromTo(
        vOutPulse,
        { opacity: 0.9 },
        { opacity: 0, duration: 0.72, ease: 'power2.out', overwrite: 'auto' }
      )
    );
  };

  const resetLineGeometryStateImmediate = () => {
    gsap.killTweensOf([
      draftTriGroup,
      draftSlopeLockLabel,
      draftBiasGroup,
      draftRulerOver,
      crownCardRect,
      crownHlOut,
      crownEqText,
      crownLtText,
      crownGtText,
      tokW1.pillBg,
      tokW2.pillBg,
      tokB.pillBg,
      vTempGlow,
      vRainGlow,
      vTempPulse,
      vRainPulse,
      dispW1Pill.rect,
      dispW1Pill.label,
      dispW2Pill.rect,
      dispW2Pill.label,
      dispBPill.rect,
      dispBPill.label,
      ...(dispBPill.pulseRing ? [dispBPill.pulseRing] : []),
      vOutBadgeRect,
      vOutBadgeText,
      vOutPulse,
      vOutPath,
      vOutHead,
      goodPoly,
      poorPoly,
      ticksPath,
      lineStroke,
      lineGlow,
    ]);
    gsap.set(
      [draftTriGroup, draftSlopeLockLabel, draftBiasGroup, draftRulerOver, vTempPulse, vRainPulse, vOutPulse],
      { opacity: 0 }
    );
    if (dispBPill.pulseRing) gsap.set(dispBPill.pulseRing, { opacity: 0 });
    lineStroke.style.strokeDasharray = 'none';
    lineStroke.style.strokeDashoffset = '0';
    gsap.set(lineStroke, { opacity: 1 });
    gsap.set(lineGlow, { attr: { stroke: colors.cobalt, 'stroke-opacity': 0 } });
    gsap.set(ticksPath, { opacity: 1 });
    gsap.set(goodPoly, { opacity: GOOD_SETTLE_OPACITY });
    gsap.set(poorPoly, { opacity: POOR_SETTLE_OPACITY });
    vOutPulse.setAttribute('stroke', colors.green);
    setCrownSignMode('gt', true);
    setPlaqueLineHighlight('none', true);
  };

  // ── Beat 2.2 Action Bar (Reset, Flip sides, Continue ->)
  const actionBar22 = svgEl('g', { class: 'ch2-action-bar-22', opacity: 0 }, plotWorld);
  let resetAnimTween: gsap.core.Tween | null = null;

  const b22ResetBtn = createSvgPillButton(actionBar22, {
    x: PLOT.ox,
    y: 896,
    width: 96,
    height: 40,
    label: 'Reset',
    tone: 'outline',
    onClick: () => {
      if (!b22TrainingActive) return;
      resetAnimTween?.kill();
      const initSeg = clipBoundarySegment(
        INITIAL_TRAIN_PARAMS.w1,
        INITIAL_TRAIN_PARAMS.w2,
        INITIAL_TRAIN_PARAMS.b
      );
      const targetH = initSeg ? computeHandlesOnSegment(initSeg, null) : null;
      const startH = currentHandles
        ? { h1: { ...currentHandles.h1 }, h2: { ...currentHandles.h2 } }
        : targetH;
      const proxy = { ...currentParams, t: 0 };
      resetAnimTween = gsap.to(proxy, {
        w1: INITIAL_TRAIN_PARAMS.w1,
        w2: INITIAL_TRAIN_PARAMS.w2,
        b: INITIAL_TRAIN_PARAMS.b,
        t: 1,
        duration: 0.36,
        ease: 'power2.out',
        onUpdate: () => {
          if (startH && targetH) {
            const p = proxy.t;
            currentHandles = {
              h1: { x: lerp(startH.h1.x, targetH.h1.x, p), y: lerp(startH.h1.y, targetH.h1.y, p) },
              h2: { x: lerp(startH.h2.x, targetH.h2.x, p), y: lerp(startH.h2.y, targetH.h2.y, p) },
            };
          }
          applyInteractiveNeuronUpdate(proxy, { allowCelebrate: false });
        },
        onComplete: () => {
          resetAnimTween = null;
          b22WasPerfect = false;
          applyInteractiveNeuronUpdate(INITIAL_TRAIN_PARAMS, {
            allowCelebrate: false,
            freshHandles: true,
          });
        },
      });
    },
  });

  const b22FlipBtn = createSvgPillButton(actionBar22, {
    x: PLOT.ox + 108,
    y: 896,
    width: 118,
    height: 40,
    label: 'Flip sides',
    tone: 'outline',
    onClick: () => {
      if (!b22TrainingActive) return;
      const swapped = currentHandles
        ? { h1: { ...currentHandles.h2 }, h2: { ...currentHandles.h1 } }
        : undefined;
      applyInteractiveNeuronUpdate(
        { w1: -currentParams.w1, w2: -currentParams.w2, b: -currentParams.b },
        { allowCelebrate: true, explicitHandles: swapped }
      );
    },
  });

  const b22ContinueBtn = createSvgPillButton(actionBar22, {
    x: PLOT.xEnd - 136,
    y: 896,
    width: 136,
    height: 40,
    label: 'Continue →',
    tone: 'primary',
    onClick: () => {
      if (!b22TrainingActive) return;
      b22TrainingActive = false;
      audio.unlock();
      cancelEverything();
      if (isPaused) setPausedState(false);
      setInteractiveCue(false, false);
      completedBeats.add(1);
      syncTransport();
      void runBeat23(runSeq, true);
    },
  });

  // ── Plot & Free-2D Handle Synchronization
  const renderBoundaryAndEval = (
    params: NeuronParams,
    opts: {
      showPerfectChip?: boolean;
      celebrate?: boolean;
      updatePointOpacities?: boolean;
      explicitHandles?: { h1: ScreenPoint; h2: ScreenPoint } | null;
      freshHandles?: boolean;
      showHandles?: boolean;
    } = {}
  ): { evalResult: EvalResult; seg: ClippedBoundary | null } => {
    const evalResult = evaluatePoints(activeDataset, params);
    const seg = clipBoundarySegment(params.w1, params.w2, params.b);

    goodPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, 1));
    poorPoly.setAttribute('d', clipHalfPlanePath(params.w1, params.w2, params.b, -1));

    if (seg) {
      lineStroke.style.display = '';
      ticksPath.style.display = '';
      lineGlow.style.display = '';
      lineHit.style.display = '';
      for (const el of [lineStroke, lineGlow, lineHit]) {
        el.setAttribute('x1', seg.ax.toFixed(2));
        el.setAttribute('y1', seg.ay.toFixed(2));
        el.setAttribute('x2', seg.bx.toFixed(2));
        el.setAttribute('y2', seg.by.toFixed(2));
      }
      ticksPath.setAttribute('d', buildNormalTicksPath(seg, 24, 11));
    } else {
      lineStroke.style.display = 'none';
      ticksPath.style.display = 'none';
      lineGlow.style.display = 'none';
      lineHit.style.display = 'none';
    }

    if (opts.updatePointOpacities !== false) {
      const refreshAll = cachedPointFlags === null;
      for (let i = 0; i < renderedPlotPoints.length; i++) {
        const ok = evalResult.correctFlags[i];
        if (refreshAll || cachedPointFlags![i] !== ok) {
          renderedPlotPoints[i].shapeEl.style.opacity = ok ? '1' : MISS_OPACITY;
        }
      }
      cachedPointFlags = evalResult.correctFlags.slice();
    }

    const perfect = evalResult.correctCount === evalResult.total && evalResult.total > 0;
    accPctText.textContent = `${evalResult.pct}%`;
    accPctText.setAttribute(
      'fill',
      perfect && opts.showPerfectChip ? colors.green : colors.textPrimary
    );
    accBarFill.setAttribute(
      'width',
      ((evalResult.correctCount / Math.max(1, evalResult.total)) * ACC_BAR_W).toFixed(1)
    );
    accBarFill.setAttribute(
      'fill',
      perfect && opts.showPerfectChip ? colors.green : colors.cobalt
    );
    accCountText.textContent = `${evalResult.correctCount} / ${evalResult.total} correct`;
    accCountText.setAttribute(
      'fill',
      perfect && opts.showPerfectChip ? colors.green : colors.textMuted
    );

    if (opts.showPerfectChip) {
      gsap.to(solvedChip, {
        opacity: perfect ? 1 : 0,
        duration: 0.25,
        ease: 'power2.out',
        overwrite: 'auto',
      });
      if (perfect && opts.celebrate) {
        const pop = { s: 1 };
        gsap.to(pop, {
          s: 1.09,
          duration: 0.18,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: () => setTransform(accWrap, SIDEBAR_X, PLOT.yTop + 72, pop.s),
        });
        gsap.fromTo(
          vOutPulse,
          { opacity: 0.88 },
          { opacity: 0, duration: 0.72, ease: 'power2.out', overwrite: 'auto' }
        );
      }
    } else {
      gsap.set(solvedChip, { opacity: 0 });
    }

    if (opts.showHandles) {
      if (!seg) {
        currentHandles = null;
      } else if (opts.explicitHandles) {
        currentHandles = opts.explicitHandles;
      } else {
        currentHandles = computeHandlesOnSegment(seg, opts.freshHandles ? null : currentHandles);
      }
      const vis = seg !== null && currentHandles !== null ? '' : 'none';
      handleA.g.style.display = vis;
      handleB.g.style.display = vis;
      if (currentHandles) {
        setTransform(handleA.g, currentHandles.h1.x, currentHandles.h1.y, 1);
        setTransform(handleB.g, currentHandles.h2.x, currentHandles.h2.y, 1);
      }
    }

    syncPlaqueValues(params);
    return { evalResult, seg };
  };

  function applyInteractiveNeuronUpdate(
    next: NeuronParams,
    opts: {
      allowCelebrate: boolean;
      explicitHandles?: { h1: ScreenPoint; h2: ScreenPoint } | null;
      freshHandles?: boolean;
    }
  ) {
    if (opts.allowCelebrate) {
      resetAnimTween?.kill();
      resetAnimTween = null;
    }
    currentParams = {
      w1: clamp(next.w1, LIMITS.w1.min, LIMITS.w1.max),
      w2: clamp(next.w2, LIMITS.w2.min, LIMITS.w2.max),
      b: clamp(next.b, LIMITS.b.min, LIMITS.b.max),
    };
    const prevPerfect = b22WasPerfect;
    const { evalResult } = renderBoundaryAndEval(currentParams, {
      showPerfectChip: true,
      celebrate: false,
      explicitHandles: opts.explicitHandles,
      freshHandles: opts.freshHandles,
      showHandles: true,
    });
    const isPerfect = evalResult.correctCount === evalResult.total;
    b22WasPerfect = isPerfect;

    if (isPerfect && !prevPerfect && opts.allowCelebrate) {
      renderBoundaryAndEval(currentParams, {
        showPerfectChip: true,
        celebrate: true,
        explicitHandles: currentHandles,
        showHandles: true,
      });
    }
    if (b22TrainingActive) {
      b22ContinueBtn.setTone(isPerfect ? 'success' : 'primary');
    }
  }

  // Wire Free-2D Diamond Handles & Line Body Drag (Locked 2.2b Mechanics)
  let dragMode: 'none' | 'translate' | 'handleA' | 'handleB' = 'none';
  let dragStartPointer: ScreenPoint = { x: 0, y: 0 };
  let dragStartH1: ScreenPoint = { x: 0, y: 0 };
  let dragStartH2: ScreenPoint = { x: 0, y: 0 };
  let dragStartMag = 1;
  let dragLastDir: ScreenPoint = { x: 1, y: 0 };

  const setLineGlow = (on: boolean) => {
    gsap.to(lineGlow, {
      attr: { 'stroke-opacity': on ? 0.16 : 0 },
      duration: 0.15,
      overwrite: 'auto',
    });
  };

  lineHit.addEventListener('pointerenter', () => {
    if (b22TrainingActive) setLineGlow(true);
  });
  lineHit.addEventListener('pointerleave', () => {
    if (dragMode === 'none') setLineGlow(false);
  });
  lineHit.addEventListener('pointerdown', (e) => {
    if (!b22TrainingActive || !currentHandles) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    e.preventDefault();
    dragMode = 'translate';
    lineHit.setPointerCapture(e.pointerId);
    lineHit.setAttribute('cursor', 'grabbing');
    dragStartPointer = pt;
    dragStartH1 = { ...currentHandles.h1 };
    dragStartH2 = { ...currentHandles.h2 };
    dragStartMag = Math.max(0.45, Math.hypot(currentParams.w1, currentParams.w2));
    setLineGlow(true);
  });
  lineHit.addEventListener('pointermove', (e) => {
    if (dragMode !== 'translate' || !b22TrainingActive) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const rawDx = pt.x - dragStartPointer.x;
    const rawDy = pt.y - dragStartPointer.y;
    const minDx = Math.max(HANDLE_BOUNDS.minX - dragStartH1.x, HANDLE_BOUNDS.minX - dragStartH2.x);
    const maxDx = Math.min(HANDLE_BOUNDS.maxX - dragStartH1.x, HANDLE_BOUNDS.maxX - dragStartH2.x);
    const minDy = Math.max(HANDLE_BOUNDS.minY - dragStartH1.y, HANDLE_BOUNDS.minY - dragStartH2.y);
    const maxDy = Math.min(HANDLE_BOUNDS.maxY - dragStartH1.y, HANDLE_BOUNDS.maxY - dragStartH2.y);
    const dx = clamp(rawDx, minDx, maxDx);
    const dy = clamp(rawDy, minDy, maxDy);
    const nextH1 = { x: dragStartH1.x + dx, y: dragStartH1.y + dy };
    const nextH2 = { x: dragStartH2.x + dx, y: dragStartH2.y + dy };
    applyInteractiveNeuronUpdate(paramsFromHandles(nextH1, nextH2, dragStartMag), {
      allowCelebrate: true,
      explicitHandles: { h1: nextH1, h2: nextH2 },
    });
  });
  const endLineDrag = (e: PointerEvent) => {
    if (dragMode !== 'translate') return;
    dragMode = 'none';
    try {
      lineHit.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    lineHit.setAttribute('cursor', b22TrainingActive ? 'grab' : 'default');
    setLineGlow(false);
  };
  lineHit.addEventListener('pointerup', endLineDrag);
  lineHit.addEventListener('pointercancel', endLineDrag);

  const wireDiamondHandle = (
    h: ReturnType<typeof makeDiamondHandle>,
    which: 'handleA' | 'handleB'
  ) => {
    h.g.addEventListener('pointerenter', () => {
      if (b22TrainingActive) gsap.to(h.halo, { opacity: 1, duration: 0.15, overwrite: 'auto' });
    });
    h.g.addEventListener('pointerleave', () => {
      if (dragMode !== which) gsap.to(h.halo, { opacity: 0, duration: 0.18, overwrite: 'auto' });
    });
    h.g.addEventListener('pointerdown', (e) => {
      if (!b22TrainingActive || !currentHandles) return;
      e.preventDefault();
      dragMode = which;
      h.g.setPointerCapture(e.pointerId);
      h.g.setAttribute('cursor', 'grabbing');
      dragStartMag = Math.max(0.45, Math.hypot(currentParams.w1, currentParams.w2));
      dragStartH1 = { ...currentHandles.h1 };
      dragStartH2 = { ...currentHandles.h2 };
      const anchor = which === 'handleA' ? dragStartH2 : dragStartH1;
      const moving = which === 'handleA' ? dragStartH1 : dragStartH2;
      const d = Math.hypot(moving.x - anchor.x, moving.y - anchor.y) || 1;
      dragLastDir = { x: (moving.x - anchor.x) / d, y: (moving.y - anchor.y) / d };
      gsap.to(h.halo, { opacity: 1, attr: { r: 24 }, duration: 0.14, overwrite: 'auto' });
      setLineGlow(true);
    });
    h.g.addEventListener('pointermove', (e) => {
      if (dragMode !== which || !b22TrainingActive) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const anchor = which === 'handleA' ? dragStartH2 : dragStartH1;
      const constrained = constrainHandleAgainstAnchor(pt, anchor, dragLastDir);
      const d = Math.hypot(constrained.x - anchor.x, constrained.y - anchor.y);
      if (d > 1e-3) {
        dragLastDir = { x: (constrained.x - anchor.x) / d, y: (constrained.y - anchor.y) / d };
      }
      const nextH1 = which === 'handleA' ? constrained : anchor;
      const nextH2 = which === 'handleB' ? constrained : anchor;
      applyInteractiveNeuronUpdate(paramsFromHandles(nextH1, nextH2, dragStartMag), {
        allowCelebrate: true,
        explicitHandles: { h1: nextH1, h2: nextH2 },
      });
    });
    const end = (e: PointerEvent) => {
      if (dragMode !== which) return;
      dragMode = 'none';
      try {
        h.g.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      h.g.setAttribute('cursor', b22TrainingActive ? 'grab' : 'default');
      gsap.to(h.halo, { opacity: 0, attr: { r: 21 }, duration: 0.18, overwrite: 'auto' });
      setLineGlow(false);
    };
    h.g.addEventListener('pointerup', end);
    h.g.addEventListener('pointercancel', end);
  };
  wireDiamondHandle(handleA, 'handleA');
  wireDiamondHandle(handleB, 'handleB');

  const setTrainingControlsEnabled = (on: boolean) => {
    b22TrainingActive = on;
    crownInteractive = on;
    tokW1.setInteractive(on);
    tokW2.setInteractive(on);
    tokB.setInteractive(on);
    w1Inline.slider.setDisabled(!on);
    w2Inline.slider.setDisabled(!on);
    bInline.slider.setDisabled(!on);
    const c = on ? 'grab' : 'default';
    lineHit.setAttribute('cursor', c);
    handleA.g.setAttribute('cursor', c);
    handleB.g.setAttribute('cursor', c);
    handlesLayer.style.pointerEvents = on ? 'auto' : 'none';
    vInlineSlidersLayer.style.pointerEvents = on ? 'auto' : 'none';
    actionBar22.style.pointerEvents = on ? 'auto' : 'none';
    b22ResetBtn.setVisible(on);
    b22FlipBtn.setVisible(on);
    b22ContinueBtn.setVisible(on);
  };

  /* ==========================================================================
   * BEAT 2.4 — 6-TARGET NETWORK SPOTLIGHT + VARIANT D (RIBBON -> RAIL) Q&A
   * ========================================================================== */
  let qaActive = false;
  let qaMessages: ChatMessage[] = [];
  let qaPending = false;
  let qaDraft = '';
  let qaDPhase: 'none' | 'ribbon' | 'rail' = 'none';
  let qaSpotlightTl: gsap.core.Timeline | null = null;
  let qaRestoreTimer: gsap.core.Tween | null = null;
  const qaPulseAnims: gsap.core.Animation[] = [];
  let qaMorphTl: gsap.core.Timeline | null = null;
  let qaEnterTween: gsap.core.Tween | null = null;
  let qaExitingEl: HTMLElement | null = null;

  const stopQaPulses = () => {
    while (qaPulseAnims.length) qaPulseAnims.pop()?.kill();
  };

  const cleanupQaUiTransition = () => {
    qaMorphTl?.kill();
    qaMorphTl = null;
    qaEnterTween?.kill();
    qaEnterTween = null;
    if (qaExitingEl) {
      qaExitingEl.remove();
      qaExitingEl = null;
    }
  };

  const updateQaSpotlightPill = (targets: StageTargetId[]) => {
    if (targets.length === 0) {
      qaSpotlightPill.classList.remove('is-visible');
      return;
    }
    qaSpotText.textContent = `Highlighting: ${targets.map((t) => TARGET_LABELS[t]).join(' + ')}`;
    qaSpotDot.style.background = TARGET_ACCENTS[targets[0]];
    qaSpotlightPill.classList.add('is-visible');
  };

  const clearQaSpotlight = (immediate = false) => {
    qaRestoreTimer?.kill();
    qaRestoreTimer = null;
    qaSpotlightTl?.kill();
    qaSpotlightTl = null;
    stopQaPulses();
    updateQaSpotlightPill([]);

    if (immediate) {
      qaHeaderMap.forEach(({ group, pip, label }) => {
        gsap.set(group, { opacity: 1 });
        gsap.set(pip, { opacity: 0 });
        gsap.set(label, { attr: { fill: colors.textSubtle } });
      });
      gsap.set([tempNode, rainNode], { opacity: 1 });
      gsap.set([tempPulse, rainPulse], { opacity: 0 });
      gsap.set([...h1Nodes, ...h2Nodes].map((n) => n.bodyGroup), { opacity: 1 });
      gsap.set([...h1Nodes, ...h2Nodes].map((n) => n.ring), {
        attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 },
      });
      gsap.set([...h1Nodes, ...h2Nodes].map((n) => n.halo), {
        attr: { fill: SLATE_HALO, r: NET.multi.nodeR + 11 },
      });
      gsap.set([...h1Nodes, ...h2Nodes].map((n) => n.pulseRing), { opacity: 0 });
      gsap.set(yieldBody, { opacity: 1 });
      gsap.set(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.0 } });
      gsap.set(yieldHalo, { attr: { r: 68, fill: colors.greenSoft } });
      gsap.set(yieldPulse, { opacity: 0 });

      allBiasPills.forEach((p) => {
        gsap.set(p.group, { opacity: 1 });
        gsap.set(p.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 } });
        gsap.set(p.label, { attr: { fill: VIOLET } });
        gsap.set(p.pulseRing, { opacity: 0 });
        p.scaleProxy.s = 1;
        setTransform(p.group, 0, p.anchorY, 1);
      });

      allNetEdges.forEach((e) => {
        const restOp = e.spec.fromLayer === 'h1' ? 0.42 : 0.48;
        gsap.set(e.path, {
          attr: {
            stroke: e.spec.color,
            'stroke-opacity': restOp,
            'stroke-width': e.baseWidth.toFixed(2),
          },
        });
        gsap.set(e.ambientDot, { opacity: 0.52 });
        if (e.qaTag) gsap.set(e.qaTag, { opacity: 0 });
      });
      return;
    }

    const dur = 0.42;
    qaSpotlightTl = gsap.timeline();

    qaHeaderMap.forEach(({ group, pip, label }) => {
      qaSpotlightTl!.to(group, { opacity: 1, duration: dur }, 0);
      qaSpotlightTl!.to(pip, { opacity: 0, duration: dur * 0.7 }, 0);
      qaSpotlightTl!.to(label, { attr: { fill: colors.textSubtle }, duration: dur }, 0);
    });

    qaSpotlightTl
      .to([tempNode, rainNode], { opacity: 1, duration: dur }, 0)
      .to([tempPulse, rainPulse], { opacity: 0, duration: dur * 0.6 }, 0)
      .to(
        [...h1Nodes, ...h2Nodes].map((n) => n.bodyGroup),
        { opacity: 1, duration: dur },
        0
      )
      .to(
        [...h1Nodes, ...h2Nodes].map((n) => n.ring),
        { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: dur },
        0
      )
      .to(
        [...h1Nodes, ...h2Nodes].map((n) => n.halo),
        { attr: { fill: SLATE_HALO, r: NET.multi.nodeR + 11 }, duration: dur },
        0
      )
      .to(
        [...h1Nodes, ...h2Nodes].map((n) => n.pulseRing),
        { opacity: 0, duration: dur * 0.6 },
        0
      )
      .to(yieldBody, { opacity: 1, duration: dur }, 0)
      .to(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.0 }, duration: dur }, 0)
      .to(yieldHalo, { attr: { r: 68, fill: colors.greenSoft }, duration: dur }, 0)
      .to(yieldPulse, { opacity: 0, duration: dur * 0.6 }, 0);

    allBiasPills.forEach((p) => {
      qaSpotlightTl!.to(p.group, { opacity: 1, duration: dur }, 0);
      qaSpotlightTl!.to(p.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 }, duration: dur }, 0);
      qaSpotlightTl!.to(p.label, { attr: { fill: VIOLET }, duration: dur }, 0);
      qaSpotlightTl!.to(p.pulseRing, { opacity: 0, duration: dur * 0.6 }, 0);
      qaSpotlightTl!.to(
        p.scaleProxy,
        {
          s: 1,
          duration: dur,
          onUpdate: () => setTransform(p.group, 0, p.anchorY, p.scaleProxy.s),
        },
        0
      );
    });

    allNetEdges.forEach((e) => {
      const restOp = e.spec.fromLayer === 'h1' ? 0.42 : 0.48;
      qaSpotlightTl!.to(
        e.path,
        {
          attr: {
            stroke: e.spec.color,
            'stroke-opacity': restOp,
            'stroke-width': e.baseWidth.toFixed(2),
          },
          duration: dur,
        },
        0
      );
      qaSpotlightTl!.to(e.ambientDot, { opacity: 0.52, duration: dur }, 0);
      if (e.qaTag) qaSpotlightTl!.to(e.qaTag, { opacity: 0, duration: dur * 0.7 }, 0);
    });
  };

  const applyQaSpotlight = (targets: StageTargetId[], durationMs = 5200) => {
    const clean = targets.filter((t) => VALID_TARGETS.has(t));
    if (clean.length === 0) {
      clearQaSpotlight(false);
      return;
    }

    qaRestoreTimer?.kill();
    qaSpotlightTl?.kill();
    stopQaPulses();
    updateQaSpotlightPill(clean);

    const activeSet = new Set<StageTargetId>(clean);
    const isInputs = activeSet.has('inputs');
    const isWeights = activeSet.has('weights');
    const isBias = activeSet.has('bias');
    const isL1 = activeSet.has('layer-1');
    const isL2 = activeSet.has('layer-2');
    const isOutput = activeSet.has('output');

    const tl = gsap.timeline();
    qaSpotlightTl = tl;

    const addCirclePulse = (el: SVGCircleElement, rStart: number, rEnd: number, delay = 0) => {
      gsap.set(el, { opacity: 0, attr: { r: rStart } });
      qaPulseAnims.push(
        gsap.fromTo(
          el,
          { opacity: 0.78, attr: { r: rStart } },
          {
            opacity: 0,
            attr: { r: rEnd },
            duration: 1.35,
            delay,
            repeat: -1,
            ease: 'power2.out',
          }
        )
      );
    };

    qaHeaderMap.forEach(({ group, pip, label }, key) => {
      const hit = activeSet.has(key);
      tl.to(group, { opacity: hit ? 1 : isWeights || isBias ? 0.45 : 0.25, duration: 0.35 }, 0);
      tl.to(pip, { opacity: hit ? 1 : 0, duration: 0.3 }, 0);
      tl.to(label, { attr: { fill: hit ? TARGET_ACCENTS[key] : colors.textSubtle }, duration: 0.3 }, 0);
    });

    const inputOp = isInputs ? 1 : isWeights ? 0.46 : 0.24;
    tl.to([tempNode, rainNode], { opacity: inputOp, duration: 0.38 }, 0);
    if (isInputs) {
      addCirclePulse(tempPulse, 40, 68, 0);
      addCirclePulse(rainPulse, 40, 68, 0.22);
    } else {
      tl.to([tempPulse, rainPulse], { opacity: 0, duration: 0.2 }, 0);
    }

    const l1Op = isL1 ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;
    const l2Op = isL2 ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;

    h1Nodes.forEach((n, idx) => {
      tl.to(n.bodyGroup, { opacity: l1Op, duration: 0.38 }, 0);
      tl.to(
        n.ring,
        { attr: { stroke: isL1 ? colors.cobalt : SLATE_NODE_STROKE, 'stroke-width': isL1 ? 3.1 : 2.5 }, duration: 0.36 },
        0
      );
      tl.to(
        n.halo,
        { attr: { fill: isL1 ? colors.cobaltSoft : SLATE_HALO, r: isL1 ? NET.multi.nodeR + 17 : NET.multi.nodeR + 11 }, duration: 0.38 },
        0
      );
      if (isL1) addCirclePulse(n.pulseRing, NET.multi.nodeR + 2, NET.multi.nodeR + 27, idx * 0.14);
      else tl.to(n.pulseRing, { opacity: 0, duration: 0.2 }, 0);
    });

    h2Nodes.forEach((n, idx) => {
      tl.to(n.bodyGroup, { opacity: l2Op, duration: 0.38 }, 0);
      tl.to(
        n.ring,
        { attr: { stroke: isL2 ? TEAL : SLATE_NODE_STROKE, 'stroke-width': isL2 ? 3.1 : 2.5 }, duration: 0.36 },
        0
      );
      tl.to(
        n.halo,
        { attr: { fill: isL2 ? TEAL_SOFT : SLATE_HALO, r: isL2 ? NET.multi.nodeR + 17 : NET.multi.nodeR + 11 }, duration: 0.38 },
        0
      );
      if (isL2) addCirclePulse(n.pulseRing, NET.multi.nodeR + 2, NET.multi.nodeR + 27, idx * 0.16);
      else tl.to(n.pulseRing, { opacity: 0, duration: 0.2 }, 0);
    });

    const outOp = isOutput ? 1 : isWeights ? 0.42 : isBias ? 0.36 : 0.24;
    tl.to(yieldBody, { opacity: outOp, duration: 0.38 }, 0);
    tl.to(yieldRing, { attr: { stroke: colors.green, 'stroke-width': isOutput ? 3.5 : 3.0 }, duration: 0.36 }, 0);
    tl.to(yieldHalo, { attr: { r: isOutput ? 78 : 68, fill: colors.greenSoft }, duration: 0.38 }, 0);
    if (isOutput) addCirclePulse(yieldPulse, NET.multi.outR + 3, NET.multi.outR + 32, 0.08);
    else tl.to(yieldPulse, { opacity: 0, duration: 0.2 }, 0);

    allBiasPills.forEach((p, idx) => {
      const ownerActive =
        isBias || (isL1 && idx < 3) || (isL2 && idx >= 3 && idx < 5) || (isOutput && idx === 5);
      tl.to(p.group, { opacity: isBias ? 1 : ownerActive ? 0.92 : isWeights ? 0.28 : 0.22, duration: 0.36 }, 0);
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
        qaPulseAnims.push(
          gsap.fromTo(
            p.pulseRing,
            { opacity: 0.78 },
            { opacity: 0.14, duration: 1.05, delay: idx * 0.09, repeat: -1, yoyo: true, ease: 'sine.inOut' }
          )
        );
      } else {
        tl.to(p.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 }, duration: 0.28 }, 0);
        tl.to(p.label, { attr: { fill: VIOLET }, duration: 0.24 }, 0);
        tl.to(p.pulseRing, { opacity: 0, duration: 0.2 }, 0);
        tl.to(
          p.scaleProxy,
          { s: 1, duration: 0.32, onUpdate: () => setTransform(p.group, 0, p.anchorY, p.scaleProxy.s) },
          0
        );
      }
    });

    allNetEdges.forEach((e, idx) => {
      const edgeConnectedToOut = isOutput && e.spec.fromLayer === 'h2';
      const edgeConnectedToIn = isInputs && e.spec.fromLayer === 'in';
      const edgeActive = isWeights || edgeConnectedToOut || edgeConnectedToIn;
      const targetOp = isWeights ? 0.94 : edgeConnectedToOut ? 0.85 : edgeConnectedToIn ? 0.72 : 0.14;
      const targetW = isWeights ? e.baseWidth + 1.15 : e.baseWidth;
      const targetColor = isWeights && e.spec.fromLayer === 'h1' ? SLATE_EDGE_ACTIVE : e.spec.color;

      tl.to(
        e.path,
        { attr: { stroke: targetColor, 'stroke-opacity': targetOp, 'stroke-width': targetW.toFixed(2) }, duration: 0.38 },
        0
      );
      tl.to(e.ambientDot, { opacity: edgeActive ? 0.88 : 0.12, duration: 0.35 }, 0);
      if (e.qaTag) {
        tl.to(e.qaTag, { opacity: isWeights ? 1 : 0, duration: 0.32 }, isWeights ? 0.1 + idx * 0.025 : 0);
      }
    });

    const clampedMs = clamp(durationMs, 2200, 12000);
    qaRestoreTimer = gsap.delayedCall(clampedMs / 1000, () => {
      if (qaActive) clearQaSpotlight(false);
    });
  };

  qaSpotClear.addEventListener('click', () => clearQaSpotlight(false));

  const syncQaCamera = (immediate = false) => {
    if (!qaActive) {
      setNetCamera(960, 540, 1, immediate);
      return;
    }
    if (qaMessages.length > 1) {
      setNetCamera(650, 540, 0.77, immediate);
    } else {
      setNetCamera(960, 495, 0.96, immediate);
    }
  };

  const dismissQaOverlay = () => {
    qaActive = false;
    qaDPhase = 'none';
    qaPending = false;
    cleanupQaUiTransition();
    qaMount.replaceChildren();
    clearQaSpotlight(true);
    setNetCamera(960, 540, 1, false);
  };

  const handleQaClear = () => {
    if (!qaActive) return;
    abortPendingApi();
    audio.stop();
    qaMessages = [];
    qaPending = false;
    qaDraft = '';
    clearQaSpotlight(false);
    setCaption(getCueText('2.4-qa-handoff'));
    renderQaUi(false, false, false);
    syncQaCamera(false);
  };

  const handleQaContinue = () => {
    if (!qaActive) return;
    audio.unlock();
    if (flow?.onNextChapter) {
      cancelEverything();
      if (isPaused) setPausedState(false);
      dismissQaOverlay();
      setInteractiveCue(false, false);
      completedBeats.add(3);
      syncTransport();
      flow.onNextChapter();
      return;
    }
    if (b24CompleteAck) return;
    b24CompleteAck = true;
    completedBeats.add(3);
    syncTransport();
    renderQaUi(false, false, false);
    setCaption('Chapter 2 complete — ready for Chapter 3 whenever you are.');
  };

  const submitQaQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || qaPending || !qaActive || destroyed) return;

    audio.unlock();
    if (isPaused) setPausedState(false);
    abortPendingApi();
    audio.stop();
    const ctrl = new AbortController();
    activeApiCtrl = ctrl;

    const historyBefore = qaMessages.map((m) => ({ role: m.role, content: m.content }));
    qaMessages.push({ id: `u-${Date.now()}`, role: 'user', content: question });
    qaDraft = '';
    qaPending = true;
    renderQaUi(false, true, false);
    syncQaCamera(false);

    try {
      const result = await askTutorLive({
        question,
        history: historyBefore,
        signal: ctrl.signal,
      });
      if (destroyed || ctrl.signal.aborted || !qaActive) return;

      qaPending = false;
      qaMessages.push({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: result.replyText,
        targets: result.targets,
        offline: result.offline,
      });

      renderQaUi(false, true, true);
      syncQaCamera(false);

      if (result.targets.length > 0) {
        applyQaSpotlight(result.targets, Math.max(result.durationMs, 5200));
      } else {
        clearQaSpotlight(false);
      }

      // Reply lives cleanly in the Q&A rail bubble — avoid redundant double-text in the bottom caption bar
      setCaption('');
      void audio.speakLive(result.spokenText, ctrl.signal);
    } catch {
      if (!destroyed && qaActive && !ctrl.signal.aborted) {
        qaPending = false;
        renderQaUi(false, false, false);
      }
    } finally {
      if (activeApiCtrl === ctrl) activeApiCtrl = null;
    }
  };

  const renderQaUi = (animateEntrance = false, scrollToBottom = false, focusInput = false) => {
    const wantPhase: 'ribbon' | 'rail' = qaMessages.length > 1 ? 'rail' : 'ribbon';
    const prevRibbonEl =
      qaActive && qaDPhase === 'ribbon' && wantPhase === 'rail'
        ? qaMount.querySelector<HTMLElement>('.ch2-ribbon-wrap')
        : null;
    const prevRailEl =
      qaActive && qaDPhase === 'rail' && wantPhase === 'ribbon'
        ? qaMount.querySelector<HTMLElement>('.ch2-rail')
        : null;

    cleanupQaUiTransition();
    qaMount.replaceChildren();

    if (!qaActive) {
      qaDPhase = 'none';
      return;
    }

    const buildComposer = (placeholder: string) => {
      const form = document.createElement('form');
      form.className = 'ch2-composer';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'ch2-input';
      input.placeholder = placeholder;
      input.value = qaDraft;
      input.disabled = qaPending;
      input.setAttribute('aria-label', 'Ask a question about this neural network');

      const sendBtn = document.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 'ch2-send-btn';
      sendBtn.title = 'Send question';
      sendBtn.disabled = qaPending || !qaDraft.trim();
      sendBtn.appendChild(iconSend());

      const syncSendState = () => {
        qaDraft = input.value;
        sendBtn.disabled = qaPending || !input.value.trim();
      };
      input.addEventListener('input', syncSendState);
      input.addEventListener('change', syncSendState);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          input.blur();
          return;
        }
        e.stopPropagation();
      });
      form.addEventListener('click', (e) => {
        if (e.target === form && !input.disabled) {
          input.focus({ preventScroll: true });
        }
      });
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        void submitQaQuestion(input.value);
      });

      form.append(input, sendBtn);
      return { form, input };
    };

    const buildContinueBtn = () => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ch2-continue-btn';
      if (flow?.onNextChapter) {
        btn.append(document.createTextNode('Chapter 3'), iconArrowRight());
      } else if (b24CompleteAck) {
        btn.classList.add('is-complete');
        btn.textContent = 'Chapter 2 complete ✓';
      } else {
        btn.append(document.createTextNode('Chapter 2 complete'), iconArrowRight());
      }
      btn.addEventListener('click', handleQaContinue);
      return btn;
    };

    let msgListEl: HTMLDivElement | null = null;

    if (wantPhase === 'rail') {
      const rail = document.createElement('aside');
      rail.className = 'ch2-rail';
      rail.setAttribute('aria-label', 'Q&A Tutor Panel');

      const header = document.createElement('div');
      header.className = 'ch2-rail-header';
      const titleWrap = document.createElement('div');
      titleWrap.className = 'ch2-rail-title-wrap';
      const title = document.createElement('span');
      title.className = 'ch2-rail-title';
      title.textContent = 'Ask about this network';
      titleWrap.append(title);

      const actions = document.createElement('div');
      actions.className = 'ch2-rail-header-actions';
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'ch2-rail-reset-btn';
      clearBtn.title = 'Clear conversation and return to Bottom Ribbon';
      clearBtn.append(iconReopen(), document.createTextNode('Clear'));
      clearBtn.addEventListener('click', handleQaClear);
      actions.append(clearBtn);
      header.append(titleWrap, actions);

      const body = document.createElement('div');
      body.className = 'ch2-rail-body';

      msgListEl = document.createElement('div');
      msgListEl.className = 'ch2-msg-list';
      msgListEl.style.flex = '1';

      for (const msg of qaMessages) {
        const row = document.createElement('div');
        row.className = `ch2-msg ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`;
        const bubble = document.createElement('div');
        bubble.className = 'ch2-bubble';
        appendFormattedText(bubble, msg.content);
        row.appendChild(bubble);

        if (msg.role === 'assistant' && msg.targets && msg.targets.length > 0) {
          const meta = document.createElement('div');
          meta.className = 'ch2-msg-meta';
          for (const t of msg.targets) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ch2-target-btn';
            btn.title = `Highlight ${TARGET_LABELS[t]} on stage`;
            const tDot = document.createElement('span');
            tDot.className = 'ch2-target-dot';
            tDot.style.background = TARGET_ACCENTS[t];
            btn.append(tDot, document.createTextNode(TARGET_LABELS[t]));
            btn.addEventListener('click', () => applyQaSpotlight([t], 4600));
            meta.appendChild(btn);
          }
          row.appendChild(meta);
        }
        msgListEl.appendChild(row);
      }

      if (qaPending) {
        const pWrap = document.createElement('div');
        pWrap.className = 'ch2-msg is-assistant';
        const pBadge = document.createElement('div');
        pBadge.className = 'ch2-thinking';
        const dots = document.createElement('span');
        dots.className = 'ch2-dots';
        dots.append(
          document.createElement('span'),
          document.createElement('span'),
          document.createElement('span')
        );
        pBadge.append(dots, document.createTextNode('Thinking…'));
        pWrap.appendChild(pBadge);
        msgListEl.appendChild(pWrap);
      }

      body.appendChild(msgListEl);

      const footer = document.createElement('div');
      footer.className = 'ch2-rail-footer';
      const { form, input } = buildComposer('Ask a follow-up…');
      footer.append(form, buildContinueBtn());

      rail.append(header, body, footer);
      qaDPhase = 'rail';

      if (prevRibbonEl) {
        qaExitingEl = prevRibbonEl;
        qaExitingEl.style.pointerEvents = 'none';
        qaMount.append(qaExitingEl, rail);
        qaMorphTl = gsap.timeline();
        qaMorphTl
          .to(
            qaExitingEl,
            {
              opacity: 0,
              y: 26,
              scale: 0.985,
              duration: 0.34,
              ease: 'power2.in',
              onComplete: () => {
                qaExitingEl?.remove();
                qaExitingEl = null;
              },
            },
            0
          )
          .fromTo(
            rail,
            { opacity: 0, x: 42 },
            {
              opacity: 1,
              x: 0,
              duration: 0.52,
              ease: 'power3.out',
              onComplete: () => {
                if (!destroyed && !qaPending) input.focus({ preventScroll: true });
              },
            },
            0.14
          );
      } else {
        qaMount.appendChild(rail);
        if (focusInput && !qaPending) {
          requestAnimationFrame(() => {
            if (!destroyed) input.focus({ preventScroll: true });
          });
        }
      }
    } else {
      const wrap = document.createElement('section');
      wrap.className = 'ch2-ribbon-wrap';
      wrap.setAttribute('aria-label', 'Q&A Conversation Dock');

      if (qaMessages.length === 1) {
        const pill = document.createElement('div');
        pill.className = 'ch2-ribbon-pending-pill';
        const qSpan = document.createElement('span');
        qSpan.className = 'ch2-ribbon-pending-q';
        qSpan.textContent = `“${qaMessages[0].content}”`;
        pill.appendChild(qSpan);
        if (qaPending) {
          const sep = document.createElement('span');
          sep.className = 'ch2-ribbon-pending-sep';
          sep.textContent = '·';
          const dots = document.createElement('span');
          dots.className = 'ch2-dots';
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
      bar.className = 'ch2-ribbon-bar';
      const { form } = buildComposer('Ask anything about layers, weights, or bias…');
      const div = document.createElement('div');
      div.className = 'ch2-ribbon-divider';
      bar.append(form, div, buildContinueBtn());
      wrap.appendChild(bar);
      qaDPhase = 'ribbon';

      if (prevRailEl) {
        qaExitingEl = prevRailEl;
        qaExitingEl.style.pointerEvents = 'none';
        qaMount.append(qaExitingEl, wrap);
        qaMorphTl = gsap.timeline();
        qaMorphTl
          .to(
            qaExitingEl,
            {
              opacity: 0,
              x: 36,
              duration: 0.32,
              ease: 'power2.in',
              onComplete: () => {
                qaExitingEl?.remove();
                qaExitingEl = null;
              },
            },
            0
          )
          .fromTo(
            wrap,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.44, ease: 'power3.out' },
            0.16
          );
      } else {
        qaMount.appendChild(wrap);
        if (animateEntrance) {
          qaEnterTween = gsap.fromTo(
            wrap,
            { opacity: 0, y: 18 },
            { opacity: 1, y: 0, duration: 0.46, ease: 'power3.out' }
          );
        }
      }
    }

    if (scrollToBottom && msgListEl) {
      requestAnimationFrame(() => {
        if (msgListEl) msgListEl.scrollTop = msgListEl.scrollHeight;
      });
    }
  };

  /* ==========================================================================
   * CLEAN SNAP HELPERS (Exact Initial States for Direct Beat Jumping!)
   * ========================================================================== */
  const hidePlotWorldImmediate = () => {
    setTrainingControlsEnabled(false);
    resetAnimTween?.kill();
    resetAnimTween = null;
    resetLineGeometryStateImmediate();
    unseenLayer.replaceChildren();
    ghostLayer.replaceChildren();
    afterimageTagsLayer.replaceChildren();
    gsap.set(plotWorld, { opacity: 0, display: 'none' });
    gsap.set(actionBar22, { opacity: 0, display: 'none' });
  };

  const resetNetOverlaysImmediate = () => {
    gsap.set(
      [
        w1Lens,
        w2Lens,
        w1CalcTag,
        w2CalcTag,
        singleOutFlow,
        singleOutBadge,
        b22OutArrowGroup,
        b22FormulaGroup,
        fHiT,
        fHiR,
        fHiB,
        fHiOut,
        fSubLabels,
        dockPlaquePreview,
        tempPulse,
        rainPulse,
        yieldPulse,
        heroNode.pulseRing,
        ...allBiasPills.map((p) => p.pulseRing),
        chipTemp.g,
        chipRain.g,
        ...h1SpotTags,
        h1SpotEq,
        ...h2SpotTags,
        h2SpotEq,
        ...outSpotTags,
        outSpotEq,
      ],
      { opacity: 0 }
    );
    singleOutLine.style.strokeDasharray = 'none';
    singleOutLine.style.strokeDashoffset = '0';
    gsap.set(singleOutArrow, { opacity: 0 });
    gsap.set(w1LensRect, { attr: { fill: '#FFFFFF' } });
    gsap.set(w1LensText, { attr: { fill: colors.orange } });
    gsap.set(w2LensRect, { attr: { fill: '#FFFFFF' } });
    gsap.set(w2LensText, { attr: { fill: colors.cobalt } });
    gsap.set(b22OutBadgeRect, { attr: { fill: '#FFFFFF' } });
    gsap.set(b22OutBadgeText, { attr: { fill: colors.green } });
    gsap.set(b22OutLine, { attr: { 'stroke-width': 3.6, 'stroke-opacity': 1 } });
    gsap.set([b22OutHead, b22OutBadge], { opacity: 1 });
    setTransform(b22OutBadge, b22OutBadgeX, b22OutBadgeY, 1);
    edgePulseDots.forEach((p) => gsap.set(p.dot, { opacity: 0 }));
    allNetEdges.forEach((e) => {
      e.path.style.strokeDasharray = 'none';
      e.path.style.strokeDashoffset = '0';
      if (e.qaTag) gsap.set(e.qaTag, { opacity: 0 });
    });
  };

  /** Clean empty white canvas right before Beat 2.1 blooms directly into One Neuron */
  const snapToEmptySingleNeuron = () => {
    dismissQaOverlay();
    hidePlotWorldImmediate();
    resetNetOverlaysImmediate();
    gsap.set(netCamera, { opacity: 1, display: '' });
    setNetCamera(960, 540, 1, true);

    netMorph.tx = NET.single.temp.x;
    netMorph.ty = NET.single.temp.y;
    netMorph.ts = 0.82;
    netMorph.rx = NET.single.rain.x;
    netMorph.ry = NET.single.rain.y;
    netMorph.rs = 0.82;
    netMorph.nx = NET.single.hero.x;
    netMorph.ny = NET.single.hero.y;
    netMorph.nr = NET.single.hero.r;
    netMorph.yx = NET.single.out.x;
    netMorph.yy = NET.single.out.y;
    netMorph.ys = 0.82;
    netMorph.biasAngleDeg = -90;
    netMorph.biasScale = 1.14;
    netMorph.edgeSpread = 26;
    syncNetMorph();

    gsap.set([multiHeaders, singleHeader], { opacity: 0 });
    headerPips.forEach((p) => gsap.set(p, { opacity: 0 }));
    gsap.set([tempNode, rainNode, yieldNode, ...h1Nodes.map((n) => n.group), ...h2Nodes.map((n) => n.group)], {
      opacity: 0,
    });
    gsap.set([tempValText, rainValText, tempSymText, rainSymText], { opacity: 0 });
    gsap.set([tempHorizLabel, rainHorizLabel, yieldMlpLabel], { opacity: 1 });
    gsap.set([heroFormulaSigma, yieldGoodBadge], { opacity: 0 });
    gsap.set(heroInner, { opacity: 1 });
    gsap.set(heroSigmaTop, { opacity: 1 });
    gsap.set([sumTerm1, sumTerm2, sumTermBias, sumDivider, sumTotalText], { opacity: 0 });
    yieldGoodBadgeText.textContent = 'Good';

    heroNode.biasPill.label.textContent = H1_SPECS[1].biasLabel;
    setBiasPillSize(heroNode.biasPill, 78, 24);
    w1LensText.textContent = 'w₁ = +0.5';
    w2LensText.textContent = 'w₂ = +0.1';
    w1LensRect.setAttribute('x', '-66');
    w1LensRect.setAttribute('width', '132');
    w2LensRect.setAttribute('x', '-66');
    w2LensRect.setAttribute('width', '132');

    [...h1Nodes, ...h2Nodes].forEach((n) => {
      gsap.set(n.bodyGroup, { opacity: 1 });
      gsap.set(n.idleDot, { opacity: n.isHero ? 0 : 1 });
      gsap.set(n.valueText, { opacity: 0 });
      gsap.set(n.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 } });
      gsap.set(n.halo, { attr: { fill: SLATE_HALO, r: n.isHero ? NET.single.hero.r + 24 : NET.multi.nodeR + 11 } });
      gsap.set(n.biasPill.group, { opacity: n.isHero ? 0 : 1 });
      gsap.set(n.biasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 } });
      gsap.set(n.biasPill.label, { attr: { fill: VIOLET } });
      if (!n.isHero) setTransform(n.biasPill.group, 0, n.biasPill.anchorY, 1);
    });
    siblingHiddenNodes.forEach((n) => setTransform(n.group, n.spec.x, n.spec.y, 0.62));

    gsap.set(yieldBody, { opacity: 1 });
    gsap.set(yieldRing, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.5 } });
    gsap.set(yieldHalo, { attr: { r: 58, fill: SLATE_HALO } });
    gsap.set(yieldBiasPill.group, { opacity: 0 });
    setTransform(yieldBiasPill.group, 0, -NET.multi.outR, 1);

    nonHeroNetEdges.forEach((e) => {
      gsap.set(e.path, { opacity: 0 });
      gsap.set(e.ambientDot, { opacity: 0 });
    });
    [survEdgeTemp, survEdgeRain].forEach((e) => {
      gsap.set(e.path, {
        opacity: 1,
        attr: {
          stroke: e.spec.color,
          'stroke-width': e.spec.fromIdx === 0 ? '6.4' : '3.2',
          'stroke-opacity': 0.88,
        },
      });
      prepStrokeDraw(e.path);
      gsap.set(e.ambientDot, { opacity: 0 });
    });
  };

  /** Snap to centered single neuron ready to expand into 2 -> 3 -> 2 -> 1 (Beat 2.4) */
  const snapToSingleHeroForExpansion = (showImmediately: boolean) => {
    dismissQaOverlay();
    resetNetOverlaysImmediate();
    if (showImmediately) {
      hidePlotWorldImmediate();
    }
    gsap.set(netCamera, { opacity: showImmediately ? 1 : 0, display: '' });
    setNetCamera(960, 540, 1, true);

    netMorph.tx = NET.single.temp.x;
    netMorph.ty = NET.single.temp.y;
    netMorph.ts = NET.single.temp.s;
    netMorph.rx = NET.single.rain.x;
    netMorph.ry = NET.single.rain.y;
    netMorph.rs = NET.single.rain.s;
    netMorph.nx = NET.single.hero.x;
    netMorph.ny = NET.single.hero.y;
    netMorph.nr = NET.single.hero.r;
    netMorph.yx = NET.single.out.x;
    netMorph.yy = NET.single.out.y;
    netMorph.ys = NET.single.out.s;
    netMorph.biasAngleDeg = -90;
    netMorph.biasScale = 1.14;
    netMorph.edgeSpread = 26;
    syncNetMorph();

    gsap.set([multiHeaders, singleHeader], { opacity: 0 });
    headerPips.forEach((p) => gsap.set(p, { opacity: 0 }));

    gsap.set([tempNode, rainNode, heroNode.group, yieldNode], { opacity: 1 });
    gsap.set(siblingHiddenNodes.map((n) => n.group), { opacity: 0 });
    gsap.set([tempHorizLabel, rainHorizLabel, yieldMlpLabel], { opacity: 1 });
    gsap.set([tempValText, rainValText], { opacity: 1 });
    gsap.set([tempSymText, rainSymText], { opacity: 0 });
    gsap.set([heroInner, yieldGoodBadge], { opacity: 0 });
    gsap.set(heroFormulaSigma, { opacity: 1 });
    gsap.set(heroSigmaTop, { opacity: 1 });
    gsap.set([sumTerm1, sumTerm2, sumTermBias, sumDivider, sumTotalText], { opacity: 0 });
    yieldGoodBadgeText.textContent = 'Good';

    heroNode.biasPill.label.textContent = H1_SPECS[1].biasLabel;
    setBiasPillSize(heroNode.biasPill, 78, 24);

    [...h1Nodes, ...h2Nodes].forEach((n) => {
      gsap.set(n.bodyGroup, { opacity: 1 });
      gsap.set(n.idleDot, { opacity: n.isHero ? 0 : 1 });
      gsap.set(n.valueText, { opacity: 0 });
      gsap.set(n.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 } });
      gsap.set(n.halo, { attr: { fill: SLATE_HALO, r: n.isHero ? NET.single.hero.r + 24 : NET.multi.nodeR + 11 } });
      gsap.set(n.biasPill.group, { opacity: 1 });
      gsap.set(n.biasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 } });
      gsap.set(n.biasPill.label, { attr: { fill: VIOLET } });
      if (!n.isHero) setTransform(n.biasPill.group, 0, n.biasPill.anchorY, 1);
    });
    siblingHiddenNodes.forEach((n) => setTransform(n.group, n.spec.x, n.spec.y, 0.62));

    gsap.set(yieldBody, { opacity: 1 });
    gsap.set(yieldRing, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.5 } });
    gsap.set(yieldHalo, { attr: { r: 58, fill: colors.greenSoft } });
    gsap.set(yieldBiasPill.group, { opacity: 0 });
    setTransform(yieldBiasPill.group, 0, -NET.multi.outR, 0.72);

    nonHeroNetEdges.forEach((e) => {
      gsap.set(e.path, {
        opacity: 1,
        attr: {
          stroke: e.spec.color,
          'stroke-width': e.baseWidth.toFixed(2),
          'stroke-opacity': e.spec.fromLayer === 'h1' ? 0.38 : 0.42,
        },
      });
      prepStrokeDraw(e.path);
      gsap.set(e.ambientDot, { opacity: 0 });
    });
    [survEdgeTemp, survEdgeRain].forEach((e) => {
      e.path.style.strokeDasharray = 'none';
      e.path.style.strokeDashoffset = '0';
      gsap.set(e.path, {
        opacity: 1,
        attr: {
          stroke: e.spec.color,
          'stroke-width': e.baseWidth.toFixed(2),
          'stroke-opacity': 0.85,
        },
      });
      gsap.set(e.ambientDot, { opacity: 0 });
    });
  };

  /** Snap straight to settled Plot World for Beat 2.2 fast-track or Beat 2.3 direct jumps */
  const snapToPlotWorld = (opts: {
    dataset: readonly IndexedPoint[];
    params: NeuronParams;
    displayMode: boolean;
    pointsOpacity?: number;
    initialPointScale?: number;
  }) => {
    dismissQaOverlay();
    resetNetOverlaysImmediate();
    resetLineGeometryStateImmediate();
    gsap.set(netCamera, { opacity: 0, display: 'none' });
    gsap.set(plotWorld, { opacity: 1, display: '' });
    gsap.set([plaqueGroup, unseenLayer], { opacity: 1 });
    unseenLayer.replaceChildren();
    ghostLayer.replaceChildren();
    afterimageTagsLayer.replaceChildren();

    xAxisLine.style.strokeDasharray = 'none';
    xAxisLine.style.strokeDashoffset = '0';
    yAxisLine.style.strokeDasharray = 'none';
    yAxisLine.style.strokeDashoffset = '0';
    gsap.set(
      [axesGroup, axisDecor, plotDotMatrix, plotHairlines, plotHudGroup, plotAccHudGroup, harvestKeyGroup, regionLayer, lineLayer],
      { opacity: 1 }
    );

    rebuildPlotPoints(opts.dataset, opts.initialPointScale ?? 1);
    gsap.set(pointsGroup, { opacity: opts.pointsOpacity ?? 1 });

    plaqueMode.t = opts.displayMode ? 1 : 0;
    syncPlaqueLayout();
    plaqueTitleEl.textContent = 'SINGLE NEURON';
    gsap.set(vDisplayPillsLayer, { opacity: opts.displayMode ? 1 : 0 });
    gsap.set(vInlineSlidersLayer, { opacity: opts.displayMode ? 0 : 1 });
    gsap.set(handlesLayer, { opacity: opts.displayMode ? 0 : 1 });
    gsap.set(actionBar22, { opacity: 0, display: 'none' });
    setTrainingControlsEnabled(!opts.displayMode);

    currentParams = { ...opts.params };
    renderBoundaryAndEval(currentParams, {
      showPerfectChip: false,
      showHandles: !opts.displayMode,
      freshHandles: !opts.displayMode,
    });
  };

  /* ==========================================================================
   * PLAY CUE HELPER (Syncs Baked Audio + GSAP Timeline + Calm Breath)
   * ========================================================================== */
  const playCueWithTimeline = async (
    cueId: string,
    tl: gsap.core.Timeline,
    fallbackMs: number,
    myRun: number,
    breathMs = 260
  ): Promise<boolean> => {
    if (destroyed || myRun !== runSeq) return false;
    setCaption(getCueText(cueId));
    const audioP = audio.playBaked(cueId, fallbackMs);
    const tlP = waitTimeline(tl, myRun);
    await Promise.all([audioP, tlP]);
    if (destroyed || myRun !== runSeq) return false;
    if (breathMs > 0) {
      return waitPauseable(breathMs, myRun);
    }
    return true;
  };

  /* ==========================================================================
   * BEAT 2.1 — ONE NEURON (Direct Single-Neuron Intro -> Concrete Farm -> > 0)
   * ========================================================================== */
  const runBeat21 = async (myRun: number) => {
    activeBeat = 0;
    setInteractiveCue(false, true);
    snapToEmptySingleNeuron();
    syncTransport();

    // ── Cue 1: 2.1-neuron-intro (Bloom directly into 1 horizontal neuron + weights + rim-docked bias pill)
    {
      setTransform(w1Lens, w1SinglePos.x, w1SinglePos.y, 0.84);
      setTransform(w2Lens, w2SinglePos.x, w2SinglePos.y, 0.84);
      const w1S = { s: 0.84 };
      const w2S = { s: 0.84 };

      const tl = gsap.timeline();
      tl.to([tempNode, rainNode], { opacity: 1, duration: 0.42, stagger: 0.1 }, 0.08)
        .to(
          netMorph,
          {
            ts: NET.single.temp.s,
            rs: NET.single.rain.s,
            duration: 0.5,
            ease: 'back.out(1.6)',
            onUpdate: syncNetMorph,
          },
          0.08
        )
        .to(
          [survEdgeTemp.path, survEdgeRain.path],
          { strokeDashoffset: 0, duration: 0.56, stagger: 0.08, ease: 'power2.inOut' },
          0.36
        )
        .to(heroNode.group, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.62)
        .to(yieldNode, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.78)
        .to(
          netMorph,
          { ys: NET.single.out.s, duration: 0.46, ease: 'back.out(1.5)', onUpdate: syncNetMorph },
          0.78
        )
        .call(
          () => {
            [survEdgeTemp, survEdgeRain].forEach((e) => {
              e.path.style.strokeDasharray = 'none';
              e.path.style.strokeDashoffset = '0';
            });
          },
          undefined,
          1.05
        )
        // Highlight weights w₁ = +0.5 and w₂ = +0.1
        .to(w1Lens, { opacity: 1, duration: 0.32 }, 1.65)
        .to(
          w1S,
          { s: 1.04, duration: 0.38, ease: 'back.out(2)', onUpdate: () => setTransform(w1Lens, w1SinglePos.x, w1SinglePos.y, w1S.s) },
          1.65
        )
        .to(
          w1S,
          { s: 1, duration: 0.24, onUpdate: () => setTransform(w1Lens, w1SinglePos.x, w1SinglePos.y, w1S.s) },
          2.1
        )
        .to(w2Lens, { opacity: 1, duration: 0.32 }, 1.92)
        .to(
          w2S,
          { s: 1.04, duration: 0.38, ease: 'back.out(2)', onUpdate: () => setTransform(w2Lens, w2SinglePos.x, w2SinglePos.y, w2S.s) },
          1.92
        )
        .to(
          w2S,
          { s: 1, duration: 0.24, onUpdate: () => setTransform(w2Lens, w2SinglePos.x, w2SinglePos.y, w2S.s) },
          2.36
        )
        // Reveal & pulse the rim-docked violet bias pill (b = −15)
        .to(heroNode.biasPill.group, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 4.2);

      scheduleBiasPillPulse(tl, heroNode.biasPill, -NET.single.hero.r, 1.14, 4.42, 1.22);

      const ok = await playCueWithTimeline('2.1-neuron-intro', tl, 8200, myRun);
      if (!ok) return;
    }

    // ── Cue 2: 2.1-sum (Propagate 24 °C -> +12, 70 mm -> +7 + bias −15 into Σ = +4)
    {
      const tStartX = NET.single.temp.x + 39 * NET.single.temp.s;
      const rStartX = NET.single.rain.x + 39 * NET.single.rain.s;
      const nEndX = NET.single.hero.x - NET.single.hero.r - 2;

      const tProg = { t: 0 };
      const rProg = { t: 0 };
      let tFlipped = false;
      let rFlipped = false;

      chipTemp.label.textContent = '24';
      chipRain.label.textContent = '70';

      const tl = gsap.timeline();
      tl.to([tempValText, rainValText], { opacity: 1, duration: 0.36, stagger: 0.1 }, 0.06);

      // Temperature chip 24 -> crosses w₁ (+0.5) -> +12 -> enters Σ
      tl.call(
        () => {
          tProg.t = 0;
          tFlipped = false;
          chipTemp.label.textContent = '24';
          const p = cubicHorizPointAt(tStartX, NET.single.temp.y, nEndX, NET.single.hero.y - 26, 0, 0.44);
          setTransform(chipTemp.g, p.x, p.y, 1);
        },
        undefined,
        0.52
      )
        .to(chipTemp.g, { opacity: 1, duration: 0.14 }, 0.52)
        .to(
          tProg,
          {
            t: 1,
            duration: 1.0,
            ease: 'power2.inOut',
            onUpdate: () => {
              const p = cubicHorizPointAt(
                tStartX,
                NET.single.temp.y,
                nEndX,
                NET.single.hero.y - 26,
                tProg.t,
                0.44
              );
              setTransform(chipTemp.g, p.x, p.y, 1);
              if (!tFlipped && tProg.t >= 0.48) {
                tFlipped = true;
                chipTemp.label.textContent = '+12';
              }
            },
          },
          0.56
        )
        .to(w1CalcTag, { opacity: 1, duration: 0.28 }, 1.04)
        .to(chipTemp.g, { opacity: 0, duration: 0.16 }, 1.48)
        .to(sumTerm1, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 1.54);

      // Rainfall chip 70 -> crosses w₂ (+0.1) -> +7 -> enters Σ
      tl.call(
        () => {
          rProg.t = 0;
          rFlipped = false;
          chipRain.label.textContent = '70';
          const p = cubicHorizPointAt(rStartX, NET.single.rain.y, nEndX, NET.single.hero.y + 26, 0, 0.44);
          setTransform(chipRain.g, p.x, p.y, 1);
        },
        undefined,
        1.15
      )
        .to(chipRain.g, { opacity: 1, duration: 0.14 }, 1.15)
        .to(
          rProg,
          {
            t: 1,
            duration: 1.0,
            ease: 'power2.inOut',
            onUpdate: () => {
              const p = cubicHorizPointAt(
                rStartX,
                NET.single.rain.y,
                nEndX,
                NET.single.hero.y + 26,
                rProg.t,
                0.44
              );
              setTransform(chipRain.g, p.x, p.y, 1);
              if (!rFlipped && rProg.t >= 0.48) {
                rFlipped = true;
                chipRain.label.textContent = '+7';
              }
            },
          },
          1.18
        )
        .to(w2CalcTag, { opacity: 1, duration: 0.28 }, 1.66)
        .to(chipRain.g, { opacity: 0, duration: 0.16 }, 2.12)
        .to(sumTerm2, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 2.18);

      // Pulse rim-docked bias pill -> −15 joins sum -> divider & +4 total
      scheduleBiasPillPulse(tl, heroNode.biasPill, -NET.single.hero.r, 1.14, 2.46, 1.2);
      tl.to(sumTermBias, { opacity: 1, duration: 0.28 }, 2.64)
        .to(sumDivider, { opacity: 1, duration: 0.22 }, 2.86)
        .to(sumTotalText, { opacity: 1, duration: 0.34, ease: 'power2.out' }, 3.02);

      const ok = await playCueWithTimeline('2.1-sum', tl, 6800, myRun);
      if (!ok) return;
    }

    // ── Cue 3: 2.1-output (Clean outgoing green arrow + minimal +4 > 0 pill -> Good harvest)
    {
      prepStrokeDraw(singleOutLine);
      gsap.set([singleOutArrow, singleOutBadge], { opacity: 0 });
      setTransform(singleOutBadge, singleOutBadgeX, singleOutBadgeY, 0.88);
      const badgeS = { s: 0.88 };
      yieldGoodBadgeText.textContent = 'Good';

      const tl = gsap.timeline();
      tl.set(singleOutFlow, { opacity: 1 }, 0.04)
        .to(singleOutLine, { strokeDashoffset: 0, duration: 0.56, ease: 'power2.out' }, 0.08)
        .to(singleOutArrow, { opacity: 1, duration: 0.22, ease: 'power2.out' }, 0.54)
        .to(singleOutBadge, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0.38)
        .to(
          badgeS,
          {
            s: 1,
            duration: 0.38,
            ease: 'back.out(1.8)',
            onUpdate: () => setTransform(singleOutBadge, singleOutBadgeX, singleOutBadgeY, badgeS.s),
          },
          0.38
        )
        .to(heroNode.ring, { attr: { stroke: colors.green, 'stroke-width': 3.0 }, duration: 0.36 }, 0.52)
        .to(heroNode.halo, { attr: { fill: colors.greenSoft }, duration: 0.36 }, 0.52)
        .to(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.38 }, 0.62)
        .to(yieldHalo, { attr: { r: 72, fill: colors.greenSoft }, duration: 0.44, ease: 'back.out(1.7)' }, 0.62)
        .to(yieldGoodBadge, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.72)
        .call(
          () => {
            singleOutLine.style.strokeDasharray = 'none';
            singleOutLine.style.strokeDashoffset = '0';
          },
          undefined,
          0.75
        );

      const ok = await playCueWithTimeline('2.1-output', tl, 5800, myRun, 0);
      if (!ok) return;

      const pauseOk = await waitPauseable(getCuePauseMs('2.1-output', 650), myRun);
      if (!pauseOk) return;

      completedBeats.add(0);
      syncTransport();
      void runBeat22(myRun, true);
    }
  };

  /* ==========================================================================
   * BEAT 2.2 — TRAIN A NEURON (Same Single Neuron -> Formula Crown -> Dock -> Interactive)
   * ========================================================================== */
  const runBeat22 = async (myRun: number, continuous: boolean) => {
    activeBeat = 1;
    setInteractiveCue(false, !continuous);

    // Ergonomic direct beat jump: land briskly on the plot and unlock interactive training right away!
    if (!continuous) {
      snapToPlotWorld({
        dataset: DIAGONAL_POINTS,
        params: INITIAL_TRAIN_PARAMS,
        displayMode: false,
        pointsOpacity: 1,
        initialPointScale: 0,
      });
      gsap.set([handlesLayer, vInlineSlidersLayer, actionBar22], { opacity: 0 });
      syncTransport();
    } else {
      dismissQaOverlay();
      hidePlotWorldImmediate();
      gsap.set(netCamera, { opacity: 1, display: '' });
      setNetCamera(960, 540, 1, true);
      syncTransport();

      // ── Cue 1: 2.2-formula (Same single neuron shifts smoothly from numbers to symbolic Formula Crown!)
      {
        const formulaProxy = { x: 960, y: 218, s: 1.0 };
        netMorph.biasAngleDeg = -90;
        setTransform(b22FormulaGroup, formulaProxy.x, formulaProxy.y, formulaProxy.s);
        setTransform(singleHeader, 960, 128, 1);
        gsap.set(b22FormulaGroup, { opacity: 0 });
        gsap.set(
          [fTermT, fPlus1, fTermR, fPlus2, fTermB, fTermOut, fSubLabels, fHiT, fHiR, fHiB, fHiOut],
          { opacity: 0 }
        );
        gsap.set([tempPulse, rainPulse, yieldPulse, heroNode.pulseRing, heroNode.biasPill.pulseRing], {
          opacity: 0,
        });

        const w1FPos = cubicHorizPointAt(
          NET.formula.temp.x + 39,
          NET.formula.temp.y,
          NET.formula.hero.x - NET.formula.hero.r - 2,
          NET.formula.hero.y - 24,
          0.48,
          0.44
        );
        const w2FPos = cubicHorizPointAt(
          NET.formula.rain.x + 39,
          NET.formula.rain.y,
          NET.formula.hero.x - NET.formula.hero.r - 2,
          NET.formula.hero.y + 24,
          0.48,
          0.44
        );
        setTransform(b22OutBadge, b22OutBadgeX, b22OutBadgeY, 1);

        prepStrokeDraw(b22OutLine);
        gsap.set(b22OutArrowGroup, { opacity: 0 });
        gsap.set([b22OutHead, b22OutBadge], { opacity: 0 });
        gsap.set(b22OutBadgeRect, { attr: { fill: '#FFFFFF' } });
        gsap.set(b22OutBadgeText, { attr: { fill: colors.green } });
        gsap.set(b22OutLine, { attr: { 'stroke-width': 3.6, 'stroke-opacity': 1 } });

        const tl = gsap.timeline();
        tl.to(
          [singleOutFlow, w1CalcTag, w2CalcTag, yieldGoodBadge, tempValText, rainValText, w1Lens, w2Lens],
          { opacity: 0, duration: 0.28, ease: 'power2.out' },
          0.02
        )
          .to(
            [heroSigmaTop, sumTerm1, sumTerm2, sumTermBias, sumDivider, sumTotalText],
            { opacity: 0, duration: 0.24 },
            0.04
          )
          .call(
            () => {
              w1LensText.textContent = 'w₁';
              w2LensText.textContent = 'w₂';
              w1LensRect.setAttribute('x', '-34');
              w1LensRect.setAttribute('width', '68');
              w2LensRect.setAttribute('x', '-34');
              w2LensRect.setAttribute('width', '68');
              gsap.set(w1LensRect, { attr: { fill: '#FFFFFF' } });
              gsap.set(w1LensText, { attr: { fill: colors.orange } });
              gsap.set(w2LensRect, { attr: { fill: '#FFFFFF' } });
              gsap.set(w2LensText, { attr: { fill: colors.cobalt } });
              setTransform(w1Lens, w1FPos.x, w1FPos.y, 1);
              setTransform(w2Lens, w2FPos.x, w2FPos.y, 1);
              heroNode.biasPill.label.textContent = 'b';
              setBiasPillSize(heroNode.biasPill, 46, 26);
              gsap.set(heroNode.biasPill.rect, { attr: { fill: VIOLET_BG, 'stroke-width': 1.9 } });
              gsap.set(heroNode.biasPill.label, { attr: { fill: VIOLET } });
            },
            undefined,
            0.32
          )
          .to([tempSymText, rainSymText], { opacity: 1, duration: 0.34 }, 0.36)
          .to(heroNode.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: 0.38 }, 0.2)
          .to(heroNode.halo, { attr: { fill: SLATE_HALO }, duration: 0.38 }, 0.2)
          .to(
            netMorph,
            {
              tx: NET.formula.temp.x,
              ty: NET.formula.temp.y,
              ts: NET.formula.temp.s,
              rx: NET.formula.rain.x,
              ry: NET.formula.rain.y,
              rs: NET.formula.rain.s,
              nx: NET.formula.hero.x,
              ny: NET.formula.hero.y,
              nr: NET.formula.hero.r,
              yx: NET.formula.out.x,
              yy: NET.formula.out.y,
              ys: NET.formula.out.s,
              biasAngleDeg: -90,
              biasScale: 1.08,
              edgeSpread: 24,
              duration: 0.82,
              ease: 'power3.inOut',
              onUpdate: syncNetMorph,
            },
            0.14
          )
          .to(
            [survEdgeTemp.path, survEdgeRain.path],
            { attr: { 'stroke-opacity': 0.88 }, duration: 0.4 },
            0.35
          )
          .to(heroFormulaSigma, { opacity: 1, duration: 0.32 }, 0.62)
          .to([w1Lens, w2Lens], { opacity: 1, duration: 0.3, stagger: 0.07 }, 0.68)
          .set(b22OutArrowGroup, { opacity: 1 }, 0.72)
          .to(b22OutLine, { strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' }, 0.74)
          .to([b22OutHead, b22OutBadge], { opacity: 1, duration: 0.22, ease: 'power2.out' }, 1.06)
          // Reveal Architectural Formula Crown centered above the neuron
          .to(b22FormulaGroup, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 1.18);

        // Term 1: w₁ · T
        const tW1 = 1.42;
        tl.to(fTermT, { opacity: 1, duration: 0.3, ease: 'power2.out' }, tW1)
          .to(fHiT, { opacity: 1, duration: 0.16, ease: 'power2.out' }, tW1)
          .to(fHiT, { opacity: 0, duration: 0.34, ease: 'power2.out' }, tW1 + 0.36);
        scheduleRingPulse(tl, tempPulse, 40, 68, tW1);
        scheduleRibbonHighlight(tl, survEdgeTemp.path, survEdgeTemp.baseWidth, 0.88, tW1);
        schedulePillHighlight(tl, w1Lens, w1LensRect, w1LensText, w1FPos.x, w1FPos.y, colors.orange, tW1);

        // Term 2: + w₂ · R
        const tW2 = 2.08;
        tl.to([fPlus1, fTermR], { opacity: 1, duration: 0.3, ease: 'power2.out' }, tW2)
          .to(fHiR, { opacity: 1, duration: 0.16, ease: 'power2.out' }, tW2)
          .to(fHiR, { opacity: 0, duration: 0.34, ease: 'power2.out' }, tW2 + 0.36);
        scheduleRingPulse(tl, rainPulse, 40, 68, tW2);
        scheduleRibbonHighlight(tl, survEdgeRain.path, survEdgeRain.baseWidth, 0.88, tW2);
        schedulePillHighlight(tl, w2Lens, w2LensRect, w2LensText, w2FPos.x, w2FPos.y, colors.cobalt, tW2);

        // Term 3: + b
        const tB = 2.74;
        tl.to([fPlus2, fTermB], { opacity: 1, duration: 0.3, ease: 'power2.out' }, tB)
          .to(fHiB, { opacity: 1, duration: 0.16, ease: 'power2.out' }, tB)
          .to(fHiB, { opacity: 0, duration: 0.34, ease: 'power2.out' }, tB + 0.36)
          .to(heroNode.ring, { attr: { stroke: VIOLET, 'stroke-width': 3.4 }, duration: 0.16, ease: 'power2.out' }, tB)
          .to(heroNode.ring, { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: 0.34, ease: 'power2.out' }, tB + 0.36);
        scheduleBiasPillPulse(tl, heroNode.biasPill, -NET.formula.hero.r, 1.08, tB, 1.22);

        // Term 4: > 0
        const tOut = 3.4;
        tl.to(fTermOut, { opacity: 1, duration: 0.3, ease: 'power2.out' }, tOut)
          .to(fHiOut, { opacity: 1, duration: 0.16, ease: 'power2.out' }, tOut)
          .to(fHiOut, { opacity: 0, duration: 0.34, ease: 'power2.out' }, tOut + 0.36);
        scheduleRibbonHighlight(tl, b22OutLine, 3.6, 1, tOut);
        schedulePillHighlight(
          tl,
          b22OutBadge,
          b22OutBadgeRect,
          b22OutBadgeText,
          b22OutBadgeX,
          b22OutBadgeY,
          colors.green,
          tOut
        );
        scheduleRingPulse(tl, yieldPulse, 48, 78, tOut);

        const ok = await playCueWithTimeline('2.2-formula', tl, 5400, myRun);
        if (!ok) return;
      }

      // ── Cue 2: 2.2-dock (Glide cleanly into airy Right Plaque + draw bare Temperature & Rainfall axes)
      {
        resetLineGeometryStateImmediate();
        rebuildPlotPoints(DIAGONAL_POINTS, 0);
        gsap.set(pointsGroup, { opacity: 0 });
        plaqueMode.t = 1;
        syncPlaqueLayout();
        plaqueTitleEl.textContent = 'SINGLE NEURON';
        setCrownSignMode('eq', true);
        setPlaqueLineHighlight('none', true);
        gsap.set(vDisplayPillsLayer, { opacity: 1 });
        gsap.set(vInlineSlidersLayer, { opacity: 0 });
        gsap.set(handlesLayer, { opacity: 0 });
        gsap.set(actionBar22, { opacity: 0, display: 'none' });
        setTrainingControlsEnabled(false);

        currentParams = { ...START_LINE_PARAMS };
        b22WasPerfect = false;
        const { seg: initSeg } = renderBoundaryAndEval(currentParams, {
          showPerfectChip: false,
          showHandles: false,
          updatePointOpacities: false,
        });
        updateDraftingOverlay(currentParams, initSeg);

        gsap.set([axesGroup, axisDecor, plotDotMatrix, plotHairlines, plotAccHudGroup, harvestKeyGroup], { opacity: 0 });
        gsap.set(plotHudGroup, { opacity: 1 });
        gsap.set(regionLayer, { opacity: 1 });
        gsap.set([goodPoly, poorPoly], { opacity: 0 });
        gsap.set(lineLayer, { opacity: 1 });
        gsap.set([lineStroke, ticksPath], { opacity: 0 });
        gsap.set(lineGlow, { attr: { stroke: '#111114', 'stroke-opacity': 0 } });
        gsap.set(plaqueGroup, { opacity: 0 });
        gsap.set(plotWorld, { opacity: 1, display: '' });
        prepStrokeDraw(xAxisLine);
        prepStrokeDraw(yAxisLine);

        const fDockProxy = { x: 960, y: 218, s: 1.0 };

        const tl = gsap.timeline();
        tl.to(
          [survEdgeTemp.path, survEdgeTemp.ambientDot, survEdgeRain.path, survEdgeRain.ambientDot, w1Lens, w2Lens, b22OutArrowGroup, tempHorizLabel, rainHorizLabel, yieldMlpLabel, yieldNode],
          { opacity: 0, duration: 0.34 },
          0.08
        )
          .to(dockPlaquePreview, { opacity: 1, duration: 0.45 }, 0.25)
          .to(
            fDockProxy,
            {
              x: PLAQUE.cx,
              y: 204,
              s: 0.74,
              duration: 0.92,
              ease: 'power3.inOut',
              onUpdate: () => setTransform(b22FormulaGroup, fDockProxy.x, fDockProxy.y, fDockProxy.s),
            },
            0.12
          )
          .to(
            netMorph,
            {
              tx: DOCK_NEURON.tempX,
              ty: DOCK_NEURON.dispTempY,
              ts: DOCK_NEURON.dispInS,
              rx: DOCK_NEURON.rainX,
              ry: DOCK_NEURON.dispTempY,
              rs: DOCK_NEURON.dispInS,
              nx: DOCK_NEURON.cx,
              ny: DOCK_NEURON.dispHeroY,
              nr: DOCK_NEURON.dispHeroR,
              biasAngleDeg: -180,
              biasScale: 0.88,
              duration: 0.94,
              ease: 'power3.inOut',
              onUpdate: syncNetMorph,
            },
            0.14
          )
          .to(plaqueGroup, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.92)
          .to(netCamera, { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0.94)
          .set(netCamera, { display: 'none' }, 1.32)
          // Draw ONLY bare Temperature & Rainfall axes onto left stage
          .set(axesGroup, { opacity: 1 }, 0.46)
          .to(xAxisLine, { strokeDashoffset: 0, duration: 0.68, ease: 'power2.out' }, 0.5)
          .to(yAxisLine, { strokeDashoffset: 0, duration: 0.68, ease: 'power2.out' }, 0.62)
          .to(axisDecor, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.96)
          .to(plotHairlines, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 1.12)
          .to(plotDotMatrix, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 1.2)
          .call(
            () => {
              xAxisLine.style.strokeDasharray = 'none';
              xAxisLine.style.strokeDashoffset = '0';
              yAxisLine.style.strokeDasharray = 'none';
              yAxisLine.style.strokeDashoffset = '0';
              heroNode.biasPill.label.textContent = H1_SPECS[1].biasLabel;
              setBiasPillSize(heroNode.biasPill, 78, 24);
              netMorph.biasAngleDeg = -90;
              w1LensText.textContent = 'w₁ = +0.5';
              w2LensText.textContent = 'w₂ = +0.1';
              w1LensRect.setAttribute('x', '-66');
              w1LensRect.setAttribute('width', '132');
              w2LensRect.setAttribute('x', '-66');
              w2LensRect.setAttribute('width', '132');
            },
            undefined,
            1.4
          );

        const ok = await playCueWithTimeline('2.2-dock', tl, 5000, myRun);
        if (!ok) return;
      }

      const syncLineDraftingFrame = () => {
        const { seg } = renderBoundaryAndEval(currentParams, {
          showPerfectChip: false,
          showHandles: false,
          updatePointOpacities: false,
        });
        updateDraftingOverlay(currentParams, seg);
      };

      // ── Cue 3: 2.2-line-intro (Crisp #111114 straight line draws across bare axes)
      {
        currentParams = { ...START_LINE_PARAMS };
        syncLineDraftingFrame();
        prepStrokeDraw(lineStroke);
        gsap.set(lineStroke, { opacity: 0 });
        gsap.set(lineGlow, { attr: { stroke: '#111114', 'stroke-opacity': 0 } });

        const tl = gsap.timeline();
        tl.call(
          () => {
            setCrownSignMode('eq');
            setPlaqueLineHighlight('equation');
          },
          undefined,
          0.04
        )
          .set(lineStroke, { opacity: 1 }, 0.08)
          .to(lineStroke, { strokeDashoffset: 0, duration: 1.05, ease: 'power2.inOut' }, 0.1)
          .call(
            () => {
              lineStroke.style.strokeDasharray = 'none';
              lineStroke.style.strokeDashoffset = '0';
            },
            undefined,
            1.18
          )
          .to(
            lineGlow,
            { attr: { 'stroke-opacity': 0.14 }, duration: 0.26, yoyo: true, repeat: 1 },
            0.98
          );

        const ok = await playCueWithTimeline('2.2-line-intro', tl, 4600, myRun);
        if (!ok) return;
      }

      // ── Cue 4: 2.2-line-slope (Solid-fill orange w₁ & cobalt w₂ badges + Rise/Run triangle + dashed negative ribbon + 2× ratio proof)
      {
        const slopeProxy = { ...currentParams };
        const applySlope = () => {
          currentParams = { w1: slopeProxy.w1, w2: slopeProxy.w2, b: slopeProxy.b };
          syncLineDraftingFrame();
        };

        const tl = gsap.timeline();
        tl.call(
          () => {
            setCrownSignMode('eq');
            setPlaqueLineHighlight('weights');
            pulsePlaqueWeights();
            syncLineDraftingFrame();
          },
          undefined,
          0.02
        )
          .to(draftTriGroup, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.1)
          // 4a: Steepen
          .to(
            slopeProxy,
            { w1: 1.5, w2: 0.5, duration: 1.15, ease: 'power2.inOut', onUpdate: applySlope },
            0.32
          )
          // 4b: Flatten
          .to(
            slopeProxy,
            { w1: 0.35, w2: 1.15, duration: 1.15, ease: 'power2.inOut', onUpdate: applySlope },
            1.7
          )
          // 4c: Tilt upward (w₁ goes negative -> dashed orange ribbon!)
          .to(
            slopeProxy,
            { w1: -0.65, w2: 1.0, duration: 1.05, ease: 'power2.inOut', onUpdate: applySlope },
            3.05
          )
          // 4d: Settle to training angle
          .to(
            slopeProxy,
            {
              w1: INITIAL_TRAIN_PARAMS.w1,
              w2: INITIAL_TRAIN_PARAMS.w2,
              duration: 0.92,
              ease: 'power2.inOut',
              onUpdate: applySlope,
            },
            4.25
          )
          // 4e: 2× lockstep weight-doubling proof — tilt stays completely frozen!
          .call(
            () => {
              pulsePlaqueWeights();
            },
            undefined,
            5.42
          )
          .to(draftSlopeLockLabel, { opacity: 0.9, duration: 0.3, ease: 'power2.out' }, 5.5)
          .to(
            slopeProxy,
            {
              w1: INITIAL_TRAIN_PARAMS.w1 * 2,
              w2: INITIAL_TRAIN_PARAMS.w2 * 2,
              duration: 1.0,
              ease: 'power2.inOut',
              onUpdate: applySlope,
            },
            5.56
          )
          .to(
            slopeProxy,
            {
              w1: INITIAL_TRAIN_PARAMS.w1,
              w2: INITIAL_TRAIN_PARAMS.w2,
              duration: 0.85,
              ease: 'power2.inOut',
              onUpdate: applySlope,
            },
            7.05
          )
          .to(draftSlopeLockLabel, { opacity: 0, duration: 0.28, ease: 'power2.out' }, 7.75);

        const ok = await playCueWithTimeline('2.2-line-slope', tl, 8800, myRun);
        if (!ok) return;
      }

      // ── Cue 5: 2.2-line-bias (Violet b badge fills solid; dashed b=0 ghost + violet caliper slide parallel)
      {
        currentParams = { w1: INITIAL_TRAIN_PARAMS.w1, w2: INITIAL_TRAIN_PARAMS.w2, b: 0 };
        syncLineDraftingFrame();
        const biasProxy = { ...currentParams };
        const applyBias = () => {
          currentParams = { w1: biasProxy.w1, w2: biasProxy.w2, b: biasProxy.b };
          syncLineDraftingFrame();
        };

        const tl = gsap.timeline();
        tl.to([draftTriGroup, draftSlopeLockLabel], { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0)
          .call(
            () => {
              setPlaqueLineHighlight('bias');
              pulsePlaqueBias();
              syncLineDraftingFrame();
            },
            undefined,
            0.08
          )
          .to([draftBiasGroup, draftRulerOver], { opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.14)
          .to(
            biasProxy,
            { b: -0.68, duration: 1.2, ease: 'power2.inOut', onUpdate: applyBias },
            0.42
          )
          .to(
            biasProxy,
            { b: 0.68, duration: 1.7, ease: 'power2.inOut', onUpdate: applyBias },
            1.84
          )
          .to(
            biasProxy,
            { b: INITIAL_TRAIN_PARAMS.b, duration: 1.1, ease: 'power2.inOut', onUpdate: applyBias },
            3.76
          );

        const ok = await playCueWithTimeline('2.2-line-bias', tl, 5400, myRun);
        if (!ok) return;
      }

      // ── Cue 6: 2.2-line-sides (≤ 0 rose -> > 0 emerald + ticks -> calm settle + HARVEST key)
      {
        currentParams = { ...INITIAL_TRAIN_PARAMS };
        syncLineDraftingFrame();

        const tl = gsap.timeline();
        tl.to([draftBiasGroup, draftRulerOver], { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0)
          .call(
            () => {
              setCrownSignMode('lt');
              setPlaqueLineHighlight('split-neg');
              pulsePlaqueOutput('rose');
            },
            undefined,
            0.06
          )
          .to(poorPoly, { opacity: POOR_HIGHLIGHT_OPACITY, duration: 0.55, ease: 'power2.out' }, 0.16)
          .call(
            () => {
              setCrownSignMode('gt');
              setPlaqueLineHighlight('split-pos');
              pulsePlaqueOutput('green');
            },
            undefined,
            1.98
          )
          .to(poorPoly, { opacity: 0, duration: 0.44, ease: 'power2.out' }, 2.02)
          .to(goodPoly, { opacity: GOOD_HIGHLIGHT_OPACITY, duration: 0.55, ease: 'power2.out' }, 2.1)
          .to(ticksPath, { opacity: 1, duration: 0.56, ease: 'power2.out' }, 2.22)
          .call(
            () => {
              setCrownSignMode('gt');
              setPlaqueLineHighlight('split-settle');
            },
            undefined,
            3.92
          )
          .to(goodPoly, { opacity: GOOD_SETTLE_OPACITY, duration: 0.7, ease: 'power2.inOut' }, 3.96)
          .to(poorPoly, { opacity: POOR_SETTLE_OPACITY, duration: 0.7, ease: 'power2.inOut' }, 3.96)
          .to(harvestKeyGroup, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 4.08);

        const ok = await playCueWithTimeline('2.2-line-sides', tl, 5400, myRun);
        if (!ok) return;
      }
    }

    // ── Cue 7: 2.2-train-prompt (Pop 190 Diagonal farms + borderless sliders + 2D handles + Aurora Rim!)
    if (destroyed || myRun !== runSeq) return;

    currentParams = { ...INITIAL_TRAIN_PARAMS };
    b22WasPerfect = false;
    gsap.set(lineGlow, { attr: { stroke: colors.cobalt, 'stroke-opacity': 0 } });
    gsap.set(pointsGroup, { opacity: 1 });
    gsap.set(actionBar22, { opacity: 0, display: '' });
    renderBoundaryAndEval(currentParams, {
      showPerfectChip: true,
      showHandles: true,
      freshHandles: true,
      updatePointOpacities: true,
    });

    setTrainingControlsEnabled(true);
    b22ContinueBtn.setTone('primary');

    const unlockTl = gsap.timeline();
    const shuffled = renderedPlotPoints
      .map(({ introWrap }, i) => ({
        el: introWrap,
        k: ((i * 73 + 19) % renderedPlotPoints.length) / renderedPlotPoints.length,
      }))
      .sort((a, b) => a.k - b.k);

    shuffled.forEach(({ el }, idx) => {
      const s = { v: 0 };
      const at = 0.04 + (idx / shuffled.length) * 0.42;
      unlockTl.to(
        s,
        {
          v: 1,
          duration: 0.24,
          ease: 'back.out(1.6)',
          onUpdate: () => el.setAttribute('transform', `scale(${s.v.toFixed(3)})`),
        },
        at
      );
    });

    unlockTl
      .to(plotAccHudGroup, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.12)
      .to(vDisplayPillsLayer, { opacity: 0, duration: 0.24, ease: 'power2.out' }, 0.04)
      .to(
        plaqueMode,
        { t: 0, duration: continuous ? 0.46 : 0.01, ease: 'power2.inOut', onUpdate: syncPlaqueLayout },
        0.06
      )
      .to(
        [handlesLayer, vInlineSlidersLayer, actionBar22],
        {
          opacity: 1,
          duration: 0.38,
          stagger: 0.07,
          ease: 'power2.out',
        },
        0.2
      );
    trackAnim(unlockTl);

    setInteractiveCue(true, false);
    setCaption(getCueText('2.2-train-prompt'));
    void audio.playBaked('2.2-train-prompt', 7400);
  };

  /* ==========================================================================
   * BEAT 2.3 — UNSEEN FARMS & THE LIMIT (2 Mystery Farms -> 334-Farm 5-Cut Wall)
   * ========================================================================== */
  const leaveAfterimageTrail = (_cut: OrientationCut, seg: ClippedBoundary) => {
    const ghostLine = svgEl(
      'line',
      {
        x1: seg.ax.toFixed(2),
        y1: seg.ay.toFixed(2),
        x2: seg.bx.toFixed(2),
        y2: seg.by.toFixed(2),
        stroke: '#71717A',
        'stroke-width': 1.45,
        'stroke-dasharray': '5 5',
        'stroke-linecap': 'round',
        opacity: 0.42,
      },
      ghostLayer
    );
    trackAnim(gsap.to(ghostLine, { opacity: 0.26, duration: 0.42, ease: 'power2.out' }));
  };

  const runBeat23 = async (myRun: number, continuous: boolean) => {
    activeBeat = 2;
    setInteractiveCue(false, !continuous);
    if (!continuous) {
      snapToPlotWorld({
        dataset: DIAGONAL_POINTS,
        params: CLEAN_DIAGONAL_PARAMS,
        displayMode: true,
        pointsOpacity: 1,
      });
    } else {
      setTrainingControlsEnabled(false);
    }
    syncTransport();

    // ── Cue 1: 2.3-generalize-intro (Tuck handles/sliders away, lock trained line, dim training farms to 0.40)
    {
      const curEval = evaluatePoints(DIAGONAL_POINTS, currentParams);
      const shouldAutoFix = curEval.pct < 95;
      const paramProxy = { ...currentParams };

      const tl = gsap.timeline();
      tl.to([handlesLayer, vInlineSlidersLayer, actionBar22], { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0.04)
        .set(actionBar22, { display: 'none' }, 0.42)
        .to(
          plaqueMode,
          { t: 1, duration: 0.6, ease: 'power2.inOut', onUpdate: syncPlaqueLayout },
          0.16
        )
        .to(vDisplayPillsLayer, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.54);

      if (shouldAutoFix) {
        tl.to(
          paramProxy,
          {
            w1: CLEAN_DIAGONAL_PARAMS.w1,
            w2: CLEAN_DIAGONAL_PARAMS.w2,
            b: CLEAN_DIAGONAL_PARAMS.b,
            duration: 0.72,
            ease: 'power2.inOut',
            onUpdate: () => {
              currentParams = { w1: paramProxy.w1, w2: paramProxy.w2, b: paramProxy.b };
              renderBoundaryAndEval(currentParams, { showPerfectChip: true, showHandles: false });
            },
          },
          0.18
        );
      }

      tl.to(pointsGroup, { opacity: 0.4, duration: 0.65, ease: 'power2.out' }, 0.55);

      const ok = await playCueWithTimeline('2.3-generalize-intro', tl, 7600, myRun);
      if (!ok) return;
    }

    // ── Cue 2: 2.3-unseen-farms (Drop 2 mystery '?' farms & reveal Good / Poor predictions)
    {
      unseenLayer.replaceChildren();
      const tl = gsap.timeline();

      UNSEEN_FARMS.forEach((uf, idx) => {
        const px = tempToPlotX(uf.temp);
        const py = rainToPlotY(uf.rain);
        const u = tempToU(uf.temp);
        const v = rainToV(uf.rain);
        const predGood = currentParams.w1 * u + currentParams.w2 * v + currentParams.b > 0;
        const accent = predGood ? colors.green : colors.rose;
        const predLabel = predGood ? 'Good' : 'Poor';

        const g = svgEl('g', { class: `ch2-unseen-${uf.id}` }, unseenLayer);

        const guideX = svgEl(
          'line',
          {
            x1: px.toFixed(1),
            y1: py.toFixed(1),
            x2: px.toFixed(1),
            y2: PLOT.oy,
            stroke: colors.orange,
            'stroke-width': 1.5,
            'stroke-dasharray': '4 5',
            'stroke-opacity': 0.55,
            opacity: 0,
          },
          g
        );
        const guideY = svgEl(
          'line',
          {
            x1: px.toFixed(1),
            y1: py.toFixed(1),
            x2: PLOT.ox,
            y2: py.toFixed(1),
            stroke: colors.cobalt,
            'stroke-width': 1.5,
            'stroke-dasharray': '4 5',
            'stroke-opacity': 0.55,
            opacity: 0,
          },
          g
        );
        const beadX = svgEl(
          'circle',
          { cx: px.toFixed(1), cy: PLOT.oy, r: 5.5, fill: colors.orange, stroke: '#FFFFFF', 'stroke-width': 2, opacity: 0 },
          g
        );
        const beadY = svgEl(
          'circle',
          { cx: PLOT.ox, cy: py.toFixed(1), r: 5.5, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 2, opacity: 0 },
          g
        );

        const marker = svgEl('g', {}, g);
        setTransform(marker, px, py - 24, 0.72);
        gsap.set(marker, { opacity: 0 });

        const pulseRing = svgEl(
          'circle',
          { cx: 0, cy: 0, r: 16, fill: 'none', stroke: '#111114', 'stroke-width': 2.2, opacity: 0 },
          marker
        );

        const mysteryG = svgEl('g', {}, marker);
        svgEl(
          'circle',
          { cx: 0, cy: 0, r: 15, fill: '#FFFFFF', stroke: '#111114', 'stroke-width': 2.5, filter: `url(#${SHADOW_ID})` },
          mysteryG
        );
        svgText(
          '?',
          { x: 0, y: 6, 'text-anchor': 'middle', fill: '#111114', 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 700 },
          mysteryG
        );

        const revealG = svgEl('g', { opacity: 0 }, marker);
        svgEl(
          'circle',
          { cx: 0, cy: 0, r: 22, fill: predGood ? colors.greenSoft : 'rgba(225, 29, 72, 0.11)' },
          revealG
        );
        if (predGood) {
          svgEl(
            'circle',
            { cx: 0, cy: 0, r: 12.5, fill: colors.green, stroke: '#FFFFFF', 'stroke-width': 3, filter: `url(#${SHADOW_ID})` },
            revealG
          );
        } else {
          svgEl(
            'path',
            { d: diamondPath(0, 0, 14.5), fill: colors.rose, stroke: '#FFFFFF', 'stroke-width': 3, 'stroke-linejoin': 'round', filter: `url(#${SHADOW_ID})` },
            revealG
          );
        }

        const pillG = svgEl('g', { opacity: 0 }, g);
        const pillX = clamp(px + uf.labelOffsetX, PLOT.ox + 56, PLOT.xEnd - 56);
        const pillY = py + uf.labelOffsetY;
        setTransform(pillG, pillX, pillY, 0.92);
        svgEl(
          'rect',
          {
            x: -42,
            y: -15,
            width: 84,
            height: 30,
            rx: 15,
            fill: '#FFFFFF',
            stroke: accent,
            'stroke-width': 1.8,
            filter: `url(#${SHADOW_ID})`,
          },
          pillG
        );
        svgText(
          predLabel,
          {
            x: 0,
            y: 5,
            'text-anchor': 'middle',
            fill: accent,
            'font-family': fonts.mono,
            'font-size': 12.5,
            'font-weight': 700,
          },
          pillG
        );

        const baseT = idx === 0 ? 0.35 : 2.15;
        const dropProxy = { y: py - 26, s: 0.7 };
        const pillProxy = { s: 0.9 };

        tl.to(marker, { opacity: 1, duration: 0.24 }, baseT)
          .to(
            dropProxy,
            {
              y: py,
              s: 1,
              duration: 0.42,
              ease: 'back.out(1.8)',
              onUpdate: () => setTransform(marker, px, dropProxy.y, dropProxy.s),
            },
            baseT
          )
          .to([guideX, guideY, beadX, beadY], { opacity: 1, duration: 0.3, ease: 'power2.out' }, baseT + 0.26)
          .fromTo(
            pulseRing,
            { opacity: 0.72, attr: { r: 15, stroke: '#111114' } },
            { opacity: 0, attr: { r: 34 }, duration: 0.56, ease: 'power2.out' },
            baseT + 0.34
          )
          .to(mysteryG, { opacity: 0, duration: 0.2 }, baseT + 0.96)
          .to(revealG, { opacity: 1, duration: 0.28, ease: 'power2.out' }, baseT + 1.0)
          .fromTo(
            pulseRing,
            { opacity: 0.85, attr: { r: 14, stroke: accent } },
            { opacity: 0, attr: { r: 38 }, duration: 0.58, ease: 'power2.out' },
            baseT + 1.0
          )
          .to(pillG, { opacity: 1, duration: 0.28, ease: 'power2.out' }, baseT + 1.06)
          .to(
            pillProxy,
            { s: 1, duration: 0.32, ease: 'back.out(1.7)', onUpdate: () => setTransform(pillG, pillX, pillY, pillProxy.s) },
            baseT + 1.06
          );
      });

      const ok = await playCueWithTimeline('2.3-unseen-farms', tl, 6600, myRun, 0);
      if (!ok) return;

      const pauseOk = await waitPauseable(getCuePauseMs('2.3-unseen-farms', 1100), myRun);
      if (!pauseOk) return;
    }

    // ── Cue 3: 2.3-complex-limit (Swap to 334 Atoll & Valleys farms -> brisk 5-cut Afterimage Archive)
    {
      ghostLayer.replaceChildren();
      afterimageTagsLayer.replaceChildren();

      const tl = gsap.timeline();
      tl.to(unseenLayer, { opacity: 0, duration: 0.24, ease: 'power2.out' }, 0)
        .call(
          () => {
            unseenLayer.replaceChildren();
            gsap.set(unseenLayer, { opacity: 1 });
          },
          undefined,
          0.26
        )
        .to(solvedChip, { opacity: 0, duration: 0.2 }, 0);

      const outOrder = renderedPlotPoints
        .map(({ introWrap }, i) => ({
          el: introWrap,
          k: ((i * 89 + 13) % renderedPlotPoints.length) / renderedPlotPoints.length,
        }))
        .sort((a, b) => a.k - b.k);

      outOrder.forEach(({ el }, idx) => {
        const s = { v: 1 };
        const at = 0.18 + (idx / outOrder.length) * 0.26;
        tl.to(
          s,
          {
            v: 0,
            duration: 0.16,
            ease: 'power2.in',
            onUpdate: () => el.setAttribute('transform', `scale(${s.v.toFixed(3)})`),
          },
          at
        );
      });

      const cursorT = 0.62;
      tl.call(
        () => {
          rebuildPlotPoints(ATOLL_POINTS, 0);
          gsap.set(pointsGroup, { opacity: 1 });
          renderBoundaryAndEval(currentParams, { showPerfectChip: false, showHandles: false });

          const inOrder = renderedPlotPoints
            .map(({ introWrap }, i) => ({
              el: introWrap,
              k: ((i * 107 + 31) % renderedPlotPoints.length) / renderedPlotPoints.length,
            }))
            .sort((a, b) => a.k - b.k);
          inOrder.forEach(({ el }, idx) => {
            const s = { v: 0 };
            const delay = (idx / inOrder.length) * 0.4;
            trackAnim(
              gsap.to(s, {
                v: 1,
                duration: 0.22,
                delay,
                ease: 'back.out(1.6)',
                onUpdate: () => el.setAttribute('transform', `scale(${s.v.toFixed(3)})`),
              })
            );
          });
        },
        undefined,
        cursorT
      );

      const sweepProxy = { ...currentParams };
      let tAt = cursorT + 0.72;

      ATOLL_CUTS.forEach((cut, idx) => {
        if (idx > 0) {
          const prevCut = ATOLL_CUTS[idx - 1];
          tl.call(
            () => {
              const prevSeg = clipBoundarySegment(
                prevCut.params.w1,
                prevCut.params.w2,
                prevCut.params.b
              );
              if (prevSeg) leaveAfterimageTrail(prevCut, prevSeg);
            },
            undefined,
            tAt - 0.02
          );
        }

        const dur = idx === 0 ? 0.38 : 0.34;
        tl.to(
          sweepProxy,
          {
            w1: cut.params.w1,
            w2: cut.params.w2,
            b: cut.params.b,
            duration: dur,
            ease: 'power3.inOut',
            onUpdate: () => {
              currentParams = { w1: sweepProxy.w1, w2: sweepProxy.w2, b: sweepProxy.b };
              renderBoundaryAndEval(currentParams, { showPerfectChip: false, showHandles: false });
            },
            onComplete: () => {
              currentParams = { ...cut.params };
              renderBoundaryAndEval(currentParams, { showPerfectChip: false, showHandles: false });
              const cPop = { s: 1.035 };
              gsap.to(cPop, {
                s: 1,
                duration: 0.2,
                ease: 'power2.out',
                onUpdate: () => crownInner.setAttribute('transform', `scale(${cPop.s.toFixed(4)})`),
              });
            },
          },
          tAt
        );

        tAt += dur + 1.12;
      });

      const ok = await playCueWithTimeline('2.3-complex-limit', tl, 10200, myRun, 240);
      if (!ok) return;
    }

    // ── Cue 4: 2.3-limit-bridge (Motivate wiring many neurons into layers -> auto-advance to Beat 2.4!)
    {
      const tl = gsap.timeline();
      tl.to({}, { duration: 0.4 });
      const ok = await playCueWithTimeline('2.3-limit-bridge', tl, 5400, myRun, 0);
      if (!ok) return;

      const pauseOk = await waitPauseable(getCuePauseMs('2.3-limit-bridge', 800), myRun);
      if (!pauseOk) return;

      completedBeats.add(2);
      syncTransport();
      void runBeat24(myRun, true);
    }
  };

  /* ==========================================================================
   * BEAT 2.4 — MANY NEURONS (Expand to 2->3->2->1 -> Spotlight Cascade -> Q&A + Ch3 Handoff)
   * ========================================================================== */
  const runBeat24 = async (myRun: number, continuous: boolean) => {
    activeBeat = 3;
    b24CompleteAck = false;
    setInteractiveCue(false, !continuous);
    snapToSingleHeroForExpansion(!continuous);
    syncTransport();

    // ── Cue 1: 2.4-expand-layers (Fade plot if continuous, then expand single neuron into 2 -> 3 -> 2 -> 1)
    {
      const tl = gsap.timeline();
      const baseT = continuous ? 0.45 : 0.08;

      if (continuous) {
        tl.to(plotWorld, { opacity: 0, duration: 0.4, ease: 'power2.out' }, 0)
          .set(plotWorld, { display: 'none' }, 0.42)
          .call(
            () => {
              hidePlotWorldImmediate();
            },
            undefined,
            0.44
          )
          .to(netCamera, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.24);
      }

      tl.to(heroFormulaSigma, { opacity: 0, duration: 0.28 }, baseT + 0.08)
        .to(
          netMorph,
          {
            tx: NET.multi.temp.x,
            ty: NET.multi.temp.y,
            ts: NET.multi.temp.s,
            rx: NET.multi.rain.x,
            ry: NET.multi.rain.y,
            rs: NET.multi.rain.s,
            nx: H1_SPECS[1].x,
            ny: H1_SPECS[1].y,
            nr: NET.multi.nodeR,
            yx: NET.multi.outX,
            yy: NET.multi.outY,
            ys: NET.multi.outS,
            biasScale: 1,
            edgeSpread: 0,
            duration: 1.0,
            ease: 'power3.inOut',
            onUpdate: syncNetMorph,
          },
          baseT + 0.14
        )
        .to(heroNode.ring, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.3 }, duration: 0.48 }, baseT + 0.34)
        .to(heroNode.halo, { attr: { fill: SLATE_HALO }, duration: 0.48 }, baseT + 0.34)
        .to(heroNode.idleDot, { opacity: 1, duration: 0.32 }, baseT + 0.7)
        .to([survEdgeTemp.path, survEdgeRain.path], { attr: { 'stroke-opacity': 0.38 }, duration: 0.48 }, baseT + 0.34)
        .to(yieldRing, { attr: { stroke: colors.borderStrong, 'stroke-width': 2.4 }, duration: 0.46 }, baseT + 0.4)
        .to(yieldHalo, { attr: { r: 58, fill: colors.greenSoft }, duration: 0.46 }, baseT + 0.4)
        .to(
          [inH1Edges[0].path, inH1Edges[2].path, inH1Edges[3].path, inH1Edges[5].path],
          { strokeDashoffset: 0, duration: 0.58, stagger: 0.04, ease: 'power2.inOut' },
          baseT + 0.64
        );

      [h1Nodes[0], h1Nodes[2]].forEach((n, idx) => {
        const sp = { s: 0.62 };
        const at = baseT + 0.76 + idx * 0.1;
        tl.to(n.group, { opacity: 1, duration: 0.36 }, at).to(
          sp,
          { s: 1, duration: 0.46, ease: 'back.out(1.6)', onUpdate: () => setTransform(n.group, n.spec.x, n.spec.y, sp.s) },
          at
        );
      });

      tl.to(
        h1H2Edges.map((e) => e.path),
        { strokeDashoffset: 0, duration: 0.58, stagger: 0.035, ease: 'power2.inOut' },
        baseT + 0.94
      );
      h2Nodes.forEach((n, idx) => {
        const sp = { s: 0.62 };
        const at = baseT + 1.1 + idx * 0.1;
        tl.to(n.group, { opacity: 1, duration: 0.36 }, at).to(
          sp,
          { s: 1, duration: 0.46, ease: 'back.out(1.6)', onUpdate: () => setTransform(n.group, n.spec.x, n.spec.y, sp.s) },
          at
        );
      });

      const ybS = { s: 0.72 };
      tl.to(
        h2OutEdges.map((e) => e.path),
        { strokeDashoffset: 0, duration: 0.5, stagger: 0.06, ease: 'power2.inOut' },
        baseT + 1.3
      )
        .to(yieldBiasPill.group, { opacity: 1, duration: 0.34 }, baseT + 1.42)
        .to(
          ybS,
          { s: 1, duration: 0.42, ease: 'back.out(1.8)', onUpdate: () => setTransform(yieldBiasPill.group, 0, -NET.multi.outR, ybS.s) },
          baseT + 1.42
        )
        .to(multiHeaders, { opacity: 1, duration: 0.42 }, baseT + 1.42)
        .call(
          () => {
            allNetEdges.forEach((e) => {
              e.path.style.strokeDasharray = 'none';
              e.path.style.strokeDashoffset = '0';
            });
          },
          undefined,
          baseT + 1.94
        );

      const ok = await playCueWithTimeline('2.4-expand-layers', tl, 6200, myRun);
      if (!ok) return;
    }

    // ── Cue 2: 2.4-propagate-layers (Neuron Spotlight Cascade -> Yield +4 > 0 Good -> Settle)
    {
      yieldGoodBadgeText.textContent = 'Good';
      const nonH10Edges = allNetEdges.filter((e) => e !== inH1Edges[0] && e !== inH1Edges[3]);
      const h21Edges = h1H2Edges.slice(3);

      const tl = gsap.timeline();

      // Stage A: Spotlight H1-0 fan-in -> +8
      tl.to(headerPips[1], { opacity: 1, duration: 0.3 }, 0.08)
        .to(
          nonH10Edges.map((e) => e.path),
          { attr: { 'stroke-opacity': 0.11 }, duration: 0.42 },
          0.12
        )
        .to(
          [h1Nodes[1].group, h1Nodes[2].group, h2Nodes[0].group, h2Nodes[1].group, yieldNode],
          { opacity: 0.22, duration: 0.42 },
          0.12
        )
        .to(
          h1SpotEdges.map((e) => e.path),
          { attr: { 'stroke-opacity': 0.92 }, duration: 0.36 },
          0.16
        )
        .to(h1SpotTags, { opacity: 1, duration: 0.3, stagger: 0.08 }, 0.32);

      scheduleEdgePulse(tl, inH1Edges[0], 0.5, 0.72);
      scheduleEdgePulse(tl, inH1Edges[3], 0.64, 0.72);
      scheduleBiasPillPulse(tl, h1Nodes[0].biasPill, -NET.multi.nodeR, 1, 1.24);
      tl.to(h1SpotEq, { opacity: 1, duration: 0.3 }, 1.3)
        .to(h1Nodes[0].idleDot, { opacity: 0, duration: 0.18 }, 1.35)
        .to(h1Nodes[0].valueText, { opacity: 1, duration: 0.28 }, 1.4)
        .to(h1Nodes[0].ring, { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.3 }, 1.38)
        .to(h1Nodes[0].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.3 }, 1.38);

      // Stage B: Cascade sibling Layer 1 (H1-1 -> +4, H1-2 -> +6)
      tl.to([...h1SpotTags, h1SpotEq], { opacity: 0, duration: 0.28 }, 2.2)
        .to([h1Nodes[1].group, h1Nodes[2].group], { opacity: 1, duration: 0.34 }, 2.28)
        .to(
          [inH1Edges[1].path, inH1Edges[4].path, inH1Edges[2].path, inH1Edges[5].path],
          { attr: { 'stroke-opacity': 0.82 }, duration: 0.34 },
          2.3
        );
      scheduleEdgePulse(tl, inH1Edges[1], 2.4, 0.58);
      scheduleEdgePulse(tl, inH1Edges[4], 2.48, 0.58);
      scheduleBiasPillPulse(tl, h1Nodes[1].biasPill, -NET.multi.nodeR, 1, 2.95);
      tl.to(h1Nodes[1].idleDot, { opacity: 0, duration: 0.16 }, 3.0)
        .to(h1Nodes[1].valueText, { opacity: 1, duration: 0.26 }, 3.04)
        .to(h1Nodes[1].ring, { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.28 }, 3.02)
        .to(h1Nodes[1].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.28 }, 3.02);

      scheduleEdgePulse(tl, inH1Edges[2], 2.66, 0.6);
      scheduleEdgePulse(tl, inH1Edges[5], 2.74, 0.6);
      scheduleBiasPillPulse(tl, h1Nodes[2].biasPill, -NET.multi.nodeR, 1, 3.24);
      tl.to(h1Nodes[2].idleDot, { opacity: 0, duration: 0.16 }, 3.28)
        .to(h1Nodes[2].valueText, { opacity: 1, duration: 0.26 }, 3.32)
        .to(h1Nodes[2].ring, { attr: { stroke: colors.cobalt, 'stroke-width': 2.8 }, duration: 0.28 }, 3.3)
        .to(h1Nodes[2].halo, { attr: { fill: colors.cobaltSoft }, duration: 0.28 }, 3.3);

      // Stage C: Spotlight H2-0 -> +6, cascade H2-1 -> +4
      tl.to(headerPips[1], { opacity: 0, duration: 0.22 }, 3.92)
        .to(headerPips[2], { opacity: 1, duration: 0.28 }, 4.0)
        .to(inH1Edges.map((e) => e.path), { attr: { 'stroke-opacity': 0.18 }, duration: 0.36 }, 4.0)
        .to(h2Nodes[0].group, { opacity: 1, duration: 0.34 }, 4.0)
        .to(
          h2SpotEdges.map((e) => e.path),
          { attr: { stroke: SLATE_EDGE_ACTIVE, 'stroke-opacity': 0.88 }, duration: 0.34 },
          4.04
        )
        .to(h2SpotTags, { opacity: 1, duration: 0.28, stagger: 0.06 }, 4.18);

      h2SpotEdges.forEach((e, idx) => scheduleEdgePulse(tl, e, 4.32 + idx * 0.1, 0.62));
      scheduleBiasPillPulse(tl, h2Nodes[0].biasPill, -NET.multi.nodeR, 1, 5.0);
      tl.to(h2SpotEq, { opacity: 1, duration: 0.28 }, 5.06)
        .to(h2Nodes[0].idleDot, { opacity: 0, duration: 0.16 }, 5.1)
        .to(h2Nodes[0].valueText, { opacity: 1, duration: 0.28 }, 5.14)
        .to(h2Nodes[0].ring, { attr: { stroke: TEAL, 'stroke-width': 2.8 }, duration: 0.3 }, 5.12)
        .to(h2Nodes[0].halo, { attr: { fill: TEAL_SOFT }, duration: 0.3 }, 5.12);

      tl.to([...h2SpotTags, h2SpotEq], { opacity: 0, duration: 0.26 }, 5.88)
        .to(h2Nodes[1].group, { opacity: 1, duration: 0.32 }, 5.94)
        .to(
          h21Edges.map((e) => e.path),
          { attr: { stroke: SLATE_EDGE_ACTIVE, 'stroke-opacity': 0.84 }, duration: 0.32 },
          5.96
        );
      h21Edges.forEach((e, idx) => scheduleEdgePulse(tl, e, 6.06 + idx * 0.09, 0.58));
      scheduleBiasPillPulse(tl, h2Nodes[1].biasPill, -NET.multi.nodeR, 1, 6.68);
      tl.to(h2Nodes[1].idleDot, { opacity: 0, duration: 0.16 }, 6.72)
        .to(h2Nodes[1].valueText, { opacity: 1, duration: 0.26 }, 6.76)
        .to(h2Nodes[1].ring, { attr: { stroke: TEAL, 'stroke-width': 2.8 }, duration: 0.3 }, 6.74)
        .to(h2Nodes[1].halo, { attr: { fill: TEAL_SOFT }, duration: 0.3 }, 6.74);

      // Stage D: Illuminate ONLY Green Output Weights -> Yield (+4 > 0 Good) -> Settle
      tl.to(headerPips[2], { opacity: 0, duration: 0.22 }, 7.26)
        .to(headerPips[3], { opacity: 1, attr: { fill: colors.green }, duration: 0.28 }, 7.34)
        .to(
          h1H2Edges.map((e) => e.path),
          { attr: { stroke: SLATE_EDGE, 'stroke-opacity': 0.22 }, duration: 0.36 },
          7.34
        )
        .to(yieldNode, { opacity: 1, duration: 0.34 }, 7.34)
        .to(
          h2OutEdges.map((e) => e.path),
          { attr: { 'stroke-opacity': 0.94 }, duration: 0.36 },
          7.38
        )
        .to(outSpotTags, { opacity: 1, duration: 0.28, stagger: 0.08 }, 7.5);

      h2OutEdges.forEach((e, idx) => scheduleEdgePulse(tl, e, 7.64 + idx * 0.12, 0.64));
      scheduleBiasPillPulse(tl, yieldBiasPill, -NET.multi.outR, 1, 8.32);

      tl.to(outSpotEq, { opacity: 1, duration: 0.3 }, 8.38)
        .to(yieldRing, { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.36 }, 8.4)
        .to(yieldHalo, { attr: { r: 70, fill: colors.greenSoft }, duration: 0.44, ease: 'back.out(1.7)' }, 8.4)
        .to(yieldGoodBadge, { opacity: 1, duration: 0.34 }, 8.48)
        // Calm harmonious settle across the whole 2 -> 3 -> 2 -> 1 network
        .to([...outSpotTags, outSpotEq, headerPips[3]], { opacity: 0, duration: 0.36 }, 9.35)
        .to(
          [...h1Nodes, ...h2Nodes].map((n) => n.ring),
          { attr: { stroke: SLATE_NODE_STROKE, 'stroke-width': 2.5 }, duration: 0.45 },
          9.4
        )
        .to(
          [...h1Nodes, ...h2Nodes].map((n) => n.halo),
          { attr: { fill: SLATE_HALO }, duration: 0.45 },
          9.4
        )
        .to(
          inH1Edges.map((e) => e.path),
          { attr: { 'stroke-opacity': 0.48 }, duration: 0.5 },
          9.4
        )
        .to(
          h1H2Edges.map((e) => e.path),
          { attr: { stroke: SLATE_EDGE, 'stroke-opacity': 0.42 }, duration: 0.5 },
          9.4
        )
        .to(
          h2OutEdges.map((e) => e.path),
          { attr: { 'stroke-opacity': 0.48 }, duration: 0.5 },
          9.4
        )
        .to(
          allNetEdges.map((e) => e.ambientDot),
          { opacity: 0.52, duration: 0.5 },
          9.55
        );

      const ok = await playCueWithTimeline('2.4-propagate-layers', tl, 10200, myRun, 280);
      if (!ok) return;
    }

    // ── Cue 3: 2.4-qa-handoff (Aurora Rim + Ribbon -> Rail Q&A + Chapter 3 handoff!)
    if (destroyed || myRun !== runSeq) return;
    qaMessages = [];
    qaDraft = '';
    qaPending = false;
    qaActive = true;
    qaDPhase = 'none';

    setInteractiveCue(true, false);
    syncQaCamera(false);
    renderQaUi(true, false, false);
    setCaption(getCueText('2.4-qa-handoff'));
    void audio.playBaked('2.4-qa-handoff', 9400);
  };

  /* ==========================================================================
   * TOP-LEVEL TRANSPORT CONTROL (Start, Pause/Resume, Beat Jump, Replay)
   * ========================================================================== */
  const cancelEverything = () => {
    runSeq += 1;
    abortPendingApi();
    audio.stop();
    killManagedAnims();
    clearAllWaits();
    resetAnimTween?.kill();
    resetAnimTween = null;
    qaRestoreTimer?.kill();
    qaSpotlightTl?.kill();
    stopQaPulses();
    cleanupQaUiTransition();
  };

  const dismissStartScreen = () => {
    if (!started) {
      started = true;
      startBtn.blur();
      startBtn.disabled = true;
      startScreen.classList.add('is-hidden');
      startScreen.setAttribute('aria-hidden', 'true');
    }
  };

  const setPausedState = (nextPaused: boolean) => {
    if (isPaused === nextPaused) return;
    isPaused = nextPaused;

    if (isPaused) {
      audio.pause();
      for (const anim of ambientAnims) anim.pause();
      for (const anim of managedAnims) anim.pause();
      const now = performance.now();
      for (const w of activeWaits) {
        if (w.timeoutId !== null) {
          window.clearTimeout(w.timeoutId);
          w.timeoutId = null;
          w.remainingMs = Math.max(0, w.remainingMs - (now - w.startedAt));
        }
      }
    } else {
      audio.resume();
      for (const anim of ambientAnims) anim.resume();
      for (const anim of managedAnims) anim.resume();
      const now = performance.now();
      for (const w of activeWaits) {
        if (w.timeoutId === null) {
          w.startedAt = now;
          w.timeoutId = window.setTimeout(() => {
            w.timeoutId = null;
            w.finish(!destroyed);
          }, Math.max(16, w.remainingMs));
        }
      }
    }

    syncTransport();
  };

  const jumpToBeat = (beat: Beat2Index) => {
    audio.unlock();
    dismissStartScreen();
    cancelEverything();
    if (isPaused) setPausedState(false);

    const myRun = runSeq;
    if (beat === 0) {
      void runBeat21(myRun);
    } else if (beat === 1) {
      void runBeat22(myRun, false);
    } else if (beat === 2) {
      void runBeat23(myRun, false);
    } else {
      void runBeat24(myRun, false);
    }
  };

  const togglePlayPause = () => {
    if (!started || completedBeats.has(3)) {
      replayChapter();
      return;
    }
    setPausedState(!isPaused);
  };

  const replayChapter = () => {
    completedBeats.clear();
    jumpToBeat(0);
  };

  // Wire Start Button & Spacebar Pause/Resume
  startBtn.addEventListener('click', () => jumpToBeat(0));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const role = target?.getAttribute?.('role');
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'BUTTON' ||
        role === 'button' ||
        role === 'slider' ||
        target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    togglePlayPause();
  };
  window.addEventListener('keydown', onKeyDown);

  // Initial serene white pre-start state
  snapToEmptySingleNeuron();
  setCaption('');
  syncTransport();
  if (flow?.autoStart) {
    jumpToBeat(0);
  }

  return {
    replay() {
      replayChapter();
    },
    setVariant() {
      // Single unified Chapter 2 prototype
    },
    destroy() {
      destroyed = true;
      cancelEverything();
      resetLineGeometryStateImmediate();
      camTween?.kill();
      for (const anim of ambientAnims) anim.kill();
      ambientAnims.clear();
      gsap.killTweensOf([
        netMorph,
        plaqueMode,
        solvedChip,
        accWrap,
        vOutPulse,
        lineGlow,
        crownInner,
        unseenLayer,
        pointsGroup,
        plotWorld,
        netCamera,
      ]);
      unsubSpeaking();
      audio.destroy();
      auroraCue.destroy();
      transport.destroy();
      window.removeEventListener('keydown', onKeyDown);
      removeScopedStyle();
      svg.remove();
      overlay.remove();
    },
  };
}

// ── Slice Definition — Ch. 2 Full End-to-End Chapter 2 Prototype ─────────────

export const ch2_prototype: SliceDefinition = {
  id: 'ch2',
  code: 'Ch. 2',
  title: 'Chapter 2 — Inside a Neural Network',
  narration: '',
  defaultVariant: 'full',
  variants: [{ id: 'full', label: 'End-to-End · Audio' }],
  mount(container, options): SliceInstance {
    return renderChapter2Prototype(container, options.setCaption, options.shell, {
      autoStart: options.autoStart,
      onNextChapter: options.onNextChapter,
    });
  },
};
