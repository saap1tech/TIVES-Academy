import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

type VariantId =
  | 'open-space'
  | 'tactile-canvas'
  | 'tactile-rulers'
  | 'rulers-key';

interface VariantHandle {
  replay(): void;
  destroy(): void;
}

const CAPTION_OPENING = 'Plant yields depend on the environment.';
const CAPTION_SPACE =
  'Real farms depend on much more — let’s simplify to just temperature and rainfall, mapped onto a 2D plane.';
const CAPTION_POINTS =
  'Each point is a past season, colored by whether the harvest succeeded or failed.';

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

/** Rounded diamond path centered at (cx, cy) with half-size r */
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

/**
 * Builds the exact settled state of Slice 1.1a Variant B (Tactile Minimal)
 * so every Slice 1.1b variant opens seamlessly from the locked 1.1a look.
 */
interface OpeningSceneRefs {
  group: SVGGElement;
  sunEmblem: SVGGElement;
  sunRays: SVGGElement;
  tempLabel: SVGGElement;
  rainEmblem: SVGGElement;
  rainStreaks: SVGLineElement[];
  rainLabel: SVGGElement;
  flowGroup: SVGGElement;
  upperArc: SVGPathElement;
  lowerArc: SVGPathElement;
  yieldGroup: SVGGElement;
  sunOrigin: { x: number; y: number };
  rainOrigin: { x: number; y: number };
  yieldOrigin: { x: number; y: number };
}

function buildOpening1_1aB(parent: SVGGElement): OpeningSceneRefs {
  const group = svgEl('g', { class: 'opening-1-1a-b' }, parent);

  // ── Dotted flow arcs
  const flowGroup = svgEl('g', { class: 'opening-flows' }, group);
  const upperArc = svgEl(
    'path',
    {
      d: 'M 776 382 C 958 382, 1020 510, 1212 522',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-dasharray': '0.1 18',
      'stroke-opacity': 0.78,
    },
    flowGroup
  );
  const lowerArc = svgEl(
    'path',
    {
      d: 'M 776 698 C 958 698, 1020 570, 1212 558',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-dasharray': '0.1 18',
      'stroke-opacity': 0.78,
    },
    flowGroup
  );
  svgEl(
    'path',
    {
      d: 'M 1218 514 L 1230 523 L 1217 531',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.85,
    },
    flowGroup
  );
  svgEl(
    'path',
    {
      d: 'M 1217 549 L 1230 557 L 1218 566',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.85,
    },
    flowGroup
  );

  // ── Sun / Temperature emblem (cx=420, cy=374)
  const sunOrigin = { x: 420, y: 374 };
  const sunEmblem = svgEl('g', { class: 'opening-sun-emblem' }, group);
  svgEl(
    'circle',
    { cx: sunOrigin.x, cy: sunOrigin.y, r: 66, fill: 'rgba(234, 88, 12, 0.065)' },
    sunEmblem
  );
  svgEl(
    'circle',
    {
      cx: sunOrigin.x,
      cy: sunOrigin.y,
      r: 52,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 2,
      'stroke-dasharray': '4 7',
    },
    sunEmblem
  );
  svgEl(
    'path',
    {
      d: describeArc(sunOrigin.x, sunOrigin.y, 52, 220, 18),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    sunEmblem
  );
  const sunRays = svgEl('g', { class: 'opening-sun-rays' }, sunEmblem);
  for (let i = 0; i < 8; i++) {
    const angle = i * 45;
    const inner = polarToSvg(sunOrigin.x, sunOrigin.y, 27, angle);
    const outer = polarToSvg(sunOrigin.x, sunOrigin.y, 37, angle);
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
  svgEl(
    'circle',
    { cx: sunOrigin.x, cy: sunOrigin.y, r: 18, fill: colors.orange },
    sunEmblem
  );

  const tempLabel = svgEl('g', { class: 'opening-temp-label' }, group);
  svgText(
    'Temperature',
    {
      x: 516,
      y: 368,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    tempLabel
  );
  svgText(
    '24 °C',
    {
      x: 518,
      y: 405,
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 500,
    },
    tempLabel
  );

  // ── Raindrop / Rainfall emblem (cx=420, cy=696)
  const rainOrigin = { x: 420, y: 696 };
  const rainEmblem = svgEl('g', { class: 'opening-rain-emblem' }, group);
  svgEl(
    'circle',
    { cx: rainOrigin.x, cy: rainOrigin.y, r: 66, fill: 'rgba(0, 102, 255, 0.06)' },
    rainEmblem
  );
  svgEl(
    'ellipse',
    {
      cx: rainOrigin.x,
      cy: rainOrigin.y + 34,
      rx: 28,
      ry: 7,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-opacity': 0.25,
    },
    rainEmblem
  );
  svgEl(
    'path',
    {
      d: `M ${rainOrigin.x} ${rainOrigin.y - 30} C ${rainOrigin.x} ${rainOrigin.y - 30} ${rainOrigin.x + 20} ${rainOrigin.y - 5} ${rainOrigin.x + 20} ${rainOrigin.y + 8} A 20 20 0 1 1 ${rainOrigin.x - 20} ${rainOrigin.y + 8} C ${rainOrigin.x - 20} ${rainOrigin.y - 5} ${rainOrigin.x} ${rainOrigin.y - 30} ${rainOrigin.x} ${rainOrigin.y - 30} Z`,
      fill: colors.cobalt,
    },
    rainEmblem
  );
  svgEl(
    'path',
    {
      d: `M ${rainOrigin.x - 9} ${rainOrigin.y + 7} A 10 10 0 0 0 ${rainOrigin.x - 2} ${rainOrigin.y + 17}`,
      fill: 'none',
      stroke: colors.stageBg,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    rainEmblem
  );

  const streakSpecs = [
    { x: rainOrigin.x - 38, y: rainOrigin.y - 24, len: 18 },
    { x: rainOrigin.x + 36, y: rainOrigin.y - 26, len: 16 },
    { x: rainOrigin.x - 30, y: rainOrigin.y + 8, len: 14 },
    { x: rainOrigin.x + 30, y: rainOrigin.y + 6, len: 15 },
  ];
  const rainStreaks = streakSpecs.map((s) =>
    svgEl(
      'line',
      {
        x1: s.x,
        y1: s.y,
        x2: s.x - 5,
        y2: s.y + s.len,
        stroke: colors.cobalt,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.55,
      },
      rainEmblem
    )
  );

  const rainLabel = svgEl('g', { class: 'opening-rain-label' }, group);
  svgText(
    'Rainfall',
    {
      x: 516,
      y: 690,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    rainLabel
  );
  svgText(
    '68 mm',
    {
      x: 518,
      y: 727,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 500,
    },
    rainLabel
  );

  // ── Yield Sprout + Semicircular Gauge (cx=1425, cy=550)
  const yieldOrigin = { x: 1425, y: 550 };
  const yieldGroup = svgEl('g', { class: 'opening-yield' }, group);
  const gaugeR = 114;

  svgEl(
    'path',
    {
      d: describeArc(yieldOrigin.x, yieldOrigin.y, gaugeR, 200, -20),
      fill: 'none',
      stroke: colors.gridLine,
      'stroke-width': 8,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(yieldOrigin.x, yieldOrigin.y, gaugeR, 200, 96),
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.42,
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(yieldOrigin.x, yieldOrigin.y, gaugeR, 84, -20),
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.88,
    },
    yieldGroup
  );

  const knobPos = polarToSvg(yieldOrigin.x, yieldOrigin.y, gaugeR, 26);
  svgEl(
    'circle',
    {
      cx: knobPos.x,
      cy: knobPos.y,
      r: 9,
      fill: colors.stageBg,
      stroke: colors.green,
      'stroke-width': 4,
    },
    yieldGroup
  );

  svgText(
    'Poor',
    {
      x: yieldOrigin.x - 122,
      y: yieldOrigin.y + 70,
      'text-anchor': 'middle',
      fill: colors.rose,
      'fill-opacity': 0.8,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    yieldGroup
  );
  svgText(
    'Good',
    {
      x: yieldOrigin.x + 122,
      y: yieldOrigin.y + 70,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    yieldGroup
  );

  svgEl(
    'path',
    {
      d: `M ${yieldOrigin.x - 50} ${yieldOrigin.y + 36} Q ${yieldOrigin.x} ${yieldOrigin.y + 26} ${yieldOrigin.x + 50} ${yieldOrigin.y + 36}`,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: `M ${yieldOrigin.x} ${yieldOrigin.y + 31} L ${yieldOrigin.x} ${yieldOrigin.y - 40}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 4.2,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: `M ${yieldOrigin.x} ${yieldOrigin.y - 8} C ${yieldOrigin.x - 2} ${yieldOrigin.y - 38} ${yieldOrigin.x - 32} ${yieldOrigin.y - 48} ${yieldOrigin.x - 48} ${yieldOrigin.y - 38} C ${yieldOrigin.x - 46} ${yieldOrigin.y - 12} ${yieldOrigin.x - 22} ${yieldOrigin.y - 2} ${yieldOrigin.x} ${yieldOrigin.y - 8} Z`,
      fill: colors.green,
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: `M ${yieldOrigin.x} ${yieldOrigin.y - 22} C ${yieldOrigin.x + 2} ${yieldOrigin.y - 56} ${yieldOrigin.x + 36} ${yieldOrigin.y - 66} ${yieldOrigin.x + 54} ${yieldOrigin.y - 52} C ${yieldOrigin.x + 50} ${yieldOrigin.y - 24} ${yieldOrigin.x + 24} ${yieldOrigin.y - 14} ${yieldOrigin.x} ${yieldOrigin.y - 22} Z`,
      fill: colors.green,
      'fill-opacity': 0.88,
    },
    yieldGroup
  );
  svgText(
    'Yield',
    {
      x: yieldOrigin.x,
      y: yieldOrigin.y + 106,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 40,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    yieldGroup
  );

  return {
    group,
    sunEmblem,
    sunRays,
    tempLabel,
    rainEmblem,
    rainStreaks,
    rainLabel,
    flowGroup,
    upperArc,
    lowerArc,
    yieldGroup,
    sunOrigin,
    rainOrigin,
    yieldOrigin,
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Open Space (Airy Frameless Axes + Dotted Projection Guides)
 * ──────────────────────────────────────────────────────────────────────────── */

function renderOpenSpace(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const root = svgEl('g', { class: 'variant-open-space' }, svg);

  // ── Open Floating 2D Coordinate Space
  const spaceGroup = svgEl('g', { class: 'floating-2d-space' }, root);
  const ox = 470;
  const oy = 845;
  const plotW = 980;
  const plotH = 625;
  const xEnd = ox + plotW; // 1450
  const yTop = oy - plotH; // 220

  const mapX = (temp: number) => ox + ((temp - 10) / 32) * plotW;
  const mapY = (rain: number) => oy - (rain / 100) * plotH;

  // Sleek open axes (no enclosing box)
  const xAxisLine = svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${xEnd} ${oy}`,
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const xAxisArrow = svgEl(
    'path',
    {
      d: `M ${xEnd - 12} ${oy - 8} L ${xEnd + 2} ${oy} L ${xEnd - 12} ${oy + 8}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    spaceGroup
  );

  const yAxisLine = svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${ox} ${yTop}`,
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const yAxisArrow = svgEl(
    'path',
    {
      d: `M ${ox - 8} ${yTop + 12} L ${ox} ${yTop - 2} L ${ox + 8} ${yTop + 12}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    spaceGroup
  );

  const originDot = svgEl(
    'circle',
    { cx: ox, cy: oy, r: 4.5, fill: colors.textSubtle },
    spaceGroup
  );

  // Subtle axis ticks & labels
  const ticksGroup = svgEl('g', { class: 'axis-ticks' }, spaceGroup);
  for (const t of [10, 20, 30, 40]) {
    const tx = mapX(t);
    svgEl(
      'line',
      {
        x1: tx,
        y1: oy,
        x2: tx,
        y2: oy + 10,
        stroke: colors.axisLine,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      ticksGroup
    );
    svgText(
      `${t}°C`,
      {
        x: tx,
        y: oy + 35,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 17,
        'font-weight': 500,
      },
      ticksGroup
    );
  }
  for (const r of [20, 60, 100]) {
    const ry = mapY(r);
    svgEl(
      'line',
      {
        x1: ox - 10,
        y1: ry,
        x2: ox,
        y2: ry,
        stroke: colors.axisLine,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      ticksGroup
    );
    svgText(
      `${r} mm`,
      {
        x: ox - 20,
        y: ry + 6,
        'text-anchor': 'end',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 17,
        'font-weight': 500,
      },
      ticksGroup
    );
  }

  // Axis titles paired with docked Sun & Rain emblems
  const xAxisTitle = svgText(
    'Temperature',
    {
      x: xEnd - 4,
      y: oy + 76,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 25,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    spaceGroup
  );
  const yAxisTitle = svgText(
    'Rainfall',
    {
      x: ox + 46,
      y: yTop - 44,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 25,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    spaceGroup
  );

  // Quiet top-right Legend Emblem (tactile, no box)
  const legendGroup = svgEl('g', { class: 'floating-legend' }, spaceGroup);
  svgText(
    'HARVEST',
    {
      x: 1515,
      y: 196,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    legendGroup
  );
  svgEl('circle', { cx: 1525, cy: 230, r: 8, fill: colors.green }, legendGroup);
  svgText(
    'Good yield',
    {
      x: 1544,
      y: 236,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    legendGroup
  );
  svgEl('path', { d: diamondPath(1525, 266, 9), fill: colors.rose }, legendGroup);
  svgText(
    'Poor yield',
    {
      x: 1544,
      y: 272,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    legendGroup
  );

  // ── Example Farm Points + Dotted Projection Guides
  const f1 = { x: mapX(24), y: mapY(68) };
  const f2 = { x: mapX(36), y: mapY(18) };

  const f1GuideX = svgEl(
    'path',
    {
      d: `M ${f1.x} ${oy} L ${f1.x} ${f1.y}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-dasharray': '3 8',
      'stroke-opacity': 0.55,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const f1GuideY = svgEl(
    'path',
    {
      d: `M ${ox} ${f1.y} L ${f1.x} ${f1.y}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '3 8',
      'stroke-opacity': 0.55,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const f1Ripple = svgEl(
    'circle',
    {
      cx: f1.x,
      cy: f1.y,
      r: 14,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.5,
      opacity: 0,
    },
    spaceGroup
  );
  const f1Dot = svgEl(
    'circle',
    {
      cx: f1.x,
      cy: f1.y,
      r: 14,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 4,
    },
    spaceGroup
  );
  const f1Label = svgEl('g', { class: 'farm-1-label' }, spaceGroup);
  svgText(
    'Good harvest',
    {
      x: f1.x + 26,
      y: f1.y - 4,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    f1Label
  );
  svgText(
    '24 °C · 68 mm',
    {
      x: f1.x + 26,
      y: f1.y + 21,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
    },
    f1Label
  );

  const f2GuideX = svgEl(
    'path',
    {
      d: `M ${f2.x} ${oy} L ${f2.x} ${f2.y}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-dasharray': '3 8',
      'stroke-opacity': 0.55,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const f2GuideY = svgEl(
    'path',
    {
      d: `M ${ox} ${f2.y} L ${f2.x} ${f2.y}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '3 8',
      'stroke-opacity': 0.55,
      'stroke-linecap': 'round',
    },
    spaceGroup
  );
  const f2Ripple = svgEl(
    'circle',
    {
      cx: f2.x,
      cy: f2.y,
      r: 14,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.5,
      opacity: 0,
    },
    spaceGroup
  );
  const f2Dot = svgEl(
    'path',
    {
      d: diamondPath(f2.x, f2.y, 15),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 4,
      'stroke-linejoin': 'round',
    },
    spaceGroup
  );
  const f2Label = svgEl('g', { class: 'farm-2-label' }, spaceGroup);
  svgText(
    'Poor harvest',
    {
      x: f2.x + 26,
      y: f2.y - 4,
      fill: colors.rose,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    f2Label
  );
  svgText(
    '36 °C · 18 mm',
    {
      x: f2.x + 26,
      y: f2.y + 21,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
    },
    f2Label
  );

  // ── Opening 1.1a Variant B Layer
  const opening = buildOpening1_1aB(root);

  let mainTl: gsap.core.Timeline | null = null;
  const ambient: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambient.length) ambient.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    setCaption(CAPTION_OPENING);

    gsap.set(opening.sunEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
    });
    gsap.set(opening.rainEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.rainOrigin.x} ${opening.rainOrigin.y}`,
    });
    gsap.set([opening.tempLabel, opening.rainLabel, opening.flowGroup], {
      opacity: 1,
      x: 0,
      y: 0,
    });
    gsap.set(opening.yieldGroup, {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      svgOrigin: `${opening.yieldOrigin.x} ${opening.yieldOrigin.y}`,
    });
    gsap.set(opening.rainStreaks, { opacity: 0.55 });

    prepStrokeDraw(xAxisLine);
    prepStrokeDraw(yAxisLine);
    prepStrokeDraw(xAxisArrow);
    prepStrokeDraw(yAxisArrow);
    gsap.set([originDot, ticksGroup, xAxisTitle, yAxisTitle, legendGroup], {
      opacity: 0,
    });
    gsap.set([xAxisTitle, yAxisTitle], { y: 8 });
    gsap.set(legendGroup, { y: -10 });

    gsap.set([f1GuideX, f1GuideY, f2GuideX, f2GuideY], { opacity: 0 });
    gsap.set(f1Dot, { scale: 0, opacity: 0, svgOrigin: `${f1.x} ${f1.y}` });
    gsap.set(f2Dot, { scale: 0, opacity: 0, svgOrigin: `${f2.x} ${f2.y}` });
    gsap.set([f1Ripple, f2Ripple], { opacity: 0, attr: { r: 14 } });
    gsap.set([f1Label, f2Label], { opacity: 0, x: -10 });

    ambient.push(
      gsap.to(opening.sunRays, {
        rotation: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
      }),
      gsap.to([opening.upperArc, opening.lowerArc], {
        strokeDashoffset: -18.1,
        duration: 1.05,
        repeat: -1,
        ease: 'none',
      })
    );

    mainTl = gsap.timeline();

    // ── Beat 1: Direct unfold into open floating 2D space (0.45s – 1.9s)
    mainTl
      .call(() => setCaption(CAPTION_SPACE), undefined, 0.45)
      .to(
        [opening.flowGroup, opening.tempLabel, opening.rainLabel],
        { opacity: 0, duration: 0.36, ease: 'power2.in' },
        0.48
      )
      .to(
        opening.yieldGroup,
        { opacity: 0, scale: 0.72, x: 90, y: -180, duration: 0.52, ease: 'power2.inOut' },
        0.52
      )
      .to(
        opening.sunEmblem,
        {
          x: 1502 - opening.sunOrigin.x,
          y: oy - opening.sunOrigin.y,
          scale: 0.46,
          duration: 0.85,
          ease: 'power3.inOut',
        },
        0.55
      )
      .to(
        opening.rainEmblem,
        {
          x: ox - opening.rainOrigin.x,
          y: yTop - 54 - opening.rainOrigin.y,
          scale: 0.46,
          duration: 0.85,
          ease: 'power3.inOut',
        },
        0.55
      )
      .to(opening.rainStreaks, { opacity: 0, duration: 0.28 }, 0.65)
      .to(originDot, { opacity: 1, duration: 0.2 }, 0.85)
      .to(
        [xAxisLine, yAxisLine],
        { strokeDashoffset: 0, duration: 0.62, ease: 'power2.out', stagger: 0.06 },
        0.9
      )
      .to(
        [xAxisArrow, yAxisArrow],
        { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out' },
        1.42
      )
      .to(ticksGroup, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 1.25)
      .to(
        [xAxisTitle, yAxisTitle],
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', stagger: 0.08 },
        1.35
      )
      .to(legendGroup, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 1.35)

      // ── Beat 2: Two clear example farms with dotted guides (2.1s – 4.3s)
      .call(() => setCaption(CAPTION_POINTS), undefined, 2.05)
      .to([f1GuideX, f1GuideY], { opacity: 1, duration: 0.35, ease: 'power2.out' }, 2.15)
      .to(
        f1Dot,
        { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.9)' },
        2.38
      )
      .fromTo(
        f1Ripple,
        { opacity: 0.7, attr: { r: 14 } },
        { opacity: 0, attr: { r: 34 }, duration: 0.65, ease: 'power2.out' },
        2.42
      )
      .to(f1Label, { opacity: 1, x: 0, duration: 0.38, ease: 'power3.out' }, 2.58)

      .to([f2GuideX, f2GuideY], { opacity: 1, duration: 0.35, ease: 'power2.out' }, 3.2)
      .to(
        f2Dot,
        { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.9)' },
        3.42
      )
      .fromTo(
        f2Ripple,
        { opacity: 0.7, attr: { r: 14 } },
        { opacity: 0, attr: { r: 34 }, duration: 0.65, ease: 'power2.out' },
        3.46
      )
      .to(f2Label, { opacity: 1, x: 0, duration: 0.38, ease: 'power3.out' }, 3.62);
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

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Tactile Canvas (Gallery Plot Frame + Sprout-to-Dot Morph)
 * ──────────────────────────────────────────────────────────────────────────── */

function renderTactileCanvas(
  svg: SVGSVGElement,
  setCaption: (text: string) => void
): VariantHandle {
  const root = svgEl('g', { class: 'variant-tactile-canvas' }, svg);

  // ── Gallery Minimal Rounded Plot Frame
  const frameX = 460;
  const frameY = 195;
  const frameW = 1000;
  const frameH = 640;
  const frameBottom = frameY + frameH; // 835

  const mapX = (temp: number) => frameX + ((temp - 10) / 32) * frameW;
  const mapY = (rain: number) => frameBottom - (rain / 100) * frameH;

  const plotGroup = svgEl('g', { class: 'gallery-plot' }, root);

  const frameRect = svgEl(
    'rect',
    {
      x: frameX,
      y: frameY,
      width: frameW,
      height: frameH,
      rx: 14,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    plotGroup
  );

  // Ultra-light interior gridlines
  const gridGroup = svgEl('g', { class: 'plot-grid' }, plotGroup);
  for (const t of [18, 26, 34]) {
    const gx = mapX(t);
    svgEl(
      'line',
      {
        x1: gx,
        y1: frameY + 2,
        x2: gx,
        y2: frameBottom - 2,
        stroke: colors.gridLine,
        'stroke-width': 1.5,
      },
      gridGroup
    );
  }
  for (const r of [25, 50, 75]) {
    const gy = mapY(r);
    svgEl(
      'line',
      {
        x1: frameX + 2,
        y1: gy,
        x2: frameX + frameW - 2,
        y2: gy,
        stroke: colors.gridLine,
        'stroke-width': 1.5,
      },
      gridGroup
    );
  }

  // Quiet axis range ticks around frame
  const axisMeta = svgEl('g', { class: 'plot-axis-meta' }, plotGroup);
  for (const t of [10, 20, 30, 40]) {
    svgText(
      `${t}°`,
      {
        x: mapX(t),
        y: frameBottom + 28,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 500,
      },
      axisMeta
    );
  }
  for (const r of [0, 50, 100]) {
    svgText(
      `${r}`,
      {
        x: frameX - 18,
        y: mapY(r) + 5,
        'text-anchor': 'end',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 500,
      },
      axisMeta
    );
  }

  // Axis titles beside the docked sun & rain emblems
  svgText(
    'Temperature (°C) →',
    {
      x: 896,
      y: 928,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axisMeta
  );
  svgText(
    'Rainfall',
    {
      x: 314,
      y: 548,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axisMeta
  );
  svgText(
    '(mm) ↑',
    {
      x: 314,
      y: 576,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    axisMeta
  );

  // Header strip directly above frame (clean outcome key only)
  const headerMeta = svgEl('g', { class: 'plot-header-meta' }, plotGroup);
  svgEl('circle', { cx: frameX + 8, cy: 162, r: 6.5, fill: colors.green }, headerMeta);
  svgText(
    'Good harvest',
    {
      x: frameX + 24,
      y: 168,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    headerMeta
  );
  svgEl(
    'path',
    { d: diamondPath(frameX + 186, 162, 7.5), fill: colors.rose },
    headerMeta
  );
  svgText(
    'Poor harvest',
    {
      x: frameX + 202,
      y: 168,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 500,
    },
    headerMeta
  );

  // ── Farm 1 (Good: 24 °C, 68 mm) — Miniature Sprout → Condenses into Green Circle
  const f1 = { x: mapX(24), y: mapY(68) };
  const f1Drops = svgEl('g', { class: 'f1-drops' }, plotGroup);
  svgEl(
    'line',
    {
      x1: f1.x,
      y1: frameBottom,
      x2: f1.x,
      y2: f1.y,
      stroke: colors.orange,
      'stroke-width': 1.75,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.45,
    },
    f1Drops
  );
  svgEl(
    'line',
    {
      x1: frameX,
      y1: f1.y,
      x2: f1.x,
      y2: f1.y,
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.45,
    },
    f1Drops
  );
  svgEl('circle', { cx: f1.x, cy: frameBottom, r: 4, fill: colors.orange }, f1Drops);
  svgEl('circle', { cx: frameX, cy: f1.y, r: 4, fill: colors.cobalt }, f1Drops);

  const miniSproutGood = svgEl('g', { class: 'mini-sprout-good' }, plotGroup);
  svgEl('circle', { cx: f1.x, cy: f1.y, r: 28, fill: colors.greenSoft }, miniSproutGood);
  svgEl(
    'line',
    {
      x1: f1.x,
      y1: f1.y + 14,
      x2: f1.x,
      y2: f1.y - 10,
      stroke: colors.green,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    miniSproutGood
  );
  svgEl(
    'path',
    {
      d: `M ${f1.x} ${f1.y + 2} C ${f1.x - 2} ${f1.y - 10} ${f1.x - 14} ${f1.y - 14} ${f1.x - 18} ${f1.y - 8} C ${f1.x - 16} ${f1.y + 2} ${f1.x - 8} ${f1.y + 5} ${f1.x} ${f1.y + 2} Z`,
      fill: colors.green,
    },
    miniSproutGood
  );
  svgEl(
    'path',
    {
      d: `M ${f1.x} ${f1.y - 4} C ${f1.x + 2} ${f1.y - 16} ${f1.x + 15} ${f1.y - 20} ${f1.x + 20} ${f1.y - 12} C ${f1.x + 18} ${f1.y - 2} ${f1.x + 9} ${f1.y} ${f1.x} ${f1.y - 4} Z`,
      fill: colors.green,
    },
    miniSproutGood
  );

  const f1Dot = svgEl(
    'circle',
    {
      cx: f1.x,
      cy: f1.y,
      r: 14,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 4,
    },
    plotGroup
  );

  const f1Pill = svgEl('g', { class: 'f1-pill' }, plotGroup);
  svgEl(
    'rect',
    {
      x: f1.x - 122,
      y: f1.y - 62,
      width: 244,
      height: 36,
      rx: 18,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    f1Pill
  );
  const f1PillTxt = svgEl(
    'text',
    {
      x: f1.x,
      y: f1.y - 38,
      'text-anchor': 'middle',
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    f1Pill
  );
  const f1t1 = svgEl('tspan', { fill: colors.textMuted }, f1PillTxt);
  f1t1.textContent = '24°C, 68mm · ';
  const f1t2 = svgEl('tspan', { fill: colors.green, 'font-weight': 600 }, f1PillTxt);
  f1t2.textContent = 'Good';

  // ── Farm 2 (Poor: 36 °C, 18 mm) — Miniature Wilted Sprout → Condenses into Rose Diamond
  const f2 = { x: mapX(36), y: mapY(18) };
  const f2Drops = svgEl('g', { class: 'f2-drops' }, plotGroup);
  svgEl(
    'line',
    {
      x1: f2.x,
      y1: frameBottom,
      x2: f2.x,
      y2: f2.y,
      stroke: colors.orange,
      'stroke-width': 1.75,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.45,
    },
    f2Drops
  );
  svgEl(
    'line',
    {
      x1: frameX,
      y1: f2.y,
      x2: f2.x,
      y2: f2.y,
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.45,
    },
    f2Drops
  );
  svgEl('circle', { cx: f2.x, cy: frameBottom, r: 4, fill: colors.orange }, f2Drops);
  svgEl('circle', { cx: frameX, cy: f2.y, r: 4, fill: colors.cobalt }, f2Drops);

  const miniSproutPoor = svgEl('g', { class: 'mini-sprout-poor' }, plotGroup);
  svgEl('circle', { cx: f2.x, cy: f2.y, r: 28, fill: colors.roseSoft }, miniSproutPoor);
  svgEl(
    'path',
    {
      d: `M ${f2.x - 4} ${f2.y + 14} Q ${f2.x - 2} ${f2.y - 6} ${f2.x + 12} ${f2.y - 4}`,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    miniSproutPoor
  );
  svgEl(
    'path',
    {
      d: `M ${f2.x + 10} ${f2.y - 4} C ${f2.x + 18} ${f2.y - 2} ${f2.x + 20} ${f2.y + 8} ${f2.x + 12} ${f2.y + 12} C ${f2.x + 8} ${f2.y + 6} ${f2.x + 6} ${f2.y} ${f2.x + 10} ${f2.y - 4} Z`,
      fill: colors.rose,
      'fill-opacity': 0.85,
    },
    miniSproutPoor
  );

  const f2Dot = svgEl(
    'path',
    {
      d: diamondPath(f2.x, f2.y, 15),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 4,
      'stroke-linejoin': 'round',
    },
    plotGroup
  );

  const f2Pill = svgEl('g', { class: 'f2-pill' }, plotGroup);
  svgEl(
    'rect',
    {
      x: f2.x - 122,
      y: f2.y - 62,
      width: 244,
      height: 36,
      rx: 18,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    f2Pill
  );
  const f2PillTxt = svgEl(
    'text',
    {
      x: f2.x,
      y: f2.y - 38,
      'text-anchor': 'middle',
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    f2Pill
  );
  const f2t1 = svgEl('tspan', { fill: colors.textMuted }, f2PillTxt);
  f2t1.textContent = '36°C, 18mm · ';
  const f2t2 = svgEl('tspan', { fill: colors.rose, 'font-weight': 600 }, f2PillTxt);
  f2t2.textContent = 'Poor';

  // ── Opening 1.1a Variant B Layer
  const opening = buildOpening1_1aB(root);

  let mainTl: gsap.core.Timeline | null = null;
  const ambient: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambient.length) ambient.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    setCaption(CAPTION_OPENING);

    gsap.set(opening.sunEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
    });
    gsap.set(opening.rainEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.rainOrigin.x} ${opening.rainOrigin.y}`,
    });
    gsap.set([opening.tempLabel, opening.rainLabel, opening.flowGroup], {
      opacity: 1,
      x: 0,
      y: 0,
    });
    gsap.set(opening.yieldGroup, {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      svgOrigin: `${opening.yieldOrigin.x} ${opening.yieldOrigin.y}`,
    });
    gsap.set(opening.rainStreaks, { opacity: 0.55 });

    gsap.set(frameRect, { opacity: 0, scale: 0.94, svgOrigin: '960 515' });
    gsap.set([gridGroup, axisMeta, headerMeta], { opacity: 0 });

    gsap.set([f1Drops, f2Drops], { opacity: 0 });
    gsap.set(miniSproutGood, { opacity: 0, scale: 0, svgOrigin: `${f1.x} ${f1.y}` });
    gsap.set(miniSproutPoor, { opacity: 0, scale: 0, svgOrigin: `${f2.x} ${f2.y}` });
    gsap.set(f1Dot, { opacity: 0, scale: 0, svgOrigin: `${f1.x} ${f1.y}` });
    gsap.set(f2Dot, { opacity: 0, scale: 0, svgOrigin: `${f2.x} ${f2.y}` });
    gsap.set([f1Pill, f2Pill], { opacity: 0, y: 10 });

    ambient.push(
      gsap.to(opening.sunRays, {
        rotation: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
      }),
      gsap.to([opening.upperArc, opening.lowerArc], {
        strokeDashoffset: -18.1,
        duration: 1.05,
        repeat: -1,
        ease: 'none',
      })
    );

    mainTl = gsap.timeline();

    // ── Beat 1: Direct unfold into Gallery Plot Frame (0.45s – 1.85s)
    mainTl
      .call(() => setCaption(CAPTION_SPACE), undefined, 0.45)
      .to(
        [opening.flowGroup, opening.tempLabel, opening.rainLabel],
        { opacity: 0, duration: 0.36, ease: 'power2.in' },
        0.48
      )
      .to(
        opening.yieldGroup,
        { opacity: 0, scale: 0.78, y: -120, duration: 0.48, ease: 'power2.in' },
        0.52
      )
      .to(
        opening.sunEmblem,
        {
          x: 854 - opening.sunOrigin.x,
          y: 920 - opening.sunOrigin.y,
          scale: 0.42,
          duration: 0.85,
          ease: 'power3.inOut',
        },
        0.58
      )
      .to(
        opening.rainEmblem,
        {
          x: 314 - opening.rainOrigin.x,
          y: 482 - opening.rainOrigin.y,
          scale: 0.44,
          duration: 0.85,
          ease: 'power3.inOut',
        },
        0.58
      )
      .to(opening.rainStreaks, { opacity: 0, duration: 0.28 }, 0.65)
      .to(frameRect, { opacity: 1, scale: 1, duration: 0.62, ease: 'power3.out' }, 0.88)
      .to(gridGroup, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 1.14)
      .to([axisMeta, headerMeta], { opacity: 1, duration: 0.45, ease: 'power2.out' }, 1.26)

      // ── Beat 2: Sprout-to-Point Condensation for two example farms (2.0s – 4.75s)
      .call(() => setCaption(CAPTION_POINTS), undefined, 1.98)
      .to(f1Drops, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 2.1)
      .to(
        miniSproutGood,
        { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.7)' },
        2.24
      )
      .to(
        miniSproutGood,
        { opacity: 0, scale: 0.28, duration: 0.3, ease: 'power2.in' },
        2.82
      )
      .to(f1Dot, { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(2)' }, 2.96)
      .to(f1Pill, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 3.1)

      .to(f2Drops, { opacity: 1, duration: 0.32, ease: 'power2.out' }, 3.55)
      .to(
        miniSproutPoor,
        { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(1.7)' },
        3.68
      )
      .to(
        miniSproutPoor,
        { opacity: 0, scale: 0.28, duration: 0.3, ease: 'power2.in' },
        4.26
      )
      .to(f2Dot, { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(2)' }, 4.4)
      .to(f2Pill, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }, 4.52);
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

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT C & D — Tactile Rulers (with Reactive Yield Dial [C] or Yield Key [D])
 * ──────────────────────────────────────────────────────────────────────────── */

function renderTactileRulers(
  svg: SVGSVGElement,
  setCaption: (text: string) => void,
  yieldStyle: 'dial' | 'key'
): VariantHandle {
  const root = svgEl(
    'g',
    { class: yieldStyle === 'key' ? 'variant-rulers-key' : 'variant-tactile-rulers' },
    svg
  );

  // ── 2D Ruler Axes + Dot-Matrix Space
  const ox = 490;
  const oy = 840;
  const plotW = 950;
  const plotH = 620;
  const xEnd = ox + plotW; // 1440
  const yTop = oy - plotH; // 220

  const mapX = (temp: number) => ox + ((temp - 10) / 32) * plotW;
  const mapY = (rain: number) => oy - (rain / 100) * plotH;

  const spaceGroup = svgEl('g', { class: 'ruler-2d-space' }, root);

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix' }, spaceGroup);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (ox + (i / 8.5) * plotW).toFixed(1),
          cy: (oy - (j / 5.5) * plotH).toFixed(1),
          r: 2.2,
          fill: colors.borderStrong,
          opacity: 0.65,
        },
        dotMatrix
      );
    }
  }

  // Ruler X & Y axes
  const xRuler = svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${xEnd} ${oy}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    spaceGroup
  );
  const yRuler = svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${ox} ${yTop}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    spaceGroup
  );
  const cornerNode = svgEl(
    'circle',
    {
      cx: ox,
      cy: oy,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    spaceGroup
  );

  // Fine ruler ticks
  const rulerTicks = svgEl('g', { class: 'ruler-ticks' }, spaceGroup);
  for (let t = 12; t <= 40; t += 4) {
    const tx = mapX(t);
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx,
        y1: oy,
        x2: tx,
        y2: oy + (major ? 10 : 6),
        stroke: colors.orange,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      rulerTicks
    );
    if (major) {
      svgText(
        `${t}°`,
        {
          x: tx,
          y: oy + 32,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        rulerTicks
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
        y1: ry,
        x2: ox,
        y2: ry,
        stroke: colors.cobalt,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      rulerTicks
    );
    if (major) {
      svgText(
        `${r}`,
        {
          x: ox - 18,
          y: ry + 5,
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        rulerTicks
      );
    }
  }

  // Axis captions near docked emblems
  const rulerTitles = svgEl('g', { class: 'ruler-titles' }, spaceGroup);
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
    rulerTitles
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
    rulerTitles
  );

  // ── Top-Right Yield Representation: Reactive Dial (C) OR Harvest Key (D)
  const dCx = 1568;
  const dCy = 258;
  const dR = 62;
  const dialNeutral = polarToSvg(dCx, dCy, dR, 90);

  let dialGroup: SVGGElement | null = null;
  let dialKnob: SVGCircleElement | null = null;
  let dialStatusText: SVGTextElement | null = null;

  let keyGroup: SVGGElement | null = null;
  let keyGoodRow: SVGGElement | null = null;
  let keyGoodRipple: SVGCircleElement | null = null;
  let keyGoodText: SVGTextElement | null = null;
  let keyPoorRow: SVGGElement | null = null;
  let keyPoorRipple: SVGCircleElement | null = null;
  let keyPoorText: SVGTextElement | null = null;

  if (yieldStyle === 'dial') {
    dialGroup = svgEl('g', { class: 'reactive-yield-dial' }, spaceGroup);

    svgEl(
      'path',
      {
        d: describeArc(dCx, dCy, dR, 200, -20),
        fill: 'none',
        stroke: colors.gridLine,
        'stroke-width': 6,
        'stroke-linecap': 'round',
      },
      dialGroup
    );
    svgEl(
      'path',
      {
        d: describeArc(dCx, dCy, dR, 200, 96),
        fill: 'none',
        stroke: colors.rose,
        'stroke-width': 6,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.5,
      },
      dialGroup
    );
    svgEl(
      'path',
      {
        d: describeArc(dCx, dCy, dR, 84, -20),
        fill: 'none',
        stroke: colors.green,
        'stroke-width': 6,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.85,
      },
      dialGroup
    );
    dialKnob = svgEl(
      'circle',
      {
        cx: dialNeutral.x,
        cy: dialNeutral.y,
        r: 7.5,
        fill: colors.stageBg,
        stroke: colors.textMuted,
        'stroke-width': 3.5,
      },
      dialGroup
    );
    dialStatusText = svgText(
      'Yield',
      {
        x: dCx,
        y: dCy + 8,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 21,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      dialGroup
    );
    svgText(
      'Poor',
      {
        x: dCx - 66,
        y: dCy + 42,
        'text-anchor': 'middle',
        fill: colors.rose,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 500,
      },
      dialGroup
    );
    svgText(
      'Good',
      {
        x: dCx + 66,
        y: dCy + 42,
        'text-anchor': 'middle',
        fill: colors.green,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 600,
      },
      dialGroup
    );
  } else {
    keyGroup = svgEl('g', { class: 'harvest-key' }, spaceGroup);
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

    keyGoodRow = svgEl('g', { class: 'key-good-row' }, keyGroup);
    keyGoodRipple = svgEl(
      'circle',
      {
        cx: 1512,
        cy: 230,
        r: 8,
        fill: 'none',
        stroke: colors.green,
        'stroke-width': 2.2,
        opacity: 0,
      },
      keyGoodRow
    );
    svgEl('circle', { cx: 1512, cy: 230, r: 8, fill: colors.green }, keyGoodRow);
    keyGoodText = svgText(
      'Good yield',
      {
        x: 1532,
        y: 236,
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 20,
        'font-weight': 500,
      },
      keyGoodRow
    );

    keyPoorRow = svgEl('g', { class: 'key-poor-row' }, keyGroup);
    keyPoorRipple = svgEl(
      'circle',
      {
        cx: 1512,
        cy: 268,
        r: 8,
        fill: 'none',
        stroke: colors.rose,
        'stroke-width': 2.2,
        opacity: 0,
      },
      keyPoorRow
    );
    svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyPoorRow);
    keyPoorText = svgText(
      'Poor yield',
      {
        x: 1532,
        y: 274,
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 20,
        'font-weight': 500,
      },
      keyPoorRow
    );
  }

  // ── Live Tracking Projection Crosshair + Sliding Axis Beads
  const trackXLine = svgEl(
    'line',
    {
      x1: ox,
      y1: oy,
      x2: ox,
      y2: oy,
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    spaceGroup
  );
  const trackYLine = svgEl(
    'line',
    {
      x1: ox,
      y1: oy,
      x2: ox,
      y2: oy,
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    spaceGroup
  );

  const beadX = svgEl('g', { class: 'bead-x' }, spaceGroup);
  svgEl(
    'circle',
    { cx: 0, cy: oy, r: 8, fill: colors.stageBg, stroke: colors.orange, 'stroke-width': 3.25 },
    beadX
  );
  svgEl(
    'rect',
    { x: -34, y: oy + 14, width: 68, height: 26, rx: 13, fill: colors.orange },
    beadX
  );
  const beadXText = svgText(
    '10°C',
    {
      x: 0,
      y: oy + 32,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    beadX
  );

  const beadY = svgEl('g', { class: 'bead-y' }, spaceGroup);
  svgEl(
    'circle',
    { cx: ox, cy: 0, r: 8, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 3.25 },
    beadY
  );
  svgEl(
    'rect',
    { x: ox - 86, y: -13, width: 70, height: 26, rx: 13, fill: colors.cobalt },
    beadY
  );
  const beadYText = svgText(
    '0mm',
    {
      x: ox - 51,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    beadY
  );

  // ── Plotted Example Farms
  const f1 = { x: mapX(24), y: mapY(68) };
  const f2 = { x: mapX(36), y: mapY(18) };

  const f1Dot = svgEl(
    'circle',
    {
      cx: f1.x,
      cy: f1.y,
      r: 14,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 4,
    },
    spaceGroup
  );
  const f1Tag = svgEl('g', { class: 'f1-tag' }, spaceGroup);
  svgText(
    'Farm A · Good',
    {
      x: f1.x + 24,
      y: f1.y - 3,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    f1Tag
  );
  svgText(
    '(24 °C, 68 mm)',
    {
      x: f1.x + 24,
      y: f1.y + 20,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
    },
    f1Tag
  );

  const f2Dot = svgEl(
    'path',
    {
      d: diamondPath(f2.x, f2.y, 15),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 4,
      'stroke-linejoin': 'round',
    },
    spaceGroup
  );
  const f2Tag = svgEl('g', { class: 'f2-tag' }, spaceGroup);
  svgText(
    'Farm B · Poor',
    {
      x: f2.x + 24,
      y: f2.y - 3,
      fill: colors.rose,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    f2Tag
  );
  svgText(
    '(36 °C, 18 mm)',
    {
      x: f2.x + 24,
      y: f2.y + 20,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
    },
    f2Tag
  );

  // ── Opening 1.1a Variant B Layer
  const opening = buildOpening1_1aB(root);

  let mainTl: gsap.core.Timeline | null = null;
  const ambient: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambient.length) ambient.pop()?.kill();
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    setCaption(CAPTION_OPENING);

    gsap.set(opening.sunEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
    });
    gsap.set(opening.rainEmblem, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      svgOrigin: `${opening.rainOrigin.x} ${opening.rainOrigin.y}`,
    });
    gsap.set([opening.tempLabel, opening.rainLabel, opening.flowGroup], {
      opacity: 1,
      x: 0,
      y: 0,
    });
    gsap.set(opening.yieldGroup, {
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      svgOrigin: `${opening.yieldOrigin.x} ${opening.yieldOrigin.y}`,
    });
    gsap.set(opening.rainStreaks, { opacity: 0.55 });

    prepStrokeDraw(xRuler);
    prepStrokeDraw(yRuler);
    gsap.set([dotMatrix, cornerNode, rulerTicks, rulerTitles], { opacity: 0 });
    gsap.set([trackXLine, trackYLine, beadX, beadY], { opacity: 0 });
    gsap.set(f1Dot, { opacity: 0, scale: 0, svgOrigin: `${f1.x} ${f1.y}` });
    gsap.set(f2Dot, { opacity: 0, scale: 0, svgOrigin: `${f2.x} ${f2.y}` });
    gsap.set([f1Tag, f2Tag], { opacity: 0, x: -10 });

    const dialState = { angle: 90 };
    if (dialGroup && dialKnob && dialStatusText) {
      gsap.set(dialGroup, { opacity: 0 });
      dialKnob.setAttribute('cx', dialNeutral.x.toFixed(2));
      dialKnob.setAttribute('cy', dialNeutral.y.toFixed(2));
      dialKnob.setAttribute('stroke', colors.textMuted);
      dialStatusText.textContent = 'Yield';
      dialStatusText.setAttribute('fill', colors.textPrimary);
    }
    if (keyGroup && keyGoodRow && keyPoorRow && keyGoodRipple && keyPoorRipple && keyGoodText && keyPoorText) {
      gsap.set(keyGroup, { opacity: 0, y: -10 });
      gsap.set(keyGoodRow, { scale: 1, svgOrigin: '1512 230' });
      gsap.set(keyPoorRow, { scale: 1, svgOrigin: '1512 268' });
      gsap.set([keyGoodRipple, keyPoorRipple], { opacity: 0, attr: { r: 8 } });
      keyGoodText.setAttribute('fill', colors.textMuted);
      keyGoodText.setAttribute('font-weight', '500');
      keyPoorText.setAttribute('fill', colors.textMuted);
      keyPoorText.setAttribute('font-weight', '500');
    }

    const slider = { temp: 12, rain: 10 };
    const syncSliders = () => {
      const px = mapX(slider.temp);
      const py = mapY(slider.rain);
      gsap.set(beadX, { x: px });
      gsap.set(beadY, { y: py });
      beadXText.textContent = `${Math.round(slider.temp)}°C`;
      beadYText.textContent = `${Math.round(slider.rain)}mm`;
      trackXLine.setAttribute('x1', px.toFixed(1));
      trackXLine.setAttribute('x2', px.toFixed(1));
      trackXLine.setAttribute('y1', oy.toFixed(1));
      trackXLine.setAttribute('y2', py.toFixed(1));
      trackYLine.setAttribute('x1', ox.toFixed(1));
      trackYLine.setAttribute('x2', px.toFixed(1));
      trackYLine.setAttribute('y1', py.toFixed(1));
      trackYLine.setAttribute('y2', py.toFixed(1));
    };
    syncSliders();

    ambient.push(
      gsap.to(opening.sunRays, {
        rotation: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        svgOrigin: `${opening.sunOrigin.x} ${opening.sunOrigin.y}`,
      }),
      gsap.to([opening.upperArc, opening.lowerArc], {
        strokeDashoffset: -18.1,
        duration: 1.05,
        repeat: -1,
        ease: 'none',
      })
    );

    mainTl = gsap.timeline();

    // ── Beat 1: Direct transition into orthogonal Ruler Axes + Dot-Matrix + Reactive Dial (0.45s – 1.85s)
    mainTl
      .call(() => setCaption(CAPTION_SPACE), undefined, 0.45)
      .to(
        [opening.flowGroup, opening.tempLabel, opening.rainLabel],
        { opacity: 0, duration: 0.35, ease: 'power2.in' },
        0.48
      )
      .to(
        opening.yieldGroup,
        {
          x: (yieldStyle === 'key' ? 1545 : dCx) - opening.yieldOrigin.x,
          y: (yieldStyle === 'key' ? 245 : dCy) - opening.yieldOrigin.y,
          scale: yieldStyle === 'key' ? 0.56 : 0.52,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.inOut',
        },
        0.52
      )
      .to(
        opening.sunEmblem,
        {
          x: xEnd + 54 - opening.sunOrigin.x,
          y: oy - opening.sunOrigin.y,
          scale: 0.43,
          duration: 0.82,
          ease: 'power3.inOut',
        },
        0.55
      )
      .to(
        opening.rainEmblem,
        {
          x: ox - opening.rainOrigin.x,
          y: yTop - 52 - opening.rainOrigin.y,
          scale: 0.43,
          duration: 0.82,
          ease: 'power3.inOut',
        },
        0.55
      )
      .to(opening.rainStreaks, { opacity: 0, duration: 0.25 }, 0.62)
      .to(cornerNode, { opacity: 1, duration: 0.2 }, 0.86)
      .to(
        [xRuler, yRuler],
        { strokeDashoffset: 0, duration: 0.58, ease: 'power2.out' },
        0.88
      )
      .to(dotMatrix, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 1.16)
      .to([rulerTicks, rulerTitles], { opacity: 1, duration: 0.4, ease: 'power2.out' }, 1.2);

    if (dialGroup) {
      mainTl.to(dialGroup, { opacity: 1, duration: 0.45, ease: 'power3.out' }, 1.05);
    }
    if (keyGroup) {
      mainTl.to(keyGroup, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 1.05);
    }

    // ── Beat 2: Sliding Axis Beads dial in Farm A (Good) then Farm B (Poor) (1.98s – 4.8s)
    mainTl
      .call(() => setCaption(CAPTION_POINTS), undefined, 1.98)
      .to([beadX, beadY, trackXLine, trackYLine], { opacity: 1, duration: 0.28 }, 2.05)
      .to(
        slider,
        {
          temp: 24,
          rain: 68,
          duration: 0.8,
          ease: 'power2.inOut',
          onUpdate: syncSliders,
        },
        2.18
      )
      .to(f1Dot, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)' }, 2.98);

    if (dialKnob && dialStatusText) {
      const knob = dialKnob;
      const status = dialStatusText;
      mainTl
        .call(
          () => {
            knob.setAttribute('stroke', colors.green);
            status.textContent = 'Good';
            status.setAttribute('fill', colors.green);
          },
          undefined,
          3.0
        )
        .to(
          dialState,
          {
            angle: 28,
            duration: 0.46,
            ease: 'back.out(1.6)',
            onUpdate: () => {
              const p = polarToSvg(dCx, dCy, dR, dialState.angle);
              knob.setAttribute('cx', p.x.toFixed(2));
              knob.setAttribute('cy', p.y.toFixed(2));
            },
          },
          3.0
        );
    } else if (keyGoodRow && keyGoodRipple && keyGoodText) {
      const goodText = keyGoodText;
      mainTl
        .call(
          () => {
            goodText.setAttribute('fill', colors.textPrimary);
            goodText.setAttribute('font-weight', '600');
          },
          undefined,
          3.0
        )
        .to(
          keyGoodRow,
          { scale: 1.06, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' },
          3.0
        )
        .fromTo(
          keyGoodRipple,
          { opacity: 0.75, attr: { r: 8 } },
          { opacity: 0, attr: { r: 22 }, duration: 0.55, ease: 'power2.out' },
          3.0
        );
    }

    mainTl
      .to(f1Tag, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 3.14)
      .to(
        slider,
        {
          temp: 36,
          rain: 18,
          duration: 0.85,
          ease: 'power2.inOut',
          onUpdate: syncSliders,
        },
        3.65
      )
      .to(f2Dot, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)' }, 4.52);

    if (dialKnob && dialStatusText) {
      const knob = dialKnob;
      const status = dialStatusText;
      mainTl
        .call(
          () => {
            knob.setAttribute('stroke', colors.rose);
            status.textContent = 'Poor';
            status.setAttribute('fill', colors.rose);
          },
          undefined,
          4.54
        )
        .to(
          dialState,
          {
            angle: 152,
            duration: 0.5,
            ease: 'back.out(1.6)',
            onUpdate: () => {
              const p = polarToSvg(dCx, dCy, dR, dialState.angle);
              knob.setAttribute('cx', p.x.toFixed(2));
              knob.setAttribute('cy', p.y.toFixed(2));
            },
          },
          4.54
        );
    } else if (keyPoorRow && keyPoorRipple && keyPoorText) {
      const poorText = keyPoorText;
      mainTl
        .call(
          () => {
            poorText.setAttribute('fill', colors.textPrimary);
            poorText.setAttribute('font-weight', '600');
          },
          undefined,
          4.54
        )
        .to(
          keyPoorRow,
          { scale: 1.06, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' },
          4.54
        )
        .fromTo(
          keyPoorRipple,
          { opacity: 0.75, attr: { r: 8 } },
          { opacity: 0, attr: { r: 22 }, duration: 0.55, ease: 'power2.out' },
          4.54
        );
    }

    mainTl.to(f2Tag, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 4.66);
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

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.1b Unfolding into 2D Space
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_1b_space: SliceDefinition = {
  id: 's1_1b_space',
  code: '1.1b',
  title: 'Unfolding into 2D Space',
  narration: CAPTION_OPENING,
  defaultVariant: 'rulers-key',
  variants: [
    { id: 'open-space', label: 'A: Open Space' },
    { id: 'tactile-canvas', label: 'B: Tactile Canvas' },
    { id: 'tactile-rulers', label: 'C: Tactile Rulers' },
    { id: 'rulers-key', label: 'D: Rulers + Key' },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Unfolding Temperature and Rainfall into a 2D space with Good and Poor example farms',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as VariantId;
      if (id === 'tactile-canvas') {
        activeHandle = renderTactileCanvas(svg, options.setCaption);
      } else if (id === 'tactile-rulers') {
        activeHandle = renderTactileRulers(svg, options.setCaption, 'dial');
      } else if (id === 'rulers-key') {
        activeHandle = renderTactileRulers(svg, options.setCaption, 'key');
      } else {
        activeHandle = renderOpenSpace(svg, options.setCaption);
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
