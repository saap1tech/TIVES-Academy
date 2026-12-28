import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  VIOLET,
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  formatSigned,
  setTransform,
} from './ch2_helpers';
import {
  SPATIAL_CORNER_COLORS,
  clamp,
  clipCutToUnitBox,
  cloneCut,
  constrainHandleUV,
  createPureSpacePresetCuts,
  evalBlendedActivation,
  evaluatePureSpace,
  getCollapsedAxisPreimage,
  getCollapsedOriginPreimage,
  insertCreaseKnots,
  invertHiddenPoint,
  lerp,
  perpendicularFootUV,
  spatialColorHex,
  splitQuadByCreases,
  translateCutUV,
  type ActivationId,
  type CutHandles,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type Point2D,
  type PureSpaceEval,
  type Vec2,
} from '../math/spaceFolding';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

// ── Variant & Activation Metadata ────────────────────────────────────────────

type VariantId = 'gradient-dots' | 'folded-sheets' | 'geometric-atlas';

const ACTIVATIONS: Array<{ id: ActivationId; label: string; formula: string }> = [
  { id: 'linear', label: 'Linear', formula: 'φ(z) = z' },
  { id: 'relu', label: 'ReLU', formula: 'φ(z) = max(0, z)' },
  { id: 'tanh', label: 'tanh', formula: 'φ(z) = tanh(1.45z)' },
];

const CAPTIONS: Record<ActivationId, string> = {
  linear:
    'Linear activation only stretches, rotates, and shears the plane — parallel lines always stay straight and parallel.',
  relu:
    'ReLU creases space along h₁ and h₂ — negative halves flatten onto the axes and the double-negative quadrant collapses to (0, 0).',
  tanh:
    'tanh curves space like a rubber sheet — stretching the center while smoothly compressing the outer edges into (−1, 1)².',
};

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.12)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.12)';

// ── Coordinate Frame Geometry ────────────────────────────────────────────────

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

function formatMonoSigned(v: number, digits = 2): string {
  const abs = Math.abs(v) < 0.005 ? 0 : v;
  if (abs === 0) return ` ${abs.toFixed(digits)}`;
  return abs > 0 ? `+${abs.toFixed(digits)}` : `−${Math.abs(abs).toFixed(digits)}`;
}

// ── Shared Top Bar (Minimal Key + Segmented Activation Pill + Reset Cuts) ────

interface TopBarHandle {
  group: SVGGElement;
  update(act: ActivationId): void;
}

function createTopBar(opts: {
  parent: Element;
  shadowId: string;
  onSelectActivation: (act: ActivationId) => void;
  onReset: () => void;
}): TopBarHandle {
  const { parent, shadowId, onSelectActivation, onReset } = opts;
  const group = svgEl('g', { class: 'sf-topbar' }, parent);

  // Left: Minimal Cut Key aligned cleanly with Input Space left edge (x = 156)
  const legG = svgEl('g', { transform: 'translate(156, 62)' }, group);

  svgEl(
    'line',
    {
      x1: 0,
      y1: -4,
      x2: 18,
      y2: -4,
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    legG
  );
  svgText(
    'h₁',
    {
      x: 25,
      y: 1,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    legG
  );

  svgEl(
    'line',
    {
      x1: 60,
      y1: -4,
      x2: 78,
      y2: -4,
      stroke: VIOLET,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    legG
  );
  svgText(
    'h₂',
    {
      x: 85,
      y: 1,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    legG
  );

  // Hairline divider
  svgEl(
    'line',
    { x1: 120, y1: -12, x2: 120, y2: 5, stroke: colors.border, 'stroke-width': 1.2 },
    legG
  );

  // Subtle handle cue
  svgEl(
    'circle',
    {
      cx: 139,
      cy: -4,
      r: 5.2,
      fill: '#FFFFFF',
      stroke: colors.textMuted,
      'stroke-width': 1.7,
    },
    legG
  );
  svgEl('circle', { cx: 139, cy: -4, r: 1.6, fill: colors.textMuted }, legG);
  svgText(
    'Drag cuts to reshape',
    {
      x: 152,
      y: 1,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 500,
    },
    legG
  );

  // Center: Sleek Monochrome Segmented Pill (Linear | ReLU | tanh)
  const pillW = 348;
  const pillH = 44;
  const pillX = stage.width / 2 - pillW / 2;
  const pillY = 40;
  const segW = (pillW - 8) / 3;

  const segG = svgEl('g', { transform: `translate(${pillX}, ${pillY})` }, group);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: pillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    segG
  );

  const activePill = svgEl(
    'rect',
    {
      x: 4,
      y: 4,
      width: segW,
      height: pillH - 8,
      rx: (pillH - 8) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    segG
  );

  const segLabels = new Map<ActivationId, SVGTextElement>();
  let currentAct: ActivationId = 'linear';

  ACTIVATIONS.forEach((act, idx) => {
    const sx = 4 + idx * segW;
    const itemG = svgEl('g', { cursor: 'pointer', role: 'tab', tabindex: '0' }, segG);
    svgEl(
      'rect',
      { x: sx, y: 0, width: segW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      act.label,
      {
        x: sx + segW / 2,
        y: pillH / 2 + 5.5,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 15,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      itemG
    );
    segLabels.set(act.id, txt);

    itemG.addEventListener('pointerenter', () => {
      if (currentAct !== act.id) txt.setAttribute('fill', colors.textPrimary);
    });
    itemG.addEventListener('pointerleave', () => {
      if (currentAct !== act.id) txt.setAttribute('fill', colors.textMuted);
    });
    itemG.addEventListener('click', () => onSelectActivation(act.id));
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectActivation(act.id);
      }
    });
  });

  // Right: Quiet Reset Cuts Pill aligned cleanly with Hidden Space right edge (x = 1764)
  createSvgPillButton(group, {
    x: 1652,
    y: 44,
    width: 112,
    height: 36,
    label: 'Reset Cuts',
    tone: 'outline',
    fontSize: 13.5,
    onClick: onReset,
  });

  return {
    group,
    update(act: ActivationId) {
      if (act === currentAct) return;
      currentAct = act;
      const idx = ACTIVATIONS.findIndex((a) => a.id === act);
      gsap.to(activePill, {
        attr: { x: 4 + idx * segW },
        duration: 0.24,
        ease: 'power3.out',
        overwrite: 'auto',
      });
      for (const a of ACTIVATIONS) {
        const el = segLabels.get(a.id);
        if (el) el.setAttribute('fill', a.id === act ? '#FFFFFF' : colors.textMuted);
      }
    },
  };
}

// ── Pure Axes Builders (x₁ × x₂ Input Space & h₁ × h₂ Hidden Space) ─────────

function buildPureInputAxes(parent: Element, rect: PlotRect): SVGGElement {
  const g = svgEl('g', { class: 'sf-input-axes', 'pointer-events': 'none' }, parent);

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

  // Crisp left & bottom axes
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

  const ticks = [-1, -0.5, 0, 0.5, 1];
  for (const tv of ticks) {
    const px = uvToPx(rect, tv, 0).x;
    svgEl(
      'line',
      {
        x1: px.toFixed(1),
        y1: rect.oy,
        x2: px.toFixed(1),
        y2: rect.oy + 6,
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      g
    );
    svgText(
      formatTickNum(tv),
      {
        x: px.toFixed(1),
        y: rect.oy + 22,
        'text-anchor': 'middle',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      g
    );

    const py = uvToPx(rect, 0, tv).y;
    svgEl(
      'line',
      {
        x1: rect.ox - 6,
        y1: py.toFixed(1),
        x2: rect.ox,
        y2: py.toFixed(1),
        stroke: tv === 0 ? colors.textMuted : colors.axisLine,
        'stroke-width': tv === 0 ? 1.6 : 1.3,
      },
      g
    );
    svgText(
      formatTickNum(tv),
      {
        x: rect.ox - 12,
        y: (py + 4.2).toFixed(1),
        'text-anchor': 'end',
        fill: tv === 0 ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.2,
        'font-weight': tv === 0 ? 600 : 500,
      },
      g
    );
  }

  // Bottom axis label: x₁
  svgText(
    'x₁',
    {
      x: rect.cx.toFixed(1),
      y: (rect.oy + 49).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    g
  );

  // Left axis label: x₂
  svgText(
    'x₂',
    {
      x: (rect.ox - 54).toFixed(1),
      y: (rect.cy + 5).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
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
  const group = svgEl('g', { class: 'sf-hidden-axes', 'pointer-events': 'none' }, parent);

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

  // Bottom title: cobalt h₁ = φ(z₁)
  const h1LabelG = svgEl(
    'g',
    { transform: `translate(${rect.cx.toFixed(1)}, ${(rect.oy + 48).toFixed(1)})` },
    group
  );
  svgEl('circle', { cx: -52, cy: -4, r: 4.5, fill: colors.cobalt }, h1LabelG);
  svgText(
    'h₁ = φ(z₁)',
    {
      x: -40,
      y: 1,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
    },
    h1LabelG
  );

  // Left title: violet h₂ = φ(z₂)
  const h2LabelG = svgEl(
    'g',
    {
      transform: `translate(${(rect.ox - 58).toFixed(1)}, ${rect.cy.toFixed(1)}) rotate(-90)`,
    },
    group
  );
  svgEl('circle', { cx: -52, cy: -4, r: 4.5, fill: VIOLET }, h2LabelG);
  svgText(
    'h₂ = φ(z₂)',
    {
      x: -40,
      y: 1,
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 15,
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

// ── Reusable Draggable Cut Component (h₁ Cobalt / h₂ Violet) ─────────────────

interface DraggableCutHandle {
  group: SVGGElement;
  update(cut: CutHandles, weights: HiddenNeuronWeights): void;
}

function createDraggableCut(opts: {
  svg: SVGSVGElement;
  parent: Element;
  rect: PlotRect;
  label: 'h₁' | 'h₂';
  color: string;
  softFill: string;
  getCut: () => CutHandles;
  onChange: (next: CutHandles) => void;
  onDragState?: (dragging: boolean) => void;
}): DraggableCutHandle {
  const { svg, parent, rect, label, color, softFill, getCut, onChange, onDragState } = opts;

  const group = svgEl('g', { class: `sf-cut-${label}` }, parent);

  // Subtle white halo keeps cuts razor-legible over dense colors
  const haloLine = svgEl(
    'line',
    {
      stroke: '#FFFFFF',
      'stroke-width': 5.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.8,
      'pointer-events': 'none',
    },
    group
  );

  const ticksPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: color,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.48,
      'pointer-events': 'none',
    },
    group
  );

  const lineEl = svgEl(
    'line',
    {
      stroke: color,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    },
    group
  );

  const hitLine = svgEl(
    'line',
    {
      stroke: 'transparent',
      'stroke-width': 20,
      cursor: 'grab',
    },
    group
  );

  // Floating pill tag near line end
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

  const makeHandle = () => {
    const hg = svgEl('g', { cursor: 'grab' }, group);
    const halo = svgEl('circle', { cx: 0, cy: 0, r: 16, fill: softFill, opacity: 0 }, hg);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 8.2,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 2.5,
      },
      hg
    );
    svgEl('circle', { cx: 0, cy: 0, r: 2.5, fill: color }, hg);
    const hit = svgEl('circle', { cx: 0, cy: 0, r: 21, fill: 'transparent' }, hg);
    return { hg, halo, hit };
  };

  const hA = makeHandle();
  const hB = makeHandle();

  let dragMode: null | {
    part: 'p1' | 'p2' | 'line';
    startUV: Vec2;
    origCut: CutHandles;
    fallbackDir: Vec2;
  } = null;

  const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const orig = cloneCut(getCut());
    const du = orig.p2.u - orig.p1.u;
    const dv = orig.p2.v - orig.p1.v;
    const len = Math.hypot(du, dv) || 1;

    dragMode = {
      part,
      startUV: pxToUV(rect, pt.x, pt.y),
      origCut: orig,
      fallbackDir: part === 'p1' ? { u: -du / len, v: -dv / len } : { u: du / len, v: dv / len },
    };

    try {
      (targetEl as Element).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState?.(true);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const moveDrag = (e: PointerEvent) => {
    if (!dragMode) return;
    const pt = clientToSvg(svg, e.clientX, e.clientY);
    if (!pt) return;
    const curUV = pxToUV(rect, pt.x, pt.y);

    if (dragMode.part === 'line') {
      onChange(
        translateCutUV(
          dragMode.origCut,
          curUV.u - dragMode.startUV.u,
          curUV.v - dragMode.startUV.v
        )
      );
    } else if (dragMode.part === 'p1') {
      const nextP1 = constrainHandleUV(curUV, dragMode.origCut.p2, dragMode.fallbackDir);
      onChange({
        p1: nextP1,
        p2: { ...dragMode.origCut.p2 },
        sideSign: dragMode.origCut.sideSign,
      });
    } else {
      const nextP2 = constrainHandleUV(curUV, dragMode.origCut.p1, dragMode.fallbackDir);
      onChange({
        p1: { ...dragMode.origCut.p1 },
        p2: nextP2,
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
    onDragState?.(false);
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
        gsap.to(halo, { opacity: 0.9, duration: 0.15, overwrite: 'auto' });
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
      }

      const p1 = uvToPx(rect, cut.p1.u, cut.p1.v);
      const p2 = uvToPx(rect, cut.p2.u, cut.p2.v);
      setTransform(hA.hg, p1.x, p1.y, 1);
      setTransform(hB.hg, p2.x, p2.y, 1);
    },
  };
}

// ── Bidirectional Hover Inspection Overlays ──────────────────────────────────

interface HoverState {
  u: number;
  v: number;
  source: 'input' | 'hidden';
  collapsedH1: boolean;
  collapsedH2: boolean;
}

interface PillLabel {
  group: SVGGElement;
  bg: SVGRectElement;
  text: SVGTextElement;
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
      fill: 'rgba(255, 255, 255, 0.94)',
      stroke: color,
      'stroke-opacity': 0.35,
      'stroke-width': 1,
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
    group,
    bg,
    text,
    set(x, y, label, minX, maxX, minY, maxY) {
      text.textContent = label;
      const w = Math.max(44, label.length * 7.2 + 12);
      bg.setAttribute('x', (-w * 0.5).toFixed(1));
      bg.setAttribute('width', w.toFixed(1));
      const cx = clamp(x, minX + w * 0.5 + 4, maxX - w * 0.5 - 4);
      const cy = clamp(y, minY + 14, maxY - 14);
      setTransform(group, cx, cy, 1);
    },
  };
}

interface InputHoverLayer {
  update(ev: PureSpaceEval, hover: HoverState | null, actTo: ActivationId, actT: number): void;
}

function createInputHoverLayer(parent: Element, rect: PlotRect): InputHoverLayer {
  const group = svgEl('g', { class: 'sf-input-hover', 'pointer-events': 'none' }, parent);

  // Subtle collapsed-preimage overlay (only visible when hovering a ReLU crease/origin on Hidden Space)
  const preimagePoly = svgEl(
    'path',
    {
      fill: 'rgba(17, 17, 20, 0.085)',
      stroke: colors.textPrimary,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 4',
      'stroke-opacity': 0.55,
    },
    group
  );
  const preimageSeg = svgEl(
    'line',
    {
      stroke: colors.textPrimary,
      'stroke-width': 3,
      'stroke-dasharray': '6 5',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.72,
    },
    group
  );

  // Perpendicular ruler dashes to h1 & h2
  const dashH1Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.8 },
    group
  );
  const dashH1 = svgEl(
    'line',
    {
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    group
  );
  const footH1 = svgEl(
    'circle',
    { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const dashH2Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.8 },
    group
  );
  const dashH2 = svgEl(
    'line',
    {
      stroke: VIOLET,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    group
  );
  const footH2 = svgEl(
    'circle',
    { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const pillH1 = createPillLabel(group, colors.cobalt);
  const pillH2 = createPillLabel(group, VIOLET);

  // Inspected point marker
  const markerG = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, markerG);
  const coreDot = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, markerG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 },
    markerG
  );

  group.style.display = 'none';

  return {
    update(ev, hover, actTo, actT) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const ptPx = uvToPx(rect, hover.u, hover.v);
      setTransform(markerG, ptPx.x, ptPx.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      // Perpendicular foot to h₁
      const f1 = perpendicularFootUV(hover.u, hover.v, ev.h1);
      const f1Px = uvToPx(rect, f1.foot.u, f1.foot.v);
      for (const l of [dashH1Halo, dashH1]) {
        l.setAttribute('x1', ptPx.x.toFixed(1));
        l.setAttribute('y1', ptPx.y.toFixed(1));
        l.setAttribute('x2', f1Px.x.toFixed(1));
        l.setAttribute('y2', f1Px.y.toFixed(1));
      }
      footH1.setAttribute('cx', f1Px.x.toFixed(1));
      footH1.setAttribute('cy', f1Px.y.toFixed(1));
      pillH1.set(
        (ptPx.x + f1Px.x) * 0.5,
        (ptPx.y + f1Px.y) * 0.5 - 14,
        `z₁ ${formatSigned(m.z1, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

      // Perpendicular foot to h₂
      const f2 = perpendicularFootUV(hover.u, hover.v, ev.h2);
      const f2Px = uvToPx(rect, f2.foot.u, f2.foot.v);
      for (const l of [dashH2Halo, dashH2]) {
        l.setAttribute('x1', ptPx.x.toFixed(1));
        l.setAttribute('y1', ptPx.y.toFixed(1));
        l.setAttribute('x2', f2Px.x.toFixed(1));
        l.setAttribute('y2', f2Px.y.toFixed(1));
      }
      footH2.setAttribute('cx', f2Px.x.toFixed(1));
      footH2.setAttribute('cy', f2Px.y.toFixed(1));
      pillH2.set(
        (ptPx.x + f2Px.x) * 0.5,
        (ptPx.y + f2Px.y) * 0.5 + 15,
        `z₂ ${formatSigned(m.z2, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

      // Collapsed ReLU preimage highlight (only when hovering Hidden Space on a collapsed crease/origin)
      const showCollapsed =
        hover.source === 'hidden' &&
        actTo === 'relu' &&
        actT > 0.92 &&
        (hover.collapsedH1 || hover.collapsedH2);

      if (showCollapsed && hover.collapsedH1 && hover.collapsedH2) {
        const poly = getCollapsedOriginPreimage(ev.h1, ev.h2);
        if (poly.length >= 3) {
          const d =
            poly
              .map((v, i) => {
                const p = uvToPx(rect, v.u, v.v);
                return `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
              })
              .join(' ') + ' Z';
          preimagePoly.setAttribute('d', d);
          preimagePoly.style.display = '';
        } else {
          preimagePoly.style.display = 'none';
        }
        preimageSeg.style.display = 'none';
      } else if (showCollapsed) {
        preimagePoly.style.display = 'none';
        const seg = hover.collapsedH1
          ? getCollapsedAxisPreimage(ev.h2, m.a2, ev.h1)
          : getCollapsedAxisPreimage(ev.h1, m.a1, ev.h2);
        if (seg) {
          const a = uvToPx(rect, seg[0].u, seg[0].v);
          const b = uvToPx(rect, seg[1].u, seg[1].v);
          preimageSeg.setAttribute('x1', a.x.toFixed(1));
          preimageSeg.setAttribute('y1', a.y.toFixed(1));
          preimageSeg.setAttribute('x2', b.x.toFixed(1));
          preimageSeg.setAttribute('y2', b.y.toFixed(1));
          preimageSeg.setAttribute('stroke', hover.collapsedH1 ? colors.cobalt : VIOLET);
          preimageSeg.style.display = '';
        } else {
          preimageSeg.style.display = 'none';
        }
      } else {
        preimagePoly.style.display = 'none';
        preimageSeg.style.display = 'none';
      }
    },
  };
}

interface HiddenHoverLayer {
  update(ev: PureSpaceEval, hover: HoverState | null): void;
}

function createHiddenHoverLayer(parent: Element, rect: PlotRect): HiddenHoverLayer {
  const group = svgEl('g', { class: 'sf-hidden-hover', 'pointer-events': 'none' }, parent);

  const dropXHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.8 },
    group
  );
  const dropX = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    group
  );
  const dropYHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.8 },
    group
  );
  const dropY = svgEl(
    'line',
    { stroke: VIOLET, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    group
  );

  const tickX = svgEl(
    'circle',
    { r: 3.8, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );
  const tickY = svgEl(
    'circle',
    { r: 3.8, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.2 },
    group
  );

  const pillX = createPillLabel(group, colors.cobalt);
  const pillY = createPillLabel(group, VIOLET);

  const markerG = svgEl('g', {}, group);
  svgEl('circle', { cx: 0, cy: 0, r: 10.5, fill: 'rgba(255,255,255,0.92)' }, markerG);
  const coreDot = svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.textPrimary }, markerG);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 8.8, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2 },
    markerG
  );

  group.style.display = 'none';

  return {
    update(ev, hover) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const p = hiddenToPx(rect, ev.bounds, m.a1, m.a2);
      setTransform(markerG, p.x, p.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      // Vertical drop to h₁ axis
      for (const l of [dropXHalo, dropX]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', p.x.toFixed(1));
        l.setAttribute('y2', rect.oy.toFixed(1));
      }
      tickX.setAttribute('cx', p.x.toFixed(1));
      tickX.setAttribute('cy', rect.oy.toFixed(1));
      pillX.set(p.x, rect.oy - 16, m.a1.toFixed(2), rect.ox, rect.xEnd, rect.yTop, rect.oy);

      // Horizontal drop to h₂ axis
      for (const l of [dropYHalo, dropY]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', rect.ox.toFixed(1));
        l.setAttribute('y2', p.y.toFixed(1));
      }
      tickY.setAttribute('cx', rect.ox.toFixed(1));
      tickY.setAttribute('cy', p.y.toFixed(1));
      pillY.set(rect.ox + 34, p.y - 14, m.a2.toFixed(2), rect.ox, rect.xEnd, rect.yTop, rect.oy);
    },
  };
}

// ── Shared Mesh & Crease Helpers ─────────────────────────────────────────────

function buildStaticInputGrid(parent: Element, rect: PlotRect, strokeColor: string): SVGGElement {
  const g = svgEl('g', { 'pointer-events': 'none' }, parent);
  for (let i = 1; i < 10; i++) {
    const val = -1 + (2 * i) / 10;
    const x = uvToPx(rect, val, 0).x;
    const y = uvToPx(rect, 0, val).y;
    const isZero = i === 5;
    svgEl(
      'line',
      {
        x1: x.toFixed(1),
        y1: rect.yTop,
        x2: x.toFixed(1),
        y2: rect.oy,
        stroke: isZero ? '#E2E2EC' : strokeColor,
        'stroke-width': isZero ? 1.2 : 1,
      },
      g
    );
    svgEl(
      'line',
      {
        x1: rect.ox,
        y1: y.toFixed(1),
        x2: rect.xEnd,
        y2: y.toFixed(1),
        stroke: isZero ? '#E2E2EC' : strokeColor,
        'stroke-width': isZero ? 1.2 : 1,
      },
      g
    );
  }
  return g;
}

function createWarpedMeshPool(parent: Element, strokeColor: string): SVGPathElement[] {
  const g = svgEl('g', { 'pointer-events': 'none' }, parent);
  const els: SVGPathElement[] = [];
  for (let i = 0; i < 22; i++) {
    els.push(
      svgEl(
        'path',
        {
          fill: 'none',
          stroke: strokeColor,
          'stroke-width': 1.05,
          'stroke-linejoin': 'round',
        },
        g
      )
    );
  }
  return els;
}

function updateWarpedMeshPool(
  meshEls: SVGPathElement[],
  ev: PureSpaceEval,
  hiddenRect: PlotRect
): void {
  for (let i = 0; i < ev.mesh.length; i++) {
    const line = ev.mesh[i];
    const parts: string[] = [];
    for (let j = 0; j < line.hiddenPts.length; j++) {
      const hp = line.hiddenPts[j];
      const p = hiddenToPx(hiddenRect, ev.bounds, hp.x, hp.y);
      parts.push(`${j === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    meshEls[i].setAttribute('d', parts.join(' '));
  }
}

interface CreaseOverlay {
  update(ev: PureSpaceEval): void;
}

function createHiddenCreaseOverlay(parent: Element, hiddenRect: PlotRect): CreaseOverlay {
  const g = svgEl('g', { 'pointer-events': 'none' }, parent);

  const halo1 = svgEl(
    'path',
    {
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 5.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.78,
    },
    g
  );
  const crease1 = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.9,
    },
    g
  );
  const halo2 = svgEl(
    'path',
    {
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 5.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.78,
    },
    g
  );
  const crease2 = svgEl(
    'path',
    {
      fill: 'none',
      stroke: VIOLET,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.9,
    },
    g
  );

  const toPath = (pts: Point2D[], bounds: HiddenViewBounds): string => {
    if (pts.length < 2) return '';
    const parts: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = hiddenToPx(hiddenRect, bounds, pts[i].x, pts[i].y);
      parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return parts.join(' ');
  };

  return {
    update(ev) {
      const d1 = toPath(ev.creaseH1.hiddenPts, ev.bounds);
      halo1.setAttribute('d', d1);
      crease1.setAttribute('d', d1);
      const d2 = toPath(ev.creaseH2.hiddenPts, ev.bounds);
      halo2.setAttribute('d', d2);
      crease2.setAttribute('d', d2);
    },
  };
}

// ── Pattern Renderer Interface (Pluggable into Locked Dual Planes) ───────────

interface PatternRenderer {
  inGroup: SVGGElement;
  hidGroup: SVGGElement;
  render(ev: PureSpaceEval, actFrom: ActivationId, actTo: ActivationId, actT: number): void;
  destroy(): void;
}

// ═════════════════════════════════════════════════════════════════════════════
// PATTERN A — Dense Uniform Gradient Dot Field (`gradient-dots`)
// ═════════════════════════════════════════════════════════════════════════════

interface UniformDotSpec {
  u: number;
  v: number;
  color: string;
}

const DOT_GRID_N = 19; // 19 × 19 = 361 crisp points
const UNIFORM_DOTS: readonly UniformDotSpec[] = (() => {
  const arr: UniformDotSpec[] = [];
  const bound = 0.9;
  for (let iy = 0; iy < DOT_GRID_N; iy++) {
    const v = -bound + (2 * bound * iy) / (DOT_GRID_N - 1);
    for (let ix = 0; ix < DOT_GRID_N; ix++) {
      const u = -bound + (2 * bound * ix) / (DOT_GRID_N - 1);
      arr.push({ u, v, color: spatialColorHex(u, v) });
    }
  }
  return arr;
})();

function createGradientDotsPattern(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
): PatternRenderer {
  const inGroup = svgEl('g', { class: 'sf-pat-dots-in', 'pointer-events': 'none' }, inParent);
  const hidGroup = svgEl('g', { class: 'sf-pat-dots-hid', 'pointer-events': 'none' }, hidParent);

  // Whisper-light coordinate mesh underneath dots
  buildStaticInputGrid(inGroup, inputRect, colors.gridLine);
  const meshEls = createWarpedMeshPool(hidGroup, '#EAEAF2');

  // Input Space: static 361 colored dots
  const inDotsG = svgEl('g', {}, inGroup);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    const p = uvToPx(inputRect, d.u, d.v);
    svgEl(
      'circle',
      {
        cx: p.x.toFixed(1),
        cy: p.y.toFixed(1),
        r: 4.6,
        fill: d.color,
        'fill-opacity': 0.92,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      inDotsG
    );
  }

  // Hidden Space: pooled 361 colored dots (zero DOM alloc on render!)
  const hidDotsG = svgEl('g', {}, hidGroup);
  const hidDotEls: SVGCircleElement[] = new Array(UNIFORM_DOTS.length);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    hidDotEls[i] = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 4.6,
        fill: d.color,
        'fill-opacity': 0.86,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      hidDotsG
    );
  }

  const creases = createHiddenCreaseOverlay(hidGroup, hiddenRect);

  return {
    inGroup,
    hidGroup,
    render(ev) {
      updateWarpedMeshPool(meshEls, ev, hiddenRect);
      creases.update(ev);

      const { h1, h2, bounds, evalPhi } = ev;
      const w11 = h1.w1;
      const w12 = h1.w2;
      const b1 = h1.b;
      const w21 = h2.w1;
      const w22 = h2.w2;
      const b2 = h2.b;
      const minX = bounds.cx - bounds.half;
      const maxY = bounds.cy + bounds.half;
      const invSpan = 1 / (2 * bounds.half);
      const ox = hiddenRect.ox;
      const yTop = hiddenRect.yTop;
      const rw = hiddenRect.w;
      const rh = hiddenRect.h;

      for (let i = 0; i < UNIFORM_DOTS.length; i++) {
        const d = UNIFORM_DOTS[i];
        const a1 = evalPhi(w11 * d.u + w12 * d.v + b1);
        const a2 = evalPhi(w21 * d.u + w22 * d.v + b2);
        const px = ox + (a1 - minX) * invSpan * rw;
        const py = yTop + (maxY - a2) * invSpan * rh;
        const el = hidDotEls[i];
        el.setAttribute('cx', px.toFixed(1));
        el.setAttribute('cy', py.toFixed(1));
      }
    },
    destroy() {
      inGroup.remove();
      hidGroup.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// PATTERN B — Folded Ribbon Sheet (`folded-sheets`)
// ═════════════════════════════════════════════════════════════════════════════

interface SheetTileSpec {
  quad: [Vec2, Vec2, Vec2, Vec2];
  color: string;
  strokeColor: string;
}

const SHEET_N = 16; // 16 × 16 = 256 continuous tiles
const SHEET_BOUND = 0.96;
const SHEET_TILES: readonly SheetTileSpec[] = (() => {
  const tiles: SheetTileSpec[] = [];
  const step = (2 * SHEET_BOUND) / SHEET_N;
  for (let iy = 0; iy < SHEET_N; iy++) {
    const v0 = -SHEET_BOUND + iy * step;
    const v1 = v0 + step;
    const vc = (v0 + v1) * 0.5;
    for (let ix = 0; ix < SHEET_N; ix++) {
      const u0 = -SHEET_BOUND + ix * step;
      const u1 = u0 + step;
      const uc = (u0 + u1) * 0.5;
      const checker = (ix + iy) % 2 === 0 ? 0.032 : -0.032;
      tiles.push({
        quad: [
          { u: u0, v: v0 },
          { u: u1, v: v0 },
          { u: u1, v: v1 },
          { u: u0, v: v1 },
        ],
        color: spatialColorHex(uc, vc, checker),
        strokeColor: spatialColorHex(uc, vc, -0.04),
      });
    }
  }
  return tiles;
})();

function createFoldedSheetsPattern(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
): PatternRenderer {
  const inGroup = svgEl('g', { class: 'sf-pat-sheet-in', 'pointer-events': 'none' }, inParent);
  const hidGroup = svgEl('g', { class: 'sf-pat-sheet-hid', 'pointer-events': 'none' }, hidParent);

  // Input Space: static 16 × 16 translucent checker-gradient sheet
  for (let i = 0; i < SHEET_TILES.length; i++) {
    const t = SHEET_TILES[i];
    const tl = uvToPx(inputRect, t.quad[3].u, t.quad[3].v);
    const br = uvToPx(inputRect, t.quad[1].u, t.quad[1].v);
    svgEl(
      'rect',
      {
        x: tl.x.toFixed(1),
        y: tl.y.toFixed(1),
        width: (br.x - tl.x).toFixed(1),
        height: (br.y - tl.y).toFixed(1),
        fill: t.color,
        'fill-opacity': 0.58,
        stroke: '#FFFFFF',
        'stroke-width': 1,
        'stroke-opacity': 0.85,
      },
      inGroup
    );
  }

  // Hidden Space: pooled 256 warped tiles (split cleanly along ReLU creases!)
  const tileLayer = svgEl('g', {}, hidGroup);
  const tileEls: SVGPathElement[] = new Array(SHEET_TILES.length);
  for (let i = 0; i < SHEET_TILES.length; i++) {
    tileEls[i] = svgEl(
      'path',
      {
        fill: SHEET_TILES[i].color,
        'fill-opacity': 0.62,
        stroke: '#FFFFFF',
        'stroke-width': 0.9,
        'stroke-opacity': 0.72,
        'stroke-linejoin': 'round',
      },
      tileLayer
    );
  }

  // Folded-edge colored ribbon layer (shows where collapsed ReLU sheets flattened onto the axes!)
  const collapsedLayer = svgEl('g', {}, hidGroup);
  const collapsedStrokeEls: SVGPathElement[] = new Array(SHEET_TILES.length);
  for (let i = 0; i < SHEET_TILES.length; i++) {
    collapsedStrokeEls[i] = svgEl(
      'path',
      {
        fill: 'none',
        stroke: SHEET_TILES[i].strokeColor,
        'stroke-width': 4.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.55,
      },
      collapsedLayer
    );
  }

  // Subtle folded origin jewel when double-negative sheet collapses to (0, 0)
  const originJewel = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 7.5,
      fill: SPATIAL_CORNER_COLORS.sw,
      'fill-opacity': 0.88,
      stroke: '#FFFFFF',
      'stroke-width': 2,
      opacity: 0,
    },
    hidGroup
  );

  const creases = createHiddenCreaseOverlay(hidGroup, hiddenRect);

  return {
    inGroup,
    hidGroup,
    render(ev, actFrom, actTo, actT) {
      creases.update(ev);

      const { h1, h2, bounds, evalPhi } = ev;
      const minX = bounds.cx - bounds.half;
      const maxY = bounds.cy + bounds.half;
      const invSpan = 1 / (2 * bounds.half);
      const ox = hiddenRect.ox;
      const yTop = hiddenRect.yTop;
      const rw = hiddenRect.w;
      const rh = hiddenRect.h;

      const mapUV = (u: number, v: number): Point2D => {
        const a1 = evalPhi(h1.w1 * u + h1.w2 * v + h1.b);
        const a2 = evalPhi(h2.w1 * u + h2.w2 * v + h2.b);
        return {
          x: ox + (a1 - minX) * invSpan * rw,
          y: yTop + (maxY - a2) * invSpan * rh,
        };
      };

      const reluWeight =
        actTo === 'relu' ? actT : actFrom === 'relu' ? 1 - actT : 0;

      let hasDoubleCollapsed = false;
      let originSumU = 0;
      let originSumV = 0;
      let originCount = 0;

      for (let i = 0; i < SHEET_TILES.length; i++) {
        const tile = SHEET_TILES[i];
        const pieces = splitQuadByCreases(tile.quad, h1, h2);
        const openParts: string[] = [];
        const collapsedParts: string[] = [];

        for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
          const poly = pieces[pIdx];
          if (poly.length < 3) continue;

          // Compute centroid to detect ReLU-collapsed pieces cleanly
          let cu = 0;
          let cv = 0;
          for (let k = 0; k < poly.length; k++) {
            cu += poly[k].u;
            cv += poly[k].v;
          }
          cu /= poly.length;
          cv /= poly.length;

          const z1c = h1.w1 * cu + h1.w2 * cv + h1.b;
          const z2c = h2.w1 * cu + h2.w2 * cv + h2.b;
          const neg1 = z1c < -1e-4;
          const neg2 = z2c < -1e-4;

          if (reluWeight > 0.65 && neg1 && neg2) {
            hasDoubleCollapsed = true;
            originSumU += cu;
            originSumV += cv;
            originCount++;
            continue;
          }

          let dPiece = '';
          for (let k = 0; k < poly.length; k++) {
            const sp = mapUV(poly[k].u, poly[k].v);
            dPiece += `${k === 0 ? 'M' : 'L'} ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} `;
          }
          dPiece += 'Z';

          if (reluWeight > 0.65 && (neg1 || neg2)) {
            collapsedParts.push(dPiece);
          } else {
            openParts.push(dPiece);
          }
        }

        tileEls[i].setAttribute('d', openParts.join(' '));
        const colEl = collapsedStrokeEls[i];
        if (collapsedParts.length > 0) {
          colEl.setAttribute('d', collapsedParts.join(' '));
          colEl.setAttribute('stroke-opacity', (0.48 * reluWeight).toFixed(2));
        } else {
          colEl.setAttribute('d', '');
        }
      }

      if (hasDoubleCollapsed && reluWeight > 0.5 && originCount > 0) {
        const z0 = hiddenToPx(hiddenRect, bounds, 0, 0);
        originJewel.setAttribute('cx', z0.x.toFixed(1));
        originJewel.setAttribute('cy', z0.y.toFixed(1));
        originJewel.setAttribute(
          'fill',
          spatialColorHex(originSumU / originCount, originSumV / originCount)
        );
        originJewel.setAttribute('opacity', clamp((reluWeight - 0.5) * 2, 0, 1).toFixed(2));
      } else {
        originJewel.setAttribute('opacity', '0');
      }
    },
    destroy() {
      inGroup.remove();
      hidGroup.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// PATTERN C — Geometric Motif Atlas (`geometric-atlas`)
// ═════════════════════════════════════════════════════════════════════════════

interface AtlasCurveSpec {
  pts: Vec2[];
  closed: boolean;
  stroke: string;
  strokeWidth: number;
  strokeOpacity: number;
  fill?: string;
  fillOpacity?: number;
}

function sampleSegmentUV(a: Vec2, b: Vec2, steps: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({ u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t) });
  }
  return pts;
}

function sampleArcUV(r: number, startRad: number, endRad: number, steps: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const ang = lerp(startRad, endRad, i / steps);
    pts.push({ u: Math.cos(ang) * r, v: Math.sin(ang) * r });
  }
  return pts;
}

function samplePolygonBoundaryUV(verts: Vec2[], perEdge = 8): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    for (let s = 0; s < perEdge; s++) {
      const t = s / perEdge;
      pts.push({ u: lerp(a.u, b.u, t), v: lerp(a.v, b.v, t) });
    }
  }
  pts.push(verts[0]);
  return pts;
}

function buildAtlasSpecs(): {
  curves: AtlasCurveSpec[];
  x1Spine: Vec2[];
  x2Spine: Vec2[];
} {
  const curves: AtlasCurveSpec[] = [];
  const B = 0.9;

  // 1) Outer square calibration frame (8 colored half-edges matching 4 corners)
  const borderEdges: Array<[Vec2, Vec2, string]> = [
    [{ u: -B, v: B }, { u: 0, v: B }, SPATIAL_CORNER_COLORS.nw],
    [{ u: 0, v: B }, { u: B, v: B }, SPATIAL_CORNER_COLORS.ne],
    [{ u: B, v: B }, { u: B, v: 0 }, SPATIAL_CORNER_COLORS.ne],
    [{ u: B, v: 0 }, { u: B, v: -B }, SPATIAL_CORNER_COLORS.se],
    [{ u: B, v: -B }, { u: 0, v: -B }, SPATIAL_CORNER_COLORS.se],
    [{ u: 0, v: -B }, { u: -B, v: -B }, SPATIAL_CORNER_COLORS.sw],
    [{ u: -B, v: -B }, { u: -B, v: 0 }, SPATIAL_CORNER_COLORS.sw],
    [{ u: -B, v: 0 }, { u: -B, v: B }, SPATIAL_CORNER_COLORS.nw],
  ];
  for (const [a, b, stroke] of borderEdges) {
    curves.push({
      pts: sampleSegmentUV(a, b, 14),
      closed: false,
      stroke,
      strokeWidth: 2.1,
      strokeOpacity: 0.62,
    });
  }

  // 2) Three concentric calibration circles split into 4 quadrant arcs
  const ringSpecs = [
    { r: 0.28, sw: 1.9, op: 0.78 },
    { r: 0.56, sw: 2.2, op: 0.86 },
    { r: 0.84, sw: 2.5, op: 0.92 },
  ];
  const quadArcs: Array<[number, number, string]> = [
    [0, Math.PI * 0.5, SPATIAL_CORNER_COLORS.ne],
    [Math.PI * 0.5, Math.PI, SPATIAL_CORNER_COLORS.nw],
    [Math.PI, Math.PI * 1.5, SPATIAL_CORNER_COLORS.sw],
    [Math.PI * 1.5, Math.PI * 2, SPATIAL_CORNER_COLORS.se],
  ];
  for (const ring of ringSpecs) {
    for (const [a0, a1, stroke] of quadArcs) {
      curves.push({
        pts: sampleArcUV(ring.r, a0, a1, 22),
        closed: false,
        stroke,
        strokeWidth: ring.sw,
        strokeOpacity: ring.op,
      });
    }
  }

  // 3) Four deformable quadrant landmark shapes at (±0.48, ±0.48)
  const L = 0.48;
  const R = 0.14;

  // NW: Teal Square
  curves.push({
    pts: samplePolygonBoundaryUV(
      [
        { u: -L - R * 0.88, v: L - R * 0.88 },
        { u: -L + R * 0.88, v: L - R * 0.88 },
        { u: -L + R * 0.88, v: L + R * 0.88 },
        { u: -L - R * 0.88, v: L + R * 0.88 },
      ],
      8
    ),
    closed: true,
    stroke: SPATIAL_CORNER_COLORS.nw,
    strokeWidth: 2.3,
    strokeOpacity: 0.95,
    fill: SPATIAL_CORNER_COLORS.nw,
    fillOpacity: 0.22,
  });

  // NE: Amber Circle
  const neCircle: Vec2[] = [];
  for (let i = 0; i <= 32; i++) {
    const ang = (i / 32) * Math.PI * 2;
    neCircle.push({ u: L + Math.cos(ang) * R, v: L + Math.sin(ang) * R });
  }
  curves.push({
    pts: neCircle,
    closed: true,
    stroke: SPATIAL_CORNER_COLORS.ne,
    strokeWidth: 2.3,
    strokeOpacity: 0.95,
    fill: SPATIAL_CORNER_COLORS.ne,
    fillOpacity: 0.22,
  });

  // SE: Coral-Rose Triangle
  curves.push({
    pts: samplePolygonBoundaryUV(
      [
        { u: L, v: -L + R * 1.05 },
        { u: L + R * 0.95, v: -L - R * 0.78 },
        { u: L - R * 0.95, v: -L - R * 0.78 },
      ],
      10
    ),
    closed: true,
    stroke: SPATIAL_CORNER_COLORS.se,
    strokeWidth: 2.3,
    strokeOpacity: 0.95,
    fill: SPATIAL_CORNER_COLORS.se,
    fillOpacity: 0.22,
  });

  // SW: Indigo Diamond
  curves.push({
    pts: samplePolygonBoundaryUV(
      [
        { u: -L, v: -L + R * 1.08 },
        { u: -L + R * 1.08, v: -L },
        { u: -L, v: -L - R * 1.08 },
        { u: -L - R * 1.08, v: -L },
      ],
      8
    ),
    closed: true,
    stroke: SPATIAL_CORNER_COLORS.sw,
    strokeWidth: 2.3,
    strokeOpacity: 0.95,
    fill: SPATIAL_CORNER_COLORS.sw,
    fillOpacity: 0.22,
  });

  const x1Spine = sampleSegmentUV({ u: -B, v: 0 }, { u: B, v: 0 }, 28);
  const x2Spine = sampleSegmentUV({ u: 0, v: -B }, { u: 0, v: B }, 28);

  return { curves, x1Spine, x2Spine };
}

const ATLAS_DATA = buildAtlasSpecs();

function buildArrowHeadPath(tip: Point2D, prev: Point2D, size = 9): string {
  const dx = tip.x - prev.x;
  const dy = tip.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 1.2) return '';
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const leftX = tip.x - ux * size + px * (size * 0.56);
  const leftY = tip.y - uy * size + py * (size * 0.56);
  const rightX = tip.x - ux * size - px * (size * 0.56);
  const rightY = tip.y - uy * size - py * (size * 0.56);
  return `M ${leftX.toFixed(1)} ${leftY.toFixed(1)} L ${tip.x.toFixed(1)} ${tip.y.toFixed(1)} L ${rightX.toFixed(1)} ${rightY.toFixed(1)}`;
}

function createGeometricAtlasPattern(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
): PatternRenderer {
  const inGroup = svgEl('g', { class: 'sf-pat-atlas-in', 'pointer-events': 'none' }, inParent);
  const hidGroup = svgEl('g', { class: 'sf-pat-atlas-hid', 'pointer-events': 'none' }, hidParent);

  // Crisp gallery reference grid
  buildStaticInputGrid(inGroup, inputRect, '#EFEFF5');
  const meshEls = createWarpedMeshPool(hidGroup, '#E4E4EE');

  const ptsToInputD = (pts: Vec2[], closed: boolean): string => {
    const parts: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = uvToPx(inputRect, pts[i].u, pts[i].v);
      parts.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return closed ? parts.join(' ') + ' Z' : parts.join(' ');
  };

  // Input Space static geometric motif
  for (const c of ATLAS_DATA.curves) {
    svgEl(
      'path',
      {
        d: ptsToInputD(c.pts, c.closed),
        fill: c.fill ?? 'none',
        'fill-opacity': c.fillOpacity ?? 0,
        stroke: c.stroke,
        'stroke-width': c.strokeWidth,
        'stroke-opacity': c.strokeOpacity,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      inGroup
    );
  }

  // Original x1 & x2 axis spines on Input Space
  for (const spine of [ATLAS_DATA.x1Spine, ATLAS_DATA.x2Spine]) {
    svgEl(
      'path',
      {
        d: ptsToInputD(spine, false),
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 1.9,
        'stroke-opacity': 0.56,
        'stroke-linecap': 'round',
      },
      inGroup
    );
    const tip = uvToPx(inputRect, spine[spine.length - 1].u, spine[spine.length - 1].v);
    const prev = uvToPx(inputRect, spine[spine.length - 2].u, spine[spine.length - 2].v);
    svgEl(
      'path',
      {
        d: buildArrowHeadPath(tip, prev, 8.5),
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 1.9,
        'stroke-opacity': 0.65,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      inGroup
    );
  }
  const inOrigin = uvToPx(inputRect, 0, 0);
  svgEl(
    'circle',
    {
      cx: inOrigin.x.toFixed(1),
      cy: inOrigin.y.toFixed(1),
      r: 3.6,
      fill: colors.textPrimary,
      stroke: '#FFFFFF',
      'stroke-width': 1.3,
    },
    inGroup
  );

  // Hidden Space dynamic motif elements
  const hidCurveEls: SVGPathElement[] = ATLAS_DATA.curves.map((c) =>
    svgEl(
      'path',
      {
        fill: c.fill ?? 'none',
        'fill-opacity': c.fillOpacity ?? 0,
        stroke: c.stroke,
        'stroke-width': c.strokeWidth,
        'stroke-opacity': c.strokeOpacity,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      hidGroup
    )
  );

  const hidX1Path = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.9,
      'stroke-opacity': 0.62,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    hidGroup
  );
  const hidX1Arrow = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.9,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    hidGroup
  );
  const hidX2Path = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.9,
      'stroke-opacity': 0.62,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    hidGroup
  );
  const hidX2Arrow = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.9,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    hidGroup
  );
  const hidOrigDot = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 3.8,
      fill: colors.textPrimary,
      stroke: '#FFFFFF',
      'stroke-width': 1.3,
    },
    hidGroup
  );

  const creases = createHiddenCreaseOverlay(hidGroup, hiddenRect);

  return {
    inGroup,
    hidGroup,
    render(ev) {
      updateWarpedMeshPool(meshEls, ev, hiddenRect);
      creases.update(ev);

      const { h1, h2, bounds, evalPhi } = ev;
      const mapUV = (u: number, v: number): Point2D => {
        const a1 = evalPhi(h1.w1 * u + h1.w2 * v + h1.b);
        const a2 = evalPhi(h2.w1 * u + h2.w2 * v + h2.b);
        return hiddenToPx(hiddenRect, bounds, a1, a2);
      };

      const renderWarpedPoly = (pts: Vec2[]): Point2D[] => {
        const knotted = insertCreaseKnots(pts, h1, h2);
        const screenPts = new Array<Point2D>(knotted.length);
        for (let i = 0; i < knotted.length; i++) {
          screenPts[i] = mapUV(knotted[i].u, knotted[i].v);
        }
        return screenPts;
      };

      const screenToD = (pts: Point2D[], closed: boolean): string => {
        const parts: string[] = [];
        for (let i = 0; i < pts.length; i++) {
          parts.push(`${i === 0 ? 'M' : 'L'} ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`);
        }
        return closed ? parts.join(' ') + ' Z' : parts.join(' ');
      };

      for (let i = 0; i < ATLAS_DATA.curves.length; i++) {
        const c = ATLAS_DATA.curves[i];
        const sPts = renderWarpedPoly(c.pts);
        hidCurveEls[i].setAttribute('d', screenToD(sPts, c.closed));
      }

      const x1Pts = renderWarpedPoly(ATLAS_DATA.x1Spine);
      hidX1Path.setAttribute('d', screenToD(x1Pts, false));
      hidX1Arrow.setAttribute(
        'd',
        x1Pts.length >= 2 ? buildArrowHeadPath(x1Pts[x1Pts.length - 1], x1Pts[x1Pts.length - 2], 8.5) : ''
      );

      const x2Pts = renderWarpedPoly(ATLAS_DATA.x2Spine);
      hidX2Path.setAttribute('d', screenToD(x2Pts, false));
      hidX2Arrow.setAttribute(
        'd',
        x2Pts.length >= 2 ? buildArrowHeadPath(x2Pts[x2Pts.length - 1], x2Pts[x2Pts.length - 2], 8.5) : ''
      );

      const oPt = mapUV(0, 0);
      hidOrigDot.setAttribute('cx', oPt.x.toFixed(1));
      hidOrigDot.setAttribute('cy', oPt.y.toFixed(1));
    },
    destroy() {
      inGroup.remove();
      hidGroup.remove();
    },
  };
}

// ── Center Bridge (Miniature Morphing φ(z) Card + Arrow + Live Readout) ──────

function buildActivationGlyphPath(
  actFrom: ActivationId,
  actTo: ActivationId,
  actT: number,
  halfW: number,
  halfH: number
): string {
  const steps = 28;
  const parts: string[] = [];
  const zRange = 1.65;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const z = lerp(-zRange, zRange, frac);
    const yVal = clamp(evalBlendedActivation(actFrom, actTo, actT, z), -1.65, 1.65);
    const x = lerp(-halfW, halfW, frac);
    const y = -(yVal / 1.65) * halfH;
    parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return parts.join(' ');
}

interface CenterBridgeHandle {
  update(
    ev: PureSpaceEval,
    actFrom: ActivationId,
    actTo: ActivationId,
    actT: number,
    hover: HoverState | null
  ): void;
}

function createCenterBridge(parent: Element, midX: number, midY: number): CenterBridgeHandle {
  const g = svgEl('g', { class: 'sf-bridge', 'pointer-events': 'none' }, parent);

  // Miniature crisp φ(z) curve card
  const cardW = 104;
  const cardH = 64;
  const cardCY = midY - 62;
  const cardG = svgEl('g', { transform: `translate(${midX}, ${cardCY})` }, g);

  svgEl(
    'rect',
    {
      x: -cardW / 2,
      y: -cardH / 2,
      width: cardW,
      height: cardH,
      rx: 10,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    cardG
  );
  // Subtle zero axes inside card
  svgEl(
    'line',
    { x1: -cardW / 2 + 10, y1: 0, x2: cardW / 2 - 10, y2: 0, stroke: '#ECECF2', 'stroke-width': 1 },
    cardG
  );
  svgEl(
    'line',
    { x1: 0, y1: -cardH / 2 + 8, x2: 0, y2: cardH / 2 - 8, stroke: '#ECECF2', 'stroke-width': 1 },
    cardG
  );

  const glyphHalfW = 36;
  const glyphHalfH = 21;
  const curvePath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    cardG
  );

  // Live beads riding the exact curve during hover
  const beadH1 = svgEl(
    'circle',
    { r: 4.2, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.3, opacity: 0 },
    cardG
  );
  const beadH2 = svgEl(
    'circle',
    { r: 4.2, fill: VIOLET, stroke: '#FFFFFF', 'stroke-width': 1.3, opacity: 0 },
    cardG
  );

  // Crisp center arrow
  const arrowY = midY + 4;
  svgEl(
    'line',
    {
      x1: midX - 58,
      y1: arrowY,
      x2: midX + 52,
      y2: arrowY,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    g
  );
  svgEl(
    'path',
    {
      d: `M ${midX + 43} ${arrowY - 8} L ${midX + 54} ${arrowY} L ${midX + 43} ${arrowY + 8}`,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );

  const formulaEl = svgText(
    'φ(z) = z',
    {
      x: midX,
      y: arrowY - 14,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
    },
    g
  );

  // Live coordinate readout beneath arrow
  const coordLine1 = svgText(
    'hover either plane',
    {
      x: midX,
      y: arrowY + 32,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 11.8,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    g
  );
  const coordLine2 = svgText(
    '',
    {
      x: midX,
      y: arrowY + 51,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 11.8,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    g
  );
  const collapseCue = svgText(
    '',
    {
      x: midX,
      y: arrowY + 72,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 11.5,
      'font-weight': 500,
    },
    g
  );

  return {
    update(ev, actFrom, actTo, actT, hover) {
      curvePath.setAttribute(
        'd',
        buildActivationGlyphPath(actFrom, actTo, actT, glyphHalfW, glyphHalfH)
      );
      const spec = ACTIVATIONS.find((a) => a.id === actTo)!;
      formulaEl.textContent = spec.formula;

      if (hover) {
        const m = ev.mapPoint(hover.u, hover.v);
        const placeBead = (dot: SVGCircleElement, z: number, a: number) => {
          const zc = clamp(z, -1.65, 1.65);
          const ac = clamp(a, -1.65, 1.65);
          dot.setAttribute('cx', ((zc / 1.65) * glyphHalfW).toFixed(1));
          dot.setAttribute('cy', (-(ac / 1.65) * glyphHalfH).toFixed(1));
          dot.setAttribute('opacity', '1');
        };
        placeBead(beadH1, m.z1, m.a1);
        placeBead(beadH2, m.z2, m.a2);

        coordLine1.setAttribute('fill', colors.textMuted);
        coordLine1.textContent = `x (${formatMonoSigned(hover.u)}, ${formatMonoSigned(hover.v)})`;
        coordLine2.textContent = `h (${formatMonoSigned(m.a1)}, ${formatMonoSigned(m.a2)})`;

        if (hover.source === 'hidden' && actTo === 'relu' && actT > 0.92) {
          if (hover.collapsedH1 && hover.collapsedH2) {
            collapseCue.textContent = 'quadrant collapsed to (0, 0)';
          } else if (hover.collapsedH1) {
            collapseCue.textContent = 'line folded onto h₁ = 0';
          } else if (hover.collapsedH2) {
            collapseCue.textContent = 'line folded onto h₂ = 0';
          } else {
            collapseCue.textContent = '';
          }
        } else {
          collapseCue.textContent = '';
        }
      } else {
        beadH1.setAttribute('opacity', '0');
        beadH2.setAttribute('opacity', '0');
        coordLine1.setAttribute('fill', colors.textSubtle);
        coordLine1.textContent = 'hover either plane';
        coordLine2.textContent = '';
        collapseCue.textContent = '';
      }
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE DEFINITION & DUAL-PLANE ORCHESTRATOR
// ═════════════════════════════════════════════════════════════════════════════

export const s3_block_a_folding: SliceDefinition = {
  id: '3-fold',
  code: '3-fold',
  title: 'Block A — Space Transformation',
  narration: CAPTIONS.linear,
  variants: [
    { id: 'gradient-dots', label: 'A: Gradient Dot Field' },
    { id: 'folded-sheets', label: 'B: Folded Sheet' },
    { id: 'geometric-atlas', label: 'C: Geometric Atlas' },
  ],
  defaultVariant: 'gradient-dots',

  mount(container, options): SliceInstance {
    container.replaceChildren();

    const svg = svgEl(
      'svg',
      {
        viewBox: `0 0 ${stage.width} ${stage.height}`,
        width: '100%',
        height: '100%',
        style: 'display:block; background:#FFFFFF; user-select:none; -webkit-user-select:none;',
      },
      container
    );

    const defs = svgEl('defs', {}, svg);
    const uid = Math.random().toString(36).slice(2, 7);
    const shadowId = `sf-shadow-${uid}`;
    const inClipId = `sf-in-clip-${uid}`;
    const hidClipId = `sf-hid-clip-${uid}`;
    createSoftShadowDef(defs, shadowId);

    // Locked Dual Planes geometry (Variant B spatial architecture)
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

    // ── Shared State Preserved Across Variants 1 / 2 / 3 ─────────────────────
    const preset = createPureSpacePresetCuts();
    let activeVariant: VariantId =
      options.variantId === 'folded-sheets' || options.variantId === 'geometric-atlas'
        ? options.variantId
        : 'gradient-dots';

    let activation: ActivationId = 'linear';
    let actFrom: ActivationId = 'linear';
    let actTo: ActivationId = 'linear';
    const animState = { actT: 1 };

    let cutH1: CutHandles = cloneCut(preset.h1);
    let cutH2: CutHandles = cloneCut(preset.h2);
    let hoverState: HoverState | null = null;
    let isDraggingCut = false;
    let latestEval: PureSpaceEval = evaluatePureSpace({
      cutH1,
      cutH2,
      actFrom,
      actTo,
      actT: 1,
    });

    let actTween: gsap.core.Tween | null = null;
    let resetTween: gsap.core.Tween | null = null;

    // ── Static Dual-Plane Chrome ─────────────────────────────────────────────
    const topBar = createTopBar({
      parent: svg,
      shadowId,
      onSelectActivation: (next) => switchActivation(next),
      onReset: () => resetCuts(),
    });

    // Plane Headers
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
      svg
    );
    svgText(
      'x₁ × x₂',
      {
        x: inputRect.xEnd,
        y: inputRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      svg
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
      svg
    );
    svgText(
      'h₁ × h₂',
      {
        x: hiddenRect.xEnd,
        y: hiddenRect.yTop - 20,
        'text-anchor': 'end',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 500,
      },
      svg
    );

    // Clipped inner layers
    const inInner = svgEl('g', { 'clip-path': `url(#${inClipId})` }, svg);
    const inPatternHost = svgEl('g', { class: 'sf-in-pattern-host' }, inInner);
    const inputHover = createInputHoverLayer(inInner, inputRect);
    buildPureInputAxes(svg, inputRect);

    const hidInner = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, svg);
    // Dashed h₁ = 0 and h₂ = 0 zero-reference axes in Hidden Space
    const zeroXLine = svgEl(
      'line',
      {
        stroke: colors.cobalt,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
        'pointer-events': 'none',
      },
      hidInner
    );
    const zeroYLine = svgEl(
      'line',
      {
        stroke: VIOLET,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
        'pointer-events': 'none',
      },
      hidInner
    );
    const hidPatternHost = svgEl('g', { class: 'sf-hid-pattern-host' }, hidInner);
    const hiddenHover = createHiddenHoverLayer(hidInner, hiddenRect);
    const hiddenAxes = buildHiddenAxes(svg, hiddenRect);

    // Center bridge (φ(z) curve card + arrow + coordinate readout)
    const bridge = createCenterBridge(svg, 960, inputRect.cy);

    // Bidirectional hover hit surfaces (below cut handles so handle dragging always takes priority)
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
      svg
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
      svg
    );

    inHoverHit.addEventListener('pointermove', (e) => {
      if (isDraggingCut) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const uv = pxToUV(inputRect, pt.x, pt.y);
      hoverState = {
        u: clamp(uv.u, -1, 1),
        v: clamp(uv.v, -1, 1),
        source: 'input',
        collapsedH1: false,
        collapsedH2: false,
      };
      renderHoverOnly();
    });
    inHoverHit.addEventListener('pointerleave', () => {
      if (hoverState?.source === 'input') {
        hoverState = null;
        renderHoverOnly();
      }
    });

    hidHoverHit.addEventListener('pointermove', (e) => {
      if (isDraggingCut) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const target = pxToHidden(hiddenRect, latestEval.bounds, pt.x, pt.y);
      const inv = invertHiddenPoint(
        target.x,
        target.y,
        latestEval.h1,
        latestEval.h2,
        actFrom,
        actTo,
        animState.actT
      );
      const mappedPx = hiddenToPx(hiddenRect, latestEval.bounds, inv.a1, inv.a2);
      const pxDist = Math.hypot(mappedPx.x - pt.x, mappedPx.y - pt.y);

      if (pxDist <= 28) {
        hoverState = {
          u: inv.u,
          v: inv.v,
          source: 'hidden',
          collapsedH1: inv.collapsedH1,
          collapsedH2: inv.collapsedH2,
        };
      } else {
        hoverState = null;
      }
      renderHoverOnly();
    });
    hidHoverHit.addEventListener('pointerleave', () => {
      if (hoverState?.source === 'hidden') {
        hoverState = null;
        renderHoverOnly();
      }
    });

    // Draggable h₁ & h₂ cuts on Input Space
    const cutH1View = createDraggableCut({
      svg,
      parent: svg,
      rect: inputRect,
      label: 'h₁',
      color: colors.cobalt,
      softFill: COBALT_SOFT_FILL,
      getCut: () => cutH1,
      onChange: (next) => {
        resetTween?.kill();
        cutH1 = next;
        renderAll();
      },
      onDragState: (dragging) => {
        isDraggingCut = dragging;
        if (dragging && hoverState) {
          hoverState = null;
          renderHoverOnly();
        }
      },
    });

    const cutH2View = createDraggableCut({
      svg,
      parent: svg,
      rect: inputRect,
      label: 'h₂',
      color: VIOLET,
      softFill: VIOLET_SOFT_FILL,
      getCut: () => cutH2,
      onChange: (next) => {
        resetTween?.kill();
        cutH2 = next;
        renderAll();
      },
      onDragState: (dragging) => {
        isDraggingCut = dragging;
        if (dragging && hoverState) {
          hoverState = null;
          renderHoverOnly();
        }
      },
    });

    // ── Active Pattern Renderer (Swapped Cleanly on 1 / 2 / 3) ───────────────
    let currentPattern: PatternRenderer | null = null;

    const renderHoverOnly = () => {
      inputHover.update(latestEval, hoverState, actTo, animState.actT);
      hiddenHover.update(latestEval, hoverState);
      bridge.update(latestEval, actFrom, actTo, animState.actT, hoverState);
    };

    const renderAll = () => {
      latestEval = evaluatePureSpace({
        cutH1,
        cutH2,
        actFrom,
        actTo,
        actT: animState.actT,
      });

      topBar.update(activation);
      cutH1View.update(cutH1, latestEval.h1);
      cutH2View.update(cutH2, latestEval.h2);

      // Update Hidden Space axes & zero lines
      hiddenAxes.update(latestEval.bounds);
      const z0 = hiddenToPx(hiddenRect, latestEval.bounds, 0, 0);
      zeroXLine.setAttribute('x1', z0.x.toFixed(1));
      zeroXLine.setAttribute('y1', hiddenRect.yTop.toFixed(1));
      zeroXLine.setAttribute('x2', z0.x.toFixed(1));
      zeroXLine.setAttribute('y2', hiddenRect.oy.toFixed(1));
      zeroYLine.setAttribute('x1', hiddenRect.ox.toFixed(1));
      zeroYLine.setAttribute('y1', z0.y.toFixed(1));
      zeroYLine.setAttribute('x2', hiddenRect.xEnd.toFixed(1));
      zeroYLine.setAttribute('y2', z0.y.toFixed(1));

      currentPattern?.render(latestEval, actFrom, actTo, animState.actT);
      renderHoverOnly();
      options.setCaption(CAPTIONS[activation]);
    };

    const switchActivation = (next: ActivationId) => {
      if (next === activation && animState.actT >= 1) return;
      actTween?.kill();
      actFrom = animState.actT < 0.5 ? actFrom : actTo;
      actTo = next;
      activation = next;
      animState.actT = 0;

      actTween = gsap.to(animState, {
        actT: 1,
        duration: 0.52,
        ease: 'power3.inOut',
        onUpdate: renderAll,
        onComplete: () => {
          actFrom = next;
          animState.actT = 1;
          renderAll();
        },
      });
    };

    const resetCuts = () => {
      resetTween?.kill();
      const target = createPureSpacePresetCuts();
      const startH1 = cloneCut(cutH1);
      const startH2 = cloneCut(cutH2);
      const proxy = { t: 0 };

      resetTween = gsap.to(proxy, {
        t: 1,
        duration: 0.34,
        ease: 'power3.out',
        onUpdate: () => {
          const p = proxy.t;
          cutH1 = {
            p1: {
              u: lerp(startH1.p1.u, target.h1.p1.u, p),
              v: lerp(startH1.p1.v, target.h1.p1.v, p),
            },
            p2: {
              u: lerp(startH1.p2.u, target.h1.p2.u, p),
              v: lerp(startH1.p2.v, target.h1.p2.v, p),
            },
            sideSign: target.h1.sideSign,
          };
          cutH2 = {
            p1: {
              u: lerp(startH2.p1.u, target.h2.p1.u, p),
              v: lerp(startH2.p1.v, target.h2.p1.v, p),
            },
            p2: {
              u: lerp(startH2.p2.u, target.h2.p2.u, p),
              v: lerp(startH2.p2.v, target.h2.p2.v, p),
            },
            sideSign: target.h2.sideSign,
          };
          renderAll();
        },
      });
    };

    const mountPattern = (vid: VariantId) => {
      currentPattern?.destroy();
      activeVariant = vid;

      if (vid === 'gradient-dots') {
        currentPattern = createGradientDotsPattern(
          inPatternHost,
          hidPatternHost,
          inputRect,
          hiddenRect
        );
      } else if (vid === 'folded-sheets') {
        currentPattern = createFoldedSheetsPattern(
          inPatternHost,
          hidPatternHost,
          inputRect,
          hiddenRect
        );
      } else {
        currentPattern = createGeometricAtlasPattern(
          inPatternHost,
          hidPatternHost,
          inputRect,
          hiddenRect
        );
      }

      renderAll();
      gsap.fromTo(
        [currentPattern.inGroup, currentPattern.hidGroup],
        { opacity: 0 },
        { opacity: 1, duration: 0.24, ease: 'power2.out' }
      );
    };

    mountPattern(activeVariant);

    return {
      replay() {
        actTween?.kill();
        resetTween?.kill();
        const fresh = createPureSpacePresetCuts();
        cutH1 = cloneCut(fresh.h1);
        cutH2 = cloneCut(fresh.h2);
        activation = 'linear';
        actFrom = 'linear';
        actTo = 'linear';
        animState.actT = 1;
        hoverState = null;
        renderAll();
      },
      setVariant(variantId: string) {
        const next: VariantId =
          variantId === 'folded-sheets' || variantId === 'geometric-atlas'
            ? variantId
            : 'gradient-dots';
        if (next === activeVariant) return;
        mountPattern(next);
      },
      destroy() {
        actTween?.kill();
        resetTween?.kill();
        currentPattern?.destroy();
        svg.remove();
      },
    };
  },
};
