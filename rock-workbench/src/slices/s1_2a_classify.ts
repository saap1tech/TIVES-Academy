import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  COMPLEX_DATASETS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
  type YieldOutcome,
} from '../data/complexDatasets';
import { ATOLL_TEST_FARMS, type AtollTestFarm } from '../data/atollTestFarms';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

interface SliceHandle {
  replay(): void;
  destroy(): void;
}

const CAPTION_INITIAL =
  'Tap each ? marker directly on the map to cycle Good or Poor, then submit all four.';

// ── Locked Plot Geometry (exact match to settled Slice 1.1c D: Rulers + Key)
const OX = 490;
const OY = 840;
const PLOT_W = 950;
const PLOT_H = 620;
const X_END = OX + PLOT_W; // 1440
const Y_TOP = OY - PLOT_H; // 220

// Locked foreground/background separation opacity for historical dots
const BG_POINTS_OPACITY = 0.4;

const mapX = (temp: number) =>
  OX + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT_W;
const mapY = (rain: number) =>
  OY - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT_H;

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

function diamondPath(cx: number, cy: number, r: number): string {
  const k = r * 0.28;
  return [
    `M ${cx} ${cy - r}`,
    `Q ${cx + k} ${cy - r + k} ${cx + r} ${cy}`,
    `Q ${cx + r - k} ${cy + k} ${cx} ${cy + r}`,
    `Q ${cx - k} ${cy + r - k} ${cx - r} ${cy}`,
    `Q ${cx - r + k} ${cy - k} ${cx} ${cy - r}`,
    'Z',
  ].join(' ');
}

function checkPath(cx: number, cy: number, s: number): string {
  return `M ${(cx - s * 0.55).toFixed(1)} ${(cy + s * 0.02).toFixed(1)} L ${(cx - s * 0.12).toFixed(1)} ${(cy + s * 0.45).toFixed(1)} L ${(cx + s * 0.62).toFixed(1)} ${(cy - s * 0.42).toFixed(1)}`;
}

function crossPath(cx: number, cy: number, s: number): string {
  const d = s * 0.42;
  return `M ${(cx - d).toFixed(1)} ${(cy - d).toFixed(1)} L ${(cx + d).toFixed(1)} ${(cy + d).toFixed(1)} M ${(cx + d).toFixed(1)} ${(cy - d).toFixed(1)} L ${(cx - d).toFixed(1)} ${(cy + d).toFixed(1)}`;
}

function resetArrowPath(cx: number, cy: number, r: number): string {
  const start = polarToSvg(cx, cy, r, 50);
  const end = polarToSvg(cx, cy, r, 130);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 1 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)} M ${(end.x - 1.5).toFixed(2)} ${(end.y - 4.5).toFixed(2)} L ${end.x.toFixed(2)} ${end.y.toFixed(2)} L ${(end.x + 4.8).toFixed(2)} ${(end.y - 1.2).toFixed(2)}`;
}

interface PositionedTestFarm {
  farm: AtollTestFarm;
  px: number;
  py: number;
}

const TEST_FARMS: PositionedTestFarm[] = ATOLL_TEST_FARMS.map((farm) => ({
  farm,
  px: mapX(farm.temp),
  py: mapY(farm.rain),
}));

function captionForReveal(correct: number): string {
  if (correct === 4) {
    return '4 of 4 correct — you read every pocket, even the hidden blight eye and tight boundary.';
  }
  if (correct === 3) {
    return '3 of 4 correct — hover any farm or nearby historical season to inspect what tripped you up.';
  }
  return `${correct} of 4 correct — tricky microclimates! Inspect the blight eye (#3) and pocket edge (#4).`;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Locked Slice 1.2a Renderer
 * - Settled Atoll & Valleys (D: Rulers + Key), historical dots locked at 0.40
 *   (individual hovered historical dot still pops cleanly to 1.0 opacity)
 * - Tap-to-Cycle (`Good ↔ Poor`) + cobalt mystery-point hover glow
 * - Solid-black (`#111114`) reveal pills (`✓ Correct` / `× Wrong`) + true-yield
 *   marker morph + bottom capsule tokens badged with crisp `✓` / `×` on reveal
 * ──────────────────────────────────────────────────────────────────────────── */

function renderClassifySlice(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): SliceHandle {
  const dataset = COMPLEX_DATASETS['atoll-valleys'];
  const root = svgEl('g', { class: 's12a-root' }, svg);

  // Scoped SVG styles (zero global style.css edits; auto-cleaned on destroy)
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    .s12a-hit { cursor: pointer; }
    .s12a-btn-disabled { cursor: default; }
    .s12a-pill-hover:hover .s12a-pill-bg { fill: #F5F5F7; }
    .s12a-primary-active:hover .s12a-primary-bg { fill: #26262C; }
    .s12a-root text { user-select: none; -webkit-user-select: none; }
  `;
  root.appendChild(styleEl);

  // Full-stage transparent hit backdrop
  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix', 'pointer-events': 'none' }, root);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (OX + (i / 8.5) * PLOT_W).toFixed(1),
          cy: (OY - (j / 5.5) * PLOT_H).toFixed(1),
          r: 2.2,
          fill: colors.borderStrong,
          opacity: 0.6,
        },
        dotMatrix
      );
    }
  }

  // Color-accented Tactile Ruler Axes
  const axesGroup = svgEl('g', { class: 'tactile-rulers', 'pointer-events': 'none' }, root);
  svgEl(
    'path',
    {
      d: `M ${OX} ${OY} L ${X_END} ${OY}`,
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
      d: `M ${OX} ${OY} L ${OX} ${Y_TOP}`,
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
      cx: OX,
      cy: OY,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axesGroup
  );

  for (let t = 12; t <= 40; t += 4) {
    const tx = mapX(t);
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx,
        y1: OY,
        x2: tx,
        y2: OY + (major ? 10 : 6),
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
          x: tx,
          y: OY + 32,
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
        x1: OX - (major ? 10 : 6),
        y1: ry,
        x2: OX,
        y2: ry,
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
          x: OX - 18,
          y: ry + 5,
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
      x: X_END,
      y: OY + 72,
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
      x: OX + 46,
      y: Y_TOP - 42,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );

  // Docked Sun & Rain Emblems
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${X_END + 54}, ${OY}) scale(0.43)` },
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
  const sunRays = svgEl('g', { class: 'docked-sun-rays' }, sunGroup);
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

  const rainGroup = svgEl(
    'g',
    { transform: `translate(${OX}, ${Y_TOP - 52}) scale(0.43)` },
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

  // Continuous gentle sun rotation via native SVG rotate (zero origin bugs)
  const sunAngle = { deg: 0 };
  const sunSpin = gsap.to(sunAngle, {
    deg: 360,
    duration: 42,
    repeat: -1,
    ease: 'none',
    onUpdate: () => {
      sunRays.setAttribute('transform', `rotate(${sunAngle.deg.toFixed(2)})`);
    },
  });

  // Ultra-clean Top-Right HARVEST Key (nothing else in right margin)
  const keyGroup = svgEl('g', { class: 'harvest-key', 'pointer-events': 'none' }, root);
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

  const keyGoodRow = svgEl('g', { class: 'key-good-row' }, keyGroup);
  svgEl('circle', { cx: 1512, cy: 230, r: 8, fill: colors.green }, keyGoodRow);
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
    keyGoodRow
  );

  const keyPoorRow = svgEl('g', { class: 'key-poor-row' }, keyGroup);
  svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyPoorRow);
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
    keyPoorRow
  );

  svgText(
    `${dataset.points.length} seasons`,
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

  // Live Hover Projection Crosshairs
  const crosshairsGroup = svgEl(
    'g',
    { class: 'hover-crosshairs', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverLineX = svgEl(
    'line',
    {
      x1: OX,
      y1: OY,
      x2: OX,
      y2: OY,
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    crosshairsGroup
  );
  const hoverLineY = svgEl(
    'line',
    {
      x1: OX,
      y1: OY,
      x2: OX,
      y2: OY,
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    crosshairsGroup
  );

  // Settled 334 Historical Points locked cleanly at 0.40 opacity for foreground separation
  const pointsGroup = svgEl(
    'g',
    {
      class: 'dataset-points',
      opacity: BG_POINTS_OPACITY.toFixed(2),
      'pointer-events': 'none',
    },
    root
  );

  interface RenderedPoint {
    pt: FarmPoint;
    px: number;
    py: number;
  }

  const renderedPoints: RenderedPoint[] = dataset.points.map((pt) => {
    const px = mapX(pt.temp);
    const py = mapY(pt.rain);
    if (pt.outcome === 'good') {
      svgEl(
        'circle',
        {
          cx: px.toFixed(1),
          cy: py.toFixed(1),
          r: 5.7,
          fill: colors.green,
          stroke: colors.stageBg,
          'stroke-width': 1.9,
        },
        pointsGroup
      );
    } else {
      svgEl(
        'path',
        {
          d: diamondPath(px, py, 6.5),
          fill: colors.rose,
          stroke: colors.stageBg,
          'stroke-width': 1.9,
          'stroke-linejoin': 'round',
        },
        pointsGroup
      );
    }
    return { pt, px, py };
  });

  // Sliding Axis Beads
  const beadsGroup = svgEl(
    'g',
    { class: 'hover-beads', opacity: 0, 'pointer-events': 'none' },
    root
  );

  const beadX = svgEl('g', { class: 'bead-x' }, beadsGroup);
  svgEl(
    'circle',
    { cx: 0, cy: OY, r: 7.5, fill: colors.stageBg, stroke: colors.orange, 'stroke-width': 3.25 },
    beadX
  );
  svgEl(
    'rect',
    { x: -37, y: OY + 14, width: 74, height: 26, rx: 13, fill: colors.orange },
    beadX
  );
  const beadXText = svgText(
    '24.0°C',
    {
      x: 0,
      y: OY + 32,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    beadX
  );

  const beadY = svgEl('g', { class: 'bead-y' }, beadsGroup);
  svgEl(
    'circle',
    { cx: OX, cy: 0, r: 7.5, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 3.25 },
    beadY
  );
  svgEl(
    'rect',
    { x: OX - 86, y: -13, width: 70, height: 26, rx: 13, fill: colors.cobalt },
    beadY
  );
  const beadYText = svgText(
    '68mm',
    {
      x: OX - 51,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    beadY
  );

  // Dedicated Top-Layer Historical Hover Marker — ALWAYS pops hovered dot to full 1.0 opacity!
  const hoverMarker = svgEl(
    'g',
    { class: 'hover-marker', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverMarkerInner = svgEl('g', { class: 'hover-marker-inner' }, hoverMarker);
  const hoverOuterRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 15.5,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.2,
      'stroke-opacity': 0.48,
    },
    hoverMarkerInner
  );
  const hoverCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 9.8,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 3.2,
    },
    hoverMarkerInner
  );
  const hoverDiamond = svgEl(
    'path',
    {
      d: diamondPath(0, 0, 10.8),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
    },
    hoverMarkerInner
  );

  // Crisp Cobalt Hover Glow behind hovered mystery `?` farm
  const hoverGlowOuter = svgEl(
    'g',
    { class: 'mystery-hover-glow', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverGlowInner = svgEl('g', {}, hoverGlowOuter);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 44,
      fill: 'rgba(0, 102, 255, 0.085)',
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-dasharray': '5 5',
      'stroke-opacity': 0.58,
    },
    hoverGlowInner
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 31,
      fill: 'rgba(0, 102, 255, 0.06)',
    },
    hoverGlowInner
  );

  // Foreground Layer for the 4 `?` Test Farm Markers
  const markersLayer = svgEl('g', { class: 'test-farms-layer' }, root);

  // Historical Hover Inspection Pill
  const tooltip = svgEl(
    'g',
    { class: 'hover-tooltip', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const tipW = 248;
  const tipH = 74;
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: tipW,
      height: tipH,
      rx: 13,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    tooltip
  );
  const tipDot = svgEl('circle', { cx: 22, cy: 25, r: 5.5, fill: colors.green }, tooltip);
  const tipDiamond = svgEl(
    'path',
    { d: diamondPath(22, 25, 6.5), fill: colors.rose },
    tooltip
  );
  const tipOutcome = svgText(
    'Good yield',
    {
      x: 37,
      y: 30,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    tooltip
  );
  const tipYear = svgText(
    '2022',
    {
      x: tipW - 16,
      y: 29,
      'text-anchor': 'end',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl(
    'line',
    {
      x1: 16,
      y1: 42,
      x2: tipW - 16,
      y2: 42,
      stroke: colors.gridLine,
      'stroke-width': 1.25,
    },
    tooltip
  );
  svgEl('circle', { cx: 21, cy: 56, r: 3.5, fill: colors.orange }, tooltip);
  const tipTempText = svgText(
    '24.0 °C',
    {
      x: 32,
      y: 61,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl('circle', { cx: 132, cy: 56, r: 3.5, fill: colors.cobalt }, tooltip);
  const tipRainText = svgText(
    '68 mm',
    {
      x: 143,
      y: 61,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    tooltip
  );

  // Topmost UI Layer (pre-reveal hover hint, solid-black reveal pills, bottom action capsule)
  const uiLayer = svgEl('g', { class: 'variant-ui-layer' }, root);

  // ── Build the 4 Mystery Markers + Solid-Black Reveal Pills
  const markerR = 18;
  const activeTweens: gsap.core.Tween[] = [];
  const activeTimelines: gsap.core.Timeline[] = [];

  const farmNodes = TEST_FARMS.map((tf) => {
    const outer = svgEl(
      'g',
      {
        class: `s12a-marker s12a-hit farm-marker-${tf.farm.id}`,
        transform: `translate(${tf.px.toFixed(1)}, ${tf.py.toFixed(1)})`,
        'data-ui-interactive': 'true',
      },
      markersLayer
    );

    // Generous circular hit target
    svgEl('circle', { cx: 0, cy: 0, r: 28, fill: 'transparent' }, outer);

    const inner = svgEl('g', { class: 'marker-inner' }, outer);

    const ripple = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 2.4,
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );

    const focusRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 7,
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2.4,
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );

    const predHalo = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 6,
        fill: 'none',
        stroke: colors.green,
        'stroke-width': 2,
        'stroke-dasharray': '4 4',
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );

    // Subtle monochrome confirmation / correction ring shown on reveal
    const revealRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 6.5,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 2.2,
        display: 'none',
        'pointer-events': 'none',
      },
      inner
    );

    const bodyGroup = svgEl('g', { 'pointer-events': 'none' }, inner);

    // Unmarked `?` seal
    const unmarkedGroup = svgEl('g', {}, bodyGroup);
    svgEl('circle', { cx: 0, cy: 0, r: markerR + 3, fill: colors.stageBg }, unmarkedGroup);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: colors.stageBg,
        stroke: colors.textPrimary,
        'stroke-width': 2.8,
      },
      unmarkedGroup
    );
    svgText(
      '?',
      {
        x: 0,
        y: 7.5,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 22,
        'font-weight': 700,
      },
      unmarkedGroup
    );

    // Good yield seal (vivid green circle)
    const goodGroup = svgEl('g', { display: 'none' }, bodyGroup);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: colors.green,
        stroke: colors.stageBg,
        'stroke-width': 3.2,
      },
      goodGroup
    );
    svgEl('circle', { cx: 0, cy: 0, r: 4.5, fill: colors.stageBg }, goodGroup);

    // Poor yield seal (vivid rose rounded diamond)
    const poorGroup = svgEl('g', { display: 'none' }, bodyGroup);
    svgEl(
      'path',
      {
        d: diamondPath(0, 0, markerR + 2.8),
        fill: colors.rose,
        stroke: colors.stageBg,
        'stroke-width': 3.2,
        'stroke-linejoin': 'round',
      },
      poorGroup
    );
    svgEl('path', { d: diamondPath(0, 0, 5), fill: colors.stageBg }, poorGroup);

    // Bottom-right numbered index badge (`1`..`4`)
    const indexTag = svgEl(
      'g',
      { transform: `translate(${markerR + 2}, ${markerR - 1})`, 'pointer-events': 'none' },
      inner
    );
    const indexBg = svgEl(
      'rect',
      {
        x: -13,
        y: -10,
        width: 26,
        height: 20,
        rx: 10,
        fill: colors.textPrimary,
        stroke: colors.stageBg,
        'stroke-width': 2,
      },
      indexTag
    );
    svgText(
      String(tf.farm.id),
      {
        x: 0,
        y: 4.5,
        'text-anchor': 'middle',
        fill: colors.stageBg,
        'font-family': fonts.mono,
        'font-size': 11.5,
        'font-weight': 600,
      },
      indexTag
    );

    // ── Solid-Black (`#111114`) Reveal Tooltip Pill anchored above each farm
    const revealPillOuter = svgEl(
      'g',
      {
        transform: `translate(${tf.px.toFixed(1)}, ${tf.py.toFixed(1)})`,
        display: 'none',
        'pointer-events': 'none',
      },
      uiLayer
    );
    const revealPillInner = svgEl('g', {}, revealPillOuter);

    // Delicate vertical hairline stem
    svgEl(
      'line',
      {
        x1: 0,
        y1: -24,
        x2: 0,
        y2: -36,
        stroke: colors.textPrimary,
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
      },
      revealPillInner
    );

    const pillBox = svgEl('g', { transform: 'translate(0, -53)' }, revealPillInner);
    const pillRect = svgEl(
      'rect',
      {
        x: -56,
        y: -17,
        width: 112,
        height: 34,
        rx: 17,
        fill: colors.textPrimary,
      },
      pillBox
    );
    const pillCheck = svgEl(
      'path',
      {
        d: checkPath(-33, 0, 9.5),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      pillBox
    );
    const pillCross = svgEl(
      'path',
      {
        d: crossPath(-29, 0, 9.2),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
        display: 'none',
      },
      pillBox
    );
    const pillLabel = svgText(
      'Correct',
      {
        x: -18,
        y: 5,
        fill: colors.stageBg,
        'font-family': fonts.ui,
        'font-size': 14.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
      },
      pillBox
    );

    const anim = { y: 0, sx: 1, sy: 1, opacity: 1 };
    const pillAnim = { y: 12, s: 0.86, opacity: 0 };
    let rippleTween: gsap.core.Tween | null = null;

    const syncAnim = () => {
      inner.setAttribute(
        'transform',
        `translate(0, ${anim.y.toFixed(2)}) scale(${anim.sx.toFixed(3)}, ${anim.sy.toFixed(3)})`
      );
      inner.setAttribute('opacity', anim.opacity.toFixed(3));
    };

    const setShape = (outcome: YieldOutcome | null) => {
      unmarkedGroup.setAttribute('display', outcome === null ? '' : 'none');
      goodGroup.setAttribute('display', outcome === 'good' ? '' : 'none');
      poorGroup.setAttribute('display', outcome === 'poor' ? '' : 'none');
    };

    const pop = (peak = 1.22) => {
      gsap.killTweensOf(anim);
      anim.y = 0;
      anim.opacity = 1;
      anim.sx = peak;
      anim.sy = peak;
      syncAnim();
      gsap.to(anim, {
        sx: 1,
        sy: 1,
        duration: 0.28,
        ease: 'back.out(2.1)',
        onUpdate: syncAnim,
      });
    };

    const pulseRipple = (color: string) => {
      rippleTween?.kill();
      const rp = { r: markerR, opacity: 0.52 };
      ripple.setAttribute('stroke', color);
      rippleTween = gsap.to(rp, {
        r: markerR + 24,
        opacity: 0,
        duration: 0.42,
        ease: 'power2.out',
        onUpdate: () => {
          ripple.setAttribute('r', rp.r.toFixed(1));
          ripple.setAttribute('opacity', rp.opacity.toFixed(3));
        },
      });
    };

    const killTweens = () => {
      gsap.killTweensOf(anim);
      gsap.killTweensOf(pillAnim);
      rippleTween?.kill();
    };

    return {
      tf,
      outer,
      inner,
      focusRing,
      predHalo,
      revealRing,
      indexBg,
      revealPillOuter,
      revealPillInner,
      pillRect,
      pillCheck,
      pillCross,
      pillLabel,
      anim,
      pillAnim,
      syncAnim,
      setShape,
      pop,
      pulseRipple,
      killTweens,
    };
  });

  // Compact hover hint pill above a hovered `?` farm (pre-reveal only)
  const hintPill = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, uiLayer);
  const hintRect = svgEl(
    'rect',
    { x: -118, y: -17, width: 236, height: 34, rx: 17, fill: colors.textPrimary },
    hintPill
  );
  const hintText = svgText(
    '#1 · Click → Good',
    {
      x: 0,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 500,
    },
    hintPill
  );

  // ── Slim Bottom-Center Floating Action Capsule (`1 2 3 4 | Submit all 4 →` / `Score | Re-reveal | Reset`)
  const barW = 552;
  const barH = 54;
  const barX = Math.round(OX + PLOT_W / 2 - barW / 2); // 689
  const barY = 958;

  const bar = svgEl(
    'g',
    {
      class: 'b-bottom-bar',
      transform: `translate(${barX}, ${barY})`,
      'data-ui-interactive': 'true',
    },
    uiLayer
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: barW,
      height: barH,
      rx: 27,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    bar
  );

  // 4 tactile tokens — badged with crisp monochrome `✓` / `×` on reveal!
  const barTokens = TEST_FARMS.map((tf, i) => {
    const cx = 36 + i * 52;
    const cy = barH / 2;
    const g = svgEl(
      'g',
      {
        class: 's12a-hit',
        transform: `translate(${cx}, ${cy})`,
        'data-ui-interactive': 'true',
      },
      bar
    );
    svgEl('circle', { cx: 0, cy: 0, r: 22, fill: 'transparent' }, g);

    const emptyCircle = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 15,
        fill: colors.surface,
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
        'stroke-dasharray': '3 3',
      },
      g
    );
    const goodCircle = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 15, fill: colors.green, display: 'none' },
      g
    );
    const poorDiamond = svgEl(
      'path',
      { d: diamondPath(0, 0, 16.5), fill: colors.rose, display: 'none' },
      g
    );
    const numTxt = svgText(
      String(tf.farm.id),
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      g
    );

    // Subtle monochrome outer ring on reveal
    const verdictRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 19.5,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 1.8,
        display: 'none',
        'pointer-events': 'none',
      },
      g
    );

    // Crisp solid-ink `✓` / `×` corner badge perched cleanly at top-right of each token
    const verdictBadge = svgEl(
      'g',
      { transform: 'translate(12, -11)', display: 'none', 'pointer-events': 'none' },
      g
    );
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 7.5,
        fill: colors.textPrimary,
        stroke: colors.stageBg,
        'stroke-width': 1.8,
      },
      verdictBadge
    );
    const badgeCheck = svgEl(
      'path',
      {
        d: checkPath(0, 0, 6.8),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      verdictBadge
    );
    const badgeCross = svgEl(
      'path',
      {
        d: crossPath(0, 0, 6.6),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2,
        'stroke-linecap': 'round',
        display: 'none',
      },
      verdictBadge
    );

    return {
      tf,
      g,
      emptyCircle,
      goodCircle,
      poorDiamond,
      numTxt,
      verdictRing,
      verdictBadge,
      badgeCheck,
      badgeCross,
    };
  });

  svgEl(
    'line',
    { x1: 232, y1: 12, x2: 232, y2: barH - 12, stroke: colors.border, 'stroke-width': 1.4 },
    bar
  );

  // Submit pill (pre-reveal)
  const submitBtn = svgEl(
    'g',
    {
      class: 's12a-btn-disabled',
      transform: 'translate(248, 8)',
      'data-ui-interactive': 'true',
    },
    bar
  );
  const submitBg = svgEl(
    'rect',
    {
      class: 's12a-primary-bg',
      x: 0,
      y: 0,
      width: 292,
      height: 38,
      rx: 19,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    submitBtn
  );
  const submitTxt = svgText(
    'Tap markers  (0/4)',
    {
      x: 146,
      y: 24,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    submitBtn
  );

  // Post-reveal controls: monochrome Score + Re-reveal + Reset
  const revealedRight = svgEl(
    'g',
    { transform: 'translate(248, 8)', display: 'none', 'data-ui-interactive': 'true' },
    bar
  );
  const scoreTxt = svgText(
    '3 / 4 correct',
    {
      x: 54,
      y: 24.5,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 15.5,
      'font-weight': 700,
    },
    revealedRight
  );

  const reRevealBtn = svgEl(
    'g',
    {
      class: 's12a-hit s12a-pill-hover',
      transform: 'translate(114, 0)',
      'data-ui-interactive': 'true',
    },
    revealedRight
  );
  svgEl(
    'rect',
    {
      class: 's12a-pill-bg',
      x: 0,
      y: 0,
      width: 92,
      height: 38,
      rx: 19,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    reRevealBtn
  );
  svgText(
    'Re-reveal',
    {
      x: 46,
      y: 23.5,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    reRevealBtn
  );

  const resetBtn = svgEl(
    'g',
    {
      class: 's12a-hit s12a-pill-hover',
      transform: 'translate(212, 0)',
      'data-ui-interactive': 'true',
    },
    revealedRight
  );
  svgEl(
    'rect',
    {
      class: 's12a-pill-bg',
      x: 0,
      y: 0,
      width: 82,
      height: 38,
      rx: 19,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    resetBtn
  );
  svgEl(
    'path',
    {
      d: resetArrowPath(20, 19, 5.5),
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'pointer-events': 'none',
    },
    resetBtn
  );
  svgText(
    'Reset',
    {
      x: 52,
      y: 23.5,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    resetBtn
  );

  // ── Interaction State & Magnetic Hover Coordination
  const picks: Record<1 | 2 | 3 | 4, YieldOutcome | null> = {
    1: null,
    2: null,
    3: null,
    4: null,
  };
  let revealed = false;
  let hoveredFarmId: (1 | 2 | 3 | 4) | null = null;
  let hoveredItem: RenderedPoint | null = null;
  let pinnedAxes: { px: number; py: number; temp: number; rain: number } | null = null;
  let dropTl: gsap.core.Timeline | null = null;

  const glowAnim = { s: 0.85, opacity: 0 };
  const beadPos = { x: OX, y: OY };
  const tipPos = { x: OX, y: OY };
  const markerPop = { s: 1 };

  const syncGlowAnim = () => {
    hoverGlowInner.setAttribute('transform', `scale(${glowAnim.s.toFixed(3)})`);
    hoverGlowOuter.setAttribute('opacity', glowAnim.opacity.toFixed(3));
  };

  const showHoverGlow = (px: number, py: number) => {
    hoverGlowOuter.setAttribute('transform', `translate(${px.toFixed(1)}, ${py.toFixed(1)})`);
    gsap.killTweensOf(glowAnim);
    glowAnim.s = 0.86;
    syncGlowAnim();
    gsap.to(glowAnim, {
      s: 1,
      opacity: 1,
      duration: 0.2,
      ease: 'back.out(1.6)',
      onUpdate: syncGlowAnim,
    });
  };

  const hideHoverGlow = () => {
    gsap.killTweensOf(glowAnim);
    gsap.to(glowAnim, {
      s: 0.9,
      opacity: 0,
      duration: 0.14,
      ease: 'power2.out',
      onUpdate: syncGlowAnim,
    });
  };

  const syncCrosshairsAndBeads = () => {
    beadX.setAttribute('transform', `translate(${beadPos.x.toFixed(1)}, 0)`);
    beadY.setAttribute('transform', `translate(0, ${beadPos.y.toFixed(1)})`);
    hoverLineX.setAttribute('x1', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('x2', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('y1', OY.toFixed(1));
    hoverLineX.setAttribute('y2', beadPos.y.toFixed(1));
    hoverLineY.setAttribute('x1', OX.toFixed(1));
    hoverLineY.setAttribute('x2', beadPos.x.toFixed(1));
    hoverLineY.setAttribute('y1', beadPos.y.toFixed(1));
    hoverLineY.setAttribute('y2', beadPos.y.toFixed(1));
  };

  const syncTooltip = () => {
    tooltip.setAttribute('transform', `translate(${tipPos.x.toFixed(1)}, ${tipPos.y.toFixed(1)})`);
  };

  const syncMarkerPop = () => {
    hoverMarkerInner.setAttribute('transform', `scale(${markerPop.s.toFixed(3)})`);
  };

  const moveAxesTo = (
    px: number,
    py: number,
    temp: number,
    rain: number,
    animate: boolean
  ) => {
    beadXText.textContent = `${temp.toFixed(1)}°C`;
    beadYText.textContent = `${rain}mm`;
    gsap.killTweensOf(beadPos);
    if (!animate) {
      beadPos.x = px;
      beadPos.y = py;
      syncCrosshairsAndBeads();
    } else {
      gsap.to(beadPos, {
        x: px,
        y: py,
        duration: 0.14,
        ease: 'power3.out',
        onUpdate: syncCrosshairsAndBeads,
      });
    }
    gsap.to([crosshairsGroup, beadsGroup], {
      opacity: 1,
      duration: 0.14,
      overwrite: 'auto',
    });
  };

  const applyHistoricalHover = (item: RenderedPoint | null) => {
    if (item === hoveredItem) return;
    const wasHovering = hoveredItem !== null;
    const axesVisible = wasHovering || pinnedAxes !== null;
    hoveredItem = item;

    if (!item) {
      svg.style.cursor = 'default';
      gsap.killTweensOf([tipPos, markerPop]);
      gsap.to([hoverMarker, tooltip], { opacity: 0, duration: 0.14, overwrite: 'auto' });
      gsap.to([keyGoodRow, keyPoorRow], { opacity: 1, duration: 0.16, overwrite: 'auto' });

      if (pinnedAxes) {
        moveAxesTo(pinnedAxes.px, pinnedAxes.py, pinnedAxes.temp, pinnedAxes.rain, true);
      } else {
        gsap.to([crosshairsGroup, beadsGroup], { opacity: 0, duration: 0.14, overwrite: 'auto' });
      }
      return;
    }

    svg.style.cursor = 'pointer';
    const isGood = item.pt.outcome === 'good';

    // Top-layer hovered historical dot pops cleanly to full 1.0 opacity
    hoverOuterRing.setAttribute('stroke', isGood ? colors.green : colors.rose);
    hoverCircle.style.display = isGood ? '' : 'none';
    hoverDiamond.style.display = isGood ? 'none' : '';
    hoverMarker.setAttribute(
      'transform',
      `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})`
    );

    tipDot.style.display = isGood ? '' : 'none';
    tipDiamond.style.display = isGood ? 'none' : '';
    tipOutcome.textContent = isGood ? 'Good yield' : 'Poor yield';
    tipOutcome.setAttribute('fill', isGood ? colors.green : colors.rose);
    tipYear.textContent = String(item.pt.year);
    tipTempText.textContent = `${item.pt.temp.toFixed(1)} °C`;
    tipRainText.textContent = `${item.pt.rain} mm`;

    const flipLeft = item.px > X_END - tipW - 10;
    const flipBelow = item.py < Y_TOP + tipH + 24;
    const tx = flipLeft ? item.px - tipW - 24 : item.px + 24;
    const ty = flipBelow ? item.py + 22 : item.py - tipH - 18;

    moveAxesTo(item.px, item.py, item.pt.temp, item.pt.rain, axesVisible);

    gsap.killTweensOf(tipPos);
    if (!wasHovering) {
      tipPos.x = tx;
      tipPos.y = ty;
      syncTooltip();
    } else {
      gsap.to(tipPos, {
        x: tx,
        y: ty,
        duration: 0.12,
        ease: 'power3.out',
        onUpdate: syncTooltip,
      });
    }

    gsap.to([hoverMarker, tooltip], { opacity: 1, duration: 0.14, overwrite: 'auto' });

    gsap.killTweensOf(markerPop);
    markerPop.s = 0.84;
    syncMarkerPop();
    gsap.to(markerPop, {
      s: 1,
      duration: 0.18,
      ease: 'back.out(2)',
      onUpdate: syncMarkerPop,
    });

    gsap.to(keyGoodRow, { opacity: isGood ? 1 : 0.42, duration: 0.15, overwrite: 'auto' });
    gsap.to(keyPoorRow, { opacity: isGood ? 0.42 : 1, duration: 0.15, overwrite: 'auto' });
  };

  const pinAxesTo = (px: number, py: number, temp: number, rain: number) => {
    const wasVisible = hoveredItem !== null || pinnedAxes !== null;
    pinnedAxes = { px, py, temp, rain };
    if (!hoveredItem) {
      moveAxesTo(px, py, temp, rain, wasVisible);
    }
  };

  const releaseAxes = () => {
    pinnedAxes = null;
    if (!hoveredItem) {
      gsap.to([crosshairsGroup, beadsGroup], { opacity: 0, duration: 0.14, overwrite: 'auto' });
    }
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const ctm = root.getScreenCTM() ?? svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  };

  const onPointerMove = (event: PointerEvent) => {
    const pos = clientToSvg(event.clientX, event.clientY);
    if (!pos) return;
    const { x, y } = pos;

    const targetEl = event.target instanceof Element ? event.target : null;
    if (targetEl?.closest('[data-ui-interactive="true"]')) {
      applyHistoricalHover(null);
      return;
    }

    // 28px exclusion buffer around each `?` farm center
    for (const tf of TEST_FARMS) {
      const dx = tf.px - x;
      const dy = tf.py - y;
      if (dx * dx + dy * dy <= 28 * 28) {
        applyHistoricalHover(null);
        return;
      }
    }

    if (x < OX - 36 || x > X_END + 36 || y < Y_TOP - 36 || y > OY + 36) {
      applyHistoricalHover(null);
      return;
    }

    let nearest: RenderedPoint | null = null;
    let bestDistSq = 20 * 20;
    for (const item of renderedPoints) {
      const dx = item.px - x;
      const dy = item.py - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        nearest = item;
      }
    }
    applyHistoricalHover(nearest);
  };

  const onPointerLeave = () => {
    applyHistoricalHover(null);
  };

  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);

  // ── Classify & Reveal Logic
  const markedCount = () =>
    TEST_FARMS.reduce((n, tf) => n + (picks[tf.farm.id] ? 1 : 0), 0);

  const killRevealAnimations = () => {
    activeTweens.forEach((t) => t.kill());
    activeTweens.length = 0;
    activeTimelines.forEach((tl) => tl.kill());
    activeTimelines.length = 0;
  };

  const refreshHint = () => {
    if (!hoveredFarmId || revealed) {
      gsap.to(hintPill, { opacity: 0, duration: 0.12, overwrite: 'auto' });
      return;
    }
    const tf = TEST_FARMS[hoveredFarmId - 1];
    const pick = picks[hoveredFarmId];
    const nextHint =
      pick === null
        ? 'Click → Good'
        : pick === 'good'
          ? 'Picked Good · Click → Poor'
          : 'Picked Poor · Click → Good';
    const fullText = `#${tf.farm.id}  (${tf.farm.temp.toFixed(1)}°C, ${tf.farm.rain}mm) · ${nextHint}`;
    hintText.textContent = fullText;
    const estW = Math.max(226, fullText.length * 7.6 + 28);
    hintRect.setAttribute('x', (-estW / 2).toFixed(1));
    hintRect.setAttribute('width', estW.toFixed(1));
    hintPill.setAttribute(
      'transform',
      `translate(${tf.px.toFixed(1)}, ${(tf.py - 48).toFixed(1)})`
    );
    gsap.to(hintPill, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const syncUI = () => {
    const count = markedCount();
    const ready = count === 4;

    farmNodes.forEach((n) => {
      const id = n.tf.farm.id;
      const pick = picks[id];
      const focused = hoveredFarmId === id;
      n.focusRing.setAttribute('opacity', focused ? '1' : '0');

      if (!revealed) {
        n.revealRing.setAttribute('display', 'none');
        n.revealPillOuter.setAttribute('display', 'none');
        n.setShape(pick);
        if (!pick) {
          n.predHalo.setAttribute('opacity', '0');
          n.indexBg.setAttribute('fill', focused ? colors.cobalt : colors.textPrimary);
        } else {
          n.predHalo.setAttribute('stroke', pick === 'good' ? colors.green : colors.rose);
          n.predHalo.setAttribute('opacity', focused ? '0' : '0.5');
          n.indexBg.setAttribute('fill', pick === 'good' ? colors.green : colors.rose);
        }
      } else {
        n.predHalo.setAttribute('opacity', '0');
        n.indexBg.setAttribute('fill', colors.textPrimary);
      }
    });

    barTokens.forEach((t) => {
      const pick = picks[t.tf.farm.id];
      const shown = revealed ? t.tf.farm.truth : pick;
      t.emptyCircle.setAttribute('display', shown ? 'none' : '');
      t.goodCircle.setAttribute('display', shown === 'good' ? '' : 'none');
      t.poorDiamond.setAttribute('display', shown === 'poor' ? '' : 'none');
      t.numTxt.setAttribute('fill', shown ? colors.stageBg : colors.textMuted);

      if (revealed) {
        const right = pick === t.tf.farm.truth;
        t.verdictRing.removeAttribute('display');
        t.verdictRing.setAttribute('stroke', right ? colors.textPrimary : colors.textMuted);
        t.verdictRing.setAttribute('stroke-dasharray', right ? '' : '3 3');
        t.verdictBadge.removeAttribute('display');
        t.badgeCheck.setAttribute('display', right ? '' : 'none');
        t.badgeCross.setAttribute('display', right ? 'none' : '');
      } else {
        t.verdictRing.setAttribute('display', 'none');
        t.verdictBadge.setAttribute('display', 'none');
      }
    });

    if (!revealed) {
      submitBtn.removeAttribute('display');
      revealedRight.setAttribute('display', 'none');
      if (ready) {
        submitBtn.setAttribute('class', 's12a-hit s12a-primary-active');
        submitBg.setAttribute('fill', colors.textPrimary);
        submitBg.setAttribute('stroke', colors.textPrimary);
        submitTxt.setAttribute('fill', colors.stageBg);
        submitTxt.textContent = 'Submit all 4  →';
      } else {
        submitBtn.setAttribute('class', 's12a-btn-disabled');
        submitBg.setAttribute('fill', colors.surface);
        submitBg.setAttribute('stroke', colors.border);
        submitTxt.setAttribute('fill', colors.textSubtle);
        submitTxt.textContent = `Tap markers  (${count}/4)`;
      }
    } else {
      const correct = TEST_FARMS.filter((tf) => picks[tf.farm.id] === tf.farm.truth).length;
      submitBtn.setAttribute('display', 'none');
      revealedRight.removeAttribute('display');
      scoreTxt.textContent = `${correct} / 4 correct`;
    }

    refreshHint();
  };

  const updateCaption = () => {
    if (revealed) {
      const correct = TEST_FARMS.filter((tf) => picks[tf.farm.id] === tf.farm.truth).length;
      setCaption(captionForReveal(correct));
      return;
    }
    const c = markedCount();
    if (c === 0) setCaption(CAPTION_INITIAL);
    else if (c < 4)
      setCaption(`Tap markers to toggle Good ↔ Poor — ${c} of 4 farms classified.`);
    else setCaption('All 4 farms classified — tap any seal to flip or hit Submit to reveal.');
  };

  const setHoveredFarm = (id: (1 | 2 | 3 | 4) | null) => {
    hoveredFarmId = id;
    if (id) {
      const tf = TEST_FARMS[id - 1];
      applyHistoricalHover(null);
      showHoverGlow(tf.px, tf.py);
      pinAxesTo(tf.px, tf.py, tf.farm.temp, tf.farm.rain);
    } else {
      hideHoverGlow();
      releaseAxes();
    }
    syncUI();
  };

  const toggleFarm = (id: 1 | 2 | 3 | 4) => {
    if (revealed) return;
    const next: YieldOutcome = picks[id] === 'good' ? 'poor' : 'good';
    picks[id] = next;
    syncUI();
    const node = farmNodes[id - 1];
    node.pop(1.25);
    node.pulseRipple(next === 'good' ? colors.green : colors.rose);
    updateCaption();
  };

  const runRevealChoreography = () => {
    killRevealAnimations();

    farmNodes.forEach((n) => {
      const pick = picks[n.tf.farm.id];
      const truth = n.tf.farm.truth;
      const isRight = pick === truth;

      // Subtle monochrome confirmation / correction ring
      n.revealRing.removeAttribute('display');
      n.revealRing.setAttribute('stroke', isRight ? colors.textPrimary : colors.textMuted);
      n.revealRing.setAttribute('stroke-dasharray', isRight ? '' : '4 4');

      // Configure solid-black (`#111114`) verdict tooltip pill (`✓ Correct` or `× Wrong`)
      n.revealPillOuter.removeAttribute('display');
      if (isRight) {
        n.pillRect.setAttribute('x', '-56');
        n.pillRect.setAttribute('width', '112');
        n.pillCheck.removeAttribute('display');
        n.pillCross.setAttribute('display', 'none');
        n.pillLabel.setAttribute('x', '-18');
        n.pillLabel.textContent = 'Correct';
      } else {
        n.pillRect.setAttribute('x', '-51');
        n.pillRect.setAttribute('width', '102');
        n.pillCheck.setAttribute('display', 'none');
        n.pillCross.removeAttribute('display');
        n.pillLabel.setAttribute('x', '-15');
        n.pillLabel.textContent = 'Wrong';
      }

      // Marker choreography: correct markers spring-lock; wrong markers flip-morph to ground truth!
      if (isRight) {
        n.setShape(truth);
        n.pop(1.22);
        n.pulseRipple(colors.textPrimary);
      } else {
        n.killTweens();
        n.setShape(pick);
        n.anim.y = 0;
        n.anim.sx = 1;
        n.anim.sy = 1;
        n.anim.opacity = 1;
        n.syncAnim();

        const tl = gsap.timeline();
        tl.to(n.anim, {
          sx: 0.06,
          sy: 1.08,
          duration: 0.14,
          ease: 'power2.in',
          onUpdate: n.syncAnim,
        })
          .call(() => {
            n.setShape(truth);
            n.pulseRipple(colors.textMuted);
          })
          .to(n.anim, {
            sx: 1,
            sy: 1,
            duration: 0.28,
            ease: 'back.out(2)',
            onUpdate: n.syncAnim,
          });
        activeTimelines.push(tl);
      }

      // Simultaneously unfold solid-black verdict pills above all 4 farms
      n.pillAnim.y = 14;
      n.pillAnim.s = 0.85;
      n.pillAnim.opacity = 0;
      n.revealPillInner.setAttribute('transform', 'translate(0, 14) scale(0.85)');
      n.revealPillInner.setAttribute('opacity', '0');

      activeTweens.push(
        gsap.to(n.pillAnim, {
          y: 0,
          s: 1,
          opacity: 1,
          duration: 0.32,
          delay: isRight ? 0.05 : 0.14,
          ease: 'back.out(1.7)',
          onUpdate: () => {
            n.revealPillInner.setAttribute(
              'transform',
              `translate(0, ${n.pillAnim.y.toFixed(1)}) scale(${n.pillAnim.s.toFixed(3)})`
            );
            n.revealPillInner.setAttribute('opacity', n.pillAnim.opacity.toFixed(3));
          },
        })
      );
    });
  };

  const submitAll = () => {
    if (revealed || markedCount() < 4) return;
    revealed = true;
    setHoveredFarm(null);
    syncUI();
    runRevealChoreography();
    updateCaption();
  };

  const reReveal = () => {
    if (!revealed) return;
    runRevealChoreography();
  };

  const playSimultaneousDrop = () => {
    dropTl?.kill();
    const tl = gsap.timeline();
    farmNodes.forEach((n, i) => {
      n.killTweens();
      n.anim.y = -28;
      n.anim.sx = 0.45;
      n.anim.sy = 0.45;
      n.anim.opacity = 0;
      n.syncAnim();

      tl.to(
        n.anim,
        {
          y: 0,
          sx: 1,
          sy: 1,
          opacity: 1,
          duration: 0.42,
          ease: 'back.out(1.75)',
          onUpdate: n.syncAnim,
          onComplete: () => {
            n.pulseRipple(colors.textPrimary);
          },
        },
        0.16 + i * 0.055
      );
    });
    dropTl = tl;
  };

  const resetAll = (withDrop: boolean) => {
    dropTl?.kill();
    killRevealAnimations();
    picks[1] = null;
    picks[2] = null;
    picks[3] = null;
    picks[4] = null;
    revealed = false;
    setHoveredFarm(null);
    syncUI();
    updateCaption();
    if (withDrop) {
      playSimultaneousDrop();
    } else {
      farmNodes.forEach((n) => n.pop(1.12));
    }
  };

  // Wire events
  farmNodes.forEach((n) => {
    n.outer.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFarm(n.tf.farm.id);
    });
    n.outer.addEventListener('pointerenter', () => setHoveredFarm(n.tf.farm.id));
    n.outer.addEventListener('pointerleave', () => {
      if (hoveredFarmId === n.tf.farm.id) setHoveredFarm(null);
    });
  });

  barTokens.forEach((t) => {
    t.g.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFarm(t.tf.farm.id);
    });
    t.g.addEventListener('pointerenter', () => setHoveredFarm(t.tf.farm.id));
    t.g.addEventListener('pointerleave', () => {
      if (hoveredFarmId === t.tf.farm.id) setHoveredFarm(null);
    });
  });

  submitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    submitAll();
  });
  reRevealBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    reReveal();
  });
  resetBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    resetAll(false);
  });

  resetAll(true);

  return {
    replay: () => resetAll(true),
    destroy() {
      dropTl?.kill();
      killRevealAnimations();
      sunSpin.kill();
      farmNodes.forEach((n) => n.killTweens());
      gsap.killTweensOf([
        sunAngle,
        glowAnim,
        beadPos,
        tipPos,
        markerPop,
        hintPill,
        hoverMarker,
        tooltip,
        crosshairsGroup,
        beadsGroup,
        keyGoodRow,
        keyPoorRow,
      ]);
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerleave', onPointerLeave);
      svg.style.cursor = 'default';
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.2a Classify 4 Curated Farms (Locked Design)
 * ──────────────────────────────────────────────────────────────────────────── */

export const slice1_2a_classify: SliceDefinition = {
  id: '1.2a',
  code: '1.2a',
  title: 'Slice 1.2a — Classify 4 Farms',
  narration: CAPTION_INITIAL,
  defaultVariant: 'locked',
  variants: [{ id: 'locked', label: 'Locked: Tap-to-Cycle + Ink Reveal' }],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Atoll and Valleys crop yield plot with four mystery farms to classify via Tap-to-Cycle and reveal',
    });
    container.replaceChildren(svg);

    const handle = renderClassifySlice(svg, options.setCaption);

    return {
      replay() {
        handle.replay();
      },
      setVariant() {
        // Single locked variant
      },
      destroy() {
        handle.destroy();
        svg.remove();
      },
    };
  },
};
