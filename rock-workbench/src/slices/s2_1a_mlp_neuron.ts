import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

const VIOLET = '#9333EA';
const VIOLET_SOFT = 'rgba(147, 51, 234, 0.085)';
const TEAL_SOFT = 'rgba(13, 148, 136, 0.09)';

type VariantId = 'sculpted-flow' | 'precision-blueprint' | 'signal-balance';

interface VariantHandle {
  replay(): void;
  destroy(): void;
}

// ── Shared Concrete Walkthrough Numbers (24 × 0.5 + 70 × 0.1 − 15 = +4 > 0 → Good)
const DATA = {
  tempVal: 24,
  tempUnit: '24 °C',
  rainVal: 70,
  rainUnit: '70 mm',
  w1: '+0.5',
  w2: '+0.1',
  prod1: 12,
  prod2: 7,
  bias: -15,
  total: 4,
} as const;

const CAPTION_MLP =
  'To handle patterns like that, I use a Multi-Layer Perceptron — a network of connected units.';
const CAPTION_STRIP =
  'Before looking at the whole web, let me strip it down to a single neuron.';
const CAPTION_WEIGHTS =
  'Each input is multiplied by its weight — deciding how strongly it influences the neuron.';
const CAPTION_BIAS_OUT =
  'Add a bias to shift the total, and whether the result is above zero decides the harvest.';

const CAPTION_C_BIAS =
  'First, a bias shifts the neuron’s starting balance — setting a hurdle at −15.';
const CAPTION_C_WEIGHTS =
  'Each input gets multiplied by its weight and pushes the balance toward zero.';
const CAPTION_C_CROSS =
  'Crossing zero flips the decision to a Good harvest — landing at +4.';

// ── Geometry & Transform Helpers (Zero-Drift SVG Discipline) ────────────────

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

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToSvg(cx, cy, r, startDeg);
  const end = polarToSvg(cx, cy, r, endDeg);
  const sweep = startDeg - endDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function cubicPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  tension = 0.45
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
  tension = 0.45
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

function pointOnPolyline(
  pts: Array<{ x: number; y: number }>,
  t: number
): { x: number; y: number } {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(d);
    total += d;
  }
  const target = Math.max(0, Math.min(1, t)) * total;
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    if (acc + segLens[i] >= target || i === segLens.length - 1) {
      const local = segLens[i] > 0 ? (target - acc) / segLens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * local,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * local,
      };
    }
    acc += segLens[i];
  }
  return pts[pts.length - 1];
}

function formatSigned(val: number): string {
  const rounded = Math.round(val);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return '0';
}

// ── Shared Crisp Vector Emblems (strictly centered at local 0, 0) ───────────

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
      'flood-opacity': 0.065,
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

// ── Shared MLP Coordinates (2 → 4 → 3 → 1) ──────────────────────────────────

const MLP_LAYOUT = {
  in: [
    { x: 480, y: 400 },
    { x: 480, y: 680 },
  ],
  h1: [
    { x: 800, y: 270 },
    { x: 800, y: 450 }, // index 1 = chosen surviving neuron
    { x: 800, y: 630 },
    { x: 800, y: 810 },
  ],
  h2: [
    { x: 1120, y: 360 },
    { x: 1120, y: 540 },
    { x: 1120, y: 720 },
  ],
  out: { x: 1440, y: 540 },
  chosenH1Index: 1,
} as const;

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT A — Sculpted Flow (Tactile Minimal + Weighted Ribbon Streams)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderSculptedFlow(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const root = svgEl('g', { class: 'variant-sculpted-flow' }, svg);
  const defs = svgEl('defs', {}, root);
  createSoftShadowDef(defs, 'sf-shadow');

  // ── Layer Headers (Stage 1 only)
  const mlpHeaders = svgEl('g', { class: 'mlp-headers' }, root);
  const headerSpecs = [
    { x: 480, text: 'INPUTS' },
    { x: 960, text: 'HIDDEN LAYERS' },
    { x: 1440, text: 'OUTPUT' },
  ];
  headerSpecs.forEach((h) => {
    svgText(
      h.text,
      {
        x: h.x,
        y: 168,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 500,
        'letter-spacing': '0.12em',
      },
      mlpHeaders
    );
  });

  // Subtle single-neuron header (Stages 2–3)
  const singleHeader = svgEl('g', { class: 'single-header', opacity: 0 }, root);
  svgText(
    'SINGLE NEURON',
    {
      x: 960,
      y: 120,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
      'letter-spacing': '0.14em',
    },
    singleHeader
  );

  // ── Edges Layer (Behind Nodes)
  const edgesLayer = svgEl('g', { class: 'edges-layer' }, root);

  const dropEdges: SVGPathElement[] = [];
  const mlpPulseDots: Array<{
    dot: SVGCircleElement;
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    layer: number;
  }> = [];

  // Input -> H1 edges (2 drop-or-keep)
  let survEdgeTemp!: SVGPathElement;
  let survEdgeRain!: SVGPathElement;

  MLP_LAYOUT.in.forEach((inp, i) => {
    MLP_LAYOUT.h1.forEach((h, j) => {
      const isChosen = j === MLP_LAYOUT.chosenH1Index;
      const strokeColor = i === 0 ? colors.orange : colors.cobalt;
      const path = svgEl(
        'path',
        {
          d: cubicPath(inp.x + 40, inp.y, h.x - 26, h.y),
          fill: 'none',
          stroke: strokeColor,
          'stroke-width': isChosen ? 2.4 : 1.75,
          'stroke-opacity': isChosen ? 0.52 : 0.28,
          'stroke-linecap': 'round',
        },
        edgesLayer
      );
      if (isChosen) {
        if (i === 0) survEdgeTemp = path;
        else survEdgeRain = path;
      } else {
        dropEdges.push(path);
      }
      if (j % 2 === i) {
        const dot = svgEl(
          'circle',
          { r: 4, fill: strokeColor, opacity: 0 },
          edgesLayer
        );
        mlpPulseDots.push({
          dot,
          p1: { x: inp.x + 40, y: inp.y },
          p2: { x: h.x - 26, y: h.y },
          layer: 0,
        });
      }
    });
  });

  // H1 -> H2 edges (all fade during strip-down)
  MLP_LAYOUT.h1.forEach((h1, i) => {
    MLP_LAYOUT.h2.forEach((h2, j) => {
      const w = 1.4 + ((i + j) % 3) * 0.45;
      const path = svgEl(
        'path',
        {
          d: cubicPath(h1.x + 26, h1.y, h2.x - 26, h2.y),
          fill: 'none',
          stroke: colors.axisLine,
          'stroke-width': w.toFixed(2),
          'stroke-opacity': 0.72,
          'stroke-linecap': 'round',
        },
        edgesLayer
      );
      dropEdges.push(path);
      if ((i + j) % 3 === 0) {
        const dot = svgEl(
          'circle',
          { r: 3.6, fill: VIOLET, opacity: 0 },
          edgesLayer
        );
        mlpPulseDots.push({
          dot,
          p1: { x: h1.x + 26, y: h1.y },
          p2: { x: h2.x - 26, y: h2.y },
          layer: 1,
        });
      }
    });
  });

  // H2 -> Out edges (all fade during strip-down)
  MLP_LAYOUT.h2.forEach((h2, j) => {
    const path = svgEl(
      'path',
      {
        d: cubicPath(h2.x + 26, h2.y, MLP_LAYOUT.out.x - 44, MLP_LAYOUT.out.y),
        fill: 'none',
        stroke: colors.green,
        'stroke-width': j === 1 ? 2.4 : 1.7,
        'stroke-opacity': 0.45,
        'stroke-linecap': 'round',
      },
      edgesLayer
    );
    dropEdges.push(path);
    const dot = svgEl(
      'circle',
      { r: 4, fill: colors.green, opacity: 0 },
      edgesLayer
    );
    mlpPulseDots.push({
      dot,
      p1: { x: h2.x + 26, y: h2.y },
      p2: { x: MLP_LAYOUT.out.x - 44, y: MLP_LAYOUT.out.y },
      layer: 2,
    });
  });

  // Single-Neuron Stage 3 Output Line (Neuron -> Threshold -> Yield)
  const outFlowGroup = svgEl('g', { class: 'single-out-flow', opacity: 0 }, edgesLayer);
  const neuronToGateLine = svgEl(
    'path',
    {
      d: 'M 1056 530 L 1164 530',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    outFlowGroup
  );
  const gateToYieldLine = svgEl(
    'path',
    {
      d: 'M 1426 530 L 1544 530',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
    },
    outFlowGroup
  );
  const gateToYieldArrow = svgEl(
    'path',
    {
      d: 'M 1532 521 L 1546 530 L 1532 539',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    outFlowGroup
  );

  // Bias vertical stem (top of neuron)
  const biasStemGroup = svgEl('g', { class: 'bias-stem', opacity: 0 }, edgesLayer);
  const biasStem = svgEl(
    'path',
    {
      d: 'M 960 278 L 960 428',
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    biasStemGroup
  );
  const biasStemArrow = svgEl(
    'path',
    {
      d: 'M 952 417 L 960 430 L 968 417',
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    biasStemGroup
  );

  // Subtle ambient flow overlays on active weighted curves (Stage 3 end)
  const ambientTempDots = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.6,
      'stroke-dasharray': '1 20',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    edgesLayer
  );
  const ambientRainDots = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 1.8,
      'stroke-dasharray': '1 20',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    edgesLayer
  );

  // ── Nodes Layer
  const nodesLayer = svgEl('g', { class: 'nodes-layer' }, root);

  // 1. Temperature Input Node (local 0,0)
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
      filter: 'url(#sf-shadow)',
    },
    tempNode
  );
  const { raysGroup: tempRays } = drawSunMark(tempNode, 1.04);
  svgText(
    'Temperature',
    {
      x: -68,
      y: -4,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  const tempSubVal = svgText(
    DATA.tempUnit,
    {
      x: -68,
      y: 26,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    tempNode
  );

  // 2. Rainfall Input Node (local 0,0)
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
      filter: 'url(#sf-shadow)',
    },
    rainNode
  );
  drawRainMark(rainNode, 1.05);
  svgText(
    'Rainfall',
    {
      x: -68,
      y: -4,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  const rainSubVal = svgText(
    DATA.rainUnit,
    {
      x: -68,
      y: 26,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    rainNode
  );

  // 3. Non-chosen Hidden Nodes (H1 drop + H2 all)
  const dropHiddenNodes: Array<{ el: SVGGElement; x: number; y: number; layer: number }> = [];

  MLP_LAYOUT.h1.forEach((pt, idx) => {
    if (idx === MLP_LAYOUT.chosenH1Index) return;
    const g = svgEl('g', { class: 'hidden-node-drop' }, nodesLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 34, fill: VIOLET_SOFT }, g);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 24,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: colors.textSubtle }, g);
    setTransform(g, pt.x, pt.y, 1);
    dropHiddenNodes.push({ el: g, x: pt.x, y: pt.y, layer: 1 });
  });

  MLP_LAYOUT.h2.forEach((pt) => {
    const g = svgEl('g', { class: 'hidden-node-drop' }, nodesLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 34, fill: VIOLET_SOFT }, g);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 24,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: colors.textSubtle }, g);
    setTransform(g, pt.x, pt.y, 1);
    dropHiddenNodes.push({ el: g, x: pt.x, y: pt.y, layer: 2 });
  });

  // 4. Chosen Single Neuron (morphs smoothly in radius & position!)
  const heroNeuron = svgEl('g', { class: 'hero-neuron' }, nodesLayer);
  const heroHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 34, fill: VIOLET_SOFT },
    heroNeuron
  );
  const heroRingOuter = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 24,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
      filter: 'url(#sf-shadow)',
    },
    heroNeuron
  );
  const heroMiniDot = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 5.5, fill: colors.textPrimary },
    heroNeuron
  );
  // Inner neuron content (revealed after morph)
  const heroInner = svgEl('g', { class: 'hero-inner', opacity: 0 }, heroNeuron);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 82,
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
      y: -44,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
    },
    heroInner
  );
  // Live summation pieces inside the neuron
  const sumTerm1 = svgText(
    '+12',
    {
      x: -44,
      y: -6,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    heroInner
  );
  const sumTerm2 = svgText(
    '+7',
    {
      x: 2,
      y: -6,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    heroInner
  );
  const sumTermBias = svgText(
    '−15',
    {
      x: 45,
      y: -6,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    heroInner
  );
  const sumDivider = svgEl(
    'line',
    {
      x1: -50,
      y1: 12,
      x2: 50,
      y2: 12,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
      opacity: 0,
    },
    heroInner
  );
  const sumTotalText = svgText(
    '+4',
    {
      x: 0,
      y: 54,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 42,
      'font-weight': 700,
      opacity: 0,
    },
    heroInner
  );

  // 5. Yield Output Node (Right)
  const yieldNode = svgEl('g', { class: 'node-yield' }, nodesLayer);
  const yieldHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 58, fill: colors.greenSoft },
    yieldNode
  );
  const yieldCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 44,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.8,
      filter: 'url(#sf-shadow)',
    },
    yieldNode
  );
  drawSproutMark(yieldNode, 1.15);

  const yieldMlpLabel = svgEl('g', {}, yieldNode);
  svgText(
    'Yield',
    {
      x: 68,
      y: -4,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    yieldMlpLabel
  );
  svgText(
    'Good / Poor',
    {
      x: 68,
      y: 25,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    yieldMlpLabel
  );

  // Stage 3 Good Yield Pill below sprout
  const yieldGoodBadge = svgEl('g', { opacity: 0 }, yieldNode);
  svgEl(
    'rect',
    {
      x: -66,
      y: 64,
      width: 132,
      height: 36,
      rx: 18,
      fill: colors.green,
    },
    yieldGoodBadge
  );
  svgText(
    'GOOD YIELD',
    {
      x: 0,
      y: 87,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    yieldGoodBadge
  );

  // ── Stage 3 Floating Annotations: Weight Lenses, Bias Node, Threshold Gate
  const stage3Layer = svgEl('g', { class: 'stage3-layer' }, root);

  // Weight Lens 1 (Temp -> Neuron, centered dead-on morphed curve at t=0.48)
  const w1Pos = cubicPointAt(385 + 40 * 1.06, 380, 960 - 98, 530 - 28, 0.48, 0.44);
  const w1Lens = svgEl('g', { opacity: 0 }, stage3Layer);
  setTransform(w1Lens, w1Pos.x, w1Pos.y, 1);
  svgEl(
    'rect',
    {
      x: -66,
      y: -25,
      width: 132,
      height: 50,
      rx: 25,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.4,
      filter: 'url(#sf-shadow)',
    },
    w1Lens
  );
  svgText(
    'w₁ = +0.5',
    {
      x: 0,
      y: 7,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
    },
    w1Lens
  );
  const w1CalcTag = svgText(
    '24 × 0.5 = +12',
    {
      x: 0,
      y: -38,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    w1Lens
  );

  // Weight Lens 2 (Rain -> Neuron, centered dead-on morphed curve at t=0.48)
  const w2Pos = cubicPointAt(385 + 40 * 1.06, 680, 960 - 98, 530 + 28, 0.48, 0.44);
  const w2Lens = svgEl('g', { opacity: 0 }, stage3Layer);
  setTransform(w2Lens, w2Pos.x, w2Pos.y, 1);
  svgEl(
    'rect',
    {
      x: -66,
      y: -25,
      width: 132,
      height: 50,
      rx: 25,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.4,
      filter: 'url(#sf-shadow)',
    },
    w2Lens
  );
  svgText(
    'w₂ = +0.1',
    {
      x: 0,
      y: 7,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
    },
    w2Lens
  );
  const w2CalcTag = svgText(
    '70 × 0.1 = +7',
    {
      x: 0,
      y: 52,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    w2Lens
  );

  // Bias Node (Above Neuron)
  const biasNode = svgEl('g', { opacity: 0 }, stage3Layer);
  setTransform(biasNode, 960, 236, 1);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: VIOLET_SOFT }, biasNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 40,
      fill: '#FFFFFF',
      stroke: VIOLET,
      'stroke-width': 2.5,
      filter: 'url(#sf-shadow)',
    },
    biasNode
  );
  svgText(
    'BIAS',
    {
      x: 0,
      y: -58,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    biasNode
  );
  svgText(
    'b',
    {
      x: 0,
      y: -8,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    biasNode
  );
  svgText(
    '−15',
    {
      x: 0,
      y: 16,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    biasNode
  );

  // Threshold Mini-Gate (Between Neuron and Yield)
  const gateGroup = svgEl('g', { opacity: 0 }, stage3Layer);
  setTransform(gateGroup, 1295, 530, 1);
  svgEl(
    'rect',
    {
      x: -130,
      y: -66,
      width: 260,
      height: 132,
      rx: 20,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 2,
      filter: 'url(#sf-shadow)',
    },
    gateGroup
  );
  svgText(
    'THRESHOLD',
    {
      x: 0,
      y: -40,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    gateGroup
  );
  // Mini number line inside gate: [-95 .. +95]
  svgEl(
    'line',
    {
      x1: -96,
      y1: 2,
      x2: -2,
      y2: 2,
      stroke: colors.rose,
      'stroke-width': 6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.25,
    },
    gateGroup
  );
  svgEl(
    'line',
    {
      x1: 2,
      y1: 2,
      x2: 96,
      y2: 2,
      stroke: colors.green,
      'stroke-width': 6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.32,
    },
    gateGroup
  );
  svgEl(
    'line',
    {
      x1: 0,
      y1: -14,
      x2: 0,
      y2: 18,
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    gateGroup
  );
  svgText(
    '≤ 0 Poor',
    {
      x: -52,
      y: 42,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 500,
    },
    gateGroup
  );
  svgText(
    '> 0 Good',
    {
      x: 52,
      y: 42,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
    },
    gateGroup
  );
  const gateMarker = svgEl(
    'circle',
    {
      cx: 0,
      cy: 2,
      r: 9,
      fill: colors.green,
      stroke: '#FFFFFF',
      'stroke-width': 3,
      opacity: 0,
    },
    gateGroup
  );
  const gateValuePill = svgText(
    '+4 > 0',
    {
      x: 52,
      y: -14,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 700,
      opacity: 0,
    },
    gateGroup
  );

  // Traveling Signal Chips (Temp, Rain, Bias)
  function createSignalChip(color: string, initText: string) {
    const g = svgEl('g', { opacity: 0 }, stage3Layer);
    svgEl(
      'rect',
      {
        x: -28,
        y: -16,
        width: 56,
        height: 32,
        rx: 16,
        fill: color,
      },
      g
    );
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
  }

  const chipTemp = createSignalChip(colors.orange, '24');
  const chipRain = createSignalChip(colors.cobalt, '70');
  const chipBias = createSignalChip(VIOLET, '−15');

  // ── Choreography
  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) ambientAnims.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();
    setCaption(CAPTION_MLP);

    // Morph state proxy
    const morph = {
      tx: MLP_LAYOUT.in[0].x,
      ty: MLP_LAYOUT.in[0].y,
      ts: 0.72,
      rx: MLP_LAYOUT.in[1].x,
      ry: MLP_LAYOUT.in[1].y,
      rs: 0.72,
      nx: MLP_LAYOUT.h1[MLP_LAYOUT.chosenH1Index].x,
      ny: MLP_LAYOUT.h1[MLP_LAYOUT.chosenH1Index].y,
      nr: 24,
      yx: MLP_LAYOUT.out.x,
      yy: MLP_LAYOUT.out.y,
      ys: 0.72,
    };

    const syncMorph = () => {
      setTransform(tempNode, morph.tx, morph.ty, morph.ts);
      setTransform(rainNode, morph.rx, morph.ry, morph.rs);
      setTransform(heroNeuron, morph.nx, morph.ny, 1);
      heroRingOuter.setAttribute('r', morph.nr.toFixed(2));
      heroHalo.setAttribute('r', (morph.nr + 10 + (morph.nr - 24) * 0.25).toFixed(2));
      setTransform(yieldNode, morph.yx, morph.yy, morph.ys);

      const tStartX = morph.tx + 40 * morph.ts;
      const rStartX = morph.rx + 40 * morph.rs;
      const nEndX = morph.nx - morph.nr - 2;
      const nSpread = morph.nr > 40 ? 28 : 0;

      const dTemp = cubicPath(tStartX, morph.ty, nEndX, morph.ny - nSpread, 0.44);
      const dRain = cubicPath(rStartX, morph.ry, nEndX, morph.ny + nSpread, 0.44);
      survEdgeTemp.setAttribute('d', dTemp);
      survEdgeRain.setAttribute('d', dRain);
      ambientTempDots.setAttribute('d', dTemp);
      ambientRainDots.setAttribute('d', dRain);
    };

    syncMorph();

    // Reset all visuals cleanly
    gsap.set(mlpHeaders, { opacity: 0 });
    gsap.set(singleHeader, { opacity: 0 });
    gsap.set([tempNode, rainNode, heroNeuron, yieldNode], { opacity: 0 });
    gsap.set(yieldMlpLabel, { opacity: 1 });
    gsap.set(yieldGoodBadge, { opacity: 0 });
    gsap.set([tempSubVal, rainSubVal], { opacity: 0 });
    gsap.set(heroMiniDot, { opacity: 1 });
    gsap.set(heroInner, { opacity: 0 });
    gsap.set([sumTerm1, sumTerm2, sumTermBias, sumDivider, sumTotalText], { opacity: 0 });
    gsap.set(heroRingOuter, { attr: { stroke: colors.textPrimary, 'stroke-width': 2.5 } });
    gsap.set(heroHalo, { attr: { fill: VIOLET_SOFT } });
    gsap.set(yieldHalo, { attr: { r: 58, fill: colors.greenSoft } });
    gsap.set(yieldCircle, { attr: { 'stroke-width': 2.8 } });

    gsap.set([survEdgeTemp, survEdgeRain], {
      attr: { 'stroke-width': 2.4, 'stroke-opacity': 0.52 },
      opacity: 1,
    });
    gsap.set([ambientTempDots, ambientRainDots], { opacity: 0, strokeDashoffset: 0 });

    // Prep stroke draws on all MLP edges
    const allMlpEdges = [survEdgeTemp, survEdgeRain, ...dropEdges];
    allMlpEdges.forEach((p) => {
      gsap.set(p, { opacity: 1 });
      prepStrokeDraw(p);
    });

    dropHiddenNodes.forEach((n) => {
      setTransform(n.el, n.x, n.y, 0.55);
      gsap.set(n.el, { opacity: 0 });
    });

    mlpPulseDots.forEach((p) => gsap.set(p.dot, { opacity: 0 }));

    gsap.set([w1Lens, w2Lens, biasNode, gateGroup, outFlowGroup, biasStemGroup], { opacity: 0 });
    gsap.set([w1CalcTag, w2CalcTag], { opacity: 0 });
    setTransform(w1Lens, w1Pos.x, w1Pos.y, 0.82);
    setTransform(w2Lens, w2Pos.x, w2Pos.y, 0.82);
    setTransform(biasNode, 960, 214, 0.85);
    setTransform(gateGroup, 1295, 530, 0.92);
    gsap.set(gateMarker, { opacity: 0, attr: { cx: 0 } });
    gsap.set(gateValuePill, { opacity: 0 });

    prepStrokeDraw(neuronToGateLine);
    prepStrokeDraw(gateToYieldLine);
    prepStrokeDraw(gateToYieldArrow);
    prepStrokeDraw(biasStem);
    prepStrokeDraw(biasStemArrow);

    chipTemp.label.textContent = '24';
    chipRain.label.textContent = '70';
    gsap.set([chipTemp.g, chipRain.g, chipBias.g], { opacity: 0 });

    mainTl = gsap.timeline();

    // ── STAGE 1: Bloom Full MLP Graph (0.0s – 2.5s)
    mainTl
      .to(mlpHeaders, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.08)
      .to([tempNode, rainNode], { opacity: 1, duration: 0.45, stagger: 0.1, ease: 'power2.out' }, 0.1)
      .to(morph, { ts: 1, rs: 1, duration: 0.52, ease: 'back.out(1.6)', onUpdate: syncMorph }, 0.1)
      .to(
        [survEdgeTemp, survEdgeRain, ...dropEdges.slice(0, 6)],
        { strokeDashoffset: 0, duration: 0.58, stagger: 0.025, ease: 'power2.inOut' },
        0.38
      )
      .to(heroNeuron, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.68);

    // Pop H1 drop nodes
    dropHiddenNodes
      .filter((n) => n.layer === 1)
      .forEach((n, idx) => {
        const p = { s: 0.55 };
        mainTl!.to(n.el, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.64 + idx * 0.06);
        mainTl!.to(
          p,
          {
            s: 1,
            duration: 0.42,
            ease: 'back.out(1.7)',
            onUpdate: () => setTransform(n.el, n.x, n.y, p.s),
          },
          0.64 + idx * 0.06
        );
      });

    // H1 -> H2 edges & H2 nodes
    mainTl
      .to(
        dropEdges.slice(6, 18),
        { strokeDashoffset: 0, duration: 0.52, stagger: 0.018, ease: 'power2.inOut' },
        0.88
      );

    dropHiddenNodes
      .filter((n) => n.layer === 2)
      .forEach((n, idx) => {
        const p = { s: 0.55 };
        mainTl!.to(n.el, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 1.12 + idx * 0.06);
        mainTl!.to(
          p,
          {
            s: 1,
            duration: 0.42,
            ease: 'back.out(1.7)',
            onUpdate: () => setTransform(n.el, n.x, n.y, p.s),
          },
          1.12 + idx * 0.06
        );
      });

    // H2 -> Output edges & Yield node
    mainTl
      .to(
        dropEdges.slice(18),
        { strokeDashoffset: 0, duration: 0.45, stagger: 0.05, ease: 'power2.inOut' },
        1.32
      )
      .to(yieldNode, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 1.48)
      .to(morph, { ys: 1, duration: 0.48, ease: 'back.out(1.6)', onUpdate: syncMorph }, 1.48);

    // Quick signal shimmer across full MLP (1.65s – 2.35s)
    mlpPulseDots.forEach((item) => {
      const startT = 1.66 + item.layer * 0.22;
      const prog = { t: 0 };
      mainTl!.to(item.dot, { opacity: 0.9, duration: 0.08 }, startT);
      mainTl!.to(
        prog,
        {
          t: 1,
          duration: 0.36,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt = cubicPointAt(item.p1.x, item.p1.y, item.p2.x, item.p2.y, prog.t);
            item.dot.setAttribute('cx', pt.x.toFixed(1));
            item.dot.setAttribute('cy', pt.y.toFixed(1));
          },
        },
        startT
      );
      mainTl!.to(item.dot, { opacity: 0, duration: 0.1 }, startT + 0.3);
    });

    // ── STAGE 2: Strip Down to Single Neuron (2.55s – 4.35s)
    mainTl.call(() => setCaption(CAPTION_STRIP), undefined, 2.55);

    mainTl
      .to(mlpHeaders, { opacity: 0, duration: 0.35, ease: 'power2.out' }, 2.6)
      .to(dropEdges, { opacity: 0, duration: 0.55, stagger: 0.012, ease: 'power2.inOut' }, 2.62);

    dropHiddenNodes.forEach((n, idx) => {
      const p = { x: n.x, y: n.y, s: 1 };
      const dy = n.y < 540 ? -24 : 24;
      mainTl!.to(n.el, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, 2.68 + idx * 0.04);
      mainTl!.to(
        p,
        {
          x: n.x + (n.layer === 2 ? 28 : 0),
          y: n.y + dy,
          s: 0.72,
          duration: 0.5,
          ease: 'power2.in',
          onUpdate: () => setTransform(n.el, p.x, p.y, p.s),
        },
        2.68 + idx * 0.04
      );
    });

    // Clear strokeDasharray on surviving curves so resizing length during morph never clips!
    mainTl.call(
      () => {
        survEdgeTemp.style.strokeDasharray = 'none';
        survEdgeTemp.style.strokeDashoffset = '0';
        survEdgeRain.style.strokeDasharray = 'none';
        survEdgeRain.style.strokeDashoffset = '0';
      },
      undefined,
      3.08
    );

    mainTl
      .to(yieldMlpLabel, { opacity: 0, duration: 0.35, ease: 'power2.out' }, 3.05)
      .to(heroMiniDot, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 3.15)
      .to(
        morph,
        {
          tx: 385,
          ty: 380,
          ts: 1.06,
          rx: 385,
          ry: 680,
          rs: 1.06,
          nx: 960,
          ny: 530,
          nr: 96,
          yx: 1610,
          yy: 530,
          ys: 1.08,
          duration: 1.08,
          ease: 'power3.inOut',
          onUpdate: syncMorph,
        },
        3.12
      )
      .to(
        [survEdgeTemp, survEdgeRain],
        { attr: { 'stroke-opacity': 0.82 }, duration: 0.65, ease: 'power2.out' },
        3.3
      )
      .to(singleHeader, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 3.75)
      .to(heroInner, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 3.88);

    // ── STAGE 3a: Inputs × Weights Propagation (4.45s – 7.05s)
    mainTl.call(() => setCaption(CAPTION_WEIGHTS), undefined, 4.45);

    const w1Scale = { s: 0.82 };
    const w2Scale = { s: 0.82 };

    mainTl
      .to([tempSubVal, rainSubVal], { opacity: 1, duration: 0.4, stagger: 0.08, ease: 'power2.out' }, 4.5)
      // Visually encode weight strength in ribbon thickness!
      .to(survEdgeTemp, { attr: { 'stroke-width': 5.6 }, duration: 0.55, ease: 'power2.out' }, 4.6)
      .to(survEdgeRain, { attr: { 'stroke-width': 2.8 }, duration: 0.55, ease: 'power2.out' }, 4.65)
      .to(w1Lens, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 4.62)
      .to(
        w1Scale,
        {
          s: 1,
          duration: 0.44,
          ease: 'back.out(1.8)',
          onUpdate: () => setTransform(w1Lens, w1Pos.x, w1Pos.y, w1Scale.s),
        },
        4.62
      )
      .to(w2Lens, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 4.78)
      .to(
        w2Scale,
        {
          s: 1,
          duration: 0.44,
          ease: 'back.out(1.8)',
          onUpdate: () => setTransform(w2Lens, w2Pos.x, w2Pos.y, w2Scale.s),
        },
        4.78
      );

    // Temp packet glides: 24 -> hits w1 -> becomes +12 -> enters neuron
    const pTemp = { t: 0 };
    const updateTempChip = () => {
      const pt = cubicPointAt(385 + 42.4, 380, 960 - 98, 530 - 28, pTemp.t, 0.44);
      setTransform(chipTemp.g, pt.x, pt.y, 1);
    };
    mainTl
      .call(
        () => {
          chipTemp.label.textContent = '24';
          pTemp.t = 0;
          updateTempChip();
        },
        undefined,
        5.22
      )
      .to(chipTemp.g, { opacity: 1, duration: 0.16 }, 5.22)
      .to(pTemp, { t: 0.48, duration: 0.62, ease: 'power2.inOut', onUpdate: updateTempChip }, 5.25)
      .call(() => {
        chipTemp.label.textContent = '+12';
      }, undefined, 5.87)
      .to(
        w1Scale,
        {
          s: 1.09,
          duration: 0.14,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: () => setTransform(w1Lens, w1Pos.x, w1Pos.y, w1Scale.s),
        },
        5.84
      )
      .to(w1CalcTag, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 5.92)
      .to(pTemp, { t: 0.96, duration: 0.6, ease: 'power2.inOut', onUpdate: updateTempChip }, 5.96)
      .to(chipTemp.g, { opacity: 0, duration: 0.18 }, 6.46)
      .to(sumTerm1, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 6.48);

    // Rain packet glides: 70 -> hits w2 -> becomes +7 -> enters neuron
    const pRain = { t: 0 };
    const updateRainChip = () => {
      const pt = cubicPointAt(385 + 42.4, 680, 960 - 98, 530 + 28, pRain.t, 0.44);
      setTransform(chipRain.g, pt.x, pt.y, 1);
    };
    mainTl
      .call(
        () => {
          chipRain.label.textContent = '70';
          pRain.t = 0;
          updateRainChip();
        },
        undefined,
        5.58
      )
      .to(chipRain.g, { opacity: 1, duration: 0.16 }, 5.58)
      .to(pRain, { t: 0.48, duration: 0.62, ease: 'power2.inOut', onUpdate: updateRainChip }, 5.61)
      .call(() => {
        chipRain.label.textContent = '+7';
      }, undefined, 6.23)
      .to(
        w2Scale,
        {
          s: 1.09,
          duration: 0.14,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: () => setTransform(w2Lens, w2Pos.x, w2Pos.y, w2Scale.s),
        },
        6.2
      )
      .to(w2CalcTag, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 6.28)
      .to(pRain, { t: 0.96, duration: 0.6, ease: 'power2.inOut', onUpdate: updateRainChip }, 6.32)
      .to(chipRain.g, { opacity: 0, duration: 0.18 }, 6.82)
      .to(sumTerm2, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 6.84);

    // ── STAGE 3b: Bias + Sum → Threshold Output (7.10s – 9.95s)
    mainTl.call(() => setCaption(CAPTION_BIAS_OUT), undefined, 7.1);

    const bAnim = { y: 214, s: 0.84 };
    const bChip = { y: 286 };
    const gateScale = { s: 0.92 };

    mainTl
      .to(biasNode, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 7.15)
      .to(
        bAnim,
        {
          y: 236,
          s: 1,
          duration: 0.46,
          ease: 'back.out(1.7)',
          onUpdate: () => setTransform(biasNode, 960, bAnim.y, bAnim.s),
        },
        7.15
      )
      .to(biasStemGroup, { opacity: 1, duration: 0.15 }, 7.36)
      .to(biasStem, { strokeDashoffset: 0, duration: 0.36, ease: 'power2.out' }, 7.38)
      .to(biasStemArrow, { strokeDashoffset: 0, duration: 0.18, ease: 'power2.out' }, 7.66)
      .call(
        () => {
          bChip.y = 286;
          setTransform(chipBias.g, 960, bChip.y, 1);
        },
        undefined,
        7.68
      )
      .to(chipBias.g, { opacity: 1, duration: 0.14 }, 7.68)
      .to(
        bChip,
        {
          y: 438,
          duration: 0.52,
          ease: 'power2.inOut',
          onUpdate: () => setTransform(chipBias.g, 960, bChip.y, 1),
        },
        7.7
      )
      .to(chipBias.g, { opacity: 0, duration: 0.16 }, 8.12)
      .to(sumTermBias, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 8.14)
      .to(sumDivider, { opacity: 1, duration: 0.24 }, 8.32)
      .to(sumTotalText, { opacity: 1, duration: 0.38, ease: 'power3.out' }, 8.42)
      .to(
        heroRingOuter,
        { attr: { stroke: colors.green, 'stroke-width': 3.2 }, duration: 0.4 },
        8.45
      )
      .to(heroHalo, { attr: { fill: colors.greenSoft }, duration: 0.45 }, 8.45)

      // Output to Threshold Gate -> Yield
      .to(outFlowGroup, { opacity: 1, duration: 0.15 }, 8.65)
      .to(neuronToGateLine, { strokeDashoffset: 0, duration: 0.32, ease: 'power2.out' }, 8.68)
      .to(gateGroup, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 8.78)
      .to(
        gateScale,
        {
          s: 1,
          duration: 0.42,
          ease: 'back.out(1.6)',
          onUpdate: () => setTransform(gateGroup, 1295, 530, gateScale.s),
        },
        8.78
      )
      .to(gateMarker, { opacity: 1, duration: 0.18 }, 9.0)
      .to(gateMarker, { attr: { cx: 52 }, duration: 0.52, ease: 'back.out(1.7)' }, 9.04)
      .to(gateValuePill, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 9.28)
      .to(gateToYieldLine, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 9.35)
      .to(gateToYieldArrow, { strokeDashoffset: 0, duration: 0.18, ease: 'power2.out' }, 9.64)
      .to(yieldHalo, { attr: { r: 72 }, duration: 0.45, ease: 'back.out(1.8)' }, 9.65)
      .to(yieldGoodBadge, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 9.72)
      .to([ambientTempDots, ambientRainDots], { opacity: 0.65, duration: 0.5 }, 9.85);

    // Calm continuous ambient motion
    const sunRot = { deg: 0 };
    ambientAnims.push(
      gsap.to(sunRot, {
        deg: 360,
        duration: 40,
        repeat: -1,
        ease: 'none',
        onUpdate: () => tempRays.setAttribute('transform', `rotate(${sunRot.deg.toFixed(2)})`),
      })
    );
    ambientAnims.push(
      gsap.to([ambientTempDots, ambientRainDots], {
        strokeDashoffset: -21,
        duration: 1.15,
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
      root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT B — Precision Blueprint (Architectural Schematic + Live Equation)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderPrecisionBlueprint(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const root = svgEl('g', { class: 'variant-precision-blueprint' }, svg);
  const defs = svgEl('defs', {}, root);
  createSoftShadowDef(defs, 'bp-shadow');

  // Subtle architectural header
  const topMeta = svgText(
    'MULTI-LAYER PERCEPTRON  ·  2 → 4 → 3 → 1',
    {
      x: 960,
      y: 132,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 500,
      'letter-spacing': '0.13em',
      opacity: 0,
    },
    root
  );

  // Layer brackets along bottom for MLP stage
  const mlpBrackets = svgEl('g', { opacity: 0 }, root);
  const bracketSpec = [
    { x: 480, label: 'INPUT (2)' },
    { x: 800, label: 'HIDDEN 1 (4)' },
    { x: 1120, label: 'HIDDEN 2 (3)' },
    { x: 1440, label: 'OUTPUT (1)' },
  ];
  bracketSpec.forEach((b) => {
    svgEl(
      'line',
      {
        x1: b.x - 44,
        y1: 882,
        x2: b.x + 44,
        y2: 882,
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
      },
      mlpBrackets
    );
    svgText(
      b.label,
      {
        x: b.x,
        y: 908,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 500,
        'letter-spacing': '0.08em',
      },
      mlpBrackets
    );
  });

  // ── MLP Straight Geometric Edges
  const mlpEdgeLayer = svgEl('g', { class: 'bp-mlp-edges' }, root);
  const mlpDropEdges: SVGLineElement[] = [];
  const mlpKeptEdges: SVGLineElement[] = [];

  MLP_LAYOUT.in.forEach((inp, i) => {
    MLP_LAYOUT.h1.forEach((h, j) => {
      const isChosen = j === MLP_LAYOUT.chosenH1Index;
      const line = svgEl(
        'line',
        {
          x1: inp.x + 30,
          y1: inp.y,
          x2: h.x - 22,
          y2: h.y,
          stroke: isChosen ? (i === 0 ? colors.orange : colors.cobalt) : colors.borderStrong,
          'stroke-width': isChosen ? 2.2 : 1.35,
          'stroke-opacity': isChosen ? 0.85 : 0.72,
        },
        mlpEdgeLayer
      );
      if (isChosen) mlpKeptEdges.push(line);
      else mlpDropEdges.push(line);
    });
  });

  MLP_LAYOUT.h1.forEach((h1) => {
    MLP_LAYOUT.h2.forEach((h2) => {
      mlpDropEdges.push(
        svgEl(
          'line',
          {
            x1: h1.x + 22,
            y1: h1.y,
            x2: h2.x - 22,
            y2: h2.y,
            stroke: colors.borderStrong,
            'stroke-width': 1.3,
            'stroke-opacity': 0.65,
          },
          mlpEdgeLayer
        )
      );
    });
  });

  MLP_LAYOUT.h2.forEach((h2) => {
    mlpDropEdges.push(
      svgEl(
        'line',
        {
          x1: h2.x + 22,
          y1: h2.y,
          x2: MLP_LAYOUT.out.x - 32,
          y2: MLP_LAYOUT.out.y,
          stroke: colors.green,
          'stroke-width': 1.6,
          'stroke-opacity': 0.55,
        },
        mlpEdgeLayer
      )
    );
  });

  // ── MLP Nodes (Double-Ring Precision Style)
  const mlpNodeLayer = svgEl('g', { class: 'bp-mlp-nodes' }, root);
  const mlpDropNodes: SVGGElement[] = [];

  function createPrecisionNode(
    x: number,
    y: number,
    r: number,
    accent: string,
    label?: { text: string; side: 'left' | 'right'; sub?: string }
  ): SVGGElement {
    const g = svgEl('g', {}, mlpNodeLayer);
    setTransform(g, x, y, 1);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: r + 7,
        fill: 'none',
        stroke: accent,
        'stroke-width': 1.2,
        'stroke-opacity': 0.25,
      },
      g
    );
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r,
        fill: '#FFFFFF',
        stroke: accent,
        'stroke-width': 2.2,
      },
      g
    );
    svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: accent }, g);
    if (label) {
      const dx = label.side === 'left' ? -(r + 22) : r + 22;
      const anchor = label.side === 'left' ? 'end' : 'start';
      svgText(
        label.text,
        {
          x: dx,
          y: label.sub ? -2 : 7,
          'text-anchor': anchor,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': 26,
          'font-weight': 600,
          'letter-spacing': '-0.02em',
        },
        g
      );
      if (label.sub) {
        svgText(
          label.sub,
          {
            x: dx,
            y: 23,
            'text-anchor': anchor,
            fill: colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 15.5,
            'font-weight': 500,
          },
          g
        );
      }
    }
    return g;
  }

  const bpInTemp = createPrecisionNode(MLP_LAYOUT.in[0].x, MLP_LAYOUT.in[0].y, 28, colors.orange, {
    text: 'Temperature',
    side: 'left',
    sub: 'x₁',
  });
  const bpInRain = createPrecisionNode(MLP_LAYOUT.in[1].x, MLP_LAYOUT.in[1].y, 28, colors.cobalt, {
    text: 'Rainfall',
    side: 'left',
    sub: 'x₂',
  });

  let bpChosenNode!: SVGGElement;
  MLP_LAYOUT.h1.forEach((pt, idx) => {
    const isChosen = idx === MLP_LAYOUT.chosenH1Index;
    const node = createPrecisionNode(
      pt.x,
      pt.y,
      20,
      isChosen ? colors.textPrimary : colors.textSubtle
    );
    if (isChosen) bpChosenNode = node;
    else mlpDropNodes.push(node);
  });

  MLP_LAYOUT.h2.forEach((pt) => {
    mlpDropNodes.push(createPrecisionNode(pt.x, pt.y, 20, colors.textSubtle));
  });

  const bpMlpOut = createPrecisionNode(MLP_LAYOUT.out.x, MLP_LAYOUT.out.y, 30, colors.green, {
    text: 'Yield',
    side: 'right',
    sub: 'Good / Poor',
  });

  // Selection reticle that locks onto the chosen neuron during ghosting
  const reticle = svgEl('g', { opacity: 0 }, mlpNodeLayer);
  setTransform(reticle, MLP_LAYOUT.h1[1].x, MLP_LAYOUT.h1[1].y, 1);
  const rc = 36;
  const rt = 10;
  [
    `M ${-rc} ${-rc + rt} L ${-rc} ${-rc} L ${-rc + rt} ${-rc}`,
    `M ${rc - rt} ${-rc} L ${rc} ${-rc} L ${rc} ${-rc + rt}`,
    `M ${-rc} ${rc - rt} L ${-rc} ${rc} L ${-rc + rt} ${rc}`,
    `M ${rc - rt} ${rc} L ${rc} ${rc} L ${rc} ${rc - rt}`,
  ].forEach((d) => {
    svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      reticle
    );
  });

  // Scan bar sweeping across MLP in Stage 1
  const scanLine = svgEl(
    'line',
    {
      x1: 420,
      y1: 210,
      x2: 420,
      y2: 855,
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-opacity': 0.35,
      opacity: 0,
    },
    root
  );

  // ── SINGLE NEURON ARCHITECTURAL SCHEMATIC LAYER (Stages 2–3) ──────────────
  const schematic = svgEl('g', { class: 'bp-schematic', opacity: 0 }, root);

  // Circuit trace paths
  const traceTempPts1 = [
    { x: 405, y: 365 },
    { x: 515, y: 365 },
  ];
  const traceTempPts2 = [
    { x: 675, y: 365 },
    { x: 755, y: 365 },
    { x: 755, y: 468 },
    { x: 840, y: 468 },
  ];
  const traceRainPts1 = [
    { x: 405, y: 655 },
    { x: 515, y: 655 },
  ];
  const traceRainPts2 = [
    { x: 675, y: 655 },
    { x: 755, y: 655 },
    { x: 755, y: 552 },
    { x: 840, y: 552 },
  ];

  const toPolyD = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  const traceTemp1 = svgEl(
    'path',
    {
      d: toPolyD(traceTempPts1),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    schematic
  );
  const traceTemp2 = svgEl(
    'path',
    {
      d: toPolyD(traceTempPts2),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    schematic
  );
  const traceRain1 = svgEl(
    'path',
    {
      d: toPolyD(traceRainPts1),
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    schematic
  );
  const traceRain2 = svgEl(
    'path',
    {
      d: toPolyD(traceRainPts2),
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    schematic
  );

  // Bias vertical stem into bottom of Σ chamber
  const bpBiasTrace = svgEl(
    'path',
    {
      d: 'M 930 688 L 930 615',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    schematic
  );

  // Output trace from f(z) chamber to Yield card
  const bpOutTrace = svgEl(
    'path',
    {
      d: 'M 1200 510 L 1368 510',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    schematic
  );
  const bpOutArrow = svgEl(
    'path',
    {
      d: 'M 1356 501 L 1370 510 L 1356 519',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    schematic
  );

  // Input Card 1: Temperature (centered at 285, 365; width 240, height 96)
  const cardTemp = svgEl('g', {}, schematic);
  setTransform(cardTemp, 285, 365, 1);
  svgEl(
    'rect',
    {
      x: -120,
      y: -48,
      width: 240,
      height: 96,
      rx: 14,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      filter: 'url(#bp-shadow)',
    },
    cardTemp
  );
  svgEl('rect', { x: -120, y: -48, width: 6, height: 96, rx: 3, fill: colors.orange }, cardTemp);
  const sunIconSlot = svgEl('g', { transform: 'translate(-76, 0)' }, cardTemp);
  svgEl('circle', { cx: 0, cy: 0, r: 26, fill: colors.orangeSoft }, sunIconSlot);
  drawSunMark(sunIconSlot, 0.78);
  svgText(
    'Temperature',
    {
      x: -38,
      y: -8,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    cardTemp
  );
  svgText(
    'x₁ = 24 °C',
    {
      x: -38,
      y: 22,
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    cardTemp
  );
  svgEl('circle', { cx: 120, cy: 0, r: 5, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.2 }, cardTemp);

  // Input Card 2: Rainfall (centered at 285, 655)
  const cardRain = svgEl('g', {}, schematic);
  setTransform(cardRain, 285, 655, 1);
  svgEl(
    'rect',
    {
      x: -120,
      y: -48,
      width: 240,
      height: 96,
      rx: 14,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      filter: 'url(#bp-shadow)',
    },
    cardRain
  );
  svgEl('rect', { x: -120, y: -48, width: 6, height: 96, rx: 3, fill: colors.cobalt }, cardRain);
  const rainIconSlot = svgEl('g', { transform: 'translate(-76, 0)' }, cardRain);
  svgEl('circle', { cx: 0, cy: 0, r: 26, fill: colors.cobaltSoft }, rainIconSlot);
  drawRainMark(rainIconSlot, 0.8);
  svgText(
    'Rainfall',
    {
      x: -38,
      y: -8,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    cardRain
  );
  svgText(
    'x₂ = 70 mm',
    {
      x: -38,
      y: 22,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    cardRain
  );
  svgEl('circle', { cx: 120, cy: 0, r: 5, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.2 }, cardRain);

  // Multiplier Block 1 (595, 365)
  const mult1 = svgEl('g', { opacity: 0 }, schematic);
  setTransform(mult1, 595, 365, 1);
  svgEl(
    'rect',
    {
      x: -80,
      y: -38,
      width: 160,
      height: 76,
      rx: 12,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2,
      filter: 'url(#bp-shadow)',
    },
    mult1
  );
  svgText(
    'WEIGHT  w₁',
    {
      x: 0,
      y: -15,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    mult1
  );
  svgText(
    '× 0.5',
    {
      x: 0,
      y: 12,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    mult1
  );
  // Strength mini-bar
  svgEl('rect', { x: -56, y: 22, width: 112, height: 5, rx: 2.5, fill: colors.surface }, mult1);
  svgEl('rect', { x: -56, y: 22, width: 84, height: 5, rx: 2.5, fill: colors.orange }, mult1);

  // Multiplier Block 2 (595, 655)
  const mult2 = svgEl('g', { opacity: 0 }, schematic);
  setTransform(mult2, 595, 655, 1);
  svgEl(
    'rect',
    {
      x: -80,
      y: -38,
      width: 160,
      height: 76,
      rx: 12,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2,
      filter: 'url(#bp-shadow)',
    },
    mult2
  );
  svgText(
    'WEIGHT  w₂',
    {
      x: 0,
      y: -15,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    mult2
  );
  svgText(
    '× 0.1',
    {
      x: 0,
      y: 12,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    mult2
  );
  svgEl('rect', { x: -56, y: 22, width: 112, height: 5, rx: 2.5, fill: colors.surface }, mult2);
  svgEl('rect', { x: -56, y: 22, width: 24, height: 5, rx: 2.5, fill: colors.cobalt }, mult2);

  // Split-Chamber Neuron Capsule (x=840..1200, y=405..615, center 1020, 510)
  const capsule = svgEl('g', {}, schematic);
  setTransform(capsule, 1020, 510, 1);
  svgText(
    'SINGLE NEURON',
    {
      x: 0,
      y: -124,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.13em',
    },
    capsule
  );
  const capsuleFrame = svgEl(
    'rect',
    {
      x: -180,
      y: -105,
      width: 360,
      height: 210,
      rx: 26,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
      filter: 'url(#bp-shadow)',
    },
    capsule
  );
  // Subtle left/right chamber divider
  svgEl(
    'line',
    {
      x1: 0,
      y1: -88,
      x2: 0,
      y2: 88,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 5',
    },
    capsule
  );
  // Ports on capsule
  svgEl('circle', { cx: -180, cy: -42, r: 5.5, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.2 }, capsule);
  svgEl('circle', { cx: -180, cy: 42, r: 5.5, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.2 }, capsule);
  svgEl('circle', { cx: -90, cy: 105, r: 5.5, fill: '#FFFFFF', stroke: colors.teal, 'stroke-width': 2.2 }, capsule);
  svgEl('circle', { cx: 180, cy: 0, r: 5.5, fill: '#FFFFFF', stroke: colors.green, 'stroke-width': 2.4 }, capsule);

  // Left Chamber: Σ Weighted Sum (centered at local x=-90)
  svgText(
    'Σ  SUM',
    {
      x: -90,
      y: -66,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    capsule
  );
  const bpSumRow1 = svgText(
    '+12',
    {
      x: -134,
      y: -22,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    capsule
  );
  const bpSumRow2 = svgText(
    '+7',
    {
      x: -88,
      y: -22,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    capsule
  );
  const bpSumBias = svgText(
    '−15',
    {
      x: -42,
      y: -22,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
      opacity: 0,
    },
    capsule
  );
  const bpSumRule = svgEl(
    'line',
    {
      x1: -148,
      y1: -2,
      x2: -32,
      y2: -2,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      opacity: 0,
    },
    capsule
  );
  const bpSumZ = svgText(
    'z = +4',
    {
      x: -90,
      y: 44,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 30,
      'font-weight': 700,
      opacity: 0,
    },
    capsule
  );

  // Right Chamber: f(z) Step Activation Plot (centered at local x=+90)
  svgText(
    'STEP  f(z)',
    {
      x: 90,
      y: -66,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    capsule
  );
  // Mini coordinate axes inside right chamber
  svgEl('line', { x1: 28, y1: 12, x2: 152, y2: 12, stroke: colors.border, 'stroke-width': 1.5 }, capsule);
  svgEl(
    'line',
    {
      x1: 90,
      y1: -44,
      x2: 90,
      y2: 64,
      stroke: colors.axisLine,
      'stroke-width': 1.5,
      'stroke-dasharray': '3 4',
    },
    capsule
  );
  // Step curve: Poor (rose, bottom-left) -> vertical jump -> Good (green, top-right)
  svgEl(
    'path',
    {
      d: 'M 34 42 L 90 42',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.55,
    },
    capsule
  );
  svgEl(
    'path',
    {
      d: 'M 90 42 L 90 -18',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-dasharray': '3 3',
    },
    capsule
  );
  const stepGoodLine = svgEl(
    'path',
    {
      d: 'M 90 -18 L 148 -18',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.55,
    },
    capsule
  );
  svgText(
    '≤0 Poor',
    {
      x: 56,
      y: 78,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 500,
    },
    capsule
  );
  svgText(
    '>0 Good',
    {
      x: 124,
      y: 78,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
    },
    capsule
  );
  const stepActiveDot = svgEl(
    'circle',
    {
      cx: 90,
      cy: -18,
      r: 7.5,
      fill: colors.green,
      stroke: '#FFFFFF',
      'stroke-width': 2.5,
      opacity: 0,
    },
    capsule
  );

  // Bias Block below Σ chamber (930, 725)
  const bpBiasBlock = svgEl('g', { opacity: 0 }, schematic);
  setTransform(bpBiasBlock, 930, 725, 1);
  svgEl(
    'rect',
    {
      x: -88,
      y: -36,
      width: 176,
      height: 72,
      rx: 12,
      fill: TEAL_SOFT,
      stroke: colors.teal,
      'stroke-width': 2,
    },
    bpBiasBlock
  );
  svgText(
    'BIAS',
    {
      x: 0,
      y: -11,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    bpBiasBlock
  );
  svgText(
    'b = −15',
    {
      x: 0,
      y: 17,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    bpBiasBlock
  );

  // Output Decision Card (centered at 1540, 510; x=1376..1704)
  const outCard = svgEl('g', { opacity: 0 }, schematic);
  setTransform(outCard, 1540, 510, 1);
  const outCardRect = svgEl(
    'rect',
    {
      x: -164,
      y: -74,
      width: 328,
      height: 148,
      rx: 18,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 2.2,
      filter: 'url(#bp-shadow)',
    },
    outCard
  );
  const outSproutSlot = svgEl('g', { transform: 'translate(-96, 0)' }, outCard);
  const outSproutHalo = svgEl('circle', { cx: 0, cy: 0, r: 38, fill: colors.greenSoft }, outSproutSlot);
  drawSproutMark(outSproutSlot, 1.05);
  svgText(
    'OUTPUT  ·  YIELD',
    {
      x: -42,
      y: -26,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    outCard
  );
  const outDecisionText = svgText(
    'Good Yield',
    {
      x: -42,
      y: 12,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 33,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
      opacity: 0,
    },
    outCard
  );
  const outRuleSub = svgText(
    '+4 > 0  →  Good',
    {
      x: -42,
      y: 42,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    outCard
  );

  // Traveling Signal Chips for Blueprint
  function makeBpChip(color: string, text: string) {
    const g = svgEl('g', { opacity: 0 }, schematic);
    svgEl(
      'rect',
      {
        x: -26,
        y: -15,
        width: 52,
        height: 30,
        rx: 7,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 2.2,
      },
      g
    );
    const label = svgText(
      text,
      {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 700,
      },
      g
    );
    return { g, label };
  }

  const bpChipT = makeBpChip(colors.orange, '24');
  const bpChipR = makeBpChip(colors.cobalt, '70');
  const bpChipB = makeBpChip(colors.teal, '−15');

  // ── Live Bottom Equation Strip (y = 885, centered at x = 960)
  const eqStrip = svgEl('g', { opacity: 0 }, root);
  setTransform(eqStrip, 960, 888, 1);
  svgEl(
    'rect',
    {
      x: -560,
      y: -36,
      width: 1120,
      height: 72,
      rx: 36,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    eqStrip
  );
  const eqParts = {
    t1: svgText(
      '( 24 × 0.5 )',
      {
        x: -422,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.orange,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 600,
        opacity: 0.2,
      },
      eqStrip
    ),
    p1: svgText(
      '+',
      {
        x: -306,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 22,
        opacity: 0.2,
      },
      eqStrip
    ),
    t2: svgText(
      '( 70 × 0.1 )',
      {
        x: -188,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.cobalt,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 600,
        opacity: 0.2,
      },
      eqStrip
    ),
    p2: svgText(
      '+',
      {
        x: -74,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 22,
        opacity: 0.2,
      },
      eqStrip
    ),
    b: svgText(
      '( −15 )',
      {
        x: 16,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.teal,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 600,
        opacity: 0.2,
      },
      eqStrip
    ),
    eq: svgText(
      '=',
      {
        x: 102,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 22,
        opacity: 0.2,
      },
      eqStrip
    ),
    res: svgText(
      '+4',
      {
        x: 162,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 25,
        'font-weight': 700,
        opacity: 0.2,
      },
      eqStrip
    ),
    cond: svgText(
      '> 0   →',
      {
        x: 274,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 21,
        'font-weight': 500,
        opacity: 0.2,
      },
      eqStrip
    ),
    good: svgText(
      'Good Yield',
      {
        x: 422,
        y: 8,
        'text-anchor': 'middle',
        fill: colors.green,
        'font-family': fonts.ui,
        'font-size': 24,
        'font-weight': 700,
        opacity: 0.2,
      },
      eqStrip
    ),
  };

  // ── Choreography
  let mainTl: gsap.core.Timeline | null = null;

  const play = () => {
    mainTl?.kill();
    setCaption(CAPTION_MLP);

    topMeta.textContent = 'MULTI-LAYER PERCEPTRON  ·  2 → 4 → 3 → 1';
    gsap.set(topMeta, { opacity: 0 });
    gsap.set(mlpBrackets, { opacity: 0 });
    gsap.set(mlpEdgeLayer, { opacity: 1 });
    gsap.set(mlpNodeLayer, { opacity: 1 });
    gsap.set([bpInTemp, bpInRain, bpChosenNode, bpMlpOut, ...mlpDropNodes], { opacity: 0 });
    gsap.set(reticle, { opacity: 0 });
    setTransform(reticle, MLP_LAYOUT.h1[1].x, MLP_LAYOUT.h1[1].y, 1.35);
    gsap.set(scanLine, { opacity: 0, attr: { x1: 420, x2: 420 } });

    [...mlpKeptEdges, ...mlpDropEdges].forEach((l) => {
      gsap.set(l, { opacity: 1 });
      prepStrokeDraw(l);
    });

    // Reset schematic
    gsap.set(schematic, { opacity: 0 });
    gsap.set([mult1, mult2, bpBiasBlock, outCard], { opacity: 0 });
    gsap.set([bpSumRow1, bpSumRow2, bpSumBias, bpSumRule, bpSumZ], { opacity: 0 });
    gsap.set(stepActiveDot, { opacity: 0, attr: { cx: 90 } });
    gsap.set(stepGoodLine, { attr: { 'stroke-opacity': 0.55 } });
    gsap.set(capsuleFrame, { attr: { stroke: colors.textPrimary } });
    gsap.set(outCardRect, { attr: { stroke: colors.borderStrong } });
    gsap.set([outDecisionText, outRuleSub], { opacity: 0 });
    gsap.set(outSproutHalo, { attr: { r: 38 } });
    gsap.set([bpChipT.g, bpChipR.g, bpChipB.g], { opacity: 0 });
    bpChipT.label.textContent = '24';
    bpChipR.label.textContent = '70';

    [traceTemp1, traceTemp2, traceRain1, traceRain2, bpBiasTrace, bpOutTrace, bpOutArrow].forEach(
      (p) => prepStrokeDraw(p)
    );

    gsap.set(eqStrip, { opacity: 0 });
    Object.values(eqParts).forEach((el) => gsap.set(el, { opacity: 0.16 }));

    const retProxy = { s: 1.35 };
    const capProxy = { x: MLP_LAYOUT.h1[1].x, y: MLP_LAYOUT.h1[1].y, s: 0.42 };

    mainTl = gsap.timeline();

    // ── STAGE 1: Architectural MLP Blooms (0.0s – 2.5s)
    mainTl
      .to([topMeta, mlpBrackets], { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.08)
      .to([bpInTemp, bpInRain], { opacity: 1, duration: 0.36, stagger: 0.08 }, 0.14)
      .to(
        [...mlpKeptEdges, ...mlpDropEdges.slice(0, 6)],
        { strokeDashoffset: 0, duration: 0.5, stagger: 0.02, ease: 'power2.inOut' },
        0.38
      )
      .to(
        [bpChosenNode, ...mlpDropNodes.slice(0, 3)],
        { opacity: 1, duration: 0.34, stagger: 0.045 },
        0.68
      )
      .to(
        mlpDropEdges.slice(6, 18),
        { strokeDashoffset: 0, duration: 0.48, stagger: 0.015, ease: 'power2.inOut' },
        0.86
      )
      .to(mlpDropNodes.slice(3), { opacity: 1, duration: 0.34, stagger: 0.05 }, 1.14)
      .to(
        mlpDropEdges.slice(18),
        { strokeDashoffset: 0, duration: 0.4, stagger: 0.04, ease: 'power2.inOut' },
        1.3
      )
      .to(bpMlpOut, { opacity: 1, duration: 0.38 }, 1.48)
      // Crisp horizontal scan line sweep
      .to(scanLine, { opacity: 0.85, duration: 0.12 }, 1.65)
      .to(
        scanLine,
        { attr: { x1: 1500, x2: 1500 }, duration: 0.65, ease: 'power2.inOut' },
        1.68
      )
      .to(scanLine, { opacity: 0, duration: 0.15 }, 2.25);

    // ── STAGE 2: Blueprint Ghosting → Lock Reticle → Expand Split-Chamber Neuron (2.55s – 4.40s)
    mainTl.call(() => setCaption(CAPTION_STRIP), undefined, 2.55);

    mainTl
      // First ghost unneeded structure so the extraction feels surgical
      .to([mlpDropEdges, mlpDropNodes, mlpBrackets], { opacity: 0.13, duration: 0.42, ease: 'power2.out' }, 2.6)
      .to(reticle, { opacity: 1, duration: 0.24 }, 2.68)
      .to(
        retProxy,
        {
          s: 1,
          duration: 0.36,
          ease: 'back.out(1.7)',
          onUpdate: () => setTransform(reticle, MLP_LAYOUT.h1[1].x, MLP_LAYOUT.h1[1].y, retProxy.s),
        },
        2.68
      )
      // Dissolve entire MLP layer and bloom the clean Single Neuron Schematic
      .to([mlpEdgeLayer, mlpNodeLayer, mlpBrackets], { opacity: 0, duration: 0.48, ease: 'power2.inOut' }, 3.18)
      .call(
        () => {
          topMeta.textContent = 'SINGLE NEURON  ·  WEIGHTED SUM & THRESHOLD';
          capProxy.x = MLP_LAYOUT.h1[1].x;
          capProxy.y = MLP_LAYOUT.h1[1].y;
          capProxy.s = 0.45;
          setTransform(capsule, capProxy.x, capProxy.y, capProxy.s);
        },
        undefined,
        3.26
      )
      .to(schematic, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 3.32)
      .to(
        capProxy,
        {
          x: 1020,
          y: 510,
          s: 1,
          duration: 0.82,
          ease: 'power3.inOut',
          onUpdate: () => setTransform(capsule, capProxy.x, capProxy.y, capProxy.s),
        },
        3.32
      )
      .to(eqStrip, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 3.92);

    // ── STAGE 3a: Multiplier Blocks + Signal Packets (4.45s – 7.05s)
    mainTl.call(() => setCaption(CAPTION_WEIGHTS), undefined, 4.45);

    mainTl
      .to([traceTemp1, traceRain1], { strokeDashoffset: 0, duration: 0.36, ease: 'power2.out' }, 4.5)
      .to([mult1, mult2], { opacity: 1, duration: 0.38, stagger: 0.1, ease: 'power2.out' }, 4.65)
      .to([traceTemp2, traceRain2], { strokeDashoffset: 0, duration: 0.46, stagger: 0.08, ease: 'power2.inOut' }, 4.86);

    // Temp packet along elbow circuit
    const tP1 = { t: 0 };
    const tP2 = { t: 0 };
    mainTl
      .call(
        () => {
          bpChipT.label.textContent = '24';
          setTransform(bpChipT.g, traceTempPts1[0].x, traceTempPts1[0].y, 1);
        },
        undefined,
        5.25
      )
      .to(bpChipT.g, { opacity: 1, duration: 0.14 }, 5.25)
      .to(
        tP1,
        {
          t: 1,
          duration: 0.38,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt = pointOnPolyline(traceTempPts1, tP1.t);
            setTransform(bpChipT.g, pt.x, pt.y, 1);
          },
        },
        5.28
      )
      .call(() => {
        bpChipT.label.textContent = '+12';
      }, undefined, 5.7)
      .to(eqParts.t1, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 5.72)
      .to(
        tP2,
        {
          t: 1,
          duration: 0.62,
          ease: 'power2.inOut',
          onUpdate: () => {
            const pt = pointOnPolyline(traceTempPts2, tP2.t);
            setTransform(bpChipT.g, pt.x, pt.y, 1);
          },
        },
        5.76
      )
      .to(bpChipT.g, { opacity: 0, duration: 0.16 }, 6.32)
      .to(bpSumRow1, { opacity: 1, duration: 0.28 }, 6.34);

    // Rain packet along elbow circuit
    const rP1 = { t: 0 };
    const rP2 = { t: 0 };
    mainTl
      .call(
        () => {
          bpChipR.label.textContent = '70';
          setTransform(bpChipR.g, traceRainPts1[0].x, traceRainPts1[0].y, 1);
        },
        undefined,
        5.65
      )
      .to(bpChipR.g, { opacity: 1, duration: 0.14 }, 5.65)
      .to(
        rP1,
        {
          t: 1,
          duration: 0.38,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt = pointOnPolyline(traceRainPts1, rP1.t);
            setTransform(bpChipR.g, pt.x, pt.y, 1);
          },
        },
        5.68
      )
      .call(() => {
        bpChipR.label.textContent = '+7';
      }, undefined, 6.1)
      .to([eqParts.p1, eqParts.t2], { opacity: 1, duration: 0.32, ease: 'power2.out' }, 6.12)
      .to(
        rP2,
        {
          t: 1,
          duration: 0.62,
          ease: 'power2.inOut',
          onUpdate: () => {
            const pt = pointOnPolyline(traceRainPts2, rP2.t);
            setTransform(bpChipR.g, pt.x, pt.y, 1);
          },
        },
        6.16
      )
      .to(bpChipR.g, { opacity: 0, duration: 0.16 }, 6.72)
      .to(bpSumRow2, { opacity: 1, duration: 0.28 }, 6.74);

    // ── STAGE 3b: Bias Port + Sum + Step Activation → Output Card (7.10s – 9.95s)
    mainTl.call(() => setCaption(CAPTION_BIAS_OUT), undefined, 7.1);

    const biasChipY = { y: 688 };
    mainTl
      .to(bpBiasBlock, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 7.15)
      .to(bpBiasTrace, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, 7.36)
      .call(
        () => {
          biasChipY.y = 688;
          setTransform(bpChipB.g, 930, biasChipY.y, 1);
        },
        undefined,
        7.55
      )
      .to(bpChipB.g, { opacity: 1, duration: 0.12 }, 7.55)
      .to(
        biasChipY,
        {
          y: 615,
          duration: 0.42,
          ease: 'power2.inOut',
          onUpdate: () => setTransform(bpChipB.g, 930, biasChipY.y, 1),
        },
        7.58
      )
      .to(bpChipB.g, { opacity: 0, duration: 0.14 }, 7.95)
      .to(bpSumBias, { opacity: 1, duration: 0.28 }, 7.96)
      .to([eqParts.p2, eqParts.b], { opacity: 1, duration: 0.32 }, 7.96)
      .to(bpSumRule, { opacity: 1, duration: 0.22 }, 8.16)
      .to(bpSumZ, { opacity: 1, duration: 0.34, ease: 'power3.out' }, 8.26)
      .to([eqParts.eq, eqParts.res], { opacity: 1, duration: 0.32 }, 8.28)
      // Step function fires
      .to(stepGoodLine, { attr: { 'stroke-opacity': 1 }, duration: 0.28 }, 8.65)
      .to(stepActiveDot, { opacity: 1, duration: 0.16 }, 8.66)
      .to(stepActiveDot, { attr: { cx: 132 }, duration: 0.45, ease: 'back.out(1.8)' }, 8.7)
      .to(capsuleFrame, { attr: { stroke: colors.green }, duration: 0.38 }, 8.85)
      .to(bpOutTrace, { strokeDashoffset: 0, duration: 0.38, ease: 'power2.out' }, 8.95)
      .to(bpOutArrow, { strokeDashoffset: 0, duration: 0.18, ease: 'power2.out' }, 9.28)
      .to(outCard, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 9.2)
      .to(outCardRect, { attr: { stroke: colors.green }, duration: 0.35 }, 9.36)
      .to(outSproutHalo, { attr: { r: 44 }, duration: 0.4, ease: 'back.out(1.7)' }, 9.38)
      .to([outDecisionText, outRuleSub], { opacity: 1, duration: 0.35, stagger: 0.08 }, 9.42)
      .to([eqParts.cond, eqParts.good], { opacity: 1, duration: 0.38, stagger: 0.08 }, 9.44);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * VARIANT C — Signal Balance (Physical Tug-of-War Zero-Threshold Meter)
 * ════════════════════════════════════════════════════════════════════════════ */

function renderSignalBalance(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const root = svgEl('g', { class: 'variant-signal-balance' }, svg);
  const defs = svgEl('defs', {}, root);
  createSoftShadowDef(defs, 'sb-shadow');

  const headerText = svgText(
    'MULTI-LAYER PERCEPTRON',
    {
      x: 960,
      y: 124,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
      'letter-spacing': '0.14em',
      opacity: 0,
    },
    root
  );

  // ── Edges Layer
  const edgeLayer = svgEl('g', { class: 'sb-edges' }, root);
  const dropEdges: SVGPathElement[] = [];
  let survArcTemp!: SVGPathElement;
  let survArcRain!: SVGPathElement;

  MLP_LAYOUT.in.forEach((inp, i) => {
    MLP_LAYOUT.h1.forEach((h, j) => {
      const isChosen = j === MLP_LAYOUT.chosenH1Index;
      const stroke = i === 0 ? colors.orange : colors.cobalt;
      const p = svgEl(
        'path',
        {
          d: cubicPath(inp.x + 42, inp.y, h.x - 24, h.y),
          fill: 'none',
          stroke,
          'stroke-width': isChosen ? 4 : 2.2,
          'stroke-dasharray': isChosen ? '0.1 14' : 'none',
          'stroke-opacity': isChosen ? 0.72 : 0.25,
          'stroke-linecap': 'round',
        },
        edgeLayer
      );
      if (isChosen) {
        if (i === 0) survArcTemp = p;
        else survArcRain = p;
      } else {
        dropEdges.push(p);
      }
    });
  });

  MLP_LAYOUT.h1.forEach((h1) => {
    MLP_LAYOUT.h2.forEach((h2) => {
      dropEdges.push(
        svgEl(
          'path',
          {
            d: cubicPath(h1.x + 24, h1.y, h2.x - 24, h2.y),
            fill: 'none',
            stroke: colors.borderStrong,
            'stroke-width': 1.7,
            'stroke-opacity': 0.65,
            'stroke-linecap': 'round',
          },
          edgeLayer
        )
      );
    });
  });

  MLP_LAYOUT.h2.forEach((h2) => {
    dropEdges.push(
      svgEl(
        'path',
        {
          d: cubicPath(h2.x + 24, h2.y, MLP_LAYOUT.out.x - 46, MLP_LAYOUT.out.y),
          fill: 'none',
          stroke: colors.green,
          'stroke-width': 2.2,
          'stroke-opacity': 0.42,
          'stroke-linecap': 'round',
        },
        edgeLayer
      )
    );
  });

  // Dotted output arc (Neuron -> Yield gauge)
  const outDotArc = svgEl(
    'path',
    {
      d: 'M 1170 530 L 1446 530',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 4.4,
      'stroke-dasharray': '0.1 16',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    edgeLayer
  );
  const outDotChevron = svgEl(
    'path',
    {
      d: 'M 1436 520 L 1450 530 L 1436 540',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    edgeLayer
  );
  const outRuleLabel = svgText(
    '> 0  →  Good',
    {
      x: 1308,
      y: 504,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
      opacity: 0,
    },
    edgeLayer
  );

  // Bias plumb-line above balance neuron
  const biasPlumb = svgEl(
    'path',
    {
      d: 'M 1000 258 L 1000 356',
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 3.2,
      'stroke-dasharray': '0.1 12',
      'stroke-linecap': 'round',
      opacity: 0,
    },
    edgeLayer
  );

  // ── Nodes Layer
  const nodeLayer = svgEl('g', { class: 'sb-nodes' }, root);

  // Temp Input Emblem
  const tempNode = svgEl('g', {}, nodeLayer);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.orangeSoft }, tempNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 38,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.5,
      filter: 'url(#sb-shadow)',
    },
    tempNode
  );
  const { raysGroup: sbSunRays } = drawSunMark(tempNode, 1.02);
  svgText(
    'Temperature',
    {
      x: -66,
      y: -4,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  const tempValLabel = svgText(
    DATA.tempUnit,
    {
      x: -66,
      y: 26,
      'text-anchor': 'end',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    tempNode
  );

  // Rain Input Emblem
  const rainNode = svgEl('g', {}, nodeLayer);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.cobaltSoft }, rainNode);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 38,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      filter: 'url(#sb-shadow)',
    },
    rainNode
  );
  drawRainMark(rainNode, 1.04);
  svgText(
    'Rainfall',
    {
      x: -66,
      y: -4,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  const rainValLabel = svgText(
    DATA.rainUnit,
    {
      x: -66,
      y: 26,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
      opacity: 0,
    },
    rainNode
  );

  // Drop hidden nodes
  const dropHidden: Array<{ el: SVGGElement; x: number; y: number; layer: number }> = [];
  MLP_LAYOUT.h1.forEach((pt, idx) => {
    if (idx === MLP_LAYOUT.chosenH1Index) return;
    const g = svgEl('g', {}, nodeLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 30, fill: 'rgba(17,17,20,0.035)' }, g);
    svgEl(
      'circle',
      { cx: 0, cy: 0, r: 22, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2.2 },
      g
    );
    dropHidden.push({ el: g, x: pt.x, y: pt.y, layer: 1 });
  });
  MLP_LAYOUT.h2.forEach((pt) => {
    const g = svgEl('g', {}, nodeLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 30, fill: 'rgba(17,17,20,0.035)' }, g);
    svgEl(
      'circle',
      { cx: 0, cy: 0, r: 22, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2.2 },
      g
    );
    dropHidden.push({ el: g, x: pt.x, y: pt.y, layer: 2 });
  });

  // ── Hero Neuron Housing with Live Zero-Centered Balance Meter
  const balanceNeuron = svgEl('g', { class: 'sb-hero-neuron' }, nodeLayer);
  const bnHalo = svgEl('circle', { cx: 0, cy: 0, r: 32, fill: 'rgba(17,17,20,0.04)' }, balanceNeuron);
  const bnRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 22,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      filter: 'url(#sb-shadow)',
    },
    balanceNeuron
  );

  // Inner Balance Meter UI (local coordinates centered at 0,0; radius 166)
  const meterUI = svgEl('g', { opacity: 0 }, balanceNeuron);
  svgText(
    'NEURON BALANCE',
    {
      x: 0,
      y: -96,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    meterUI
  );
  const liveScoreText = svgText(
    '0',
    {
      x: 0,
      y: -36,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 52,
      'font-weight': 700,
    },
    meterUI
  );
  const liveStatePill = svgText(
    'NEUTRAL',
    {
      x: 0,
      y: -12,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.12em',
    },
    meterUI
  );

  // Horizontal balance scale: range [-20 .. +20] mapped to local x [-120 .. +120] (6px per unit)
  const scaleY = 24;
  svgEl(
    'rect',
    { x: -120, y: scaleY - 11, width: 120, height: 22, rx: 11, fill: colors.roseSoft },
    meterUI
  );
  svgEl(
    'rect',
    { x: 0, y: scaleY - 11, width: 120, height: 22, rx: 11, fill: colors.greenSoft },
    meterUI
  );
  // Active fill bar from 0 to current score
  const meterFill = svgEl(
    'rect',
    { x: 0, y: scaleY - 9, width: 0, height: 18, rx: 9, fill: VIOLET },
    meterUI
  );
  // Zero threshold vertical line
  const zeroLine = svgEl(
    'line',
    {
      x1: 0,
      y1: scaleY - 22,
      x2: 0,
      y2: scaleY + 22,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    meterUI
  );
  // Moving pointer knob
  const meterKnob = svgEl(
    'circle',
    {
      cx: 0,
      cy: scaleY,
      r: 11,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 3.2,
    },
    meterUI
  );

  svgText(
    '≤ 0  Poor',
    {
      x: -74,
      y: scaleY + 42,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    meterUI
  );
  svgText(
    '0',
    {
      x: 0,
      y: scaleY + 42,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    meterUI
  );
  svgText(
    '> 0  Good',
    {
      x: 74,
      y: scaleY + 42,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    meterUI
  );

  // Stacked force tags inside bottom of neuron
  const tagBias = svgText(
    '−15',
    {
      x: -54,
      y: 108,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    meterUI
  );
  const tagTemp = svgText(
    '+12',
    {
      x: 0,
      y: 108,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    meterUI
  );
  const tagRain = svgText(
    '+7',
    {
      x: 52,
      y: 108,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
      opacity: 0,
    },
    meterUI
  );

  // ── Yield Sprout + Semicircular Mini-Gauge (echoing 1.1a Variant B!)
  const yieldNode = svgEl('g', {}, nodeLayer);
  const yGaugeR = 84;
  const yieldGaugeGroup = svgEl('g', { opacity: 0 }, yieldNode);
  svgEl(
    'path',
    {
      d: describeArc(0, 8, yGaugeR, 200, 96),
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 7,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.32,
    },
    yieldGaugeGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(0, 8, yGaugeR, 84, -20),
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 7,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.85,
    },
    yieldGaugeGroup
  );
  const initYKnob = polarToSvg(0, 8, yGaugeR, 148);
  const yieldKnob = svgEl(
    'circle',
    {
      cx: initYKnob.x,
      cy: initYKnob.y,
      r: 7.5,
      fill: '#FFFFFF',
      stroke: colors.rose,
      'stroke-width': 3.2,
    },
    yieldGaugeGroup
  );
  svgText(
    'Poor',
    {
      x: -88,
      y: 56,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    yieldGaugeGroup
  );
  svgText(
    'Good',
    {
      x: 88,
      y: 56,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    yieldGaugeGroup
  );

  const yieldRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 44,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.6,
      filter: 'url(#sb-shadow)',
    },
    yieldNode
  );
  drawSproutMark(yieldNode, 1.12);

  const yieldMlpText = svgEl('g', {}, yieldNode);
  svgText(
    'Yield',
    {
      x: 64,
      y: -4,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 600,
    },
    yieldMlpText
  );
  svgText(
    'Good / Poor',
    {
      x: 64,
      y: 24,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16,
    },
    yieldMlpText
  );

  const yieldVerdict = svgText(
    'Good Yield',
    {
      x: 0,
      y: 96,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 700,
      opacity: 0,
    },
    yieldNode
  );

  // ── Rotary Weight Dials & Bias Anchor
  const overlayLayer = svgEl('g', {}, root);

  function createRotaryDial(
    x: number,
    y: number,
    color: string,
    title: string,
    val: string,
    sweepDeg: number,
    calcText: string,
    calcY: number
  ) {
    const g = svgEl('g', { opacity: 0 }, overlayLayer);
    setTransform(g, x, y, 1);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 42,
        fill: '#FFFFFF',
        stroke: colors.border,
        'stroke-width': 2,
        filter: 'url(#sb-shadow)',
      },
      g
    );
    svgEl(
      'path',
      {
        d: describeArc(0, 0, 35, 215, 215 - sweepDeg),
        fill: 'none',
        stroke: color,
        'stroke-width': 4.5,
        'stroke-linecap': 'round',
      },
      g
    );
    svgText(
      title,
      {
        x: 0,
        y: -8,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 600,
      },
      g
    );
    svgText(
      val,
      {
        x: 0,
        y: 16,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 18,
        'font-weight': 700,
      },
      g
    );
    const calc = svgText(
      calcText,
      {
        x: 0,
        y: calcY,
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 15.5,
        'font-weight': 600,
        opacity: 0,
      },
      g
    );
    return { g, calc };
  }

  const dialW1Pos = cubicPointAt(325 + 44, 372, 1000 - 170, 530 - 48, 0.48, 0.44);
  const dialW2Pos = cubicPointAt(325 + 44, 688, 1000 - 170, 530 + 48, 0.48, 0.44);
  const dialW1 = createRotaryDial(
    dialW1Pos.x,
    dialW1Pos.y,
    colors.orange,
    'w₁',
    '+0.5',
    175,
    '24 × 0.5 = +12',
    -56
  );
  const dialW2 = createRotaryDial(
    dialW2Pos.x,
    dialW2Pos.y,
    colors.cobalt,
    'w₂',
    '+0.1',
    55,
    '70 × 0.1 = +7',
    70
  );

  // Bias Anchor at top (1000, 216)
  const biasAnchor = svgEl('g', { opacity: 0 }, overlayLayer);
  setTransform(biasAnchor, 1000, 216, 1);
  svgEl(
    'rect',
    {
      x: -102,
      y: -38,
      width: 204,
      height: 76,
      rx: 38,
      fill: '#FFFFFF',
      stroke: VIOLET,
      'stroke-width': 2.4,
      filter: 'url(#sb-shadow)',
    },
    biasAnchor
  );
  svgText(
    'BIAS  ·  HURDLE',
    {
      x: 0,
      y: -11,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    biasAnchor
  );
  svgText(
    'b = −15',
    {
      x: 0,
      y: 19,
      'text-anchor': 'middle',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
    },
    biasAnchor
  );

  // Traveling pulses for Variant C
  function makeOrb(color: string, txt: string) {
    const g = svgEl('g', { opacity: 0 }, overlayLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 22, fill: color }, g);
    const label = svgText(
      txt,
      {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        fill: '#FFFFFF',
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 700,
      },
      g
    );
    return { g, label };
  }

  const orbBias = makeOrb(VIOLET, '−15');
  const orbTemp = makeOrb(colors.orange, '24');
  const orbRain = makeOrb(colors.cobalt, '70');
  const orbOut = makeOrb(colors.green, '+4');

  // Quiet bottom readout
  const bottomSummary = svgText(
    '−15 (bias)   +12 (24 × 0.5)   +7 (70 × 0.1)   =   +4 > 0   →   Good',
    {
      x: 1000,
      y: 838,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 500,
      opacity: 0,
    },
    overlayLayer
  );

  // ── Choreography
  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) ambientAnims.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();
    setCaption(CAPTION_MLP);

    headerText.textContent = 'MULTI-LAYER PERCEPTRON';

    const morph = {
      tx: MLP_LAYOUT.in[0].x,
      ty: MLP_LAYOUT.in[0].y,
      rx: MLP_LAYOUT.in[1].x,
      ry: MLP_LAYOUT.in[1].y,
      nx: MLP_LAYOUT.h1[MLP_LAYOUT.chosenH1Index].x,
      ny: MLP_LAYOUT.h1[MLP_LAYOUT.chosenH1Index].y,
      nr: 22,
      yx: MLP_LAYOUT.out.x,
      yy: MLP_LAYOUT.out.y,
    };

    const syncMorph = () => {
      setTransform(tempNode, morph.tx, morph.ty, 1);
      setTransform(rainNode, morph.rx, morph.ry, 1);
      setTransform(balanceNeuron, morph.nx, morph.ny, 1);
      bnRing.setAttribute('r', morph.nr.toFixed(2));
      bnHalo.setAttribute('r', (morph.nr + 10 + (morph.nr - 22) * 0.14).toFixed(2));
      setTransform(yieldNode, morph.yx, morph.yy, 1);

      const nSpread = morph.nr > 50 ? 48 : 0;
      const dT = cubicPath(morph.tx + 44, morph.ty, morph.nx - morph.nr - 4, morph.ny - nSpread, 0.44);
      const dR = cubicPath(morph.rx + 44, morph.ry, morph.nx - morph.nr - 4, morph.ny + nSpread, 0.44);
      survArcTemp.setAttribute('d', dT);
      survArcRain.setAttribute('d', dR);
    };

    syncMorph();

    const meter = { val: 0 };
    const syncMeter = () => {
      const v = meter.val;
      const px = Math.max(-120, Math.min(120, v * 6)); // 6px per unit
      liveScoreText.textContent = formatSigned(v);
      meterKnob.setAttribute('cx', px.toFixed(1));
      if (px < 0) {
        meterFill.setAttribute('x', px.toFixed(1));
        meterFill.setAttribute('width', Math.abs(px).toFixed(1));
      } else {
        meterFill.setAttribute('x', '0');
        meterFill.setAttribute('width', px.toFixed(1));
      }

      if (v > 0.05) {
        meterFill.setAttribute('fill', colors.green);
        meterKnob.setAttribute('stroke', colors.green);
        liveScoreText.setAttribute('fill', colors.green);
        liveStatePill.textContent = '> 0  ·  GOOD';
        liveStatePill.setAttribute('fill', colors.green);
        bnRing.setAttribute('stroke', colors.green);
        bnHalo.setAttribute('fill', colors.greenSoft);
        zeroLine.setAttribute('stroke', colors.green);
      } else if (v < -0.05) {
        meterFill.setAttribute('fill', v < -10 ? VIOLET : colors.rose);
        meterKnob.setAttribute('stroke', v < -10 ? VIOLET : colors.rose);
        liveScoreText.setAttribute('fill', v < -10 ? VIOLET : colors.rose);
        liveStatePill.textContent = '≤ 0  ·  POOR';
        liveStatePill.setAttribute('fill', colors.rose);
        bnRing.setAttribute('stroke', colors.borderStrong);
        bnHalo.setAttribute('fill', VIOLET_SOFT);
        zeroLine.setAttribute('stroke', colors.textPrimary);
      } else {
        meterFill.setAttribute('fill', colors.textSubtle);
        meterKnob.setAttribute('stroke', colors.textPrimary);
        liveScoreText.setAttribute('fill', colors.textPrimary);
        liveStatePill.textContent = 'NEUTRAL';
        liveStatePill.setAttribute('fill', colors.textSubtle);
        bnRing.setAttribute('stroke', colors.textPrimary);
        bnHalo.setAttribute('fill', 'rgba(17,17,20,0.04)');
        zeroLine.setAttribute('stroke', colors.textPrimary);
      }
    };

    syncMeter();

    // Reset state
    gsap.set(headerText, { opacity: 0 });
    gsap.set([tempNode, rainNode, balanceNeuron, yieldNode], { opacity: 0 });
    gsap.set([tempValLabel, rainValLabel], { opacity: 0 });
    gsap.set(yieldMlpText, { opacity: 1 });
    gsap.set([yieldGaugeGroup, yieldVerdict], { opacity: 0 });
    gsap.set(yieldRing, { attr: { stroke: colors.green } });
    yieldKnob.setAttribute('cx', initYKnob.x.toFixed(1));
    yieldKnob.setAttribute('cy', initYKnob.y.toFixed(1));
    yieldKnob.setAttribute('stroke', colors.rose);

    gsap.set(meterUI, { opacity: 0 });
    gsap.set([tagBias, tagTemp, tagRain], { opacity: 0 });
    gsap.set([survArcTemp, survArcRain], { opacity: 0, strokeDashoffset: 0 });
    gsap.set([outDotArc, outDotChevron, outRuleLabel, biasPlumb], { opacity: 0, strokeDashoffset: 0 });
    gsap.set([dialW1.g, dialW2.g, dialW1.calc, dialW2.calc, biasAnchor, bottomSummary], { opacity: 0 });
    gsap.set([orbBias.g, orbTemp.g, orbRain.g, orbOut.g], { opacity: 0 });
    orbTemp.label.textContent = '24';
    orbRain.label.textContent = '70';

    dropEdges.forEach((p) => {
      gsap.set(p, { opacity: 1 });
      prepStrokeDraw(p);
    });
    dropHidden.forEach((n) => {
      setTransform(n.el, n.x, n.y, 0.7);
      gsap.set(n.el, { opacity: 0 });
    });

    const knobAngle = { deg: 148 };

    mainTl = gsap.timeline();

    // ── STAGE 1: Constellation MLP Blooms (0.0s – 2.45s)
    mainTl
      .to(headerText, { opacity: 1, duration: 0.4 }, 0.08)
      .to([tempNode, rainNode], { opacity: 1, duration: 0.45, stagger: 0.1 }, 0.12)
      .to([survArcTemp, survArcRain], { opacity: 1, duration: 0.45, stagger: 0.08 }, 0.42)
      .to(dropEdges.slice(0, 6), { strokeDashoffset: 0, duration: 0.55, stagger: 0.025 }, 0.4)
      .to(balanceNeuron, { opacity: 1, duration: 0.36 }, 0.68);

    dropHidden
      .filter((n) => n.layer === 1)
      .forEach((n, idx) => {
        const s = { v: 0.7 };
        mainTl!.to(n.el, { opacity: 1, duration: 0.36 }, 0.65 + idx * 0.06);
        mainTl!.to(
          s,
          {
            v: 1,
            duration: 0.4,
            ease: 'back.out(1.6)',
            onUpdate: () => setTransform(n.el, n.x, n.y, s.v),
          },
          0.65 + idx * 0.06
        );
      });

    mainTl.to(dropEdges.slice(6, 18), { strokeDashoffset: 0, duration: 0.5, stagger: 0.016 }, 0.88);

    dropHidden
      .filter((n) => n.layer === 2)
      .forEach((n, idx) => {
        const s = { v: 0.7 };
        mainTl!.to(n.el, { opacity: 1, duration: 0.36 }, 1.12 + idx * 0.06);
        mainTl!.to(
          s,
          {
            v: 1,
            duration: 0.4,
            ease: 'back.out(1.6)',
            onUpdate: () => setTransform(n.el, n.x, n.y, s.v),
          },
          1.12 + idx * 0.06
        );
      });

    mainTl
      .to(dropEdges.slice(18), { strokeDashoffset: 0, duration: 0.45, stagger: 0.04 }, 1.32)
      .to(yieldNode, { opacity: 1, duration: 0.45 }, 1.48);

    // ── STAGE 2: Strip Down → Expand Hero Balance Neuron (2.55s – 4.35s)
    mainTl.call(() => setCaption(CAPTION_STRIP), undefined, 2.55);
    mainTl.to(dropEdges, { opacity: 0, duration: 0.5, stagger: 0.012 }, 2.6);

    dropHidden.forEach((n, idx) => {
      const p = { x: n.x, y: n.y, s: 1 };
      mainTl!.to(n.el, { opacity: 0, duration: 0.48 }, 2.64 + idx * 0.04);
      mainTl!.to(
        p,
        {
          x: n.x + (n.layer === 2 ? 40 : -15),
          y: n.y + (n.y < 540 ? -36 : 36),
          s: 0.65,
          duration: 0.48,
          ease: 'power2.in',
          onUpdate: () => setTransform(n.el, p.x, p.y, p.s),
        },
        2.64 + idx * 0.04
      );
    });

    mainTl
      .call(
        () => {
          headerText.textContent = 'SINGLE NEURON  ·  SIGNAL BALANCE';
        },
        undefined,
        3.1
      )
      .to(yieldMlpText, { opacity: 0, duration: 0.32 }, 2.98)
      .to(
        morph,
        {
          tx: 325,
          ty: 372,
          rx: 325,
          ry: 688,
          nx: 1000,
          ny: 530,
          nr: 166,
          yx: 1585,
          yy: 530,
          duration: 1.08,
          ease: 'power3.inOut',
          onUpdate: syncMorph,
        },
        3.08
      )
      .to(meterUI, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 3.85)
      .to([outDotArc, outDotChevron, yieldGaugeGroup], { opacity: 1, duration: 0.45 }, 3.95);

    // ── STAGE 3a: Bias Sets the Starting Hurdle (−15) (4.50s – 6.10s)
    mainTl.call(() => setCaption(CAPTION_C_BIAS), undefined, 4.5);

    const bOrbPos = { y: 258 };
    mainTl
      .to(biasAnchor, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 4.55)
      .to(biasPlumb, { opacity: 0.85, duration: 0.3 }, 4.72)
      .call(
        () => {
          bOrbPos.y = 258;
          setTransform(orbBias.g, 1000, bOrbPos.y, 1);
        },
        undefined,
        4.85
      )
      .to(orbBias.g, { opacity: 1, duration: 0.14 }, 4.85)
      .to(
        bOrbPos,
        {
          y: 368,
          duration: 0.48,
          ease: 'power2.inOut',
          onUpdate: () => setTransform(orbBias.g, 1000, bOrbPos.y, 1),
        },
        4.88
      )
      .to(orbBias.g, { opacity: 0, duration: 0.15 }, 5.3)
      .to(meter, { val: -15, duration: 0.65, ease: 'power3.out', onUpdate: syncMeter }, 5.32)
      .to(tagBias, { opacity: 1, duration: 0.28 }, 5.45);

    // ── STAGE 3b: Weighted Inputs Push the Balance Toward & Past Zero (6.20s – 9.05s)
    mainTl.call(() => setCaption(CAPTION_C_WEIGHTS), undefined, 6.2);

    const d1S = { s: 0.82 };
    const d2S = { s: 0.82 };
    mainTl
      .to([tempValLabel, rainValLabel], { opacity: 1, duration: 0.36, stagger: 0.08 }, 6.25)
      .to(dialW1.g, { opacity: 1, duration: 0.35 }, 6.32)
      .to(
        d1S,
        {
          s: 1,
          duration: 0.42,
          ease: 'back.out(1.7)',
          onUpdate: () => setTransform(dialW1.g, dialW1Pos.x, dialW1Pos.y, d1S.s),
        },
        6.32
      )
      .to(dialW2.g, { opacity: 1, duration: 0.35 }, 6.46)
      .to(
        d2S,
        {
          s: 1,
          duration: 0.42,
          ease: 'back.out(1.7)',
          onUpdate: () => setTransform(dialW2.g, dialW2Pos.x, dialW2Pos.y, d2S.s),
        },
        6.46
      );

    // Temp pushes: -15 -> -3
    const pT = { t: 0 };
    const syncOrbT = () => {
      const pt = cubicPointAt(325 + 44, 372, 1000 - 170, 530 - 48, pT.t, 0.44);
      setTransform(orbTemp.g, pt.x, pt.y, 1);
    };
    mainTl
      .call(
        () => {
          orbTemp.label.textContent = '24';
          pT.t = 0;
          syncOrbT();
        },
        undefined,
        6.78
      )
      .to(orbTemp.g, { opacity: 1, duration: 0.14 }, 6.78)
      .to(pT, { t: 0.48, duration: 0.45, ease: 'power1.inOut', onUpdate: syncOrbT }, 6.8)
      .call(() => {
        orbTemp.label.textContent = '+12';
      }, undefined, 7.25)
      .to(dialW1.calc, { opacity: 1, duration: 0.28 }, 7.26)
      .to(pT, { t: 0.98, duration: 0.46, ease: 'power2.inOut', onUpdate: syncOrbT }, 7.28)
      .to(orbTemp.g, { opacity: 0, duration: 0.14 }, 7.7)
      .to(meter, { val: -3, duration: 0.62, ease: 'power2.out', onUpdate: syncMeter }, 7.72)
      .to(tagTemp, { opacity: 1, duration: 0.26 }, 7.76);

    // Rain pushes: -3 -> +4 (CROSSES ZERO!)
    const pR = { t: 0 };
    const syncOrbR = () => {
      const pt = cubicPointAt(325 + 44, 688, 1000 - 170, 530 + 48, pR.t, 0.44);
      setTransform(orbRain.g, pt.x, pt.y, 1);
    };
    mainTl
      .call(
        () => {
          orbRain.label.textContent = '70';
          pR.t = 0;
          syncOrbR();
        },
        undefined,
        8.15
      )
      .to(orbRain.g, { opacity: 1, duration: 0.14 }, 8.15)
      .to(pR, { t: 0.48, duration: 0.45, ease: 'power1.inOut', onUpdate: syncOrbR }, 8.17)
      .call(() => {
        orbRain.label.textContent = '+7';
      }, undefined, 8.62)
      .to(dialW2.calc, { opacity: 1, duration: 0.28 }, 8.64)
      .to(pR, { t: 0.98, duration: 0.46, ease: 'power2.inOut', onUpdate: syncOrbR }, 8.66)
      .to(orbRain.g, { opacity: 0, duration: 0.14 }, 9.08)
      .call(() => setCaption(CAPTION_C_CROSS), undefined, 9.1)
      .to(meter, { val: 4, duration: 0.68, ease: 'back.out(1.6)', onUpdate: syncMeter }, 9.1)
      .to(tagRain, { opacity: 1, duration: 0.26 }, 9.14);

    // ── STAGE 3c: Fires Out to Yield Gauge -> Good (9.45s – 10.6s)
    const oPos = { x: 1170 };
    mainTl
      .to(outRuleLabel, { opacity: 1, duration: 0.3 }, 9.4)
      .call(
        () => {
          oPos.x = 1170;
          setTransform(orbOut.g, oPos.x, 530, 1);
        },
        undefined,
        9.46
      )
      .to(orbOut.g, { opacity: 1, duration: 0.12 }, 9.46)
      .to(
        oPos,
        {
          x: 1455,
          duration: 0.52,
          ease: 'power2.inOut',
          onUpdate: () => setTransform(orbOut.g, oPos.x, 530, 1),
        },
        9.48
      )
      .to(orbOut.g, { opacity: 0, duration: 0.14 }, 9.95)
      .to(
        knobAngle,
        {
          deg: 28,
          duration: 0.62,
          ease: 'back.out(1.5)',
          onUpdate: () => {
            const p = polarToSvg(0, 8, yGaugeR, knobAngle.deg);
            yieldKnob.setAttribute('cx', p.x.toFixed(1));
            yieldKnob.setAttribute('cy', p.y.toFixed(1));
            yieldKnob.setAttribute('stroke', knobAngle.deg < 90 ? colors.green : colors.rose);
          },
        },
        9.86
      )
      .to(yieldVerdict, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 10.05)
      .to(bottomSummary, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 10.12);

    // Gentle continuous ambient dotted flow & sun spin
    const sunRot = { deg: 0 };
    ambientAnims.push(
      gsap.to(sunRot, {
        deg: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        onUpdate: () => sbSunRays.setAttribute('transform', `rotate(${sunRot.deg.toFixed(2)})`),
      })
    );
    ambientAnims.push(
      gsap.to([survArcTemp, survArcRain], {
        strokeDashoffset: -14.1,
        duration: 1.05,
        repeat: -1,
        ease: 'none',
      })
    );
    ambientAnims.push(
      gsap.to(outDotArc, {
        strokeDashoffset: -16.1,
        duration: 1.0,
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
      root.remove();
    },
  };
}

/* ════════════════════════════════════════════════════════════════════════════
 * Slice Definition — 2.1a MLP → Single Neuron
 * ════════════════════════════════════════════════════════════════════════════ */

export const s2_1a_mlp_neuron: SliceDefinition = {
  id: '2.1a',
  code: '2.1a',
  title: 'Slice 2.1a — MLP → Single Neuron',
  narration: CAPTION_MLP,
  defaultVariant: 'sculpted-flow',
  variants: [
    { id: 'sculpted-flow', label: 'A: Sculpted Flow' },
    { id: 'precision-blueprint', label: 'B: Precision Blueprint' },
    { id: 'signal-balance', label: 'C: Signal Balance' },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': 'Multi-Layer Perceptron stripping down to a single neuron with weights, bias, and output',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as VariantId;
      if (id === 'precision-blueprint') {
        activeHandle = renderPrecisionBlueprint(svg, options.setCaption);
      } else if (id === 'signal-balance') {
        activeHandle = renderSignalBalance(svg, options.setCaption);
      } else {
        activeHandle = renderSculptedFlow(svg, options.setCaption);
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
