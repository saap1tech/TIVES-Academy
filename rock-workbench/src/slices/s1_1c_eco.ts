import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  ECO_DATASETS,
  type EcoPatternId,
  type EcoPoint,
} from '../data/ecoDatasets';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

interface VariantHandle {
  replay(): void;
  destroy(): void;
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

function formatRainShort(mm: number): string {
  return mm >= 1000 ? `${(mm / 1000).toFixed(1)}k` : `${Math.round(mm)}`;
}

function formatRainComma(mm: number): string {
  return Math.round(mm).toLocaleString('en-US');
}

function renderEcoVariant(
  svg: SVGSVGElement,
  patternId: EcoPatternId,
  setCaption: (text: string) => void
): VariantHandle {
  const spec = ECO_DATASETS[patternId];
  const root = svgEl('g', { class: `variant-eco-${patternId}` }, svg);

  // Full-stage transparent backdrop for rock-solid pointer capture
  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

  // ── Exact Locked D: Rulers + Key Stage Geometry
  const ox = 490;
  const oy = 840;
  const plotW = 950;
  const plotH = 620;
  const xEnd = ox + plotW; // 1440
  const yTop = oy - plotH; // 220

  const mapX = (temp: number) =>
    ox + ((temp - spec.tempMin) / (spec.tempMax - spec.tempMin)) * plotW;
  const mapY = (rain: number) =>
    oy - ((rain - spec.rainMin) / (spec.rainMax - spec.rainMin)) * plotH;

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
          opacity: 0.55,
        },
        dotMatrix
      );
    }
  }

  // Optional whisper-faint physical Earth climate envelope (Whittaker variation)
  let envPath: SVGPathElement | null = null;
  if (spec.envelopePoly && spec.envelopePoly.length > 2) {
    const d =
      spec.envelopePoly
        .map(([t, r], idx) => `${idx === 0 ? 'M' : 'L'} ${mapX(t).toFixed(1)} ${mapY(r).toFixed(1)}`)
        .join(' ') + ' Z';
    envPath = svgEl(
      'path',
      {
        d,
        fill: 'rgba(245, 245, 247, 0.45)',
        stroke: colors.border,
        'stroke-width': 1.5,
        'stroke-dasharray': '5 6',
        'pointer-events': 'none',
      },
      root
    );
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

  // Ruler ticks tailored to this ecological dataset's real units
  for (const t of spec.tempTicks) {
    const tx = mapX(t);
    if (tx < ox + 8 || tx > xEnd - 8) continue;
    svgEl(
      'line',
      {
        x1: tx,
        y1: oy,
        x2: tx,
        y2: oy + 10,
        stroke: colors.orange,
        'stroke-opacity': 0.65,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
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
  for (const r of spec.rainTicks) {
    const ry = mapY(r);
    if (ry < yTop + 8 || ry > oy - 8) continue;
    svgEl(
      'line',
      {
        x1: ox - 10,
        y1: ry,
        x2: ox,
        y2: ry,
        stroke: colors.cobalt,
        'stroke-opacity': 0.65,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
    svgText(
      formatRainShort(r),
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

  svgText(
    'Mean Annual Temp (°C)',
    {
      x: xEnd,
      y: oy + 72,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );
  svgText(
    'Annual Rainfall (mm/yr)',
    {
      x: ox + 46,
      y: yTop - 42,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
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

  // ── Top-Right Ecological Key + Source Attribution
  const keyGroup = svgEl('g', { class: 'harvest-key', 'pointer-events': 'none' }, root);
  svgText(
    'SUITABILITY',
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
    spec.goodLabel,
    {
      x: 1532,
      y: 236,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    keyGoodRow
  );

  const keyPoorRow = svgEl('g', { class: 'key-poor-row' }, keyGroup);
  svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyPoorRow);
  svgText(
    spec.poorLabel,
    {
      x: 1532,
      y: 274,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    keyPoorRow
  );

  const countText = svgText(
    `0 ${patternId === 'world-stations' ? 'cities' : 'samples'}`,
    {
      x: 1502,
      y: 314,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    keyGroup
  );
  svgText(
    spec.sourceNote,
    {
      x: 1502,
      y: 338,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 500,
    },
    keyGroup
  );

  // ── Live Hover Crosshairs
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

  // ── Dataset Points Layer
  const pointsGroup = svgEl(
    'g',
    { class: 'dataset-points', 'pointer-events': 'none' },
    root
  );

  interface RenderedPoint {
    pt: EcoPoint;
    px: number;
    py: number;
    el: SVGElement;
    visible: boolean;
  }

  const isCities = patternId === 'world-stations';
  const dotR = isCities ? 6.8 : 5.7;
  const diaR = isCities ? 7.6 : 6.5;

  const renderedPoints: RenderedPoint[] = spec.points.map((pt) => {
    const px = mapX(pt.temp);
    const py = mapY(pt.rain);
    let el: SVGElement;
    if (pt.outcome === 'good') {
      el = svgEl(
        'circle',
        {
          cx: px.toFixed(1),
          cy: py.toFixed(1),
          r: dotR,
          fill: colors.green,
          stroke: colors.stageBg,
          'stroke-width': 2,
        },
        pointsGroup
      );
    } else {
      el = svgEl(
        'path',
        {
          d: diamondPath(px, py, diaR),
          fill: colors.rose,
          stroke: colors.stageBg,
          'stroke-width': 2,
          'stroke-linejoin': 'round',
        },
        pointsGroup
      );
    }
    return { pt, px, py, el, visible: false };
  });

  // ── Sliding Axis Beads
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
    { x: -39, y: oy + 14, width: 78, height: 26, rx: 13, fill: colors.orange },
    beadX
  );
  const beadXText = svgText(
    '15.0°C',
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
    { x: ox - 96, y: -13, width: 80, height: 26, rx: 13, fill: colors.cobalt },
    beadY
  );
  const beadYText = svgText(
    '1,200mm',
    {
      x: ox - 56,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
    },
    beadY
  );

  // ── Active Hover Marker (pure native SVG translate + inner scale)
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

  // ── Floating Ecological Inspection Card (shows real biome / crop / city + weather)
  const tooltip = svgEl(
    'g',
    { class: 'hover-tooltip', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const tipW = 324;
  const tipH = 92;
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
  const tipDot = svgEl('circle', { cx: 21, cy: 25, r: 5.5, fill: colors.green }, tooltip);
  const tipDiamond = svgEl(
    'path',
    { d: diamondPath(21, 25, 6.5), fill: colors.rose },
    tooltip
  );
  const tipOutcome = svgText(
    spec.goodLabel,
    {
      x: 36,
      y: 30,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 17,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    tooltip
  );
  const tipTag = svgText(
    '',
    {
      x: tipW - 15,
      y: 29,
      'text-anchor': 'end',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 500,
    },
    tooltip
  );
  const tipContext = svgText(
    '',
    {
      x: 16,
      y: 52,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl(
    'line',
    { x1: 16, y1: 62, x2: tipW - 16, y2: 62, stroke: colors.gridLine, 'stroke-width': 1.2 },
    tooltip
  );
  svgEl('circle', { cx: 21, cy: 76, r: 3.5, fill: colors.orange }, tooltip);
  const tipTempText = svgText(
    '',
    {
      x: 32,
      y: 80.5,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl('circle', { cx: 144, cy: 76, r: 3.5, fill: colors.cobalt }, tooltip);
  const tipRainText = svgText(
    '',
    {
      x: 155,
      y: 80.5,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    tooltip
  );

  // ── Real-Time Magnetic Hover Logic
  let hoveredItem: RenderedPoint | null = null;
  const beadPos = { x: ox + plotW * 0.5, y: oy - plotH * 0.5 };
  const tipPos = { x: ox + 200, y: yTop + 100 };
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

    hoverOuterRing.setAttribute('stroke', isGood ? colors.green : colors.rose);
    hoverCircle.style.display = isGood ? '' : 'none';
    hoverDiamond.style.display = isGood ? 'none' : '';
    hoverMarker.setAttribute('transform', `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})`);

    tipDot.style.display = isGood ? '' : 'none';
    tipDiamond.style.display = isGood ? 'none' : '';
    tipOutcome.textContent = isGood ? spec.goodLabel : spec.poorLabel;
    tipOutcome.setAttribute('fill', isGood ? colors.green : colors.rose);
    tipTag.textContent = item.pt.tag;
    tipContext.textContent = item.pt.context;
    tipTempText.textContent = `${item.pt.temp.toFixed(1)} °C`;
    tipRainText.textContent = `${formatRainComma(item.pt.rain)} mm/yr`;

    const flipLeft = item.px > xEnd - tipW - 10;
    const flipBelow = item.py < yTop + tipH + 24;
    const tx = flipLeft ? item.px - tipW - 24 : item.px + 24;
    const ty = flipBelow ? item.py + 22 : item.py - tipH - 18;

    beadXText.textContent = `${item.pt.temp.toFixed(1)}°C`;
    beadYText.textContent = `${formatRainComma(item.pt.rain)}mm`;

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

    gsap.to(pointsGroup, { opacity: 0.56, duration: 0.15, overwrite: 'auto' });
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

    gsap.to(keyGoodRow, { opacity: isGood ? 1 : 0.42, duration: 0.15, overwrite: 'auto' });
    gsap.to(keyPoorRow, { opacity: isGood ? 0.42 : 1, duration: 0.15, overwrite: 'auto' });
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

  const captureR = isCities ? 26 : 21;

  const onPointerMove = (event: PointerEvent) => {
    const pos = clientToSvg(event.clientX, event.clientY);
    if (!pos) return;
    const { x, y } = pos;

    if (x < ox - 36 || x > xEnd + 36 || y < yTop - 36 || y > oy + 36) {
      applyHover(null);
      return;
    }

    let nearest: RenderedPoint | null = null;
    let bestDistSq = captureR * captureR;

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

    setCaption(spec.caption);

    gsap.set(sunRays, { rotation: 0, svgOrigin: '0 0' });
    sunSpin = gsap.to(sunRays, {
      rotation: 360,
      duration: 42,
      repeat: -1,
      ease: 'none',
      svgOrigin: '0 0',
    });

    if (envPath) {
      gsap.set(envPath, { opacity: 0 });
    }

    renderedPoints.forEach((item) => {
      item.visible = false;
      gsap.set(item.el, {
        opacity: 0,
        scale: 0,
        svgOrigin: `${item.px} ${item.py}`,
      });
    });

    const ordered = [...renderedPoints].sort((a, b) => {
      const waveA = (a.px - ox) / plotW + ((oy - a.py) / plotH) * 0.22;
      const waveB = (b.px - ox) / plotW + ((oy - b.py) / plotH) * 0.22;
      return waveA - waveB;
    });

    const unitNoun = isCities ? 'cities' : 'samples';
    const countState = { n: 0 };
    countText.textContent = `0 ${unitNoun}`;

    mainTl = gsap.timeline();

    if (envPath) {
      mainTl.to(envPath, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.08);
    }

    mainTl.to(
      countState,
      {
        n: renderedPoints.length,
        duration: 1.2,
        ease: 'power2.out',
        onUpdate: () => {
          countText.textContent = `${Math.round(countState.n)} ${unitNoun}`;
        },
      },
      0.18
    );

    const totalSpread = 1.08;
    ordered.forEach((item, idx) => {
      const t = 0.18 + (idx / Math.max(1, ordered.length - 1)) * totalSpread;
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
 * Slice Definition — Eco (Real Ecological & Climate-Envelope Exploration)
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_1c_eco: SliceDefinition = {
  id: 'eco',
  code: 'Eco',
  title: 'Real Ecological Data',
  narration: ECO_DATASETS['whittaker-biomes'].caption,
  defaultVariant: 'whittaker-biomes',
  variants: [
    { id: 'whittaker-biomes', label: ECO_DATASETS['whittaker-biomes'].label },
    { id: 'fao-ecocrop', label: ECO_DATASETS['fao-ecocrop'].label },
    { id: 'world-stations', label: ECO_DATASETS['world-stations'].label },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label':
        'Real ecological climate-envelope datasets plotted by Mean Annual Temperature and Annual Rainfall',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as EcoPatternId;
      if (id === 'fao-ecocrop' || id === 'world-stations') {
        activeHandle = renderEcoVariant(svg, id, options.setCaption);
      } else {
        activeHandle = renderEcoVariant(svg, 'whittaker-biomes', options.setCaption);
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
