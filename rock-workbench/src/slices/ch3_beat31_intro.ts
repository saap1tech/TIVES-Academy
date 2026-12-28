import gsap from 'gsap';
import { THEME } from '../theme';
import { svgEl, svgText } from '../svg';
import {
  VIOLET,
  VIOLET_BG,
  createSoftShadowDef,
  cubicHorizPath,
  cubicHorizPointAt,
  describeArc,
  diamondPath,
  drawRainMark,
  drawSproutMark,
  drawSunMark,
  polarToSvg,
  setTransform,
} from './ch2_helpers';
import {
  BALANCE_BAND_POINTS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  clamp,
  clipCutToUnitBox,
  createPureSpacePresetCuts,
  lerp,
  weightsFromCut,
  type HiddenNeuronWeights,
  type HiddenViewBounds,
  type Point2D,
} from '../math/spaceFolding';
import {
  DUAL_HIDDEN_RECT,
  DUAL_INPUT_RECT,
  drawWeatherInputAxes,
  type PlotRect,
} from './ch3_pure_planes';

const { colors, fonts } = THEME;

const COBALT_SOFT = 'rgba(0, 102, 255, 0.09)';
const VIOLET_SOFT = 'rgba(147, 51, 234, 0.095)';
const GOOD_PREVIEW_TINT = 'rgba(22, 163, 74, 0.09)';
const POOR_PREVIEW_TINT = 'rgba(225, 29, 72, 0.05)';

function uvToPx(rect: PlotRect, u: number, v: number): Point2D {
  return {
    x: rect.ox + (u + 1) * 0.5 * rect.w,
    y: rect.oy - (v + 1) * 0.5 * rect.h,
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

function easeOutBack(t: number): number {
  const c1 = 1.5;
  const c3 = c1 + 1;
  const u = t - 1;
  return 1 + c3 * u * u * u + c1 * u * u;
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
    ticks.push(Math.abs(v) < 1e-6 ? 0 : Math.round(v * 100) / 100);
  }
  return ticks;
}

function formatTickNum(v: number): string {
  if (Math.abs(v) < 1e-6) return '0';
  return v
    .toFixed(2)
    .replace(/\.?0+$/, '')
    .replace('-', '−');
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

function computeLinearPresetBounds(h1: HiddenNeuronWeights, h2: HiddenNeuronWeights): HiddenViewBounds {
  let minA1 = 0;
  let maxA1 = 0;
  let minA2 = 0;
  let maxA2 = 0;
  for (let iy = 0; iy <= 8; iy++) {
    const v = -1 + (2 * iy) / 8;
    for (let ix = 0; ix <= 8; ix++) {
      const u = -1 + (2 * ix) / 8;
      const a1 = h1.w1 * u + h1.w2 * v + h1.b;
      const a2 = h2.w1 * u + h2.w2 * v + h2.b;
      if (a1 < minA1) minA1 = a1;
      if (a1 > maxA1) maxA1 = a1;
      if (a2 < minA2) minA2 = a2;
      if (a2 > maxA2) maxA2 = a2;
    }
  }
  const span1 = Math.max(0.85, maxA1 - minA1);
  const span2 = Math.max(0.85, maxA2 - minA2);
  const maxSpan = Math.max(span1, span2);
  const pad = maxSpan * 0.16;
  return {
    cx: (minA1 + maxA1) * 0.5,
    cy: (minA2 + maxA2) * 0.5,
    half: Math.max(0.75, maxSpan * 0.5 + pad),
  };
}

interface NetworkPose {
  tx: number;
  ty: number;
  ts: number;
  rx: number;
  ry: number;
  rs: number;
  h1x: number;
  h1y: number;
  h1s: number;
  h2x: number;
  h2y: number;
  h2s: number;
  yx: number;
  yy: number;
  ys: number;
  splitT: number;
}

const NET_SINGLE: NetworkPose = {
  tx: 460,
  ty: 400,
  ts: 1,
  rx: 460,
  ry: 660,
  rs: 1,
  h1x: 960,
  h1y: 530,
  h1s: 1,
  h2x: 960,
  h2y: 530,
  h2s: 1,
  yx: 1460,
  yy: 530,
  ys: 1,
  splitT: 0,
};

const NET_EXPANDED: NetworkPose = {
  tx: 460,
  ty: 400,
  ts: 1,
  rx: 460,
  ry: 660,
  rs: 1,
  h1x: 960,
  h1y: 400,
  h1s: 1,
  h2x: 960,
  h2y: 660,
  h2s: 1,
  yx: 1460,
  yy: 530,
  ys: 1,
  splitT: 1,
};

// Spacious elevated top schematic with 51px clean gallery air above plot headers (yTop = 224, header = 186)
const NET_ELEVATED: NetworkPose = {
  tx: 315,
  ty: 58,
  ts: 0.4,
  rx: 315,
  ry: 114,
  rs: 0.4,
  h1x: 960,
  h1y: 58,
  h1s: 0.44,
  h2x: 960,
  h2y: 114,
  h2s: 0.44,
  yx: 1605,
  yy: 86,
  ys: 0.44,
  splitT: 1,
};

export interface Beat31IntroController {
  root: SVGGElement;
  bandSunRays: SVGGElement;
  netSunRays: SVGGElement;
  reset(): void;
  buildBandCueTimeline(tl: gsap.core.Timeline): void;
  buildExpandCueTimeline(tl: gsap.core.Timeline): void;
  buildTwoLinesTimeline(tl: gsap.core.Timeline): void;
  buildHiddenSpaceTimeline(tl: gsap.core.Timeline): void;
  buildOutputLineTimeline(tl: gsap.core.Timeline): void;
  buildLiftAwayTimeline(tl: gsap.core.Timeline): void;
  destroy(): void;
}

export function createBeat31Intro(opts: {
  parent: SVGGElement;
  defs: SVGDefsElement;
  uid: string;
}): Beat31IntroController {
  const { parent, defs, uid } = opts;
  const shadowId = `ch3-b31-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const root = svgEl('g', { class: 'ch3-b31-intro-root', opacity: 0 }, parent);
  gsap.set(root, { display: 'none' });

  // ── 1. Balance Band on D: Rulers + Key Stage (150 farms) ──────────────────
  const bandG = svgEl('g', { class: 'ch3-b31-band', opacity: 0 }, root);
  const ox = 490;
  const oy = 840;
  const plotW = 950;
  const plotH = 620;
  const xEnd = ox + plotW;
  const yTop = oy - plotH;
  const mapX = (temp: number) => ox + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * plotW;
  const mapY = (rain: number) => oy - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * plotH;

  const dotMatrix = svgEl('g', { 'pointer-events': 'none' }, bandG);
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

  const axesG = svgEl('g', { 'pointer-events': 'none' }, bandG);
  svgEl('path', { d: `M ${ox} ${oy} L ${xEnd} ${oy}`, fill: 'none', stroke: colors.orange, 'stroke-width': 2.75, 'stroke-linecap': 'round', 'stroke-opacity': 0.75 }, axesG);
  svgEl('path', { d: `M ${ox} ${oy} L ${ox} ${yTop}`, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.75, 'stroke-linecap': 'round', 'stroke-opacity': 0.75 }, axesG);
  svgEl('circle', { cx: ox, cy: oy, r: 5.5, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.5 }, axesG);

  for (let t = 12; t <= 40; t += 4) {
    const tx = mapX(t);
    const major = t % 8 === 4;
    svgEl('line', { x1: tx.toFixed(1), y1: oy, x2: tx.toFixed(1), y2: oy + (major ? 10 : 6), stroke: colors.orange, 'stroke-opacity': major ? 0.65 : 0.32, 'stroke-width': 1.75, 'stroke-linecap': 'round' }, axesG);
    if (major) {
      svgText(`${t}°`, { x: tx.toFixed(1), y: oy + 32, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 15 }, axesG);
    }
  }
  for (let r = 20; r <= 100; r += 20) {
    const ry = mapY(r);
    const major = r === 20 || r === 60 || r === 100;
    svgEl('line', { x1: ox - (major ? 10 : 6), y1: ry.toFixed(1), x2: ox, y2: ry.toFixed(1), stroke: colors.cobalt, 'stroke-opacity': major ? 0.65 : 0.32, 'stroke-width': 1.75, 'stroke-linecap': 'round' }, axesG);
    if (major) {
      svgText(`${r}`, { x: ox - 18, y: (ry + 5).toFixed(1), 'text-anchor': 'end', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 15 }, axesG);
    }
  }
  svgText('Temperature (°C)', { x: xEnd, y: oy + 72, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 23, 'font-weight': 600, 'letter-spacing': '-0.02em' }, axesG);
  svgText('Rainfall (mm)', { x: ox + 46, y: yTop - 42, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 23, 'font-weight': 600, 'letter-spacing': '-0.02em' }, axesG);

  const sunG = svgEl('g', { transform: `translate(${xEnd + 54}, ${oy}) scale(0.43)` }, axesG);
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(234, 88, 12, 0.065)' }, sunG);
  svgEl('circle', { cx: 0, cy: 0, r: 52, fill: 'none', stroke: colors.border, 'stroke-width': 2, 'stroke-dasharray': '4 7' }, sunG);
  svgEl('path', { d: describeArc(0, 0, 52, 220, 18), fill: 'none', stroke: colors.orange, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-opacity': 0.65 }, sunG);
  const bandSunRays = svgEl('g', {}, sunG);
  for (let i = 0; i < 8; i++) {
    const inner = polarToSvg(0, 0, 27, i * 45);
    const outer = polarToSvg(0, 0, 37, i * 45);
    svgEl('line', { x1: inner.x.toFixed(1), y1: inner.y.toFixed(1), x2: outer.x.toFixed(1), y2: outer.y.toFixed(1), stroke: colors.orange, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, bandSunRays);
  }
  svgEl('circle', { cx: 0, cy: 0, r: 18, fill: colors.orange }, sunG);

  const rainG = svgEl('g', { transform: `translate(${ox}, ${yTop - 52}) scale(0.43)` }, axesG);
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(0, 102, 255, 0.06)' }, rainG);
  svgEl('path', { d: 'M 0 -30 C 0 -30 20 -5 20 8 A 20 20 0 1 1 -20 8 C -20 -5 0 -30 0 -30 Z', fill: colors.cobalt }, rainG);
  svgEl('path', { d: 'M -9 7 A 10 10 0 0 0 -2 17', fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-opacity': 0.65 }, rainG);

  const keyG = svgEl('g', { 'pointer-events': 'none' }, bandG);
  svgEl('circle', { cx: 1512, cy: 230, r: 8, fill: colors.green }, keyG);
  svgText('Good yield', { x: 1532, y: 236, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 20, 'font-weight': 600 }, keyG);
  svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyG);
  svgText('Poor yield', { x: 1532, y: 274, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 20, 'font-weight': 600 }, keyG);
  svgText(`${BALANCE_BAND_POINTS.length} farms`, { x: 1504, y: 312, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 14.5, 'font-weight': 500 }, keyG);

  const bandDotsG = svgEl('g', { 'pointer-events': 'none' }, bandG);
  const bandDots = BALANCE_BAND_POINTS.map((pt) => {
    const px = mapX(pt.temp);
    const py = mapY(pt.rain);
    const g = svgEl('g', { opacity: 0 }, bandDotsG);
    if (pt.isGood) {
      svgEl('circle', { cx: 0, cy: 0, r: 5.8, fill: colors.green, stroke: '#FFFFFF', 'stroke-width': 1.9 }, g);
    } else {
      svgEl('path', { d: diamondPath(0, 0, 6.7), fill: colors.rose, stroke: '#FFFFFF', 'stroke-width': 1.9, 'stroke-linejoin': 'round' }, g);
    }
    setTransform(g, px, py, 0.001);
    const bandOffset = pt.isGood ? 0 : 0.24;
    const sweep = clamp((pt.u + pt.v + 2) / 4, 0, 1) * 0.42;
    return { g, px, py, delay: bandOffset + sweep };
  });

  // ── 2. Pixel-Locked Dual Planes Underneath Elevated Schematic ──────────────
  const preset = createPureSpacePresetCuts();
  const h1Weights = weightsFromCut(preset.h1);
  const h2Weights = weightsFromCut(preset.h2);
  const bounds = computeLinearPresetBounds(h1Weights, h2Weights);

  const projHidClipId = `ch3-b31-hid-clip-${uid}`;
  const pHidCp = svgEl('clipPath', { id: projHidClipId }, defs);
  svgEl('rect', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop, width: DUAL_HIDDEN_RECT.w, height: DUAL_HIDDEN_RECT.h }, pHidCp);

  const projDualG = svgEl('g', { class: 'ch3-b31-proj-dual', 'pointer-events': 'none' }, root);

  // Left: Input Space (Temperature × Rainfall — exact continuity with Ch.1, Ch.2, & PureDualPlanes!)
  const inputPaneG = svgEl('g', { opacity: 0 }, projDualG);
  svgText('INPUT SPACE', { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.yTop - 38, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 600, 'letter-spacing': '0.12em' }, inputPaneG);
  svgText('Temperature × Rainfall', { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.yTop - 16, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600, 'letter-spacing': '-0.02em' }, inputPaneG);
  drawWeatherInputAxes(inputPaneG, DUAL_INPUT_RECT);

  const makeStaticCut = (w: HiddenNeuronWeights, label: string, color: string) => {
    const g = svgEl('g', { opacity: 0 }, inputPaneG);
    const seg = clipCutToUnitBox(w);
    const a = seg ? uvToPx(DUAL_INPUT_RECT, seg[0].u, seg[0].v) : { x: DUAL_INPUT_RECT.ox, y: DUAL_INPUT_RECT.cy };
    const b = seg ? uvToPx(DUAL_INPUT_RECT, seg[1].u, seg[1].v) : { x: DUAL_INPUT_RECT.xEnd, y: DUAL_INPUT_RECT.cy };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const rawNx = w.nu / DUAL_INPUT_RECT.w;
    const rawNy = -w.nv / DUAL_INPUT_RECT.h;
    const nLen = Math.hypot(rawNx, rawNy) || 1;
    const ticks = svgEl('path', { d: buildTicksPath(a.x, a.y, dx / len, dy / len, rawNx / nLen, rawNy / nLen, len, 24, 8.5), fill: 'none', stroke: color, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-opacity': 0.48, opacity: 0 }, g);
    const line = svgEl('line', { x1: a.x.toFixed(1), y1: a.y.toFixed(1), x2: a.x.toFixed(1), y2: a.y.toFixed(1), stroke: color, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, g);
    const topEnd = a.y < b.y ? a : b;
    const botEnd = a.y < b.y ? b : a;
    const dLen = Math.hypot(botEnd.x - topEnd.x, botEnd.y - topEnd.y) || 1;
    const tagG = svgEl('g', { opacity: 0 }, g);
    setTransform(
      tagG,
      clamp(topEnd.x + ((botEnd.x - topEnd.x) / dLen) * 28, DUAL_INPUT_RECT.ox + 22, DUAL_INPUT_RECT.xEnd - 22),
      clamp(topEnd.y + ((botEnd.y - topEnd.y) / dLen) * 28, DUAL_INPUT_RECT.yTop + 18, DUAL_INPUT_RECT.oy - 18),
      1
    );
    svgEl('rect', { x: -16, y: -12, width: 32, height: 24, rx: 12, fill: '#FFFFFF', stroke: color, 'stroke-width': 1.6 }, tagG);
    svgText(label, { x: 0, y: 4.5, 'text-anchor': 'middle', fill: color, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 700 }, tagG);
    return { g, line, ticks, tagG, a, b };
  };
  const cutH1Proj = makeStaticCut(h1Weights, 'h₁', colors.cobalt);
  const cutH2Proj = makeStaticCut(h2Weights, 'h₂', VIOLET);

  // Right: Hidden Space (h₁ × h₂) + Output Neuron's single straight separator
  const hiddenPaneG = svgEl('g', { opacity: 0 }, projDualG);
  svgText('HIDDEN SPACE', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop - 38, fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 600, 'letter-spacing': '0.12em' }, hiddenPaneG);
  svgText('h₁ × h₂', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop - 16, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600, 'letter-spacing': '-0.02em' }, hiddenPaneG);

  const hidClipG = svgEl('g', { 'clip-path': `url(#${projHidClipId})` }, hiddenPaneG);
  const z0 = hiddenToPx(DUAL_HIDDEN_RECT, bounds, 0, 0);
  svgEl('line', { x1: z0.x.toFixed(1), y1: DUAL_HIDDEN_RECT.yTop, x2: z0.x.toFixed(1), y2: DUAL_HIDDEN_RECT.oy, stroke: colors.cobalt, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 }, hidClipG);
  svgEl('line', { x1: DUAL_HIDDEN_RECT.ox, y1: z0.y.toFixed(1), x2: DUAL_HIDDEN_RECT.xEnd, y2: z0.y.toFixed(1), stroke: VIOLET, 'stroke-width': 1.25, 'stroke-dasharray': '4 5', 'stroke-opacity': 0.34 }, hidClipG);

  const hiddenPreviewG = svgEl('g', { opacity: 0 }, hidClipG);
  const previewGoodPoly = svgEl('polygon', { fill: GOOD_PREVIEW_TINT }, hiddenPreviewG);
  const previewPoorPoly = svgEl('polygon', { fill: POOR_PREVIEW_TINT }, hiddenPreviewG);
  const previewTicks = svgEl('path', { fill: 'none', stroke: colors.green, 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-opacity': 0.62 }, hiddenPreviewG);
  const previewLine = svgEl('line', { stroke: '#111114', 'stroke-width': 2.8, 'stroke-linecap': 'round' }, hiddenPreviewG);

  const setHiddenPreviewAngle = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    const tx = Math.cos(rad);
    const ty = Math.sin(rad);
    const span = 500;
    const ax = DUAL_HIDDEN_RECT.cx - tx * span;
    const ay = DUAL_HIDDEN_RECT.cy - ty * span;
    const bx = DUAL_HIDDEN_RECT.cx + tx * span;
    const by = DUAL_HIDDEN_RECT.cy + ty * span;
    previewLine.setAttribute('x1', ax.toFixed(1));
    previewLine.setAttribute('y1', ay.toFixed(1));
    previewLine.setAttribute('x2', bx.toFixed(1));
    previewLine.setAttribute('y2', by.toFixed(1));
    const nx = ty;
    const ny = -tx;
    previewTicks.setAttribute('d', buildTicksPath(ax, ay, tx, ty, nx, ny, span * 2, 26, 9.5));
    const pad = 740;
    previewGoodPoly.setAttribute(
      'points',
      `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(bx + nx * pad).toFixed(1)},${(by + ny * pad).toFixed(1)} ${(ax + nx * pad).toFixed(1)},${(ay + ny * pad).toFixed(1)}`
    );
    previewPoorPoly.setAttribute(
      'points',
      `${ax.toFixed(1)},${ay.toFixed(1)} ${bx.toFixed(1)},${by.toFixed(1)} ${(bx - nx * pad).toFixed(1)},${(by - ny * pad).toFixed(1)} ${(ax - nx * pad).toFixed(1)},${(ay - ny * pad).toFixed(1)}`
    );
  };
  setHiddenPreviewAngle(-46);

  svgEl('rect', { x: DUAL_HIDDEN_RECT.ox, y: DUAL_HIDDEN_RECT.yTop, width: DUAL_HIDDEN_RECT.w, height: DUAL_HIDDEN_RECT.h, fill: 'none', stroke: colors.border, 'stroke-width': 1.1 }, hiddenPaneG);
  svgEl('line', { x1: DUAL_HIDDEN_RECT.ox, y1: DUAL_HIDDEN_RECT.oy, x2: DUAL_HIDDEN_RECT.xEnd, y2: DUAL_HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 }, hiddenPaneG);
  svgEl('line', { x1: DUAL_HIDDEN_RECT.ox, y1: DUAL_HIDDEN_RECT.yTop, x2: DUAL_HIDDEN_RECT.ox, y2: DUAL_HIDDEN_RECT.oy, stroke: colors.axisLine, 'stroke-width': 1.6 }, hiddenPaneG);
  const minX = bounds.cx - bounds.half;
  const maxX = bounds.cx + bounds.half;
  for (const tv of computeNiceTicks(minX, maxX, 5)) {
    const px = hiddenToPx(DUAL_HIDDEN_RECT, bounds, tv, bounds.cy).x;
    if (px >= DUAL_HIDDEN_RECT.ox + 8 && px <= DUAL_HIDDEN_RECT.xEnd - 8) {
      svgEl('line', { x1: px.toFixed(1), y1: DUAL_HIDDEN_RECT.oy, x2: px.toFixed(1), y2: DUAL_HIDDEN_RECT.oy + 6, stroke: tv === 0 ? colors.cobalt : colors.axisLine, 'stroke-width': tv === 0 ? 1.8 : 1.3 }, hiddenPaneG);
      svgText(formatTickNum(tv), { x: px.toFixed(1), y: DUAL_HIDDEN_RECT.oy + 22, 'text-anchor': 'middle', fill: tv === 0 ? colors.cobalt : colors.textMuted, 'font-family': fonts.mono, 'font-size': 12, 'font-weight': tv === 0 ? 600 : 500 }, hiddenPaneG);
    }
    const py = hiddenToPx(DUAL_HIDDEN_RECT, bounds, bounds.cx, tv).y;
    if (py >= DUAL_HIDDEN_RECT.yTop + 8 && py <= DUAL_HIDDEN_RECT.oy - 8) {
      svgEl('line', { x1: DUAL_HIDDEN_RECT.ox - 6, y1: py.toFixed(1), x2: DUAL_HIDDEN_RECT.ox, y2: py.toFixed(1), stroke: tv === 0 ? VIOLET : colors.axisLine, 'stroke-width': tv === 0 ? 1.8 : 1.3 }, hiddenPaneG);
      svgText(formatTickNum(tv), { x: DUAL_HIDDEN_RECT.ox - 12, y: (py + 4).toFixed(1), 'text-anchor': 'end', fill: tv === 0 ? VIOLET : colors.textMuted, 'font-family': fonts.mono, 'font-size': 12, 'font-weight': tv === 0 ? 600 : 500 }, hiddenPaneG);
    }
  }
  const h1AxisLbl = svgEl('g', { transform: `translate(${DUAL_HIDDEN_RECT.cx.toFixed(1)}, ${(DUAL_HIDDEN_RECT.oy + 49).toFixed(1)})` }, hiddenPaneG);
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: colors.cobalt }, h1AxisLbl);
  svgText('h₁', { x: -4, y: 1, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 }, h1AxisLbl);
  const h2AxisLbl = svgEl('g', { transform: `translate(${(DUAL_HIDDEN_RECT.ox - 62).toFixed(1)}, ${DUAL_HIDDEN_RECT.cy.toFixed(1)})` }, hiddenPaneG);
  svgEl('circle', { cx: -16, cy: -4.5, r: 4.5, fill: VIOLET }, h2AxisLbl);
  svgText('h₂', { x: -4, y: 1, fill: VIOLET, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 600 }, h2AxisLbl);

  // ── 3. Clean Sculpted Flow Network (1-neuron -> 2 -> 2 -> 1 -> Serene Top Schematic) ──
  const netG = svgEl('g', { class: 'ch3-b31-network', opacity: 0 }, root);

  const multiHeaders = svgEl('g', { opacity: 0 }, netG);
  [
    { x: 460, text: 'INPUTS' },
    { x: 960, text: 'HIDDEN LAYER' },
    { x: 1460, text: 'OUTPUT' },
  ].forEach((h) => {
    svgText(h.text, { x: h.x, y: 210, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 600, 'letter-spacing': '0.13em' }, multiHeaders);
  });

  const leftEdgesG = svgEl('g', {}, netG);
  const rightEdgesG = svgEl('g', {}, netG);
  const mkEdge = (p: Element, color: string, width: number, op: number) =>
    svgEl('path', { d: '', fill: 'none', stroke: color, 'stroke-width': width, 'stroke-opacity': op, 'stroke-linecap': 'round' }, p);

  const edgeT1 = mkEdge(leftEdgesG, colors.orange, 3.8, 0.58);
  const edgeT2 = mkEdge(leftEdgesG, colors.orange, 3.0, 0);
  const edgeR1 = mkEdge(leftEdgesG, colors.cobalt, 3.8, 0.58);
  const edgeR2 = mkEdge(leftEdgesG, colors.cobalt, 3.0, 0);
  const edgeH1Y = mkEdge(rightEdgesG, colors.green, 3.8, 0);
  const edgeH2Y = mkEdge(rightEdgesG, colors.green, 3.8, 0);

  const singleOutLine = svgEl('path', { d: '', fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, rightEdgesG);
  const singleOutArrow = svgEl('path', { d: '', fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, rightEdgesG);

  const makeBiasPill = (p: Element, text: string) => {
    const g = svgEl('g', {}, p);
    svgEl('rect', { x: -24, y: -11, width: 48, height: 22, rx: 11, fill: VIOLET_BG, stroke: VIOLET, 'stroke-width': 1.7 }, g);
    const label = svgText(text, { x: 0, y: 4.2, 'text-anchor': 'middle', fill: VIOLET, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 700 }, g);
    return { group: g, label };
  };

  // Input nodes
  const tempNode = svgEl('g', {}, netG);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.orangeSoft }, tempNode);
  svgEl('circle', { cx: 0, cy: 0, r: 39, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.6, filter: `url(#${shadowId})` }, tempNode);
  const { raysGroup: netSunRays } = drawSunMark(tempNode, 1.04);
  const tempLabels = svgText('Temperature', { x: -66, y: 8, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25, 'font-weight': 600, 'letter-spacing': '-0.02em' }, tempNode);

  const rainNode = svgEl('g', {}, netG);
  svgEl('circle', { cx: 0, cy: 0, r: 54, fill: colors.cobaltSoft }, rainNode);
  svgEl('circle', { cx: 0, cy: 0, r: 39, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.6, filter: `url(#${shadowId})` }, rainNode);
  drawRainMark(rainNode, 1.05);
  const rainLabels = svgText('Rainfall', { x: -66, y: 8, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25, 'font-weight': 600, 'letter-spacing': '-0.02em' }, rainNode);

  // Hidden nodes
  const h2Node = svgEl('g', { opacity: 0 }, netG);
  svgEl('circle', { cx: 0, cy: 0, r: 62, fill: VIOLET_SOFT }, h2Node);
  svgEl('circle', { cx: 0, cy: 0, r: 46, fill: '#FFFFFF', stroke: VIOLET, 'stroke-width': 2.8, filter: `url(#${shadowId})` }, h2Node);
  svgText('h₂', { x: 0, y: 9, 'text-anchor': 'middle', fill: VIOLET, 'font-family': fonts.mono, 'font-size': 26, 'font-weight': 700 }, h2Node);
  const h2Bias = makeBiasPill(h2Node, 'b₂');
  setTransform(h2Bias.group, 0, -46, 1);

  const h1Node = svgEl('g', {}, netG);
  const h1Halo = svgEl('circle', { cx: 0, cy: 0, r: 78, fill: 'rgba(17, 17, 20, 0.045)' }, h1Node);
  const h1Ring = svgEl('circle', { cx: 0, cy: 0, r: 62, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.8, filter: `url(#${shadowId})` }, h1Node);
  const singleSigma = svgText('Σ', { x: 0, y: 12, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 36, 'font-weight': 600 }, h1Node);
  const h1Symbol = svgText('h₁', { x: 0, y: 9, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 26, 'font-weight': 700, opacity: 0 }, h1Node);
  const h1Bias = makeBiasPill(h1Node, 'b');
  setTransform(h1Bias.group, 0, -62, 1);

  // Output Yield node
  const yieldNode = svgEl('g', {}, netG);
  svgEl('circle', { cx: 0, cy: 0, r: 64, fill: colors.greenSoft }, yieldNode);
  svgEl('circle', { cx: 0, cy: 0, r: 48, fill: '#FFFFFF', stroke: colors.green, 'stroke-width': 2.8, filter: `url(#${shadowId})` }, yieldNode);
  drawSproutMark(yieldNode, 1.12);
  const yieldBias = makeBiasPill(yieldNode, 'b');
  setTransform(yieldBias.group, 0, -48, 1);
  gsap.set(yieldBias.group, { opacity: 0 });
  const yieldLabels = svgEl('g', {}, yieldNode);
  svgText('Yield', { x: 70, y: -3, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 26, 'font-weight': 600, 'letter-spacing': '-0.02em' }, yieldLabels);
  svgText('Good / Poor', { x: 70, y: 24, fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 500 }, yieldLabels);

  const pulsesLayer = svgEl('g', { 'pointer-events': 'none' }, netG);

  // ── Pose Sync & Pulse Helper ───────────────────────────────────────────────
  const pose: NetworkPose = { ...NET_SINGLE };
  const getEndpoints = (edge: 't1' | 't2' | 'r1' | 'r2' | 'h1y' | 'h2y') => {
    const inOff = 40 * pose.ts;
    const hR = lerp(62, 46, pose.splitT);
    const h1Off = (hR + 2) * pose.h1s;
    const h2Off = (46 + 2) * pose.h2s;
    const yOff = 50 * pose.ys;
    if (edge === 't1') return { x1: pose.tx + inOff, y1: pose.ty, x2: pose.h1x - h1Off, y2: pose.h1y };
    if (edge === 't2') return { x1: pose.tx + inOff, y1: pose.ty, x2: pose.h2x - h2Off, y2: pose.h2y };
    if (edge === 'r1') return { x1: pose.rx + inOff, y1: pose.ry, x2: pose.h1x - h1Off, y2: pose.h1y };
    if (edge === 'r2') return { x1: pose.rx + inOff, y1: pose.ry, x2: pose.h2x - h2Off, y2: pose.h2y };
    if (edge === 'h1y') return { x1: pose.h1x + h1Off, y1: pose.h1y, x2: pose.yx - yOff, y2: pose.yy };
    return { x1: pose.h2x + h2Off, y1: pose.h2y, x2: pose.yx - yOff, y2: pose.yy };
  };

  const syncNet = () => {
    setTransform(tempNode, pose.tx, pose.ty, pose.ts);
    setTransform(rainNode, pose.rx, pose.ry, pose.rs);
    setTransform(h1Node, pose.h1x, pose.h1y, pose.h1s);
    setTransform(h2Node, pose.h2x, pose.h2y, pose.h2s);
    setTransform(yieldNode, pose.yx, pose.yy, pose.ys);

    const h1R = lerp(62, 46, pose.splitT);
    h1Ring.setAttribute('r', h1R.toFixed(2));
    h1Halo.setAttribute('r', (h1R + 16).toFixed(2));
    setTransform(h1Bias.group, 0, -h1R, 1);

    const pT1 = getEndpoints('t1');
    const pT2 = getEndpoints('t2');
    const pR1 = getEndpoints('r1');
    const pR2 = getEndpoints('r2');
    const pH1Y = getEndpoints('h1y');
    const pH2Y = getEndpoints('h2y');

    edgeT1.setAttribute('d', cubicHorizPath(pT1.x1, pT1.y1, pT1.x2, pT1.y2, 0.44));
    edgeT2.setAttribute('d', cubicHorizPath(pT2.x1, pT2.y1, pT2.x2, pT2.y2, 0.44));
    edgeR1.setAttribute('d', cubicHorizPath(pR1.x1, pR1.y1, pR1.x2, pR1.y2, 0.44));
    edgeR2.setAttribute('d', cubicHorizPath(pR2.x1, pR2.y1, pR2.x2, pR2.y2, 0.44));
    edgeH1Y.setAttribute('d', cubicHorizPath(pH1Y.x1, pH1Y.y1, pH1Y.x2, pH1Y.y2, 0.44));
    edgeH2Y.setAttribute('d', cubicHorizPath(pH2Y.x1, pH2Y.y1, pH2Y.x2, pH2Y.y2, 0.44));

    const sx1 = pose.h1x + h1R + 8;
    const sx2 = pose.yx - 58;
    singleOutLine.setAttribute('d', `M ${sx1.toFixed(1)} ${pose.yy.toFixed(1)} L ${sx2.toFixed(1)} ${pose.yy.toFixed(1)}`);
    singleOutArrow.setAttribute(
      'd',
      `M ${(sx2 - 12).toFixed(1)} ${(pose.yy - 9).toFixed(1)} L ${(sx2 + 2).toFixed(1)} ${pose.yy.toFixed(1)} L ${(sx2 - 12).toFixed(1)} ${(pose.yy + 9).toFixed(1)}`
    );
  };

  const schedulePulse = (
    tl: gsap.core.Timeline,
    edge: 't1' | 't2' | 'r1' | 'r2' | 'h1y' | 'h2y',
    color: string,
    at: number,
    duration = 0.6
  ) => {
    const dotG = svgEl('g', { opacity: 0 }, pulsesLayer);
    svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: color, 'fill-opacity': 0.22 }, dotG);
    svgEl('circle', { cx: 0, cy: 0, r: 4.8, fill: color, stroke: '#FFFFFF', 'stroke-width': 1.4 }, dotG);
    const prog = { t: 0 };
    tl.to(dotG, { opacity: 1, duration: 0.12 }, at)
      .to(
        prog,
        {
          t: 1,
          duration,
          ease: 'power2.inOut',
          onUpdate: () => {
            const ep = getEndpoints(edge);
            const pt = cubicHorizPointAt(ep.x1, ep.y1, ep.x2, ep.y2, prog.t, 0.44);
            setTransform(dotG, pt.x, pt.y, 1);
          },
        },
        at
      )
      .to(dotG, { opacity: 0, duration: 0.14 }, at + duration - 0.12);
  };

  const reset = () => {
    pulsesLayer.replaceChildren();
    Object.assign(pose, NET_SINGLE);
    setTransform(netG, 0, 0, 1);
    syncNet();

    gsap.set([bandG, netG, multiHeaders, h2Node, h1Symbol, yieldBias.group, inputPaneG, hiddenPaneG, hiddenPreviewG], { opacity: 0 });
    gsap.set([projDualG, singleOutLine, singleOutArrow, singleSigma, tempNode, rainNode, tempLabels, rainLabels, h1Node, h1Bias.group, h2Bias.group, yieldNode, yieldLabels, leftEdgesG, rightEdgesG], { opacity: 1 });

    h1Bias.label.textContent = 'b';
    h1Ring.setAttribute('stroke', colors.textPrimary);
    h1Halo.setAttribute('fill', 'rgba(17, 17, 20, 0.045)');
    edgeT1.setAttribute('stroke-width', '3.8');
    edgeT1.setAttribute('stroke-opacity', '0.58');
    edgeR1.setAttribute('stroke-width', '3.8');
    edgeR1.setAttribute('stroke-opacity', '0.58');
    edgeT2.setAttribute('stroke-opacity', '0');
    edgeR2.setAttribute('stroke-opacity', '0');
    edgeH1Y.setAttribute('stroke-opacity', '0');
    edgeH2Y.setAttribute('stroke-opacity', '0');

    for (const d of bandDots) {
      d.g.setAttribute('opacity', '0');
      setTransform(d.g, d.px, d.py, 0.001);
    }

    for (const c of [cutH1Proj, cutH2Proj]) {
      gsap.set([c.g, c.ticks, c.tagG], { opacity: 0 });
      c.line.setAttribute('x2', c.a.x.toFixed(1));
      c.line.setAttribute('y2', c.a.y.toFixed(1));
    }
    setHiddenPreviewAngle(-46);
  };

  reset();

  return {
    root,
    bandSunRays,
    netSunRays,
    reset,

    // Cue 1: `3.1-band`
    buildBandCueTimeline(tl: gsap.core.Timeline) {
      const popP = { p: 0 };
      tl.set(root, { display: '', opacity: 1 }, 0)
        .to(bandG, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.04)
        .to(
          popP,
          {
            p: 1,
            duration: 1.55,
            ease: 'none',
            onUpdate: () => {
              for (let i = 0; i < bandDots.length; i++) {
                const d = bandDots[i];
                const local = clamp((popP.p - d.delay) / 0.3, 0, 1);
                if (local <= 0) {
                  d.g.setAttribute('opacity', '0');
                  setTransform(d.g, d.px, d.py, 0.001);
                } else {
                  d.g.setAttribute('opacity', Math.min(1, local * 2.2).toFixed(3));
                  setTransform(d.g, d.px, d.py, Math.max(0.001, easeOutBack(local)));
                }
              }
            },
          },
          0.26
        );
    },

    // Cue 2: `3.1-expand` (1 neuron -> 2 hidden neurons h₁ & h₂)
    buildExpandCueTimeline(tl: gsap.core.Timeline) {
      tl.to(bandG, { opacity: 0, duration: 0.44, ease: 'power2.inOut' }, 0)
        .to(netG, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.46);

      schedulePulse(tl, 't1', colors.orange, 0.82, 0.52);
      schedulePulse(tl, 'r1', colors.cobalt, 0.9, 0.52);

      const tExp = 1.44;
      tl.to(multiHeaders, { opacity: 1, duration: 0.36, ease: 'power2.out' }, tExp + 0.2)
        .to([singleOutLine, singleOutArrow, singleSigma], { opacity: 0, duration: 0.24 }, tExp)
        .call(() => {
          h1Bias.label.textContent = 'b₁';
        }, undefined, tExp + 0.24)
        .to(h1Ring, { attr: { stroke: colors.cobalt }, duration: 0.44, ease: 'power2.out' }, tExp + 0.14)
        .to(h1Halo, { attr: { fill: COBALT_SOFT }, duration: 0.44, ease: 'power2.out' }, tExp + 0.14)
        .to(h1Symbol, { opacity: 1, duration: 0.32, ease: 'power2.out' }, tExp + 0.3)
        .to(h2Node, { opacity: 1, duration: 0.36, ease: 'power2.out' }, tExp + 0.12)
        .to(
          pose,
          {
            h1y: NET_EXPANDED.h1y,
            h2y: NET_EXPANDED.h2y,
            splitT: 1,
            duration: 0.86,
            ease: 'power3.inOut',
            onUpdate: syncNet,
          },
          tExp + 0.08
        )
        .to([edgeT1, edgeR1], { attr: { 'stroke-width': 3.2, 'stroke-opacity': 0.52 }, duration: 0.48 }, tExp + 0.18)
        .to([edgeT2, edgeR2], { attr: { 'stroke-opacity': 0.52 }, duration: 0.48, ease: 'power2.out' }, tExp + 0.3)
        .to([edgeH1Y, edgeH2Y], { attr: { 'stroke-opacity': 0.64 }, duration: 0.5, ease: 'power2.out' }, tExp + 0.4)
        .to(yieldBias.group, { opacity: 1, duration: 0.32, ease: 'power2.out' }, tExp + 0.52);

      const tWave = tExp + 1.04;
      schedulePulse(tl, 't1', colors.orange, tWave, 0.52);
      schedulePulse(tl, 't2', colors.orange, tWave + 0.05, 0.52);
      schedulePulse(tl, 'r1', colors.cobalt, tWave + 0.08, 0.52);
      schedulePulse(tl, 'r2', colors.cobalt, tWave + 0.12, 0.52);
      schedulePulse(tl, 'h1y', colors.green, tWave + 0.52, 0.48);
      schedulePulse(tl, 'h2y', colors.green, tWave + 0.58, 0.48);
    },

    // Cue 3: `3.1-two-lines` (Clean elevated top schematic -> Left half lights up -> Two straight cuts on Temperature × Rainfall)
    buildTwoLinesTimeline(tl: gsap.core.Timeline) {
      tl.to([multiHeaders, h1Bias.group, h2Bias.group, yieldBias.group, tempLabels, rainLabels, yieldLabels], { opacity: 0, duration: 0.28 }, 0)
        .to(
          pose,
          {
            ...NET_ELEVATED,
            duration: 0.88,
            ease: 'power3.inOut',
            onUpdate: syncNet,
          },
          0.06
        )
        .to([rightEdgesG, yieldNode], { opacity: 0.16, duration: 0.42, ease: 'power2.out' }, 0.62)
        .to(inputPaneG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.92);

      schedulePulse(tl, 't1', colors.orange, 1.25, 0.58);
      schedulePulse(tl, 'r1', colors.cobalt, 1.34, 0.58);
      schedulePulse(tl, 't2', colors.orange, 1.92, 0.58);
      schedulePulse(tl, 'r2', colors.cobalt, 2.0, 0.58);

      const p1 = { t: 0 };
      const p2 = { t: 0 };
      tl.to(cutH1Proj.g, { opacity: 1, duration: 0.12 }, 1.42)
        .to(
          p1,
          {
            t: 1,
            duration: 0.62,
            ease: 'power2.out',
            onUpdate: () => {
              cutH1Proj.line.setAttribute('x2', lerp(cutH1Proj.a.x, cutH1Proj.b.x, p1.t).toFixed(1));
              cutH1Proj.line.setAttribute('y2', lerp(cutH1Proj.a.y, cutH1Proj.b.y, p1.t).toFixed(1));
            },
          },
          1.42
        )
        .to([cutH1Proj.ticks, cutH1Proj.tagG], { opacity: 1, duration: 0.28, ease: 'power2.out' }, 1.9)
        .to(cutH2Proj.g, { opacity: 1, duration: 0.12 }, 2.12)
        .to(
          p2,
          {
            t: 1,
            duration: 0.62,
            ease: 'power2.out',
            onUpdate: () => {
              cutH2Proj.line.setAttribute('x2', lerp(cutH2Proj.a.x, cutH2Proj.b.x, p2.t).toFixed(1));
              cutH2Proj.line.setAttribute('y2', lerp(cutH2Proj.a.y, cutH2Proj.b.y, p2.t).toFixed(1));
            },
          },
          2.12
        )
        .to([cutH2Proj.ticks, cutH2Proj.tagG], { opacity: 1, duration: 0.28, ease: 'power2.out' }, 2.6);
    },

    // Cue 4: `3.1-hidden-space` (Right half lights up -> Hidden Space h₁ × h₂ opens cleanly)
    buildHiddenSpaceTimeline(tl: gsap.core.Timeline) {
      tl.to([leftEdgesG, tempNode, rainNode], { opacity: 0.14, duration: 0.44, ease: 'power2.out' }, 0.04)
        .to([rightEdgesG, yieldNode], { opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.1)
        .to(hiddenPaneG, { opacity: 1, duration: 0.56, ease: 'power2.out' }, 0.72);

      schedulePulse(tl, 'h1y', colors.cobalt, 0.58, 0.62);
      schedulePulse(tl, 'h2y', VIOLET, 0.7, 0.62);
      schedulePulse(tl, 'h1y', colors.cobalt, 2.25, 0.58);
      schedulePulse(tl, 'h2y', VIOLET, 2.38, 0.58);
    },

    // Cue 5: `3.1-output-line` (Output neuron draws its single straight cut inside Hidden Space)
    buildOutputLineTimeline(tl: gsap.core.Timeline) {
      const angleP = { deg: -46 };
      tl.to(hiddenPreviewG, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.35)
        .to(
          angleP,
          {
            deg: -24,
            duration: 1.4,
            ease: 'sine.inOut',
            onUpdate: () => setHiddenPreviewAngle(angleP.deg),
          },
          1.15
        )
        .to(
          angleP,
          {
            deg: -36,
            duration: 1.25,
            ease: 'sine.inOut',
            onUpdate: () => setHiddenPreviewAngle(angleP.deg),
          },
          2.85
        );

      schedulePulse(tl, 'h1y', colors.cobalt, 1.8, 0.58);
      schedulePulse(tl, 'h2y', VIOLET, 1.92, 0.58);
    },

    // Clean lift-away handoff into pixel-identical PureDualPlanes
    buildLiftAwayTimeline(tl: gsap.core.Timeline) {
      const liftY = { dy: 0 };
      tl.to(hiddenPreviewG, { opacity: 0, duration: 0.34, ease: 'power2.out' }, 0)
        .to(
          liftY,
          {
            dy: -28,
            duration: 0.46,
            ease: 'power2.in',
            onUpdate: () => setTransform(netG, 0, liftY.dy, 1),
          },
          0.04
        )
        .to(netG, { opacity: 0, duration: 0.4, ease: 'power2.out' }, 0.06)
        .to(projDualG, { opacity: 0, duration: 0.24, ease: 'power2.out' }, 0.34)
        .set(root, { display: 'none' }, 0.6);
    },

    destroy() {
      root.remove();
    },
  };
}
