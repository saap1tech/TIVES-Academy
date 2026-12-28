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
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import {
  SPATIAL_CORNER_COLORS,
  clamp,
  clipCutToUnitBox,
  cloneCut,
  constrainHandleUV,
  createPureSpacePresetCuts,
  evaluatePureSpace,
  getCollapsedAxisPreimage,
  getCollapsedOriginPreimage,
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
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ── Types & Visual Constants ─────────────────────────────────────────────────

type ViewMode = 'dots' | 'sheet';

const ACTIVATIONS: ReadonlyArray<{ id: ActivationId; label: string }> = [
  { id: 'linear', label: 'Linear' },
  { id: 'relu', label: 'ReLU' },
  { id: 'tanh', label: 'tanh' },
];

const ACTIVATION_CAPTIONS: Record<ActivationId, string> = {
  linear:
    'Linear activation only stretches, rotates, and shears the plane — parallel lines always stay straight and parallel.',
  relu:
    'ReLU creases space along h₁ and h₂ — negative halves flatten onto the axes and the double-negative quadrant collapses to (0, 0).',
  tanh:
    'tanh curves space like a rubber sheet — stretching the center while smoothly compressing the outer edges into (−1, 1)².',
};

const COBALT_SOFT_FILL = 'rgba(0, 102, 255, 0.12)';
const VIOLET_SOFT_FILL = 'rgba(147, 51, 234, 0.12)';

// Sample point sits on an EXACT 19×19 grid lattice coordinate (ix=16, iy=12 -> u=+0.7, v=+0.3)
// so it blends seamlessly into the full 361-dot field during Step 3 with zero position jump!
const DOT_GRID_N = 19;
const DOT_BOUND = 0.9;
const SAMPLE_IX = 16;
const SAMPLE_IY = 12;
const SAMPLE_IDX = SAMPLE_IY * DOT_GRID_N + SAMPLE_IX;
const SAMPLE_U = -DOT_BOUND + (2 * DOT_BOUND * SAMPLE_IX) / (DOT_GRID_N - 1); // +0.7
const SAMPLE_V = -DOT_BOUND + (2 * DOT_BOUND * SAMPLE_IY) / (DOT_GRID_N - 1); // +0.3
const SAMPLE_COLOR = spatialColorHex(SAMPLE_U, SAMPLE_V);

// ── Coordinate Frame Geometry (Exact Continuity with Locked Block A) ─────────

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

function fmtNum(v: number, digits = 2): string {
  const rounded = Math.round(v * Math.pow(10, digits)) / Math.pow(10, digits);
  const s = Math.abs(rounded).toFixed(digits);
  return rounded < 0 ? `−${s}` : s;
}

function easeOutBack(t: number): number {
  const c1 = 1.45;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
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

// ── Precomputed Field Specs (Dots 19×19 + Sheet 16×16) ───────────────────────

interface UniformDotSpec {
  u: number;
  v: number;
  color: string;
  radialDelay: number; // 0..0.64 normalized bloom delay radiating from SAMPLE_IDX
}

const UNIFORM_DOTS: readonly UniformDotSpec[] = (() => {
  const raw: Array<{ u: number; v: number; color: string; dist: number }> = [];
  let maxDist = 0;
  for (let iy = 0; iy < DOT_GRID_N; iy++) {
    const v = -DOT_BOUND + (2 * DOT_BOUND * iy) / (DOT_GRID_N - 1);
    for (let ix = 0; ix < DOT_GRID_N; ix++) {
      const u = -DOT_BOUND + (2 * DOT_BOUND * ix) / (DOT_GRID_N - 1);
      const dist = Math.hypot(u - SAMPLE_U, v - SAMPLE_V);
      if (dist > maxDist) maxDist = dist;
      raw.push({ u, v, color: spatialColorHex(u, v), dist });
    }
  }
  return raw.map((d) => ({
    u: d.u,
    v: d.v,
    color: d.color,
    radialDelay: maxDist > 1e-6 ? (d.dist / maxDist) * 0.64 : 0,
  }));
})();

interface SheetTileSpec {
  quad: [Vec2, Vec2, Vec2, Vec2];
  color: string;
  strokeColor: string;
}

const SHEET_N = 16;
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

// ── Top Bar (Cut Key Left · Center Open for Aurora Rim Pill · Controls Right) ─

interface TopBarHandle {
  dragCueG: SVGGElement;
  controlsG: SVGGElement;
  setActivation(act: ActivationId, immediate?: boolean): void;
  setViewMode(mode: ViewMode, immediate?: boolean): void;
  setResetVisible(visible: boolean): void;
  setControlsLocked(locked: boolean, immediate?: boolean): void;
}

function createTopBar(opts: {
  parent: Element;
  shadowId: string;
  onSelectActivation: (act: ActivationId) => void;
  onSelectView: (mode: ViewMode) => void;
  onReset: () => void;
}): TopBarHandle {
  const { parent, shadowId, onSelectActivation, onSelectView, onReset } = opts;
  const group = svgEl('g', { class: 's31b-topbar' }, parent);

  // Left: Minimal Cut Key aligned cleanly with Input Space left edge (x = 156)
  const legG = svgEl('g', { transform: 'translate(156, 58)' }, group);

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

  // Interactive handle cue (fades in smoothly at Step 4)
  const dragCueG = svgEl('g', { opacity: 0 }, legG);
  svgEl(
    'line',
    { x1: 120, y1: -12, x2: 120, y2: 5, stroke: colors.border, 'stroke-width': 1.2 },
    dragCueG
  );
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
    dragCueG
  );
  svgEl('circle', { cx: 139, cy: -4, r: 1.6, fill: colors.textMuted }, dragCueG);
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
    dragCueG
  );

  // Right Controls (revealed cleanly at Step 4, aligned flush to Hidden Space right edge x = 1764,
  // leaving generous 152px air right of the Aurora Rim "Your turn" pill at x = 876..1044!)
  const controlsG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);
  const togglesG = svgEl('g', {}, controlsG);

  const pillH = 36;

  // 1) Sleek Monochrome Segmented Pill: Linear | ReLU | tanh (x = 1196..1472, y = 40..76)
  const actPillW = 276;
  const actSegW = (actPillW - 6) / 3;
  const actSegG = svgEl('g', { transform: 'translate(1196, 40)' }, togglesG);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: actPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    actSegG
  );

  const actActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: actSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    actSegG
  );

  const actLabels = new Map<ActivationId, SVGTextElement>();
  let currentAct: ActivationId = 'linear';

  ACTIVATIONS.forEach((act, idx) => {
    const sx = 3 + idx * actSegW;
    const itemG = svgEl('g', { cursor: 'pointer', role: 'tab', tabindex: '0' }, actSegG);
    svgEl(
      'rect',
      { x: sx, y: 0, width: actSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      act.label,
      {
        x: sx + actSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      itemG
    );
    actLabels.set(act.id, txt);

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

  // 2) Sleek Monochrome Segmented Pill: Dots | Sheet (x = 1486..1638, y = 40..76)
  const viewPillW = 152;
  const viewSegW = (viewPillW - 6) / 2;
  const viewSegG = svgEl('g', { transform: 'translate(1486, 40)' }, togglesG);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: viewPillW,
      height: pillH,
      rx: pillH / 2,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    viewSegG
  );

  const viewActivePill = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: viewSegW,
      height: pillH - 6,
      rx: (pillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    viewSegG
  );

  const modes: Array<{ id: ViewMode; label: string }> = [
    { id: 'dots', label: 'Dots' },
    { id: 'sheet', label: 'Sheet' },
  ];
  const modeLabels = new Map<ViewMode, SVGTextElement>();
  let currentMode: ViewMode = 'dots';

  modes.forEach((m, idx) => {
    const sx = 3 + idx * viewSegW;
    const itemG = svgEl('g', { cursor: 'pointer', role: 'tab', tabindex: '0' }, viewSegG);
    svgEl(
      'rect',
      { x: sx, y: 0, width: viewSegW, height: pillH, rx: pillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      m.label,
      {
        x: sx + viewSegW / 2,
        y: pillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
        'pointer-events': 'none',
      },
      itemG
    );
    modeLabels.set(m.id, txt);

    itemG.addEventListener('pointerenter', () => {
      if (currentMode !== m.id) txt.setAttribute('fill', colors.textPrimary);
    });
    itemG.addEventListener('pointerleave', () => {
      if (currentMode !== m.id) txt.setAttribute('fill', colors.textMuted);
    });
    itemG.addEventListener('click', () => onSelectView(m.id));
    itemG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectView(m.id);
      }
    });
  });

  // 3) Quiet Reset Cuts Pill (x = 1652..1764, y = 40..76)
  const resetBtn = createSvgPillButton(controlsG, {
    x: 1652,
    y: 40,
    width: 112,
    height: pillH,
    label: 'Reset Cuts',
    tone: 'outline',
    fontSize: 13.5,
    onClick: onReset,
  });

  return {
    dragCueG,
    controlsG,
    setActivation(act: ActivationId, immediate = false) {
      currentAct = act;
      const idx = ACTIVATIONS.findIndex((a) => a.id === act);
      const targetX = 3 + idx * actSegW;
      if (immediate) {
        gsap.killTweensOf(actActivePill);
        actActivePill.setAttribute('x', targetX.toFixed(1));
      } else {
        gsap.to(actActivePill, {
          attr: { x: targetX },
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      for (const a of ACTIVATIONS) {
        const el = actLabels.get(a.id);
        if (el) el.setAttribute('fill', a.id === act ? '#FFFFFF' : colors.textMuted);
      }
    },
    setViewMode(mode: ViewMode, immediate = false) {
      currentMode = mode;
      const idx = mode === 'dots' ? 0 : 1;
      const targetX = 3 + idx * viewSegW;
      if (immediate) {
        gsap.killTweensOf(viewActivePill);
        viewActivePill.setAttribute('x', targetX.toFixed(1));
      } else {
        gsap.to(viewActivePill, {
          attr: { x: targetX },
          duration: 0.24,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
      for (const m of modes) {
        const el = modeLabels.get(m.id);
        if (el) el.setAttribute('fill', m.id === mode ? '#FFFFFF' : colors.textMuted);
      }
    },
    setResetVisible(visible: boolean) {
      resetBtn.setVisible(visible);
    },
    setControlsLocked(locked: boolean, immediate = false) {
      togglesG.setAttribute('pointer-events', locked ? 'none' : 'auto');
      gsap.killTweensOf(togglesG);
      if (immediate) {
        gsap.set(togglesG, { opacity: locked ? 0.45 : 1 });
      } else {
        gsap.to(togglesG, {
          opacity: locked ? 0.45 : 1,
          duration: 0.24,
          ease: 'power2.out',
        });
      }
    },
  };
}

// ── Pure Axes Builders (x₁ × x₂ Input Space & Bare h₁ × h₂ Hidden Space) ─────

function buildPureInputAxes(parent: Element, rect: PlotRect): SVGGElement {
  const g = svgEl('g', { class: 's31b-input-axes', 'pointer-events': 'none' }, parent);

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
  const group = svgEl('g', { class: 's31b-hidden-axes', 'pointer-events': 'none' }, parent);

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

  // Bottom axis title: clean bare h₁ (cobalt dot + h₁)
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

  // Left axis title: clean bare h₂ (violet dot + h₂)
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

// ── Reusable Draggable Cut Component (Handles Unlock Cleanly in Step 4) ──────

interface DraggableCutHandle {
  group: SVGGElement;
  handlesGroup: SVGGElement;
  update(cut: CutHandles, weights: HiddenNeuronWeights): void;
  setInteractive(enabled: boolean, immediate?: boolean): void;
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

  const group = svgEl('g', { class: `s31b-cut-${label}` }, parent);

  const haloLine = svgEl(
    'line',
    {
      stroke: '#FFFFFF',
      'stroke-width': 5.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.82,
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
      cursor: 'default',
      'pointer-events': 'none',
    },
    group
  );

  // Floating pill tag near cut end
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

  const handlesGroup = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, group);

  const makeHandle = () => {
    const hg = svgEl('g', { cursor: 'grab' }, handlesGroup);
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

  let enabled = false;
  let dragMode: null | {
    part: 'p1' | 'p2' | 'line';
    startUV: Vec2;
    origCut: CutHandles;
    fallbackDir: Vec2;
  } = null;

  const startDrag = (part: 'p1' | 'p2' | 'line', targetEl: Element, e: PointerEvent) => {
    if (!enabled) return;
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
      targetEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onDragState?.(true);
    if (part === 'p1') gsap.to(hA.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
    if (part === 'p2') gsap.to(hB.halo, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const moveDrag = (e: PointerEvent) => {
    if (!dragMode || !enabled) return;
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
    handlesGroup,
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
          duration: enabled ? 0.36 : 0.24,
          ease: 'power2.out',
        });
      }
    },
  };
}

// ── Bidirectional Hover Inspection Overlays (With ReLU Collapsed Preimages) ──

interface HoverState {
  u: number;
  v: number;
  source: 'input' | 'hidden';
  collapsedH1: boolean;
  collapsedH2: boolean;
}

interface PillLabel {
  group: SVGGElement;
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
      fill: 'rgba(255, 255, 255, 0.95)',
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
    group,
    set(x, y, label, minX, maxX, minY, maxY) {
      text.textContent = label;
      const w = Math.max(46, label.length * 7.2 + 12);
      bg.setAttribute('x', (-w * 0.5).toFixed(1));
      bg.setAttribute('width', w.toFixed(1));
      const cx = clamp(x, minX + w * 0.5 + 4, maxX - w * 0.5 - 4);
      const cy = clamp(y, minY + 14, maxY - 14);
      setTransform(group, cx, cy, 1);
    },
  };
}

function createInputHoverLayer(parent: Element, rect: PlotRect) {
  const group = svgEl('g', { class: 's31b-input-hover', 'pointer-events': 'none' }, parent);

  // Collapsed-preimage overlay (visible when hovering a ReLU crease or origin in Hidden Space)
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

  const dashH1Halo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.82 },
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
    { stroke: '#FFFFFF', 'stroke-width': 3.6, 'stroke-opacity': 0.82 },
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
    update(ev: PureSpaceEval, hover: HoverState | null, actTo: ActivationId, actT: number) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const ptPx = uvToPx(rect, hover.u, hover.v);
      setTransform(markerG, ptPx.x, ptPx.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      const isPureLinear = actTo === 'linear' && actT > 0.92;
      const prefix1 = isPureLinear ? 'h₁' : 'z₁';
      const prefix2 = isPureLinear ? 'h₂' : 'z₂';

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
        `${prefix1} ${formatSigned(m.z1, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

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
        `${prefix2} ${formatSigned(m.z2, 2)}`,
        rect.ox,
        rect.xEnd,
        rect.yTop,
        rect.oy
      );

      // Collapsed ReLU preimage highlight when hovering Hidden Space on a collapsed crease/origin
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

function createHiddenHoverLayer(parent: Element, rect: PlotRect) {
  const group = svgEl('g', { class: 's31b-hidden-hover', 'pointer-events': 'none' }, parent);

  const dropXHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.82 },
    group
  );
  const dropX = svgEl(
    'line',
    { stroke: colors.cobalt, 'stroke-width': 1.7, 'stroke-dasharray': '4 4' },
    group
  );
  const dropYHalo = svgEl(
    'line',
    { stroke: '#FFFFFF', 'stroke-width': 3.4, 'stroke-opacity': 0.82 },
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
    update(ev: PureSpaceEval, hover: HoverState | null) {
      if (!hover) {
        group.style.display = 'none';
        return;
      }
      group.style.display = '';

      const m = ev.mapPoint(hover.u, hover.v);
      const p = hiddenToPx(rect, ev.bounds, m.a1, m.a2);
      setTransform(markerG, p.x, p.y, 1);
      coreDot.setAttribute('fill', spatialColorHex(hover.u, hover.v));

      for (const l of [dropXHalo, dropX]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', p.x.toFixed(1));
        l.setAttribute('y2', rect.oy.toFixed(1));
      }
      tickX.setAttribute('cx', p.x.toFixed(1));
      tickX.setAttribute('cy', rect.oy.toFixed(1));
      pillX.set(p.x, rect.oy - 16, formatSigned(m.a1, 2), rect.ox, rect.xEnd, rect.yTop, rect.oy);

      for (const l of [dropYHalo, dropY]) {
        l.setAttribute('x1', p.x.toFixed(1));
        l.setAttribute('y1', p.y.toFixed(1));
        l.setAttribute('x2', rect.ox.toFixed(1));
        l.setAttribute('y2', p.y.toFixed(1));
      }
      tickY.setAttribute('cx', rect.ox.toFixed(1));
      tickY.setAttribute('cy', p.y.toFixed(1));
      pillY.set(rect.ox + 34, p.y - 14, formatSigned(m.a2, 2), rect.ox, rect.xEnd, rect.yTop, rect.oy);
    },
  };
}

// ── Shared Mesh, Creases, Dots (19×19) & Folded Sheet (16×16) Field Manager ──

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

interface DualFieldLayers {
  dotsInGroup: SVGGElement;
  dotsHidGroup: SVGGElement;
  dotsInMesh: SVGGElement;
  dotsHidMesh: SVGGElement;
  dotsCreasesG: SVGGElement;
  sheetInGroup: SVGGElement;
  sheetHidGroup: SVGGElement;
  inDotEls: SVGCircleElement[];
  hidDotEls: SVGCircleElement[];
  render(ev: PureSpaceEval, actFrom: ActivationId, actTo: ActivationId, actT: number): void;
  setBloomProgress(p: number): void;
  setMode(mode: ViewMode, immediate?: boolean): void;
}

function createDualFieldLayers(
  inParent: Element,
  hidParent: Element,
  inputRect: PlotRect,
  hiddenRect: PlotRect
): DualFieldLayers {
  // ── Dots Field (19 × 19 = 361 OKLab Gradient Dots) ──
  const dotsInGroup = svgEl('g', { class: 's31b-dots-in', 'pointer-events': 'none' }, inParent);
  const dotsHidGroup = svgEl('g', { class: 's31b-dots-hid', 'pointer-events': 'none' }, hidParent);

  const dotsInMesh = buildStaticInputGrid(dotsInGroup, inputRect, colors.gridLine);
  const dotsHidMesh = svgEl('g', { 'pointer-events': 'none' }, dotsHidGroup);
  const meshEls: SVGPathElement[] = [];
  for (let i = 0; i < 22; i++) {
    meshEls.push(
      svgEl(
        'path',
        {
          fill: 'none',
          stroke: '#EAEAF2',
          'stroke-width': 1.05,
          'stroke-linejoin': 'round',
        },
        dotsHidMesh
      )
    );
  }

  const inDotsLayer = svgEl('g', {}, dotsInGroup);
  const inDotEls: SVGCircleElement[] = new Array(UNIFORM_DOTS.length);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    const p = uvToPx(inputRect, d.u, d.v);
    inDotEls[i] = svgEl(
      'circle',
      {
        cx: p.x.toFixed(1),
        cy: p.y.toFixed(1),
        r: 0,
        fill: d.color,
        'fill-opacity': 0.92,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      inDotsLayer
    );
  }

  const hidDotsLayer = svgEl('g', {}, dotsHidGroup);
  const hidDotEls: SVGCircleElement[] = new Array(UNIFORM_DOTS.length);
  for (let i = 0; i < UNIFORM_DOTS.length; i++) {
    const d = UNIFORM_DOTS[i];
    hidDotEls[i] = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 0,
        fill: d.color,
        'fill-opacity': 0.86,
        stroke: '#FFFFFF',
        'stroke-width': 0.85,
      },
      hidDotsLayer
    );
  }

  // Mapped z₁ = 0 / z₂ = 0 crease images on Hidden Space
  const dotsCreasesG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, dotsHidGroup);
  const makeCreasePair = (parent: Element, color: string) => {
    const halo = svgEl(
      'path',
      {
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 5.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.78,
      },
      parent
    );
    const line = svgEl(
      'path',
      {
        fill: 'none',
        stroke: color,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': 0.9,
      },
      parent
    );
    return { halo, line };
  };
  const dCrease1 = makeCreasePair(dotsCreasesG, colors.cobalt);
  const dCrease2 = makeCreasePair(dotsCreasesG, VIOLET);

  // ── Sheet Field (16 × 16 = 256 Translucent Checker-Modulated Folded Sheet) ──
  const sheetInGroup = svgEl(
    'g',
    { class: 's31b-sheet-in', opacity: 0, 'pointer-events': 'none' },
    inParent
  );
  const sheetHidGroup = svgEl(
    'g',
    { class: 's31b-sheet-hid', opacity: 0, 'pointer-events': 'none' },
    hidParent
  );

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
      sheetInGroup
    );
  }

  // Open warped sheet tiles (split razor-cleanly along z₁ = 0 and z₂ = 0 creases)
  const sheetTileLayer = svgEl('g', {}, sheetHidGroup);
  const sheetTileEls: SVGPathElement[] = new Array(SHEET_TILES.length);
  for (let i = 0; i < SHEET_TILES.length; i++) {
    sheetTileEls[i] = svgEl(
      'path',
      {
        fill: SHEET_TILES[i].color,
        'fill-opacity': 0.62,
        stroke: '#FFFFFF',
        'stroke-width': 0.9,
        'stroke-opacity': 0.72,
        'stroke-linejoin': 'round',
      },
      sheetTileLayer
    );
  }

  // Colored collapsed-axis ribbon layer (shows where ReLU flattened negative sheets onto axes)
  const collapsedLayer = svgEl('g', {}, sheetHidGroup);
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

  // Folded origin jewel when the double-negative ReLU quadrant collapses to (0, 0)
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
    sheetHidGroup
  );

  const sCrease1 = makeCreasePair(sheetHidGroup, colors.cobalt);
  const sCrease2 = makeCreasePair(sheetHidGroup, VIOLET);

  let modeTween: gsap.core.Tween | null = null;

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
    dotsInGroup,
    dotsHidGroup,
    dotsInMesh,
    dotsHidMesh,
    dotsCreasesG,
    sheetInGroup,
    sheetHidGroup,
    inDotEls,
    hidDotEls,

    render(ev: PureSpaceEval, actFrom: ActivationId, actTo: ActivationId, actT: number) {
      // 1) Warped coordinate mesh (with exact z₁ = 0 and z₂ = 0 crease crossings)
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

      // 2) Creases (both Dots and Sheet)
      const d1 = toPath(ev.creaseH1.hiddenPts, ev.bounds);
      const d2 = toPath(ev.creaseH2.hiddenPts, ev.bounds);
      dCrease1.halo.setAttribute('d', d1);
      dCrease1.line.setAttribute('d', d1);
      dCrease2.halo.setAttribute('d', d2);
      dCrease2.line.setAttribute('d', d2);
      sCrease1.halo.setAttribute('d', d1);
      sCrease1.line.setAttribute('d', d1);
      sCrease2.halo.setAttribute('d', d2);
      sCrease2.line.setAttribute('d', d2);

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

      // 3) 361 warped hidden dots
      for (let i = 0; i < UNIFORM_DOTS.length; i++) {
        const d = UNIFORM_DOTS[i];
        const a1 = evalPhi(w11 * d.u + w12 * d.v + b1);
        const a2 = evalPhi(w21 * d.u + w22 * d.v + b2);
        const px = ox + (a1 - minX) * invSpan * rw;
        const py = yTop + (maxY - a2) * invSpan * rh;
        hidDotEls[i].setAttribute('cx', px.toFixed(1));
        hidDotEls[i].setAttribute('cy', py.toFixed(1));
      }

      // 4) 256 crease-split warped sheet tiles + colored collapsed-axis ribbons + origin jewel
      const mapUV = (u: number, v: number): Point2D => {
        const a1 = evalPhi(w11 * u + w12 * v + b1);
        const a2 = evalPhi(w21 * u + w22 * v + b2);
        return {
          x: ox + (a1 - minX) * invSpan * rw,
          y: yTop + (maxY - a2) * invSpan * rh,
        };
      };

      const reluWeight = actTo === 'relu' ? actT : actFrom === 'relu' ? 1 - actT : 0;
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

          let cu = 0;
          let cv = 0;
          for (let k = 0; k < poly.length; k++) {
            cu += poly[k].u;
            cv += poly[k].v;
          }
          cu /= poly.length;
          cv /= poly.length;

          const z1c = w11 * cu + w12 * cv + b1;
          const z2c = w21 * cu + w22 * cv + b2;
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

        sheetTileEls[i].setAttribute('d', openParts.join(' '));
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

    setBloomProgress(p: number) {
      const span = 0.36;
      for (let i = 0; i < UNIFORM_DOTS.length; i++) {
        if (p <= 0) {
          inDotEls[i].setAttribute('r', '0');
          hidDotEls[i].setAttribute('r', '0');
          continue;
        }
        if (i === SAMPLE_IDX) {
          inDotEls[i].setAttribute('r', '4.6');
          hidDotEls[i].setAttribute('r', '4.6');
          continue;
        }
        const localT = clamp((p - UNIFORM_DOTS[i].radialDelay) / span, 0, 1);
        const r = localT <= 0 ? 0 : Math.max(0, 4.6 * easeOutBack(localT));
        const rStr = r.toFixed(2);
        inDotEls[i].setAttribute('r', rStr);
        hidDotEls[i].setAttribute('r', rStr);
      }
    },

    setMode(mode: ViewMode, immediate = false) {
      modeTween?.kill();
      const showDots = mode === 'dots';
      if (immediate) {
        gsap.set([dotsInGroup, dotsHidGroup], { opacity: showDots ? 1 : 0 });
        gsap.set([sheetInGroup, sheetHidGroup], { opacity: showDots ? 0 : 1 });
        return;
      }
      modeTween = gsap.to(
        {},
        {
          duration: 0.28,
          onStart: () => {
            gsap.to([dotsInGroup, dotsHidGroup], {
              opacity: showDots ? 1 : 0,
              duration: 0.26,
              ease: 'power2.out',
              overwrite: 'auto',
            });
            gsap.to([sheetInGroup, sheetHidGroup], {
              opacity: showDots ? 0 : 1,
              duration: 0.26,
              ease: 'power2.out',
              overwrite: 'auto',
            });
          },
        }
      );
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// STEP 2 SINGLE-POINT WALKTHROUGH — LOCKED: PURE GEOMETRIC WALK
// Zero boxes, zero cards — 2-step L-shaped coordinate walk inside Hidden Space
// ═════════════════════════════════════════════════════════════════════════════

interface WalkthroughGeometry {
  inPt: Point2D;
  hidPt: Point2D;
  foot1Px: Point2D;
  foot2Px: Point2D;
  zeroPx: Point2D;
  h1: HiddenNeuronWeights;
  h2: HiddenNeuronWeights;
  z1: number;
  z2: number;
  inputRect: PlotRect;
  hiddenRect: PlotRect;
}

interface WalkthroughController {
  buildStep2(
    tl: gsap.core.Timeline,
    tStart: number,
    setCaption: (text: string) => void
  ): number;
  buildDissolveIntoGrid(tl: gsap.core.Timeline, tStart: number): void;
  destroy(): void;
}

function createSampleDotMarker(parent: Element, pos: Point2D, color: string) {
  const g = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, parent);
  setTransform(g, pos.x, pos.y, 0.2);
  const ripple = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 8, fill: 'none', stroke: color, 'stroke-width': 2.2, opacity: 0 },
    g
  );
  const halo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 12, fill: color, 'fill-opacity': 0.16 },
    g
  );
  const dot = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 7.4, fill: color, stroke: '#FFFFFF', 'stroke-width': 2.2 },
    g
  );
  return { g, ripple, halo, dot };
}

function makeRichFormulaLine(
  parent: Element,
  cx: number,
  y: number,
  label: string,
  color: string,
  w1: number,
  w2: number,
  b: number,
  result: number,
  dotChar = ' · '
): SVGTextElement {
  const txt = svgEl(
    'text',
    {
      x: cx.toFixed(1),
      y: y.toFixed(1),
      'text-anchor': 'middle',
      'font-family': fonts.mono,
      'font-size': 13.8,
      'font-weight': 500,
      fill: colors.textMuted,
      opacity: 0,
      'pointer-events': 'none',
    },
    parent
  );

  const addSpan = (content: string, fill: string, weight = 500) => {
    const sp = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
    sp.setAttribute('fill', fill);
    sp.setAttribute('font-weight', String(weight));
    sp.textContent = content;
    txt.appendChild(sp);
  };

  addSpan(label, color, 700);
  addSpan(' = ', colors.textSubtle, 500);
  addSpan(`${fmtNum(w1)}${dotChar}(${fmtNum(SAMPLE_U, 1)})`, colors.textPrimary, 500);
  addSpan(' + ', colors.textSubtle, 500);
  addSpan(`${fmtNum(w2)}${dotChar}(${fmtNum(SAMPLE_V, 1)})`, colors.textPrimary, 500);
  addSpan(' + ', colors.textSubtle, 500);
  addSpan(`${fmtNum(b)}`, colors.textPrimary, 500);
  addSpan(' = ', colors.textSubtle, 500);
  addSpan(formatSigned(result, 2), color, 700);

  return txt;
}

function createPureGeometricWalkthrough(
  overlayParent: Element,
  inClipLayer: Element,
  hidClipLayer: Element,
  geo: WalkthroughGeometry
): WalkthroughController {
  const { inPt, hidPt, foot1Px, foot2Px, zeroPx, h1, h2, z1, z2, inputRect, hiddenRect } = geo;

  const inG = svgEl('g', { class: 's31b-wt-in', 'pointer-events': 'none' }, inClipLayer);
  const hidG = svgEl('g', { class: 's31b-wt-hid', 'pointer-events': 'none' }, hidClipLayer);
  const floatG = svgEl('g', { class: 's31b-wt-float', 'pointer-events': 'none' }, overlayParent);

  const annoIn = svgEl('g', {}, inG);
  const annoHid = svgEl('g', {}, hidG);
  const annoFloat = svgEl('g', {}, floatG);

  // Bare mono coordinate on Input Space (zero pill/box)
  const inCoord = svgText(
    `(${formatSigned(SAMPLE_U, 1)}, ${formatSigned(SAMPLE_V, 1)})`,
    {
      x: (inPt.x + 12).toFixed(1),
      y: (inPt.y - 14).toFixed(1),
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      opacity: 0,
    },
    annoIn
  );

  // Pure minimal perpendicular segments on Input Space
  const makeCleanDrop = (foot: Point2D, color: string, label: string, off: Point2D) => {
    const line = svgEl(
      'line',
      {
        x1: foot.x.toFixed(1),
        y1: foot.y.toFixed(1),
        x2: foot.x.toFixed(1),
        y2: foot.y.toFixed(1),
        stroke: color,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
      },
      annoIn
    );
    const footRing = svgEl(
      'circle',
      {
        cx: foot.x.toFixed(1),
        cy: foot.y.toFixed(1),
        r: 4,
        fill: '#FFFFFF',
        stroke: color,
        'stroke-width': 2,
        opacity: 0,
      },
      annoIn
    );
    const num = svgText(
      label,
      {
        x: ((foot.x + inPt.x) * 0.5 + off.x).toFixed(1),
        y: ((foot.y + inPt.y) * 0.5 + off.y).toFixed(1),
        'text-anchor': 'middle',
        fill: color,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 700,
        opacity: 0,
      },
      annoIn
    );
    return { line, footRing, num };
  };

  const drop1 = makeCleanDrop(foot1Px, colors.cobalt, formatSigned(z1, 2), { x: -4, y: -15 });
  const drop2 = makeCleanDrop(foot2Px, VIOLET, formatSigned(z2, 2), { x: 28, y: 10 });

  // Hidden Space: Origin bead -> Step 1 slide along h₁ (horizontal) -> Step 2 rise along h₂ (vertical)
  const originDot = svgEl(
    'circle',
    {
      cx: zeroPx.x.toFixed(1),
      cy: zeroPx.y.toFixed(1),
      r: 4.2,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 1.8,
      opacity: 0,
    },
    annoHid
  );

  // Horizontal walk segment: (0, 0) -> (h₁, 0)
  const walkX = svgEl(
    'line',
    {
      x1: zeroPx.x.toFixed(1),
      y1: zeroPx.y.toFixed(1),
      x2: zeroPx.x.toFixed(1),
      y2: zeroPx.y.toFixed(1),
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    annoHid
  );
  const walkXLabel = svgText(
    `h₁ ${formatSigned(z1, 2)}`,
    {
      x: ((zeroPx.x + hidPt.x) * 0.5).toFixed(1),
      y: (zeroPx.y + 22).toFixed(1),
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
      opacity: 0,
    },
    annoHid
  );

  // Vertical walk segment: (h₁, 0) -> (h₁, h₂)
  const walkY = svgEl(
    'line',
    {
      x1: hidPt.x.toFixed(1),
      y1: zeroPx.y.toFixed(1),
      x2: hidPt.x.toFixed(1),
      y2: zeroPx.y.toFixed(1),
      stroke: VIOLET,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    annoHid
  );
  const walkYLabel = svgText(
    `h₂ ${formatSigned(z2, 2)}`,
    {
      x: (hidPt.x + 14).toFixed(1),
      y: ((zeroPx.y + hidPt.y) * 0.5 + 4).toFixed(1),
      'text-anchor': 'start',
      fill: VIOLET,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
      opacity: 0,
    },
    annoHid
  );

  // Corner elbow dot at (h₁, 0)
  const elbowDot = svgEl(
    'circle',
    {
      cx: hidPt.x.toFixed(1),
      cy: zeroPx.y.toFixed(1),
      r: 3.6,
      fill: colors.cobalt,
      stroke: '#FFFFFF',
      'stroke-width': 1.2,
      opacity: 0,
    },
    annoHid
  );

  // Moving tracer bead along the L-walk
  const tracerBead = svgEl('g', { opacity: 0 }, annoHid);
  setTransform(tracerBead, zeroPx.x, zeroPx.y, 1);
  const tracerHalo = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 10.5, fill: colors.cobalt, 'fill-opacity': 0.18 },
    tracerBead
  );
  const tracerCore = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 5.5, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.8 },
    tracerBead
  );

  // Bare mono final coordinate on Hidden Space (zero boxes)
  const hidCoord = svgText(
    `(${formatSigned(z1, 2)}, ${formatSigned(z2, 2)})`,
    {
      x: (hidPt.x + 13).toFixed(1),
      y: (hidPt.y - 14).toFixed(1),
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      opacity: 0,
    },
    annoHid
  );

  // Pure open typographic arithmetic directly on white space (ZERO boxes)
  const openEq1 = makeRichFormulaLine(
    annoFloat,
    inputRect.cx,
    982,
    'h₁',
    colors.cobalt,
    h1.w1,
    h1.w2,
    h1.b,
    z1,
    ' · '
  );
  const openEq2 = makeRichFormulaLine(
    annoFloat,
    hiddenRect.cx,
    982,
    'h₂',
    VIOLET,
    h2.w1,
    h2.w2,
    h2.b,
    z2,
    ' · '
  );

  const inSample = createSampleDotMarker(inG, inPt, SAMPLE_COLOR);
  const hidSample = createSampleDotMarker(hidG, hidPt, SAMPLE_COLOR);

  return {
    buildStep2(tl, tStart, setCaption) {
      let t = tStart;

      // 2a. Drop vivid sample point
      tl.call(
        () =>
          setCaption(
            `Start with a single point, x = (${formatSigned(SAMPLE_U, 1)}, ${formatSigned(SAMPLE_V, 1)}). Watch its two scores walk us to its new position.`
          ),
        undefined,
        t
      );
      const inPop = { s: 0.2 };
      tl.to(inSample.g, { opacity: 1, duration: 0.16 }, t)
        .to(
          inPop,
          {
            s: 1,
            duration: 0.44,
            ease: 'back.out(2)',
            onUpdate: () => setTransform(inSample.g, inPt.x, inPt.y, inPop.s),
          },
          t
        )
        .fromTo(
          inSample.ripple,
          { opacity: 0.72, attr: { r: 7.4 } },
          { opacity: 0, attr: { r: 25 }, duration: 0.66, ease: 'power2.out' },
          t + 0.08
        )
        .to(inCoord, { opacity: 1, duration: 0.26 }, t + 0.22)
        .to(originDot, { opacity: 1, duration: 0.26 }, t + 0.34);

      t += 1.1;

      // 2b. Compute h₁ -> horizontal slide along h₁ axis from (0, 0) to (+1.19, 0)
      tl.call(
        () =>
          setCaption(
            `First, score against h₁: ${fmtNum(h1.w1)}·${fmtNum(SAMPLE_U, 1)} + ${fmtNum(h1.w2)}·${fmtNum(SAMPLE_V, 1)} + ${fmtNum(h1.b)} = ${formatSigned(z1, 2)} — step right along h₁.`
          ),
        undefined,
        t
      );
      const d1P = { p: 0 };
      const wxP = { x: zeroPx.x };
      tl.to(drop1.footRing, { opacity: 1, duration: 0.16 }, t)
        .to(
          d1P,
          {
            p: 1,
            duration: 0.46,
            ease: 'power2.out',
            onUpdate: () => {
              drop1.line.setAttribute('x2', lerp(foot1Px.x, inPt.x, d1P.p).toFixed(1));
              drop1.line.setAttribute('y2', lerp(foot1Px.y, inPt.y, d1P.p).toFixed(1));
            },
          },
          t + 0.06
        )
        .to([drop1.num, openEq1], { opacity: 1, duration: 0.3, ease: 'power2.out' }, t + 0.34)
        .to(tracerBead, { opacity: 1, duration: 0.16 }, t + 0.68)
        .to(
          wxP,
          {
            x: hidPt.x,
            duration: 0.82,
            ease: 'power3.inOut',
            onUpdate: () => {
              walkX.setAttribute('x2', wxP.x.toFixed(1));
              setTransform(tracerBead, wxP.x, zeroPx.y, 1);
            },
          },
          t + 0.72
        )
        .to(walkXLabel, { opacity: 1, duration: 0.26 }, t + 1.02)
        .to(elbowDot, { opacity: 1, duration: 0.16 }, t + 1.48);

      t += 2.08;

      // 2c. Compute h₂ -> vertical rise along h₂ from (+1.19, 0) to (+1.19, +0.79)
      tl.call(
        () =>
          setCaption(
            `Second, score against h₂: ${fmtNum(h2.w1)}·${fmtNum(SAMPLE_U, 1)} + ${fmtNum(h2.w2)}·${fmtNum(SAMPLE_V, 1)} + ${fmtNum(h2.b)} = ${formatSigned(z2, 2)} — step up along h₂.`
          ),
        undefined,
        t
      );
      const d2P = { p: 0 };
      const wyP = { y: zeroPx.y };
      tl.to(drop2.footRing, { opacity: 1, duration: 0.16 }, t)
        .to(
          d2P,
          {
            p: 1,
            duration: 0.46,
            ease: 'power2.out',
            onUpdate: () => {
              drop2.line.setAttribute('x2', lerp(foot2Px.x, inPt.x, d2P.p).toFixed(1));
              drop2.line.setAttribute('y2', lerp(foot2Px.y, inPt.y, d2P.p).toFixed(1));
            },
          },
          t + 0.06
        )
        .to([drop2.num, openEq2], { opacity: 1, duration: 0.3, ease: 'power2.out' }, t + 0.34)
        .call(
          () => {
            tracerCore.setAttribute('fill', VIOLET);
            tracerHalo.setAttribute('fill', VIOLET);
          },
          undefined,
          t + 0.68
        )
        .to(
          wyP,
          {
            y: hidPt.y,
            duration: 0.82,
            ease: 'power3.inOut',
            onUpdate: () => {
              walkY.setAttribute('y2', wyP.y.toFixed(1));
              setTransform(tracerBead, hidPt.x, wyP.y, 1);
            },
          },
          t + 0.72
        )
        .to(walkYLabel, { opacity: 1, duration: 0.26 }, t + 1.02);

      t += 2.02;

      // 2d. Dot locks cleanly at the tip of the L-walk
      tl.call(
        () =>
          setCaption(
            `And the point locks right in at (${formatSigned(z1, 2)}, ${formatSigned(z2, 2)}) — one input point mapped cleanly into Hidden Space.`
          ),
        undefined,
        t
      );
      const hidPop = { s: 0.25 };
      tl.to(tracerBead, { opacity: 0, duration: 0.16 }, t)
        .to(hidSample.g, { opacity: 1, duration: 0.14 }, t + 0.02)
        .to(
          hidPop,
          {
            s: 1,
            duration: 0.44,
            ease: 'back.out(2.2)',
            onUpdate: () => setTransform(hidSample.g, hidPt.x, hidPt.y, hidPop.s),
          },
          t + 0.02
        )
        .fromTo(
          hidSample.ripple,
          { opacity: 0.78, attr: { r: 7.4 } },
          { opacity: 0, attr: { r: 28 }, duration: 0.7, ease: 'power2.out' },
          t + 0.08
        )
        .to(hidCoord, { opacity: 1, duration: 0.28 }, t + 0.22);

      return t + 1.4;
    },

    buildDissolveIntoGrid(tl, tStart) {
      tl.to([annoIn, annoHid, annoFloat], { opacity: 0, duration: 0.42, ease: 'power2.out' }, tStart)
        .to([inSample.halo, hidSample.halo], { opacity: 0, duration: 0.36 }, tStart)
        .to(
          [inSample.dot, hidSample.dot],
          { attr: { r: 4.6, 'stroke-width': 0.85 }, duration: 0.42, ease: 'power2.out' },
          tStart
        )
        .to([inSample.g, hidSample.g], { opacity: 0, duration: 0.24 }, tStart + 0.36);
    },

    destroy() {
      inG.remove();
      hidG.remove();
      floatG.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE 3.1b DEFINITION & 4-STEP ORCHESTRATOR
// ═════════════════════════════════════════════════════════════════════════════

const CAPTION_STEP1 =
  'I start with two straight cuts, h₁ and h₂, in Input Space — and a blank Hidden Space whose axes are their two outputs.';
const CAPTION_STEP3 =
  'Now apply those same two scores to every point at once — the whole plane glides into a sheared new grid.';
const CAPTION_STEP4_OPEN =
  'Your turn — drag h₁ or h₂ to reshape Hidden Space, hover any point, or switch between Linear, ReLU, tanh, Dots, and Sheet.';
const CAPTION_STEP4_CLOSED =
  'Hidden neurons re-measure every point along their cuts — and the activation function decides whether space shears, folds, or curves.';

export const s3_1b_mapping: SliceDefinition = {
  id: '3.1b',
  code: '3.1b',
  title: 'Slice 3.1b — Mapping to Hidden Space',
  narration: CAPTION_STEP1,
  variants: [{ id: 'locked', label: 'Locked: Pure Geometric Walk' }],
  defaultVariant: 'locked',

  mount(container, options): SliceInstance {
    container.replaceChildren();

    // Transparent SVG so Aurora Rim's full-viewport seafoam atmosphere frames the stage cleanly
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
    const shadowId = `s31b-shadow-${uid}`;
    const inClipId = `s31b-in-clip-${uid}`;
    const hidClipId = `s31b-hid-clip-${uid}`;
    createSoftShadowDef(defs, shadowId);

    // Layering: Aurora underlay -> main stage -> Aurora overlay ("Your turn" presence pill)
    const cueUnderlay = svgEl('g', { class: 's31b-cue-underlay', 'pointer-events': 'none' }, svg);
    const stageLayer = svgEl('g', { class: 's31b-stage' }, svg);
    const cueOverlay = svgEl('g', { class: 's31b-cue-overlay', 'pointer-events': 'none' }, svg);

    const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, options.shell);
    auroraCue.setInteractive(false, true);

    // Locked Dual Planes geometry (pure open #FFFFFF center gutter x: 824..1096 — ZERO arrow or card!)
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

    // ── Slice State (Strictly Linear + Dots by default) ──────────────────────
    let activation: ActivationId = 'linear';
    let actFrom: ActivationId = 'linear';
    let actTo: ActivationId = 'linear';
    const animState = { actT: 1 };
    let hasSwitchedActivation = false;

    let viewMode: ViewMode = 'dots';
    let interactiveOpen = false;
    let step4Reached = false;
    let isDraggingCut = false;
    let hoverState: HoverState | null = null;

    const preset = createPureSpacePresetCuts();
    let cutH1: CutHandles = cloneCut(preset.h1);
    let cutH2: CutHandles = cloneCut(preset.h2);
    let latestEval: PureSpaceEval = evaluatePureSpace({
      cutH1,
      cutH2,
      actFrom: 'linear',
      actTo: 'linear',
      actT: 1,
    });

    let seqTl: gsap.core.Timeline | null = null;
    let actTween: gsap.core.Tween | null = null;
    let resetTween: gsap.core.Tween | null = null;
    let walkthrough: WalkthroughController | null = null;

    // ── Top Bar ──────────────────────────────────────────────────────────────
    const topBar = createTopBar({
      parent: stageLayer,
      shadowId,
      onSelectActivation: (next) => {
        if (!interactiveOpen) return;
        switchActivation(next);
      },
      onSelectView: (mode) => {
        if (!interactiveOpen || mode === viewMode) return;
        viewMode = mode;
        topBar.setViewMode(mode);
        fields.setMode(mode);
      },
      onReset: () => {
        if (!interactiveOpen) return;
        resetCuts();
      },
    });

    // ── Dual Planes Scaffold ─────────────────────────────────────────────────
    const planesGroup = svgEl('g', { class: 's31b-planes' }, stageLayer);

    // Crisp pure #FFFFFF plot backdrops so plots stay razor-clean inside Aurora Rim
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
      planesGroup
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
      planesGroup
    );

    // Clipped inner layers
    const inInner = svgEl('g', { 'clip-path': `url(#${inClipId})` }, planesGroup);
    const inFieldHost = svgEl('g', { class: 's31b-in-field-host' }, inInner);
    const inWalkthroughHost = svgEl('g', { class: 's31b-in-wt-host' }, inInner);
    const inputHover = createInputHoverLayer(inInner, inputRect);
    buildPureInputAxes(planesGroup, inputRect);

    const hidInner = svgEl('g', { 'clip-path': `url(#${hidClipId})` }, planesGroup);
    const zeroAxesG = svgEl('g', { 'pointer-events': 'none' }, hidInner);
    const zeroXLine = svgEl(
      'line',
      {
        stroke: colors.cobalt,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
      },
      zeroAxesG
    );
    const zeroYLine = svgEl(
      'line',
      {
        stroke: VIOLET,
        'stroke-width': 1.25,
        'stroke-dasharray': '4 5',
        'stroke-opacity': 0.36,
      },
      zeroAxesG
    );
    const hidFieldHost = svgEl('g', { class: 's31b-hid-field-host' }, hidInner);
    const hidWalkthroughHost = svgEl('g', { class: 's31b-hid-wt-host' }, hidInner);
    const hiddenHover = createHiddenHoverLayer(hidInner, hiddenRect);
    const hiddenAxes = buildHiddenAxes(planesGroup, hiddenRect);

    const fields = createDualFieldLayers(inFieldHost, hidFieldHost, inputRect, hiddenRect);

    // Bidirectional hover hit surfaces (enabled cleanly in Step 4)
    const inHoverHit = svgEl(
      'rect',
      {
        x: inputRect.ox,
        y: inputRect.yTop,
        width: inputRect.w,
        height: inputRect.h,
        fill: 'transparent',
        cursor: 'default',
        'pointer-events': 'none',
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
        cursor: 'default',
        'pointer-events': 'none',
      },
      stageLayer
    );

    inHoverHit.addEventListener('pointermove', (e) => {
      if (!step4Reached || isDraggingCut) return;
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
      if (!step4Reached || isDraggingCut) return;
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
      hoverState =
        pxDist <= 28
          ? {
              u: inv.u,
              v: inv.v,
              source: 'hidden',
              collapsedH1: inv.collapsedH1,
              collapsedH2: inv.collapsedH2,
            }
          : null;
      renderHoverOnly();
    });
    hidHoverHit.addEventListener('pointerleave', () => {
      if (hoverState?.source === 'hidden') {
        hoverState = null;
        renderHoverOnly();
      }
    });

    // Draggable h₁ & h₂ cuts on Input Space
    const cutsLayer = svgEl('g', { class: 's31b-cuts-layer' }, stageLayer);
    const cutH1View = createDraggableCut({
      svg,
      parent: cutsLayer,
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
      parent: cutsLayer,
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

    // Floating walkthrough overlay layer (below-plot open typographic arithmetic)
    const floatWalkthroughHost = svgEl('g', { class: 's31b-float-wt-host' }, stageLayer);

    // ── Bottom Action Controls (Continue → + Re-open ↺ aligned with Hidden Space right edge) ──
    const bottomActionsG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, stageLayer);

    const handleContinue = () => {
      if (!interactiveOpen) return;
      interactiveOpen = false;
      auroraCue.setInteractive(false, false);
      cutH1View.setInteractive(false, false);
      cutH2View.setInteractive(false, false);
      topBar.setResetVisible(false);
      topBar.setControlsLocked(true, false);
      gsap.to(topBar.dragCueG, { opacity: 0.35, duration: 0.24 });
      reopenBtn.setVisible(true);
      options.setCaption(CAPTION_STEP4_CLOSED);
    };

    const handleReopen = () => {
      if (interactiveOpen) return;
      interactiveOpen = true;
      auroraCue.setInteractive(true, false);
      cutH1View.setInteractive(true, false);
      cutH2View.setInteractive(true, false);
      topBar.setResetVisible(true);
      topBar.setControlsLocked(false, false);
      gsap.to(topBar.dragCueG, { opacity: 1, duration: 0.24 });
      reopenBtn.setVisible(false);
      options.setCaption(
        hasSwitchedActivation ? ACTIVATION_CAPTIONS[activation] : CAPTION_STEP4_OPEN
      );
    };

    const reopenBtn = createSvgPillButton(bottomActionsG, {
      x: 1484,
      y: 974,
      width: 126,
      height: 42,
      label: 'Re-open ↺',
      tone: 'outline',
      fontSize: 14,
      onClick: handleReopen,
    });
    reopenBtn.setVisible(false);

    createSvgPillButton(bottomActionsG, {
      x: 1624,
      y: 974,
      width: 140,
      height: 42,
      label: 'Continue →',
      tone: 'primary',
      fontSize: 14.5,
      onClick: handleContinue,
    });

    // ── Render Pipeline & 520ms Smooth Activation Warp ───────────────────────
    const renderHoverOnly = () => {
      inputHover.update(latestEval, hoverState, actTo, animState.actT);
      hiddenHover.update(latestEval, hoverState);
    };

    const renderAll = () => {
      latestEval = evaluatePureSpace({
        cutH1,
        cutH2,
        actFrom,
        actTo,
        actT: animState.actT,
      });

      cutH1View.update(cutH1, latestEval.h1);
      cutH2View.update(cutH2, latestEval.h2);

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

      fields.render(latestEval, actFrom, actTo, animState.actT);
      renderHoverOnly();
    };

    const switchActivation = (next: ActivationId) => {
      if (next === activation && animState.actT >= 1) return;
      actTween?.kill();
      actFrom = animState.actT < 0.5 ? actFrom : actTo;
      actTo = next;
      activation = next;
      hasSwitchedActivation = true;
      animState.actT = 0;

      topBar.setActivation(next);
      options.setCaption(ACTIVATION_CAPTIONS[next]);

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

    // ── Full 4-Step Choreography Runner (Strictly Linear Steps 1–3) ──────────
    const playSequence = () => {
      seqTl?.kill();
      actTween?.kill();
      resetTween?.kill();
      walkthrough?.destroy();
      walkthrough = null;

      // Reset all state cleanly to Step 1 (strictly Linear + Dots)
      const fresh = createPureSpacePresetCuts();
      cutH1 = cloneCut(fresh.h1);
      cutH2 = cloneCut(fresh.h2);
      activation = 'linear';
      actFrom = 'linear';
      actTo = 'linear';
      animState.actT = 1;
      hasSwitchedActivation = false;
      viewMode = 'dots';
      interactiveOpen = false;
      step4Reached = false;
      isDraggingCut = false;
      hoverState = null;

      auroraCue.setInteractive(false, true);
      cutH1View.setInteractive(false, true);
      cutH2View.setInteractive(false, true);
      topBar.setActivation('linear', true);
      topBar.setViewMode('dots', true);
      topBar.setControlsLocked(false, true);
      topBar.setResetVisible(true);
      reopenBtn.setVisible(false);

      inHoverHit.setAttribute('pointer-events', 'none');
      inHoverHit.setAttribute('cursor', 'default');
      hidHoverHit.setAttribute('pointer-events', 'none');
      hidHoverHit.setAttribute('cursor', 'default');

      gsap.set([topBar.dragCueG, topBar.controlsG, bottomActionsG], { opacity: 0 });
      topBar.controlsG.setAttribute('pointer-events', 'none');
      bottomActionsG.setAttribute('pointer-events', 'none');

      // Render fresh linear math & reset full grid to hidden (0 radius)
      renderAll();
      fields.setMode('dots', true);
      fields.setBloomProgress(0);
      gsap.set([fields.dotsInMesh, fields.dotsHidMesh, fields.dotsCreasesG], { opacity: 0 });

      // Build walkthrough geometry from exact linear preset evaluation
      const mapped = latestEval.mapPoint(SAMPLE_U, SAMPLE_V);
      const geo: WalkthroughGeometry = {
        inPt: uvToPx(inputRect, SAMPLE_U, SAMPLE_V),
        hidPt: hiddenToPx(hiddenRect, latestEval.bounds, mapped.a1, mapped.a2),
        foot1Px: uvToPx(
          inputRect,
          perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h1).foot.u,
          perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h1).foot.v
        ),
        foot2Px: uvToPx(
          inputRect,
          perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h2).foot.u,
          perpendicularFootUV(SAMPLE_U, SAMPLE_V, latestEval.h2).foot.v
        ),
        zeroPx: hiddenToPx(hiddenRect, latestEval.bounds, 0, 0),
        h1: latestEval.h1,
        h2: latestEval.h2,
        z1: mapped.z1,
        z2: mapped.z2,
        inputRect,
        hiddenRect,
      };

      walkthrough = createPureGeometricWalkthrough(
        floatWalkthroughHost,
        inWalkthroughHost,
        hidWalkthroughHost,
        geo
      );

      // Prepare Step 1 clean entrance
      gsap.set([planesGroup, cutH1View.group, cutH2View.group, zeroAxesG], { opacity: 0 });

      const tl = gsap.timeline();
      seqTl = tl;

      // ── STEP 1 — Bare Dual Planes + Cuts ──
      tl.call(() => options.setCaption(CAPTION_STEP1), undefined, 0)
        .to(planesGroup, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.05)
        .to(zeroAxesG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.24)
        .to(cutH1View.group, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.42)
        .to(cutH2View.group, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.62);

      // ── STEP 2 — Pure Geometric Single-Point Walkthrough (Strictly Linear) ──
      const tStep3 = walkthrough.buildStep2(tl, 1.55, options.setCaption);

      // ── STEP 3 — Full 19×19 Grid Blooms Across BOTH Spaces Simultaneously ──
      tl.call(() => options.setCaption(CAPTION_STEP3), undefined, tStep3);
      walkthrough.buildDissolveIntoGrid(tl, tStep3);

      const bloomProxy = { p: 0 };
      tl.to(
        [fields.dotsInMesh, fields.dotsHidMesh],
        { opacity: 1, duration: 0.56, ease: 'power2.out' },
        tStep3 + 0.14
      )
        .to(
          bloomProxy,
          {
            p: 1,
            duration: 1.32,
            ease: 'power1.inOut',
            onUpdate: () => fields.setBloomProgress(bloomProxy.p),
          },
          tStep3 + 0.12
        )
        .to(fields.dotsCreasesG, { opacity: 1, duration: 0.48, ease: 'power2.out' }, tStep3 + 0.85);

      // ── STEP 4 — Interactive Unlock (Aurora Rim + Handles + Activation/View/Reset Controls) ──
      const tStep4 = tStep3 + 1.85;
      tl.call(
        () => {
          step4Reached = true;
          interactiveOpen = true;
          auroraCue.setInteractive(true, false);
          cutH1View.setInteractive(true, false);
          cutH2View.setInteractive(true, false);
          inHoverHit.setAttribute('pointer-events', 'all');
          inHoverHit.setAttribute('cursor', 'crosshair');
          hidHoverHit.setAttribute('pointer-events', 'all');
          hidHoverHit.setAttribute('cursor', 'crosshair');
          topBar.controlsG.setAttribute('pointer-events', 'auto');
          bottomActionsG.setAttribute('pointer-events', 'auto');
          options.setCaption(CAPTION_STEP4_OPEN);
        },
        undefined,
        tStep4
      ).to(
        [topBar.dragCueG, topBar.controlsG, bottomActionsG],
        { opacity: 1, duration: 0.44, ease: 'power2.out' },
        tStep4 + 0.08
      );
    };

    playSequence();

    return {
      replay() {
        playSequence();
      },
      setVariant() {
        // Locked to Pure Geometric Walk
      },
      destroy() {
        seqTl?.kill();
        actTween?.kill();
        resetTween?.kill();
        walkthrough?.destroy();
        auroraCue.destroy();
        svg.remove();
      },
    };
  },
};
