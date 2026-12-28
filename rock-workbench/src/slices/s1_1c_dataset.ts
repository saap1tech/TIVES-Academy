import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  COMPLEX_DATASETS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type DatasetPatternId,
  type FarmPoint,
} from '../data/complexDatasets';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

interface VariantHandle {
  replay(): void;
  destroy(): void;
}

const CAPTION_INITIAL =
  'Each point is a past season, colored by whether the harvest succeeded or failed.';
const CAPTION_POPULATE =
  'Here are past seasons from farms across the region — hover any point to inspect it.';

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

function renderDatasetVariant(
  svg: SVGSVGElement,
  patternId: DatasetPatternId,
  setCaption: (text: string) => void
): VariantHandle {
  const dataset = COMPLEX_DATASETS[patternId];
  const root = svgEl('g', { class: `variant-dataset-${patternId}` }, svg);

  // ── Exact Stage Geometry from Slice 1.1b Variant D: Rulers + Key
  const ox = 490;
  const oy = 840;
  const plotW = 950;
  const plotH = 620;
  const xEnd = ox + plotW; // 1440
  const yTop = oy - plotH; // 220

  const mapX = (temp: number) =>
    ox + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * plotW;
  const mapY = (rain: number) =>
    oy - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * plotH;

  // Full-stage transparent hit backdrop ensures consistent pointer capture across all browsers
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: stage.width,
      height: stage.height,
      fill: 'transparent',
    },
    root
  );

  // ── Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix', 'pointer-events': 'none' }, root);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (ox + (i / 8.5) * plotW).toFixed(1),
          cy: (oy - (j / 5.5) * plotH).toFixed(1),
          r: 2.2,
          fill: colors.borderStrong,
          opacity: 0.6,
        },
        dotMatrix
      );
    }
  }

  // ── Color-accented Tactile Ruler Axes
  const axesGroup = svgEl('g', { class: 'tactile-rulers', 'pointer-events': 'none' }, root);
  svgEl(
    'path',
    {
      d: `M ${ox} ${oy} L ${xEnd} ${oy}`,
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
      d: `M ${ox} ${oy} L ${ox} ${yTop}`,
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
      cx: ox,
      cy: oy,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axesGroup
  );

  // Fine ruler ticks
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
      axesGroup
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
        x1: ox - (major ? 10 : 6),
        y1: ry,
        x2: ox,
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
          x: ox - 18,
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
      x: xEnd,
      y: oy + 72,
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
      x: ox + 46,
      y: yTop - 42,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );

  // ── Docked Sun Emblem (X-axis tip) & Rain Emblem (Y-axis tip)
  const sunCx = xEnd + 54;
  const sunCy = oy;
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${sunCx}, ${sunCy}) scale(0.43)` },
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

  const rainCx = ox;
  const rainCy = yTop - 52;
  const rainGroup = svgEl(
    'g',
    { transform: `translate(${rainCx}, ${rainCy}) scale(0.43)` },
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

  // ── Top-Right HARVEST Key + Quiet Season Counter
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

  const countText = svgText(
    '2 seasons',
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

  // ── Live Hover Projection Lines (behind data points so dots stay crisp)
  const crosshairsGroup = svgEl(
    'g',
    { class: 'hover-crosshairs', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverLineX = svgEl(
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
    crosshairsGroup
  );
  const hoverLineY = svgEl(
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
    crosshairsGroup
  );

  // ── Historical Dataset Points Layer
  const pointsGroup = svgEl('g', { class: 'dataset-points', 'pointer-events': 'none' }, root);

  interface RenderedPoint {
    pt: FarmPoint;
    px: number;
    py: number;
    el: SVGElement;
    visible: boolean;
  }

  const renderedPoints: RenderedPoint[] = dataset.points.map((pt) => {
    const px = mapX(pt.temp);
    const py = mapY(pt.rain);
    let el: SVGElement;
    if (pt.outcome === 'good') {
      el = svgEl(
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
      el = svgEl(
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
    return { pt, px, py, el, visible: Boolean(pt.isAnchor) };
  });

  // Initial showcase tags from settled 1.1b (fade out cleanly as regional data blooms)
  const anchorTagsGroup = svgEl(
    'g',
    { class: 'anchor-tags', 'pointer-events': 'none' },
    root
  );
  const anchorA = renderedPoints[0];
  const anchorB = renderedPoints[1];

  svgText(
    'Farm A · Good',
    {
      x: anchorA.px + 24,
      y: anchorA.py - 3,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    anchorTagsGroup
  );
  svgText(
    '(24 °C, 68 mm)',
    {
      x: anchorA.px + 24,
      y: anchorA.py + 20,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
    },
    anchorTagsGroup
  );
  svgText(
    'Farm B · Poor',
    {
      x: anchorB.px + 24,
      y: anchorB.py - 3,
      fill: colors.rose,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    anchorTagsGroup
  );
  svgText(
    '(36 °C, 18 mm)',
    {
      x: anchorB.px + 24,
      y: anchorB.py + 20,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
    },
    anchorTagsGroup
  );

  // ── Sliding Axis Beads (snap to hovered farm's exact coordinates!)
  const beadsGroup = svgEl(
    'g',
    { class: 'hover-beads', opacity: 0, 'pointer-events': 'none' },
    root
  );

  const beadX = svgEl('g', { class: 'bead-x' }, beadsGroup);
  svgEl(
    'circle',
    { cx: 0, cy: oy, r: 7.5, fill: colors.stageBg, stroke: colors.orange, 'stroke-width': 3.25 },
    beadX
  );
  svgEl(
    'rect',
    { x: -37, y: oy + 14, width: 74, height: 26, rx: 13, fill: colors.orange },
    beadX
  );
  const beadXText = svgText(
    '24.0°C',
    {
      x: 0,
      y: oy + 32,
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
    { cx: ox, cy: 0, r: 7.5, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 3.25 },
    beadY
  );
  svgEl(
    'rect',
    { x: ox - 86, y: -13, width: 70, height: 26, rx: 13, fill: colors.cobalt },
    beadY
  );
  const beadYText = svgText(
    '68mm',
    {
      x: ox - 51,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    beadY
  );

  // ── Dedicated Top-Layer Active Hover Marker + Floating Inspection Pill
  // Outer group handles ONLY exact SVG translation; inner group handles centered scale pop
  // so svgOrigin: '0 0' is strictly at the dot's own local center (never pulling toward stage 0,0).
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
      'stroke-opacity': 0.42,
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
  // Subtle divider line inside pill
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
  const tipTempDot = svgEl(
    'circle',
    { cx: 21, cy: 56, r: 3.5, fill: colors.orange },
    tooltip
  );
  void tipTempDot;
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

  // ── Real-Time Magnetic Hover Logic (listens directly on SVG; all overlays are pointer-events:none)
  let hoveredItem: RenderedPoint | null = null;
  const beadPos = { x: anchorA.px, y: anchorA.py };
  const tipPos = { x: anchorA.px + 24, y: anchorA.py - tipH - 18 };
  const markerPop = { s: 1 };

  const syncCrosshairsAndBeads = () => {
    beadX.setAttribute('transform', `translate(${beadPos.x.toFixed(1)}, 0)`);
    beadY.setAttribute('transform', `translate(0, ${beadPos.y.toFixed(1)})`);
    hoverLineX.setAttribute('x1', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('x2', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('y1', oy.toFixed(1));
    hoverLineX.setAttribute('y2', beadPos.y.toFixed(1));
    hoverLineY.setAttribute('x1', ox.toFixed(1));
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

  const clearHoverImmediate = () => {
    hoveredItem = null;
    svg.style.cursor = 'default';
    gsap.killTweensOf([
      beadPos,
      tipPos,
      markerPop,
      pointsGroup,
      hoverMarker,
      tooltip,
      crosshairsGroup,
      beadsGroup,
      keyGoodRow,
      keyPoorRow,
    ]);
    gsap.set(pointsGroup, { opacity: 1 });
    gsap.set([hoverMarker, tooltip, crosshairsGroup, beadsGroup], { opacity: 0 });
    gsap.set([keyGoodRow, keyPoorRow], { opacity: 1 });
  };

  const applyHover = (item: RenderedPoint | null) => {
    if (item === hoveredItem) return;
    const wasHovering = hoveredItem !== null;
    hoveredItem = item;

    if (!item) {
      svg.style.cursor = 'default';
      gsap.killTweensOf([beadPos, tipPos, markerPop]);
      gsap.to(pointsGroup, { opacity: 1, duration: 0.16, overwrite: 'auto' });
      gsap.to([hoverMarker, tooltip, crosshairsGroup, beadsGroup], {
        opacity: 0,
        duration: 0.14,
        overwrite: 'auto',
      });
      gsap.to([keyGoodRow, keyPoorRow], { opacity: 1, duration: 0.16, overwrite: 'auto' });
      return;
    }

    svg.style.cursor = 'pointer';
    const isGood = item.pt.outcome === 'good';

    // Update marker visuals (native SVG translate on outer group + native scale on inner group)
    hoverOuterRing.setAttribute('stroke', isGood ? colors.green : colors.rose);
    hoverCircle.style.display = isGood ? '' : 'none';
    hoverDiamond.style.display = isGood ? 'none' : '';
    hoverMarker.setAttribute('transform', `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})`);

    // Update tooltip contents & smart placement (never clips plot edges or key)
    tipDot.style.display = isGood ? '' : 'none';
    tipDiamond.style.display = isGood ? 'none' : '';
    tipOutcome.textContent = isGood ? 'Good yield' : 'Poor yield';
    tipOutcome.setAttribute('fill', isGood ? colors.green : colors.rose);
    tipYear.textContent = String(item.pt.year);
    tipTempText.textContent = `${item.pt.temp.toFixed(1)} °C`;
    tipRainText.textContent = `${item.pt.rain} mm`;

    const flipLeft = item.px > xEnd - tipW - 10;
    const flipBelow = item.py < yTop + tipH + 24;
    const tx = flipLeft ? item.px - tipW - 24 : item.px + 24;
    const ty = flipBelow ? item.py + 22 : item.py - tipH - 18;

    // Update live axis bead text
    beadXText.textContent = `${item.pt.temp.toFixed(1)}°C`;
    beadYText.textContent = `${item.pt.rain}mm`;

    // Smoothly glide beads & tooltip when moving dot-to-dot; snap cleanly on first enter
    gsap.killTweensOf([beadPos, tipPos]);
    if (!wasHovering) {
      beadPos.x = item.px;
      beadPos.y = item.py;
      syncCrosshairsAndBeads();
      tipPos.x = tx;
      tipPos.y = ty;
      syncTooltip();
    } else {
      gsap.to(beadPos, {
        x: item.px,
        y: item.py,
        duration: 0.12,
        ease: 'power3.out',
        onUpdate: syncCrosshairsAndBeads,
      });
      gsap.to(tipPos, {
        x: tx,
        y: ty,
        duration: 0.12,
        ease: 'power3.out',
        onUpdate: syncTooltip,
      });
    }

    gsap.to(pointsGroup, { opacity: 0.58, duration: 0.15, overwrite: 'auto' });
    gsap.to([hoverMarker, tooltip, crosshairsGroup, beadsGroup], {
      opacity: 1,
      duration: 0.14,
      overwrite: 'auto',
    });

    gsap.killTweensOf(markerPop);
    markerPop.s = 0.84;
    syncMarkerPop();
    gsap.to(markerPop, {
      s: 1,
      duration: 0.18,
      ease: 'back.out(2)',
      onUpdate: syncMarkerPop,
    });

    // Subtle key highlight
    gsap.to(keyGoodRow, {
      opacity: isGood ? 1 : 0.42,
      duration: 0.15,
      overwrite: 'auto',
    });
    gsap.to(keyPoorRow, {
      opacity: isGood ? 0.42 : 1,
      duration: 0.15,
      overwrite: 'auto',
    });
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

    // Quickly clear when pointer leaves plot neighborhood
    if (x < ox - 36 || x > xEnd + 36 || y < yTop - 36 || y > oy + 36) {
      applyHover(null);
      return;
    }

    let nearest: RenderedPoint | null = null;
    let bestDistSq = 20 * 20;

    for (const item of renderedPoints) {
      if (!item.visible) continue;
      const dx = item.px - x;
      const dy = item.py - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        nearest = item;
      }
    }
    applyHover(nearest);
  };

  const onPointerLeave = () => {
    applyHover(null);
  };

  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);

  // ── GSAP Population Choreography
  let mainTl: gsap.core.Timeline | null = null;
  let sunSpin: gsap.core.Tween | null = null;

  const play = () => {
    mainTl?.kill();
    sunSpin?.kill();
    clearHoverImmediate();

    setCaption(CAPTION_INITIAL);

    // Continuous gentle sun rotation matching 1.1a & 1.1b
    gsap.set(sunRays, { rotation: 0, svgOrigin: '0 0' });
    sunSpin = gsap.to(sunRays, {
      rotation: 360,
      duration: 42,
      repeat: -1,
      ease: 'none',
      svgOrigin: '0 0',
    });

    // Anchor farms begin at settled 1.1b showcase scale with their tags
    gsap.set(anchorTagsGroup, { opacity: 1 });
    gsap.set(anchorA.el, {
      opacity: 1,
      scale: 2.35,
      svgOrigin: `${anchorA.px} ${anchorA.py}`,
    });
    gsap.set(anchorB.el, {
      opacity: 1,
      scale: 2.35,
      svgOrigin: `${anchorB.px} ${anchorB.py}`,
    });
    anchorA.visible = true;
    anchorB.visible = true;

    // Non-anchor historical seasons start hidden, sorted in an organic left-to-right wave
    const rest = renderedPoints.slice(2);
    rest.forEach((item) => {
      item.visible = false;
      gsap.set(item.el, {
        opacity: 0,
        scale: 0,
        svgOrigin: `${item.px} ${item.py}`,
      });
    });

    const ordered = [...rest].sort((a, b) => {
      const waveA = (a.px - ox) / plotW + (oy - a.py) / plotH * 0.25;
      const waveB = (b.px - ox) / plotW + (oy - b.py) / plotH * 0.25;
      return waveA - waveB;
    });

    const countState = { n: 2 };
    countText.textContent = '2 seasons';

    mainTl = gsap.timeline();

    // 1. Transition smoothly from the 2 showcase farms into full regional cloud
    mainTl
      .call(() => setCaption(CAPTION_POPULATE), undefined, 0.42)
      .to(anchorTagsGroup, { opacity: 0, duration: 0.32, ease: 'power2.in' }, 0.42)
      .to(
        [anchorA.el, anchorB.el],
        { scale: 1, duration: 0.48, ease: 'power3.inOut' },
        0.48
      )
      .to(
        countState,
        {
          n: renderedPoints.length,
          duration: 1.25,
          ease: 'power2.out',
          onUpdate: () => {
            countText.textContent = `${Math.round(countState.n)} seasons`;
          },
        },
        0.6
      );

    // 2. Fluid wave bloom across all historical seasons (hoverable the moment each pops in!)
    const totalSpread = 1.12;
    ordered.forEach((item, idx) => {
      const t = 0.6 + (idx / Math.max(1, ordered.length - 1)) * totalSpread;
      mainTl!.to(
        item.el,
        {
          opacity: 1,
          scale: 1,
          duration: 0.26,
          ease: 'back.out(1.5)',
          onStart: () => {
            item.visible = true;
          },
        },
        t
      );
    });
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      sunSpin?.kill();
      clearHoverImmediate();
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerleave', onPointerLeave);
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.1c Complex Historical Dataset + Hover Inspection
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_1c_dataset: SliceDefinition = {
  id: 's1_1c_dataset',
  code: '1.1c',
  title: 'Historical Dataset',
  narration: CAPTION_INITIAL,
  defaultVariant: 'carved-archipelago',
  variants: [
    { id: 'carved-archipelago', label: COMPLEX_DATASETS['carved-archipelago'].label },
    { id: 'atoll-valleys', label: COMPLEX_DATASETS['atoll-valleys'].label },
    { id: 'pinched-fjords', label: COMPLEX_DATASETS['pinched-fjords'].label },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Historical regional crop yields plotted by Temperature and Rainfall with hover inspection',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as DatasetPatternId;
      if (id === 'atoll-valleys' || id === 'pinched-fjords') {
        activeHandle = renderDatasetVariant(svg, id, options.setCaption);
      } else {
        activeHandle = renderDatasetVariant(svg, 'carved-archipelago', options.setCaption);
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
