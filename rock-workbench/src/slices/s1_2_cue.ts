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
} from '../data/complexDatasets';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';
import { BOLD_CUE_VARIANTS } from './s1_2_cue_bold';

const { colors, fonts, stage } = THEME;

const CAPTION_PASSIVE = 'Here are past seasons from farms across the region.';
const CAPTION_INTERACTIVE = 'Whenever you see this cue, it’s your turn to step in.';

/* ────────────────────────────────────────────────────────────────────────────
 * Exported Cue Extension Types (shared with additional cue variant modules)
 * ──────────────────────────────────────────────────────────────────────────── */

export interface CueController {
  setInteractive(active: boolean, immediate?: boolean): void;
  destroy(): void;
}

export interface CueBuildContext {
  /** Full-viewport fixed layer (100vw × 100vh, z-index: 0, pointer-events: none) */
  backdropEl: HTMLDivElement;
  /** Foreground 1920×1080 SVG overlay layer above the settled plot */
  overlaySvg: SVGGElement;
  /** Workbench chrome hooks (caption bar, badge, viewport, etc.) */
  shell: WorkbenchShellHooks;
}

export interface CueVariantEntry {
  id: string;
  label: string;
  create: (ctx: CueBuildContext) => CueController;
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

/** Shared serene top-center "Your turn" teal presence pill */
export function buildPresencePill(parent: SVGGElement) {
  const pill = svgEl('g', { class: 'halo-presence-pill' }, parent);
  svgEl(
    'rect',
    {
      x: 882,
      y: 44,
      width: 156,
      height: 36,
      rx: 18,
      fill: '#F0FDFA',
      stroke: '#99F6E4',
      'stroke-width': 1.35,
    },
    pill
  );
  const ring = svgEl(
    'circle',
    {
      cx: 907,
      cy: 62,
      r: 4.5,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 1.7,
      opacity: 0,
    },
    pill
  );
  svgEl('circle', { cx: 907, cy: 62, r: 4.5, fill: colors.teal }, pill);
  svgText(
    'Your turn',
    {
      x: 924,
      y: 67.5,
      fill: colors.teal,
      'font-family': fonts.ui,
      'font-size': 16,
      'font-weight': 600,
      'letter-spacing': '-0.01em',
    },
    pill
  );
  return { pill, ring };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Settled Locked Atoll & Valleys Stage (D: Rulers + Key + Live Hover)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountLockedAtollBackdrop(svg: SVGSVGElement) {
  const dataset = COMPLEX_DATASETS['atoll-valleys'];
  const root = svgEl('g', { class: 'settled-atoll-backdrop' }, svg);

  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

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

  // Dot-matrix field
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

  // Tactile ruler axes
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

  // Docked Sun & Rain emblems
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${xEnd + 54}, ${oy}) scale(0.43)` },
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
    { transform: `translate(${ox}, ${yTop - 52}) scale(0.43)` },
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

  // HARVEST key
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

  // Hover crosshairs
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

  // Settled Atoll & Valleys points
  const pointsGroup = svgEl('g', { class: 'dataset-points', 'pointer-events': 'none' }, root);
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

  // Live hover beads, marker & tooltip (native-SVG transforms)
  const beadsGroup = svgEl(
    'g',
    { class: 'hover-beads', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const beadX = svgEl('g', {}, beadsGroup);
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

  const beadY = svgEl('g', {}, beadsGroup);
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

  const hoverMarker = svgEl(
    'g',
    { class: 'hover-marker', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverMarkerInner = svgEl('g', {}, hoverMarker);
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
    { x1: 16, y1: 42, x2: tipW - 16, y2: 42, stroke: colors.gridLine, 'stroke-width': 1.25 },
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

  // Continuous gentle sun spin
  const sunSpin = gsap.to(sunRays, {
    rotation: 360,
    duration: 42,
    repeat: -1,
    ease: 'none',
    svgOrigin: '0 0',
  });

  // Magnetic hover controller
  let hoveredItem: RenderedPoint | null = null;
  const beadPos = { x: ox + 300, y: oy - 300 };
  const tipPos = { x: ox + 324, y: oy - 392 };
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
    tipOutcome.textContent = isGood ? 'Good yield' : 'Poor yield';
    tipOutcome.setAttribute('fill', isGood ? colors.green : colors.rose);
    tipYear.textContent = String(item.pt.year);
    tipTempText.textContent = `${item.pt.temp.toFixed(1)} °C`;
    tipRainText.textContent = `${item.pt.rain} mm`;

    const flipLeft = item.px > xEnd - tipW - 10;
    const flipBelow = item.py < yTop + tipH + 24;
    const tx = flipLeft ? item.px - tipW - 24 : item.px + 24;
    const ty = flipBelow ? item.py + 22 : item.py - tipH - 18;

    beadXText.textContent = `${item.pt.temp.toFixed(1)}°C`;
    beadYText.textContent = `${item.pt.rain}mm`;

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

    gsap.to(keyGoodRow, { opacity: isGood ? 1 : 0.42, duration: 0.15, overwrite: 'auto' });
    gsap.to(keyPoorRow, { opacity: isGood ? 0.42 : 1, duration: 0.15, overwrite: 'auto' });
  };

  const onPointerMove = (event: PointerEvent) => {
    const ctm = root.getScreenCTM() ?? svg.getScreenCTM();
    if (!ctm) return;
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const { x, y } = pt.matrixTransform(ctm.inverse());

    if (x < ox - 36 || x > xEnd + 36 || y < yTop - 36 || y > oy + 36) {
      applyHover(null);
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
    applyHover(nearest);
  };

  const onPointerLeave = () => applyHover(null);

  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);

  return {
    destroy() {
      sunSpin.kill();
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
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerleave', onPointerLeave);
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Archived Cue Variants (Preserved cleanly, not active on the 1.2-cue page)
 * ──────────────────────────────────────────────────────────────────────────── */

function createLivingHorizonCue({ overlaySvg }: CueBuildContext): CueController {
  const g = svgEl('g', { class: 'cue-living-horizon', 'pointer-events': 'none' }, overlaySvg);
  const defs = svgEl('defs', {}, g);

  const grad = svgEl(
    'linearGradient',
    { id: 'cue-horizon-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': colors.cobalt }, grad);
  svgEl('stop', { offset: '100%', 'stop-color': colors.teal }, grad);

  const rx = 24;
  const x = 68;
  const y = 46;
  const w = 1784;
  const h = 988;

  const baseTrack = svgEl(
    'rect',
    { x, y, width: w, height: h, rx, fill: 'none', stroke: colors.border, 'stroke-width': 1.5 },
    g
  );

  const perimPathD = [
    `M ${x + rx} ${y}`,
    `L ${x + w - rx} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + rx}`,
    `L ${x + w} ${y + h - rx}`,
    `Q ${x + w} ${y + h} ${x + w - rx} ${y + h}`,
    `L ${x + rx} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - rx}`,
    `L ${x} ${y + rx}`,
    `Q ${x} ${y} ${x + rx} ${y}`,
    'Z',
  ].join(' ');

  const orbitA = svgEl(
    'path',
    {
      d: perimPathD,
      fill: 'none',
      stroke: 'url(#cue-horizon-grad)',
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.85,
    },
    g
  );

  const totalLen = orbitA.getTotalLength();
  const segLen = 260;
  const gapLen = totalLen / 2 - segLen;
  orbitA.style.strokeDasharray = `${segLen} ${gapLen}`;

  const whisper = svgEl('g', { class: 'horizon-whisper' }, g);
  svgEl('circle', { cx: 106, cy: 1000, r: 4, fill: colors.cobalt }, whisper);
  svgText(
    'waiting for your input',
    {
      x: 120,
      y: 1005,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 500,
    },
    whisper
  );

  let orbitTween: gsap.core.Tween | null = null;
  let fadeTl: gsap.core.Timeline | null = null;

  gsap.set([baseTrack, orbitA, whisper], { opacity: 0 });
  gsap.set(whisper, { y: 6 });

  return {
    setInteractive(active, immediate = false) {
      fadeTl?.kill();
      if (!active) {
        orbitTween?.kill();
        if (immediate) {
          gsap.set([baseTrack, orbitA, whisper], { opacity: 0 });
          gsap.set(whisper, { y: 6 });
        } else {
          fadeTl = gsap.timeline();
          fadeTl.to([baseTrack, orbitA, whisper], { opacity: 0, duration: 0.32, ease: 'power2.in' });
        }
        return;
      }

      gsap.set(orbitA, { strokeDashoffset: 0 });
      orbitTween?.kill();
      orbitTween = gsap.to(orbitA, {
        strokeDashoffset: -totalLen,
        duration: 14,
        repeat: -1,
        ease: 'none',
      });

      fadeTl = gsap.timeline();
      fadeTl
        .to(baseTrack, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0)
        .to(orbitA, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 0.08)
        .to(whisper, { opacity: 0.9, y: 0, duration: 0.4, ease: 'power3.out' }, 0.14);
    },
    destroy() {
      orbitTween?.kill();
      fadeTl?.kill();
      g.remove();
    },
  };
}

function createAmbientHaloCue({ overlaySvg, shell }: CueBuildContext): CueController {
  const g = svgEl('g', { class: 'cue-ambient-halo', 'pointer-events': 'none' }, overlaySvg);
  const { pill, ring } = buildPresencePill(g);

  let sonar: gsap.core.Timeline | null = null;
  gsap.set(pill, { opacity: 0, y: -8 });

  const applyClasses = (active: boolean) => {
    shell.viewportEl.classList.toggle('cue-halo-viewport', active);
    shell.captionBarEl.classList.toggle('cue-halo-caption', active);
    shell.captionBadgeEl.classList.toggle('cue-halo-badge', active);
    shell.captionBadgeEl.textContent = active ? 'YOUR TURN' : 'NARRATOR';
  };

  return {
    setInteractive(active, immediate = false) {
      sonar?.kill();
      gsap.killTweensOf(pill);
      applyClasses(active);

      if (!active) {
        if (immediate) {
          gsap.set(pill, { opacity: 0, y: -8 });
        } else {
          gsap.to(pill, { opacity: 0, y: -8, duration: 0.28, ease: 'power2.in' });
        }
        return;
      }

      gsap.to(pill, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });
      sonar = gsap.timeline({ delay: 0.4, repeat: -1, repeatDelay: 2.2 });
      sonar.fromTo(
        ring,
        { opacity: 0.7, attr: { r: 4.5 } },
        { opacity: 0, attr: { r: 14 }, duration: 1.2, ease: 'power2.out' }
      );
    },
    destroy() {
      sonar?.kill();
      gsap.killTweensOf(pill);
      applyClasses(false);
      g.remove();
    },
  };
}

export const ARCHIVED_CUE_VARIANTS: Record<'living-horizon' | 'ambient-halo', CueVariantEntry> = {
  'living-horizon': {
    id: 'living-horizon',
    label: 'Living Horizon',
    create: createLivingHorizonCue,
  },
  'ambient-halo': {
    id: 'ambient-halo',
    label: 'Ambient Halo',
    create: createAmbientHaloCue,
  },
};

/* ────────────────────────────────────────────────────────────────────────────
 * Active Full-Viewport Cue Variants (100vw × 100vh edge-to-edge, zero 16:9 seam)
 * ──────────────────────────────────────────────────────────────────────────── */

/**
 * 1: Tidal Wash — Edge-to-edge full-screen seafoam temperature shift + slow-drifting light pools
 * Renders strictly in the fixed 100vw × 100vh viewport backdrop behind the entire workbench UI.
 */
function createTidalWashCue({ backdropEl, overlaySvg, shell }: CueBuildContext): CueController {
  const layer = document.createElement('div');
  Object.assign(layer.style, {
    position: 'absolute',
    inset: '0',
    opacity: '0',
    backgroundColor: '#F2FAF9',
    boxShadow: 'inset 0 0 130px rgba(13, 148, 136, 0.11)',
  });

  const poolA = document.createElement('div');
  Object.assign(poolA.style, {
    position: 'absolute',
    left: '-18vw',
    top: '-22vh',
    width: '78vmax',
    height: '78vmax',
    borderRadius: '999px',
    background:
      'radial-gradient(circle, rgba(13, 148, 136, 0.14) 0%, rgba(13, 148, 136, 0.05) 45%, rgba(13, 148, 136, 0) 72%)',
    willChange: 'transform',
  });

  const poolB = document.createElement('div');
  Object.assign(poolB.style, {
    position: 'absolute',
    right: '-18vw',
    bottom: '-24vh',
    width: '76vmax',
    height: '76vmax',
    borderRadius: '999px',
    background:
      'radial-gradient(circle, rgba(0, 102, 255, 0.10) 0%, rgba(0, 102, 255, 0.032) 46%, rgba(0, 102, 255, 0) 72%)',
    willChange: 'transform',
  });

  layer.append(poolA, poolB);
  backdropEl.append(layer);

  const over = svgEl('g', { class: 'cue-tidal-overlay', 'pointer-events': 'none' }, overlaySvg);
  const { pill, ring } = buildPresencePill(over);

  let driftA: gsap.core.Tween | null = null;
  let driftB: gsap.core.Tween | null = null;
  let sonar: gsap.core.Timeline | null = null;

  gsap.set(pill, { opacity: 0, y: -8 });

  const applyCaption = (active: boolean) => {
    shell.captionBarEl.classList.toggle('cue-halo-caption', active);
    shell.captionBadgeEl.classList.toggle('cue-halo-badge', active);
    shell.captionBadgeEl.textContent = active ? 'YOUR TURN' : 'NARRATOR';
  };

  return {
    setInteractive(active, immediate = false) {
      driftA?.kill();
      driftB?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, poolA, poolB, pill]);
      applyCaption(active);

      if (!active) {
        if (immediate) {
          gsap.set(layer, { opacity: 0 });
          gsap.set(pill, { opacity: 0, y: -8 });
        } else {
          gsap.to(layer, { opacity: 0, duration: 0.45, ease: 'power2.inOut' });
          gsap.to(pill, { opacity: 0, y: -8, duration: 0.28, ease: 'power2.in' });
        }
        return;
      }

      gsap.to(layer, { opacity: 1, duration: 0.65, ease: 'power2.out' });
      gsap.to(pill, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });

      driftA = gsap.to(poolA, {
        x: '22vw',
        y: '14vh',
        duration: 11,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      driftB = gsap.to(poolB, {
        x: '-20vw',
        y: '-15vh',
        duration: 13,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      sonar = gsap.timeline({ delay: 0.45, repeat: -1, repeatDelay: 2.3 });
      sonar.fromTo(
        ring,
        { opacity: 0.7, attr: { r: 4.5 } },
        { opacity: 0, attr: { r: 14 }, duration: 1.2, ease: 'power2.out' }
      );
    },
    destroy() {
      driftA?.kill();
      driftB?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, poolA, poolB, pill]);
      applyCaption(false);
      layer.remove();
      over.remove();
    },
  };
}

/**
 * 2: Breathing Field — Full-viewport edge-to-edge drafting dot-field + opposing corner mists
 * Fills the entire 100vw × 100vh browser window behind topbar, margins, stage, and caption dock.
 */
function createBreathingFieldCue({ backdropEl, overlaySvg, shell }: CueBuildContext): CueController {
  const layer = document.createElement('div');
  Object.assign(layer.style, {
    position: 'absolute',
    inset: '0',
    opacity: '0',
    backgroundColor: '#F7FCFB',
    boxShadow: 'inset 0 0 100px rgba(13, 148, 136, 0.085)',
  });

  // Edge-to-edge corner mists across the entire viewport
  const cornerMist = document.createElement('div');
  Object.assign(cornerMist.style, {
    position: 'absolute',
    inset: '0',
    background: [
      'radial-gradient(circle at 0% 0%, rgba(0, 102, 255, 0.105) 0%, rgba(0, 102, 255, 0.025) 36%, transparent 60%)',
      'radial-gradient(circle at 100% 100%, rgba(13, 148, 136, 0.13) 0%, rgba(13, 148, 136, 0.035) 38%, transparent 62%)',
    ].join(', '),
  });

  // Seamless full-viewport micro-dot field covering 0..100vw × 0..100vh
  const dotGrid = document.createElement('div');
  Object.assign(dotGrid.style, {
    position: 'absolute',
    inset: '0',
    backgroundImage:
      'radial-gradient(circle, rgba(13, 148, 136, 0.28) 1.5px, transparent 1.65px)',
    backgroundSize: '44px 44px',
    backgroundPosition: 'center center',
    // Keep the central plot area crisp & airy while the full surrounding viewport breathes
    maskImage:
      'radial-gradient(ellipse 42% 46% at 50% 50%, rgba(0, 0, 0, 0.22) 0%, rgba(0, 0, 0, 0.65) 55%, rgba(0, 0, 0, 1) 100%)',
    webkitMaskImage:
      'radial-gradient(ellipse 42% 46% at 50% 50%, rgba(0, 0, 0, 0.22) 0%, rgba(0, 0, 0, 0.65) 55%, rgba(0, 0, 0, 1) 100%)',
  });

  layer.append(cornerMist, dotGrid);
  backdropEl.append(layer);

  const over = svgEl('g', { class: 'cue-field-overlay', 'pointer-events': 'none' }, overlaySvg);
  const { pill, ring } = buildPresencePill(over);

  let breathGrid: gsap.core.Tween | null = null;
  let breathMist: gsap.core.Tween | null = null;
  let sonar: gsap.core.Timeline | null = null;

  gsap.set(pill, { opacity: 0, y: -8 });

  const applyCaption = (active: boolean) => {
    shell.captionBarEl.classList.toggle('cue-halo-caption', active);
    shell.captionBadgeEl.classList.toggle('cue-halo-badge', active);
    shell.captionBadgeEl.textContent = active ? 'YOUR TURN' : 'NARRATOR';
  };

  return {
    setInteractive(active, immediate = false) {
      breathGrid?.kill();
      breathMist?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, dotGrid, cornerMist, pill]);
      applyCaption(active);

      if (!active) {
        if (immediate) {
          gsap.set(layer, { opacity: 0 });
          gsap.set(pill, { opacity: 0, y: -8 });
        } else {
          gsap.to(layer, { opacity: 0, duration: 0.4, ease: 'power2.inOut' });
          gsap.to(pill, { opacity: 0, y: -8, duration: 0.28, ease: 'power2.in' });
        }
        return;
      }

      gsap.set([dotGrid, cornerMist], { opacity: 1 });
      gsap.to(layer, { opacity: 1, duration: 0.6, ease: 'power2.out' });
      gsap.to(pill, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });

      breathGrid = gsap.to(dotGrid, {
        opacity: 0.5,
        duration: 3.4,
        delay: 0.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      breathMist = gsap.to(cornerMist, {
        opacity: 0.62,
        duration: 4.2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      sonar = gsap.timeline({ delay: 0.45, repeat: -1, repeatDelay: 2.2 });
      sonar.fromTo(
        ring,
        { opacity: 0.7, attr: { r: 4.5 } },
        { opacity: 0, attr: { r: 14 }, duration: 1.2, ease: 'power2.out' }
      );
    },
    destroy() {
      breathGrid?.kill();
      breathMist?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, dotGrid, cornerMist, pill]);
      applyCaption(false);
      layer.remove();
      over.remove();
    },
  };
}

/**
 * 3: Horizon Mist — Full-viewport diffused museum uplight & skylight + edge-to-edge horizon glow
 * Spans 100vw × 100vh seamlessly with zero 16:9 clipping.
 */
function createHorizonMistCue({ backdropEl, overlaySvg, shell }: CueBuildContext): CueController {
  const layer = document.createElement('div');
  Object.assign(layer.style, {
    position: 'absolute',
    inset: '0',
    opacity: '0',
  });

  // Broad full-viewport bottom uplight + top skylight wash
  const wash = document.createElement('div');
  Object.assign(wash.style, {
    position: 'absolute',
    inset: '0',
    background: [
      'linear-gradient(to top, rgba(13, 148, 136, 0.145) 0%, rgba(13, 148, 136, 0.065) 26%, rgba(0, 102, 255, 0.022) 52%, transparent 74%)',
      'linear-gradient(to bottom, rgba(0, 102, 255, 0.085) 0%, rgba(13, 148, 136, 0.025) 22%, transparent 40%)',
    ].join(', '),
  });

  // Tapered edge-to-edge luminous horizon line across the bottom of the window
  const horizonTrack = document.createElement('div');
  Object.assign(horizonTrack.style, {
    position: 'absolute',
    left: '3vw',
    right: '3vw',
    bottom: '0',
    height: '3px',
    borderRadius: '2px',
    background:
      'linear-gradient(90deg, rgba(0, 102, 255, 0) 0%, rgba(0, 102, 255, 0.52) 20%, rgba(13, 148, 136, 0.92) 50%, rgba(0, 102, 255, 0.52) 80%, rgba(0, 102, 255, 0) 100%)',
    transformOrigin: 'center center',
    overflow: 'hidden',
  });

  const shimmer = document.createElement('div');
  Object.assign(shimmer.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '18vw',
    height: '100%',
    borderRadius: '2px',
    background:
      'linear-gradient(90deg, transparent 0%, rgba(255, 255, 255, 0.85) 50%, transparent 100%)',
    willChange: 'transform',
  });
  horizonTrack.append(shimmer);

  layer.append(wash, horizonTrack);
  backdropEl.append(layer);

  const over = svgEl('g', { class: 'cue-horizon-mist-over', 'pointer-events': 'none' }, overlaySvg);
  const { pill, ring } = buildPresencePill(over);

  let breatheWash: gsap.core.Tween | null = null;
  let shimmerTween: gsap.core.Tween | null = null;
  let sonar: gsap.core.Timeline | null = null;

  gsap.set(horizonTrack, { scaleX: 0.3 });
  gsap.set(pill, { opacity: 0, y: -8 });

  const applyCaption = (active: boolean) => {
    shell.captionBarEl.classList.toggle('cue-halo-caption', active);
    shell.captionBadgeEl.classList.toggle('cue-halo-badge', active);
    shell.captionBadgeEl.textContent = active ? 'YOUR TURN' : 'NARRATOR';
  };

  return {
    setInteractive(active, immediate = false) {
      breatheWash?.kill();
      shimmerTween?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, wash, horizonTrack, shimmer, pill]);
      applyCaption(active);

      if (!active) {
        if (immediate) {
          gsap.set(layer, { opacity: 0 });
          gsap.set(horizonTrack, { scaleX: 0.3 });
          gsap.set(pill, { opacity: 0, y: -8 });
        } else {
          gsap.to(layer, { opacity: 0, duration: 0.4, ease: 'power2.inOut' });
          gsap.to(horizonTrack, { scaleX: 0.35, duration: 0.32, ease: 'power2.in' });
          gsap.to(pill, { opacity: 0, y: -8, duration: 0.28, ease: 'power2.in' });
        }
        return;
      }

      gsap.set(wash, { opacity: 1 });
      gsap.to(layer, { opacity: 1, duration: 0.65, ease: 'power2.out' });
      gsap.to(horizonTrack, { scaleX: 1, duration: 0.6, ease: 'power3.out' });
      gsap.to(pill, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' });

      breatheWash = gsap.to(wash, {
        opacity: 0.64,
        duration: 3.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      shimmerTween = gsap.fromTo(
        shimmer,
        { x: '-18vw' },
        { x: '96vw', duration: 5.5, repeat: -1, yoyo: true, ease: 'sine.inOut' }
      );

      sonar = gsap.timeline({ delay: 0.45, repeat: -1, repeatDelay: 2.2 });
      sonar.fromTo(
        ring,
        { opacity: 0.7, attr: { r: 4.5 } },
        { opacity: 0, attr: { r: 14 }, duration: 1.2, ease: 'power2.out' }
      );
    },
    destroy() {
      breatheWash?.kill();
      shimmerTween?.kill();
      sonar?.kill();
      gsap.killTweensOf([layer, wash, horizonTrack, shimmer, pill]);
      applyCaption(false);
      layer.remove();
      over.remove();
    },
  };
}

export const ACTIVE_CUE_VARIANTS: CueVariantEntry[] = [
  { id: 'tidal-wash', label: '1: Tidal Wash', create: createTidalWashCue },
  { id: 'breathing-field', label: '2: Breathing Field', create: createBreathingFieldCue },
  { id: 'horizon-mist', label: '3: Horizon Mist', create: createHorizonMistCue },
  ...BOLD_CUE_VARIANTS.map((bv, idx) => ({
    id: bv.id,
    label: `${idx + 4}: ${bv.label.replace(/^[A-Z]:\s*/, '')}`,
    create: (ctx: CueBuildContext) => {
      const dummyUnderlay = svgEl('g', { class: 'cue-bold-underlay', 'pointer-events': 'none' });
      ctx.overlaySvg.parentNode?.insertBefore(dummyUnderlay, ctx.overlaySvg.parentNode.firstChild);
      const ctrl = bv.create(dummyUnderlay, ctx.overlaySvg, ctx.shell);
      return {
        setInteractive: (active: boolean, immediate?: boolean) => ctrl.setInteractive(active, immediate),
        destroy: () => {
          ctrl.destroy();
          dummyUnderlay.remove();
        },
      };
    },
  })),
];

function findCueVariant(variantId: string): CueVariantEntry {
  return (
    ACTIVE_CUE_VARIANTS.find((v) => v.id === variantId) ??
    ARCHIVED_CUE_VARIANTS[variantId as keyof typeof ARCHIVED_CUE_VARIANTS] ??
    ACTIVE_CUE_VARIANTS[0]
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.2-cue ("Waiting for You" Interactive Cue Study)
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_2_cue: SliceDefinition = {
  id: '1.2-cue',
  code: 'Cue',
  title: 'Interactive Cue',
  narration: CAPTION_PASSIVE,
  defaultVariant: ACTIVE_CUE_VARIANTS[3]?.id ?? ACTIVE_CUE_VARIANTS[0].id,
  variants: ACTIVE_CUE_VARIANTS.map(({ id, label }) => ({ id, label })),
  mount(container, options): SliceInstance {
    const { setCaption, shell } = options;

    // Mount full-viewport edge-to-edge backdrop behind the entire workbench UI
    const backdropEl = document.createElement('div');
    backdropEl.className = 'cue-viewport-backdrop';
    document.body.prepend(backdropEl);
    document.body.classList.add('has-cue-backdrop');

    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': 'Interactive cue comparison over settled Atoll and Valleys dataset',
    });
    container.replaceChildren(svg);

    const backdrop = mountLockedAtollBackdrop(svg);
    const cueOverlay = svgEl('g', { class: 'cue-overlay', 'pointer-events': 'none' }, svg);

    // ── Top-Bar State Toggle Pill (Passive ↔ Interactive, hotkey: Space)
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'state-toggle-btn';

    const toggleDot = document.createElement('span');
    toggleDot.className = 'state-toggle-dot';

    const toggleLabel = document.createElement('span');
    toggleLabel.textContent = 'Passive';

    const toggleKbd = document.createElement('span');
    toggleKbd.className = 'state-toggle-kbd';
    toggleKbd.textContent = 'Space';

    toggleBtn.append(toggleDot, toggleLabel, toggleKbd);
    shell.topbarActionsEl.replaceChildren(toggleBtn);

    const buildCtx: CueBuildContext = {
      backdropEl,
      overlaySvg: cueOverlay,
      shell,
    };

    let cue: CueController = findCueVariant(options.variantId).create(buildCtx);
    let isInteractive = false;
    let autoTimer: gsap.core.Tween | null = null;

    const updateToggleUI = () => {
      toggleBtn.classList.toggle('is-interactive', isInteractive);
      toggleLabel.textContent = isInteractive ? 'Interactive' : 'Passive';
    };

    const setState = (interactive: boolean, immediate = false) => {
      autoTimer?.kill();
      isInteractive = interactive;
      updateToggleUI();
      cue.setInteractive(interactive, immediate);
      setCaption(interactive ? CAPTION_INTERACTIVE : CAPTION_PASSIVE);
    };

    const playSequence = () => {
      autoTimer?.kill();
      isInteractive = false;
      updateToggleUI();
      cue.setInteractive(false, true);
      setCaption(CAPTION_PASSIVE);

      autoTimer = gsap.delayedCall(1.2, () => {
        setState(true, false);
      });
    };

    const onToggleClick = () => {
      setState(!isInteractive, false);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code === 'Space' || event.key === ' ') {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        event.preventDefault();
        setState(!isInteractive, false);
      }
    };

    toggleBtn.addEventListener('click', onToggleClick);
    window.addEventListener('keydown', onKeyDown);

    playSequence();

    return {
      replay() {
        playSequence();
      },
      setVariant(variantId: string) {
        autoTimer?.kill();
        cue.destroy();
        cue = findCueVariant(variantId).create(buildCtx);
        playSequence();
      },
      destroy() {
        autoTimer?.kill();
        cue.destroy();
        backdrop.destroy();
        toggleBtn.removeEventListener('click', onToggleClick);
        window.removeEventListener('keydown', onKeyDown);
        toggleBtn.remove();
        svg.remove();
        backdropEl.remove();
        document.body.classList.remove('has-cue-backdrop');
      },
    };
  },
};
