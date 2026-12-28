import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import { ATOLL_TEST_FARMS } from '../data/atollTestFarms';
import { RAIN_MAX, RAIN_MIN, TEMP_MAX, TEMP_MIN } from '../data/complexDatasets';
import {
  GOOD_TINT,
  MISS_OPACITY,
  POOR_TINT,
  createSoftShadowDef,
  createSvgPillButton,
  describeArc,
  diamondPath,
  polarToSvg,
  setTransform,
  type SvgButtonHandle,
} from './ch2_helpers';
import {
  ATOLL_FULL_POINTS,
  FULL_MLP_PARAM_COUNT,
  computeFullMlpContours,
  createFullMlpTrainer,
  predictFullMlpWeather,
  stepFullMlpAdam,
  type FullMlpActivation,
  type FullMlpTrainerState,
} from '../math/fullDatasetTrainer';
import { clamp, lerp } from '../math/spaceFolding';

const { colors, fonts } = THEME;

// Hero D: Rulers + Key plot geometry on the left (~67% width)
const HERO_PLOT = {
  ox: 152,
  yTop: 172,
  w: 1040,
  h: 668,
  xEnd: 1192,
  oy: 840,
  cx: 672,
  cy: 506,
} as const;

// Calm #FAFAFC Right Plaque (~29% width)
const PLAQUE = {
  x: 1316,
  y: 128,
  w: 516,
  h: 746,
  cx: 1574,
  pad: 32,
  innerW: 452,
} as const;

const TARGET_STEPS_PER_SEC = 105; // ~4-5 steps/frame @ 60fps -> ~98% in ~3.5-5s
const MANUAL_STEP_NUDGE = 15;
const AUTO_PAUSE_MAX_STEP = 550;

function mapTempX(temp: number): number {
  return HERO_PLOT.ox + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * HERO_PLOT.w;
}

function mapRainY(rain: number): number {
  return HERO_PLOT.oy - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * HERO_PLOT.h;
}

function mapUtoX(u: number): number {
  return HERO_PLOT.ox + (u + 1) * 0.5 * HERO_PLOT.w;
}

function mapVtoY(v: number): number {
  return HERO_PLOT.oy - (v + 1) * 0.5 * HERO_PLOT.h;
}

export interface Beat35FullMapController {
  root: SVGGElement;
  sunRays: SVGGElement;
  reset(immediate?: boolean): void;
  setGlobalPaused(paused: boolean): void;
  enterCloseState(): void;
  stopTraining(): void;
  getAccuracyPct(): number;
  getStep(): number;
  destroy(): void;
}

export function createBeat35FullMap(opts: {
  parent: SVGGElement;
  defs: SVGDefsElement;
  uid: string;
  onFinish: () => void;
  onReplayChapter: () => void;
  onUserResume?: () => void;
}): Beat35FullMapController {
  const { parent, defs, uid, onFinish, onUserResume } = opts;

  const shadowId = `ch3-b35-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const clipId = `ch3-b35-plot-clip-${uid}`;
  const cp = svgEl('clipPath', { id: clipId }, defs);
  svgEl(
    'rect',
    {
      x: HERO_PLOT.ox,
      y: HERO_PLOT.yTop,
      width: HERO_PLOT.w,
      height: HERO_PLOT.h,
    },
    cp
  );

  const root = svgEl('g', { class: 'ch3-beat35-root', opacity: 0 }, parent);
  gsap.set(root, { display: 'none' });

  // ── 1. Hero Left Plot (D: Rulers + Key Aesthetics) ─────────────────────────
  const plotG = svgEl('g', { class: 'ch3-b35-plot' }, root);

  // Subtle architectural header above plot
  svgText(
    'FARM MAP',
    {
      x: HERO_PLOT.ox + 44,
      y: 118,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.11em',
    },
    plotG
  );

  // Crisp inline HARVEST key aligned right above the plot top-right
  const keyG = svgEl('g', { 'pointer-events': 'none' }, plotG);
  svgEl('circle', { cx: 988, cy: 118, r: 5.2, fill: colors.green }, keyG);
  svgText(
    'Good yield',
    {
      x: 1000,
      y: 122.5,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
    },
    keyG
  );
  svgEl('path', { d: diamondPath(1096, 118, 5.8), fill: colors.rose }, keyG);
  svgText(
    'Poor yield',
    {
      x: 1108,
      y: 122.5,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
    },
    keyG
  );

  // Clipped interior layer: predicted emerald/rose region + crisp #111114 zero-contour isoline
  const clippedInterior = svgEl('g', { 'clip-path': `url(#${clipId})` }, plotG);
  const outerBoxCmd = `M ${HERO_PLOT.ox} ${HERO_PLOT.yTop} L ${HERO_PLOT.xEnd} ${HERO_PLOT.yTop} L ${HERO_PLOT.xEnd} ${HERO_PLOT.oy} L ${HERO_PLOT.ox} ${HERO_PLOT.oy} Z`;

  const poorRegionPath = svgEl(
    'path',
    {
      d: outerBoxCmd,
      fill: POOR_TINT,
      'fill-rule': 'evenodd',
    },
    clippedInterior
  );
  const goodRegionPath = svgEl(
    'path',
    {
      d: '',
      fill: GOOD_TINT,
      'fill-rule': 'evenodd',
    },
    clippedInterior
  );

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { 'pointer-events': 'none' }, clippedInterior);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (HERO_PLOT.ox + (i / 8.5) * HERO_PLOT.w).toFixed(1),
          cy: (HERO_PLOT.oy - (j / 5.5) * HERO_PLOT.h).toFixed(1),
          r: 2.0,
          fill: colors.borderStrong,
          opacity: 0.5,
        },
        dotMatrix
      );
    }
  }

  // Crisp #111114 zero-contour isoline (p = 0.5)
  const contourHaloPath = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 4.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.72,
    },
    clippedInterior
  );
  const contourLinePath = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: '#111114',
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    clippedInterior
  );

  // Hairline plot top/right frame
  svgEl(
    'path',
    {
      d: `M ${HERO_PLOT.ox} ${HERO_PLOT.yTop} L ${HERO_PLOT.xEnd} ${HERO_PLOT.yTop} L ${HERO_PLOT.xEnd} ${HERO_PLOT.oy}`,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    plotG
  );

  // Tactile D: Rulers + Key axes (Orange Temperature + Cobalt Rainfall)
  const axesG = svgEl('g', { 'pointer-events': 'none' }, plotG);
  svgEl(
    'path',
    {
      d: `M ${HERO_PLOT.ox} ${HERO_PLOT.oy} L ${HERO_PLOT.xEnd} ${HERO_PLOT.oy}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesG
  );
  svgEl(
    'path',
    {
      d: `M ${HERO_PLOT.ox} ${HERO_PLOT.oy} L ${HERO_PLOT.ox} ${HERO_PLOT.yTop}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    axesG
  );
  svgEl(
    'circle',
    {
      cx: HERO_PLOT.ox,
      cy: HERO_PLOT.oy,
      r: 5.2,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    axesG
  );

  for (let t = 12; t <= 40; t += 4) {
    const tx = mapTempX(t);
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx.toFixed(1),
        y1: HERO_PLOT.oy,
        x2: tx.toFixed(1),
        y2: HERO_PLOT.oy + (major ? 10 : 6),
        stroke: colors.orange,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesG
    );
    if (major) {
      svgText(
        `${t}°`,
        {
          x: tx.toFixed(1),
          y: HERO_PLOT.oy + 30,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14,
        },
        axesG
      );
    }
  }

  for (let r = 20; r <= 100; r += 20) {
    const ry = mapRainY(r);
    const major = r === 20 || r === 60 || r === 100;
    svgEl(
      'line',
      {
        x1: HERO_PLOT.ox - (major ? 10 : 6),
        y1: ry.toFixed(1),
        x2: HERO_PLOT.ox,
        y2: ry.toFixed(1),
        stroke: colors.cobalt,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesG
    );
    if (major) {
      svgText(
        `${r}`,
        {
          x: HERO_PLOT.ox - 16,
          y: (ry + 5).toFixed(1),
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 14,
        },
        axesG
      );
    }
  }

  svgText(
    'Temperature (°C)',
    {
      x: HERO_PLOT.xEnd,
      y: HERO_PLOT.oy + 62,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesG
  );
  svgText(
    'Rainfall (mm)',
    {
      x: HERO_PLOT.ox + 44,
      y: HERO_PLOT.yTop - 22,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesG
  );

  // Docked Sun Emblem at X-axis tip
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${HERO_PLOT.xEnd + 48}, ${HERO_PLOT.oy}) scale(0.4)` },
    axesG
  );
  svgEl('circle', { cx: 0, cy: 0, r: 64, fill: 'rgba(234, 88, 12, 0.065)' }, sunGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 50,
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
      d: describeArc(0, 0, 50, 220, 18),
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
    const inner = polarToSvg(0, 0, 26, i * 45);
    const outer = polarToSvg(0, 0, 36, i * 45);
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
  svgEl('circle', { cx: 0, cy: 0, r: 17, fill: colors.orange }, sunGroup);

  // Docked Rain Emblem at Y-axis tip
  const rainGroup = svgEl(
    'g',
    { transform: `translate(${HERO_PLOT.ox}, ${HERO_PLOT.yTop - 38}) scale(0.39)` },
    axesG
  );
  svgEl('circle', { cx: 0, cy: 0, r: 64, fill: 'rgba(0, 102, 255, 0.06)' }, rainGroup);
  svgEl(
    'path',
    {
      d: 'M 0 -29 C 0 -29 20 -4 20 9 A 20 20 0 1 1 -20 9 C -20 -4 0 -29 0 -29 Z',
      fill: colors.cobalt,
    },
    rainGroup
  );
  svgEl(
    'path',
    {
      d: 'M -9 8 A 10 10 0 0 0 -2 18',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    rainGroup
  );

  // All 334 Atoll & Valleys data points (pure 1.0 / 0.32 opacity feedback!)
  const pointsG = svgEl('g', { class: 'ch3-b35-points', 'pointer-events': 'none' }, plotG);
  const pointEls: SVGElement[] = ATOLL_FULL_POINTS.map((item) => {
    const px = mapTempX(item.point.temp);
    const py = mapRainY(item.point.rain);
    if (item.isGood) {
      return svgEl(
        'circle',
        {
          cx: px.toFixed(1),
          cy: py.toFixed(1),
          r: 4.9,
          fill: colors.green,
          stroke: '#FFFFFF',
          'stroke-width': 1.5,
        },
        pointsG
      );
    }
    return svgEl(
      'path',
      {
        d: diamondPath(px, py, 5.6),
        fill: colors.rose,
        stroke: '#FFFFFF',
        'stroke-width': 1.5,
        'stroke-linejoin': 'round',
      },
      pointsG
    );
  });

  // Optional Chapter 1 Held-Out Test Farms Overlay Layer (4 farms, including #3 inside hole!)
  const testFarmsG = svgEl(
    'g',
    { class: 'ch3-b35-test-farms', opacity: 0, 'pointer-events': 'none' },
    plotG
  );
  gsap.set(testFarmsG, { display: 'none' });

  interface TestFarmBadgeEl {
    farm: (typeof ATOLL_TEST_FARMS)[number];
    ring: SVGCircleElement;
    halo: SVGCircleElement;
    pillRect: SVGRectElement;
    pillText: SVGTextElement;
  }

  const testFarmEls: TestFarmBadgeEl[] = ATOLL_TEST_FARMS.map((farm) => {
    const px = mapTempX(farm.temp);
    const py = mapRainY(farm.rain);
    const g = svgEl('g', { class: `ch3-test-farm-${farm.id}` }, testFarmsG);
    setTransform(g, px, py, 1);

    const halo = svgEl('circle', { cx: 0, cy: 0, r: 22, fill: 'rgba(17, 17, 20, 0.08)' }, g);
    const ring = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 13.5,
        fill: '#FFFFFF',
        stroke: '#111114',
        'stroke-width': 2.6,
        filter: `url(#${shadowId})`,
      },
      g
    );
    svgText(
      farm.label,
      {
        x: 0,
        y: 4.6,
        'text-anchor': 'middle',
        fill: '#111114',
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
      },
      g
    );

    // Compact live prediction tag tucked cleanly beside marker
    const pillOffsetY = farm.id === 1 ? -28 : farm.id === 3 ? -29 : 29;
    const pillG = svgEl('g', {}, g);
    setTransform(pillG, 0, pillOffsetY, 1);
    const pillRect = svgEl(
      'rect',
      {
        x: -54,
        y: -12,
        width: 108,
        height: 24,
        rx: 12,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
        filter: `url(#${shadowId})`,
      },
      pillG
    );
    const pillText = svgText(
      'Pred: Poor',
      {
        x: 0,
        y: 4,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 11,
        'font-weight': 700,
      },
      pillG
    );

    return { farm, ring, halo, pillRect, pillText };
  });

  // ── 2. Right Gallery Minimal Plaque (#FAFAFC) ──────────────────────────────
  const plaqueG = svgEl('g', { class: 'ch3-b35-plaque' }, root);
  svgEl(
    'rect',
    {
      x: PLAQUE.x,
      y: PLAQUE.y,
      width: PLAQUE.w,
      height: PLAQUE.h,
      rx: 22,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    plaqueG
  );

  // Header
  svgText(
    'NEURAL NETWORK',
    {
      x: PLAQUE.x + PLAQUE.pad,
      y: PLAQUE.y + 38,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.11em',
    },
    plaqueG
  );
  svgText(
    `2 → 16 → 16 → 1 · ${FULL_MLP_PARAM_COUNT} params`,
    {
      x: PLAQUE.x + PLAQUE.w - PLAQUE.pad,
      y: PLAQUE.y + 38,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
    },
    plaqueG
  );
  svgEl(
    'line',
    {
      x1: PLAQUE.x + PLAQUE.pad,
      y1: PLAQUE.y + 54,
      x2: PLAQUE.x + PLAQUE.w - PLAQUE.pad,
      y2: PLAQUE.y + 54,
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    plaqueG
  );

  // Miniature Architectural 2 -> 16 -> 16 -> 1 Diagram
  const archG = svgEl('g', { class: 'ch3-b35-arch', 'pointer-events': 'none' }, plaqueG);
  const xIn = PLAQUE.x + 64;
  const xH1 = PLAQUE.x + 194;
  const xH2 = PLAQUE.x + 324;
  const xOut = PLAQUE.x + 452;
  const yTopArch = PLAQUE.y + 82;
  const yBotArch = PLAQUE.y + 312;
  const yMidArch = (yTopArch + yBotArch) * 0.5;
  const yIn = [yMidArch - 44, yMidArch + 44];
  const yHidden = Array.from({ length: 16 }, (_, i) => lerp(yTopArch, yBotArch, i / 15));

  // Edges (clean hairline lattice — layer counts already shown in header)
  const archEdgesG = svgEl('g', {}, archG);
  const edgesInH1: SVGLineElement[] = [];
  for (let i = 0; i < 16; i++) {
    for (let k = 0; k < 2; k++) {
      edgesInH1.push(
        svgEl(
          'line',
          {
            x1: xIn,
            y1: yIn[k].toFixed(1),
            x2: xH1,
            y2: yHidden[i].toFixed(1),
            stroke: k === 0 ? colors.orange : colors.cobalt,
            'stroke-width': 0.9,
            'stroke-opacity': 0.16,
          },
          archEdgesG
        )
      );
    }
  }

  // Representative 64 cross-edges for 16 -> 16 (keeps SVG light & visually airy)
  const edgesH1H2: Array<{ el: SVGLineElement; i: number; j: number }> = [];
  for (let i = 0; i < 16; i++) {
    const targets = [(i + 15) % 16, i, (i + 3) % 16, (i + 7) % 16];
    for (const j of targets) {
      edgesH1H2.push({
        i,
        j,
        el: svgEl(
          'line',
          {
            x1: xH1,
            y1: yHidden[i].toFixed(1),
            x2: xH2,
            y2: yHidden[j].toFixed(1),
            stroke: '#64748B',
            'stroke-width': 0.85,
            'stroke-opacity': 0.14,
          },
          archEdgesG
        ),
      });
    }
  }

  const edgesH2Out: SVGLineElement[] = [];
  for (let j = 0; j < 16; j++) {
    edgesH2Out.push(
      svgEl(
        'line',
        {
          x1: xH2,
          y1: yHidden[j].toFixed(1),
          x2: xOut,
          y2: yMidArch.toFixed(1),
          stroke: colors.green,
          'stroke-width': 1.05,
          'stroke-opacity': 0.22,
        },
        archEdgesG
      )
    );
  }

  // Nodes
  const archNodesG = svgEl('g', {}, archG);
  // 2 inputs
  svgEl(
    'circle',
    { cx: xIn, cy: yIn[0], r: 10.5, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.2 },
    archNodesG
  );
  svgText(
    'T',
    {
      x: xIn,
      y: yIn[0] + 4,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 700,
    },
    archNodesG
  );
  svgEl(
    'circle',
    { cx: xIn, cy: yIn[1], r: 10.5, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.2 },
    archNodesG
  );
  svgText(
    'R',
    {
      x: xIn,
      y: yIn[1] + 4,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 700,
    },
    archNodesG
  );

  // 16 L1 & 16 L2 nodes
  const h1NodeEls: SVGCircleElement[] = yHidden.map((y) =>
    svgEl(
      'circle',
      {
        cx: xH1,
        cy: y.toFixed(1),
        r: 4.5,
        fill: '#FFFFFF',
        stroke: '#3F3F46',
        'stroke-width': 1.5,
      },
      archNodesG
    )
  );
  const h2NodeEls: SVGCircleElement[] = yHidden.map((y) =>
    svgEl(
      'circle',
      {
        cx: xH2,
        cy: y.toFixed(1),
        r: 4.5,
        fill: '#FFFFFF',
        stroke: '#3F3F46',
        'stroke-width': 1.5,
      },
      archNodesG
    )
  );

  // 1 Yield output node
  const outHaloEl = svgEl(
    'circle',
    { cx: xOut, cy: yMidArch, r: 20, fill: 'rgba(22, 163, 74, 0.08)' },
    archNodesG
  );
  svgEl(
    'circle',
    {
      cx: xOut,
      cy: yMidArch,
      r: 13.5,
      fill: '#FFFFFF',
      stroke: colors.green,
      'stroke-width': 2.5,
      filter: `url(#${shadowId})`,
    },
    archNodesG
  );
  svgText(
    'Y',
    {
      x: xOut,
      y: yMidArch + 4.5,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 700,
    },
    archNodesG
  );

  // Divider below architecture
  const div2Y = PLAQUE.y + 354;
  svgEl(
    'line',
    {
      x1: PLAQUE.x + PLAQUE.pad,
      y1: div2Y,
      x2: PLAQUE.x + PLAQUE.w - PLAQUE.pad,
      y2: div2Y,
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    plaqueG
  );

  // Monochrome `tanh | ReLU` Segmented Toggle inside Plaque
  const actRowY = div2Y + 20;
  svgText(
    'ACTIVATION',
    {
      x: PLAQUE.x + PLAQUE.pad,
      y: actRowY + 23,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    plaqueG
  );

  const actPillW = 196;
  const actPillH = 36;
  const actSegW = (actPillW - 6) / 2;
  const actToggleG = svgEl(
    'g',
    {
      transform: `translate(${PLAQUE.x + PLAQUE.w - PLAQUE.pad - actPillW}, ${actRowY})`,
      role: 'radiogroup',
      'aria-label': 'Activation function',
    },
    plaqueG
  );

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: actPillW,
      height: actPillH,
      rx: actPillH / 2,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    actToggleG
  );
  const actActiveBg = svgEl(
    'rect',
    {
      x: 3,
      y: 3,
      width: actSegW,
      height: actPillH - 6,
      rx: (actPillH - 6) / 2,
      fill: colors.textPrimary,
      filter: `url(#${shadowId})`,
    },
    actToggleG
  );

  const actOptions: Array<{ id: FullMlpActivation; label: string }> = [
    { id: 'tanh', label: 'tanh' },
    { id: 'relu', label: 'ReLU' },
  ];
  const actLabelEls = new Map<FullMlpActivation, SVGTextElement>();
  const actItemEls = new Map<FullMlpActivation, SVGGElement>();

  actOptions.forEach((opt, idx) => {
    const sx = 3 + idx * actSegW;
    const itemG = svgEl(
      'g',
      {
        class: 'ch3-seg-radio',
        cursor: 'pointer',
        role: 'radio',
        tabindex: '0',
        'aria-checked': idx === 0 ? 'true' : 'false',
        'aria-label': opt.label,
        'data-act': opt.id,
      },
      actToggleG
    );
    svgEl(
      'rect',
      { x: sx, y: 0, width: actSegW, height: actPillH, rx: actPillH / 2, fill: 'transparent' },
      itemG
    );
    const txt = svgText(
      opt.label,
      {
        x: sx + actSegW / 2,
        y: actPillH / 2 + 4.8,
        'text-anchor': 'middle',
        fill: idx === 0 ? '#FFFFFF' : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 13.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      itemG
    );
    actLabelEls.set(opt.id, txt);
    actItemEls.set(opt.id, itemG);
    itemG.addEventListener('click', () => {
      if (isClosed) return;
      (itemG as unknown as HTMLElement).blur?.();
      switchActivation(opt.id);
    });
    itemG.addEventListener('keydown', (e) => {
      if (isClosed) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        switchActivation(opt.id);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        const nextOpt = actOptions[(idx + 1) % actOptions.length];
        switchActivation(nextOpt.id);
        (actItemEls.get(nextOpt.id) as unknown as HTMLElement)?.focus?.();
      }
    });
  });

  // Accuracy & Single-Line Reference Block
  const accBlockY = actRowY + 72;
  svgText(
    'ACCURACY',
    {
      x: PLAQUE.x + PLAQUE.pad,
      y: accBlockY,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    plaqueG
  );

  const accPctEl = svgText(
    '58%',
    {
      x: PLAQUE.x + PLAQUE.pad,
      y: accBlockY + 46,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 40,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
      class: 'ch3-b35-acc-pct',
    },
    plaqueG
  );

  const accFracEl = svgText(
    '194 / 334',
    {
      x: PLAQUE.x + PLAQUE.pad + 108,
      y: accBlockY + 42,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 500,
    },
    plaqueG
  );

  // Slim accuracy bar
  const barX = PLAQUE.x + PLAQUE.pad;
  const barY = accBlockY + 62;
  const barW = PLAQUE.innerW;
  svgEl(
    'rect',
    { x: barX, y: barY, width: barW, height: 7, rx: 3.5, fill: '#EBEBF2' },
    plaqueG
  );
  const accBarFill = svgEl(
    'rect',
    { x: barX, y: barY, width: barW * 0.58, height: 7, rx: 3.5, fill: '#111114' },
    plaqueG
  );

  // Clean single-row Error readout (no unexplained STEP counter or sparkline box)
  const statsY = barY + 46;
  svgText(
    'ERROR',
    {
      x: barX,
      y: statsY,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    plaqueG
  );
  const lossValEl = svgText(
    '0.69',
    {
      x: PLAQUE.x + PLAQUE.w - PLAQUE.pad,
      y: statsY,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 700,
    },
    plaqueG
  );

  // Show Ch.1 Test Farms Pill Toggle inside Plaque Footer
  const tfBtnY = statsY + 34;
  const tfBtnG = svgEl(
    'g',
    { class: 'ch3-b35-testfarms-btn', cursor: 'pointer', role: 'button', tabindex: '0' },
    plaqueG
  );
  const tfBtnRect = svgEl(
    'rect',
    {
      x: barX,
      y: tfBtnY,
      width: PLAQUE.innerW,
      height: 42,
      rx: 21,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.35,
    },
    tfBtnG
  );
  const tfBtnDot = svgEl(
    'circle',
    { cx: barX + 124, cy: tfBtnY + 21, r: 4.5, fill: colors.textSubtle },
    tfBtnG
  );
  const tfBtnLabel = svgText(
    'Show Ch.1 Test Farms',
    {
      x: PLAQUE.cx + 6,
      y: tfBtnY + 26,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 14,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    tfBtnG
  );

  const tfSummaryEl = svgText(
    '',
    {
      x: PLAQUE.cx,
      y: tfBtnY + 66,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 500,
      opacity: 0,
    },
    plaqueG
  );

  // ── 3. Bottom Action Capsule + Finish / Close Controls ─────────────────────
  const bottomBarG = svgEl('g', { class: 'ch3-b35-bottom' }, root);

  const capW = 396;
  const capH = 52;
  const capX = 474;
  const capY = 958;
  const capsuleG = svgEl('g', { transform: `translate(${capX}, ${capY})` }, bottomBarG);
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
      'stroke-width': 1.2,
      filter: `url(#${shadowId})`,
    },
    capsuleG
  );

  // Primary Train / Pause / Retrain button
  const trainBtnG = svgEl(
    'g',
    { class: 'ch3-b35-train-btn', cursor: 'pointer', role: 'button', tabindex: '0' },
    capsuleG
  );
  const trainBtnBg = svgEl(
    'rect',
    {
      x: 7,
      y: 7,
      width: 132,
      height: 38,
      rx: 19,
      fill: '#111114',
    },
    trainBtnG
  );
  const trainPlayGlyph = svgEl(
    'path',
    { d: 'M 31 20.5 L 41 26 L 31 31.5 Z', fill: '#FFFFFF' },
    trainBtnG
  );
  const trainPauseGlyph = svgEl('g', {}, trainBtnG);
  svgEl('rect', { x: 30, y: 20.5, width: 3.3, height: 11, rx: 1, fill: '#FFFFFF' }, trainPauseGlyph);
  svgEl('rect', { x: 36.5, y: 20.5, width: 3.3, height: 11, rx: 1, fill: '#FFFFFF' }, trainPauseGlyph);
  gsap.set(trainPauseGlyph, { display: 'none' });

  const trainBtnText = svgText(
    'Train',
    {
      x: 84,
      y: 31,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    trainBtnG
  );

  createSvgPillButton(capsuleG, {
    x: 149,
    y: 7,
    width: 108,
    height: 38,
    label: 'Step +15',
    tone: 'outline',
    fontSize: 13.8,
    onClick: () => handleManualStep(),
  });

  createSvgPillButton(capsuleG, {
    x: 267,
    y: 7,
    width: 122,
    height: 38,
    label: 'Scramble',
    tone: 'outline',
    fontSize: 13.8,
    onClick: () => handleScramble(),
  });

  // Finish -> button (bottom-right, flush with Right Plaque right edge 1832)
  const finishBtn: SvgButtonHandle = createSvgPillButton(bottomBarG, {
    x: 1692,
    y: 963,
    width: 140,
    height: 42,
    label: 'Finish →',
    tone: 'primary',
    fontSize: 14.5,
    onClick: () => {
      if (isClosed) return;
      onFinish();
    },
  });

  // Closing state: clean Chapter 3 complete ✓ badge (topbar already carries Replay)
  const closeGroup = svgEl('g', { class: 'ch3-b35-close', opacity: 0 }, bottomBarG);
  gsap.set(closeGroup, { display: 'none' });

  const completeBadge = svgEl('g', { transform: 'translate(1618, 963)' }, closeGroup);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 214,
      height: 42,
      rx: 21,
      fill: 'rgba(22, 163, 74, 0.085)',
      stroke: 'rgba(22, 163, 74, 0.34)',
      'stroke-width': 1.3,
    },
    completeBadge
  );
  svgText(
    'Chapter 3 complete ✓',
    {
      x: 107,
      y: 26,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
    },
    completeBadge
  );

  // ── State & Live Rendering ─────────────────────────────────────────────────
  let activation: FullMlpActivation = 'tanh';
  let seed = 1;
  let trainer: FullMlpTrainerState = createFullMlpTrainer(activation, seed);
  let isTraining = false;
  let isConverged = false;
  let isGlobalPaused = false;
  let isClosed = false;
  let showTestFarms = false;
  let rafId: number | null = null;
  let lastRafMs = 0;
  let stepAccum = 0;
  let cachedCorrect: Uint8Array | null = null;

  const syncTrainBtnUi = () => {
    const running = isTraining && !isGlobalPaused;
    trainBtnBg.setAttribute('fill', running ? '#0D9488' : '#111114');
    gsap.set(trainPlayGlyph, { display: running ? 'none' : '' });
    gsap.set(trainPauseGlyph, { display: running ? '' : 'none' });
    trainBtnText.textContent = running ? 'Pause' : isConverged ? 'Retrain' : 'Train';
  };

  const syncActivationUi = (immediate = false) => {
    const targetX = activation === 'tanh' ? 3 : 3 + actSegW;
    if (immediate) {
      gsap.killTweensOf(actActiveBg);
      actActiveBg.setAttribute('x', targetX.toFixed(1));
    } else {
      gsap.to(actActiveBg, { attr: { x: targetX }, duration: 0.22, ease: 'power3.out' });
    }
    actLabelEls.forEach((el, id) => {
      el.setAttribute('fill', id === activation ? '#FFFFFF' : colors.textMuted);
    });
    actItemEls.forEach((el, id) => {
      el.setAttribute('aria-checked', id === activation ? 'true' : 'false');
    });
  };

  const syncTestFarmsUi = (immediate = false) => {
    tfBtnRect.setAttribute('fill', showTestFarms ? '#111114' : '#FFFFFF');
    tfBtnRect.setAttribute('stroke', showTestFarms ? '#111114' : colors.borderStrong);
    tfBtnLabel.setAttribute('fill', showTestFarms ? '#FFFFFF' : colors.textPrimary);
    tfBtnLabel.textContent = showTestFarms ? 'Hide Ch.1 Test Farms' : 'Show Ch.1 Test Farms';
    tfBtnDot.setAttribute('fill', showTestFarms ? '#16A34A' : colors.textSubtle);

    if (showTestFarms) {
      gsap.set(testFarmsG, { display: '' });
      if (immediate) {
        gsap.set([testFarmsG, tfSummaryEl], { opacity: 1 });
      } else {
        gsap.to([testFarmsG, tfSummaryEl], { opacity: 1, duration: 0.28, ease: 'power2.out' });
      }
      updateTestFarmsPredictions();
    } else if (immediate) {
      gsap.set([testFarmsG, tfSummaryEl], { opacity: 0 });
      gsap.set(testFarmsG, { display: 'none' });
    } else {
      gsap.to([testFarmsG, tfSummaryEl], {
        opacity: 0,
        duration: 0.22,
        ease: 'power2.out',
        onComplete: () => {
          if (!showTestFarms) gsap.set(testFarmsG, { display: 'none' });
        },
      });
    }
  };

  const updateTestFarmsPredictions = () => {
    if (!showTestFarms) return;
    let rightCount = 0;
    let holeStr = '';
    for (const item of testFarmEls) {
      const pred = predictFullMlpWeather(trainer.params, activation, item.farm.temp, item.farm.rain);
      const predOutcome = pred.isGood ? 'good' : 'poor';
      const matchesTruth = predOutcome === item.farm.truth;
      if (matchesTruth) rightCount++;

      const accent = pred.isGood ? colors.green : colors.rose;
      item.ring.setAttribute('stroke', accent);
      item.halo.setAttribute('fill', pred.isGood ? 'rgba(22, 163, 74, 0.14)' : 'rgba(225, 29, 72, 0.14)');
      item.pillRect.setAttribute('stroke', accent);
      item.pillText.setAttribute('fill', accent);
      const conf = pred.isGood ? pred.prob : 1 - pred.prob;
      const pctStr = `${Math.round(conf * 100)}%`;
      item.pillText.textContent = pred.isGood ? `Good · ${pctStr}` : `Poor · ${pctStr}`;

      if (item.farm.id === 3) {
        holeStr = pred.isGood ? `#3 hole: Good (${pctStr})` : `#3 hole: Poor ✓ (${pctStr})`;
      }
    }
    tfSummaryEl.textContent = `Ch.1 test farms: ${rightCount}/4  ·  ${holeStr}`;
  };

  const renderArchActivity = () => {
    const h1 = trainer.h1Activity;
    const h2 = trainer.h2Activity;
    const activeAccent = activation === 'tanh' ? '#9333EA' : colors.cobalt;

    for (let i = 0; i < 16; i++) {
      const a1 = clamp(h1[i] * 1.15, 0.08, 1);
      h1NodeEls[i].setAttribute('stroke', a1 > 0.35 ? activeAccent : '#71717A');
      h1NodeEls[i].setAttribute('fill', a1 > 0.55 ? (activation === 'tanh' ? '#FAF5FF' : '#EFF6FF') : '#FFFFFF');
      edgesInH1[i * 2].setAttribute('stroke-opacity', (0.08 + a1 * 0.24).toFixed(2));
      edgesInH1[i * 2 + 1].setAttribute('stroke-opacity', (0.08 + a1 * 0.24).toFixed(2));

      const a2 = clamp(h2[i] * 1.15, 0.08, 1);
      h2NodeEls[i].setAttribute('stroke', a2 > 0.35 ? activeAccent : '#71717A');
      h2NodeEls[i].setAttribute('fill', a2 > 0.55 ? (activation === 'tanh' ? '#FAF5FF' : '#EFF6FF') : '#FFFFFF');
      edgesH2Out[i].setAttribute('stroke-opacity', (0.1 + a2 * 0.36).toFixed(2));
    }
    for (let k = 0; k < edgesH1H2.length; k++) {
      const e = edgesH1H2[k];
      const act = clamp((h1[e.i] + h2[e.j]) * 0.55, 0.06, 1);
      e.el.setAttribute('stroke-opacity', (0.06 + act * 0.18).toFixed(2));
    }
    const solvedGlow = trainer.metrics.pct >= 95 ? 0.18 : 0.08;
    outHaloEl.setAttribute('fill', `rgba(22, 163, 74, ${solvedGlow})`);
  };

  const renderAll = () => {
    const { goodLoops, boundarySegs } = computeFullMlpContours(trainer.params, activation);

    const loopCmds: string[] = [];
    for (let i = 0; i < goodLoops.length; i++) {
      const loop = goodLoops[i];
      const segs: string[] = [];
      for (let j = 0; j < loop.length; j++) {
        const px = mapUtoX(loop[j].u);
        const py = mapVtoY(loop[j].v);
        segs.push(`${j === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      loopCmds.push(segs.join(' ') + ' Z');
    }
    const goodD = loopCmds.join(' ');
    goodRegionPath.setAttribute('d', goodD);
    poorRegionPath.setAttribute('d', goodD ? `${outerBoxCmd} ${goodD}` : outerBoxCmd);

    const bCmds: string[] = [];
    for (let i = 0; i < boundarySegs.length; i++) {
      const [a, b] = boundarySegs[i];
      bCmds.push(
        `M ${mapUtoX(a.u).toFixed(1)} ${mapVtoY(a.v).toFixed(1)} L ${mapUtoX(b.u).toFixed(1)} ${mapVtoY(b.v).toFixed(1)}`
      );
    }
    const bD = bCmds.join(' ');
    contourHaloPath.setAttribute('d', bD);
    contourLinePath.setAttribute('d', bD);

    // Pure 1.0 / 0.32 opacity feedback on all 334 Atoll points
    const forceAll = cachedCorrect === null;
    if (!cachedCorrect) cachedCorrect = new Uint8Array(ATOLL_FULL_POINTS.length);
    for (let i = 0; i < ATOLL_FULL_POINTS.length; i++) {
      const ok = trainer.correctFlags[i];
      if (forceAll || cachedCorrect[i] !== ok) {
        pointEls[i].style.opacity = ok ? '1' : MISS_OPACITY;
        cachedCorrect[i] = ok;
      }
    }

    // Metrics
    const m = trainer.metrics;
    accPctEl.textContent = `${m.pct}%`;
    accPctEl.setAttribute('fill', m.pct >= 95 ? colors.green : colors.textPrimary);
    accFracEl.textContent = `${m.correctCount} / ${m.total}`;
    accBarFill.setAttribute('width', (barW * clamp(m.pct / 100, 0, 1)).toFixed(1));
    accBarFill.setAttribute('fill', m.pct >= 95 ? colors.green : '#111114');

    lossValEl.textContent = m.loss.toFixed(2);

    if (!isClosed) {
      finishBtn.setTone(m.pct >= 95 ? 'success' : 'primary');
    }

    renderArchActivity();
    updateTestFarmsPredictions();
  };

  const stopTraining = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    isTraining = false;
    stepAccum = 0;
    syncTrainBtnUi();
  };

  const tick = (nowMs: number) => {
    if (!isTraining || isClosed || isGlobalPaused) {
      rafId = null;
      return;
    }
    const dtSec = lastRafMs > 0 ? Math.min(0.05, (nowMs - lastRafMs) / 1000) : 1 / 60;
    lastRafMs = nowMs;

    stepAccum += dtSec * TARGET_STEPS_PER_SEC;
    const stepsToRun = Math.min(6, Math.floor(stepAccum));

    if (stepsToRun > 0) {
      stepAccum -= stepsToRun;
      const m = stepFullMlpAdam(trainer, stepsToRun);
      renderAll();

      // Graceful auto-pause once solved (switches button to Retrain!)
      if (
        (m.pct >= 98 && m.dataLoss < 0.085 && trainer.step >= 260) ||
        trainer.step >= AUTO_PAUSE_MAX_STEP
      ) {
        isConverged = true;
        stopTraining();
        return;
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  const startTraining = () => {
    if (isClosed) return;
    onUserResume?.();
    if (isConverged || trainer.step >= AUTO_PAUSE_MAX_STEP) {
      // Fresh run when user presses Retrain after convergence
      seed += 1;
      trainer = createFullMlpTrainer(activation, seed);
      cachedCorrect = null;
      isConverged = false;
      renderAll();
    }
    isTraining = true;
    lastRafMs = 0;
    stepAccum = 2; // Immediate crisp visual step
    syncTrainBtnUi();
    if (!isGlobalPaused && rafId === null) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const toggleTraining = () => {
    if (isClosed) return;
    if (isTraining) stopTraining();
    else startTraining();
  };

  const handleManualStep = () => {
    if (isClosed) return;
    onUserResume?.();
    if (isTraining) stopTraining();
    const m = stepFullMlpAdam(trainer, MANUAL_STEP_NUDGE);
    if (
      (m.pct >= 98 && m.dataLoss < 0.085 && trainer.step >= 260) ||
      trainer.step >= AUTO_PAUSE_MAX_STEP
    ) {
      isConverged = true;
    }
    syncTrainBtnUi();
    renderAll();
  };

  const handleScramble = () => {
    if (isClosed) return;
    onUserResume?.();
    if (isTraining) stopTraining();
    seed += 1;
    isConverged = false;
    trainer = createFullMlpTrainer(activation, seed);
    cachedCorrect = null;
    syncTrainBtnUi();
    renderAll();
  };

  const switchActivation = (next: FullMlpActivation) => {
    if (next === activation) return;
    onUserResume?.();
    if (isTraining) stopTraining();
    activation = next;
    seed += 1;
    isConverged = false;
    trainer = createFullMlpTrainer(activation, seed);
    cachedCorrect = null;
    syncActivationUi(false);
    syncTrainBtnUi();
    renderAll();
  };

  // Wire listeners
  trainBtnG.addEventListener('click', () => {
    (trainBtnG as unknown as HTMLElement).blur?.();
    toggleTraining();
  });
  trainBtnG.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      toggleTraining();
    }
  });

  tfBtnG.addEventListener('click', () => {
    (tfBtnG as unknown as HTMLElement).blur?.();
    onUserResume?.();
    showTestFarms = !showTestFarms;
    syncTestFarmsUi(false);
  });
  tfBtnG.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onUserResume?.();
      showTestFarms = !showTestFarms;
      syncTestFarmsUi(false);
    }
  });

  // Initial sync
  syncActivationUi(true);
  syncTestFarmsUi(true);
  syncTrainBtnUi();
  renderAll();

  return {
    root,
    sunRays,
    reset(immediate = true) {
      stopTraining();
      isClosed = false;
      isConverged = false;
      activation = 'tanh';
      seed = 1;
      showTestFarms = false;
      trainer = createFullMlpTrainer(activation, seed);
      cachedCorrect = null;

      actToggleG.setAttribute('pointer-events', 'auto');
      gsap.set(actToggleG, { opacity: 1 });
      capsuleG.setAttribute('pointer-events', 'auto');
      gsap.set(capsuleG, { opacity: 1, display: '' });
      finishBtn.setVisible(true);
      finishBtn.setTone('primary');
      gsap.set(closeGroup, { opacity: 0, display: 'none' });

      syncActivationUi(immediate);
      syncTestFarmsUi(immediate);
      syncTrainBtnUi();
      renderAll();
    },
    setGlobalPaused(paused: boolean) {
      isGlobalPaused = paused;
      syncTrainBtnUi();
      if (paused) {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      } else if (isTraining && !isClosed && rafId === null) {
        lastRafMs = 0;
        rafId = requestAnimationFrame(tick);
      }
    },
    enterCloseState() {
      stopTraining();
      isClosed = true;
      actToggleG.setAttribute('pointer-events', 'none');
      gsap.to(actToggleG, { opacity: 0.48, duration: 0.28, ease: 'power2.out' });
      capsuleG.setAttribute('pointer-events', 'none');
      gsap.to(capsuleG, {
        opacity: 0,
        duration: 0.28,
        ease: 'power2.out',
        onComplete: () => {
          if (isClosed) gsap.set(capsuleG, { display: 'none' });
        },
      });
      finishBtn.setVisible(false);
      gsap.set(closeGroup, { display: '' });
      gsap.to(closeGroup, { opacity: 1, duration: 0.42, ease: 'power2.out' });
    },
    stopTraining,
    getAccuracyPct() {
      return trainer.metrics.pct;
    },
    getStep() {
      return trainer.step;
    },
    destroy() {
      stopTraining();
      gsap.killTweensOf([root, actActiveBg, testFarmsG, tfSummaryEl, closeGroup, actToggleG, capsuleG]);
      root.remove();
    },
  };
}
