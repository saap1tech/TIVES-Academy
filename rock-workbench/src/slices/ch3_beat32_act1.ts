import gsap from 'gsap';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import {
  VIOLET,
  VIOLET_SOFT,
  createSoftShadowDef,
  cubicHorizPath,
  drawRainMark,
  drawSunMark,
  setTransform,
} from './ch2_helpers';
import { clamp, lerp } from '../math/spaceFolding';

const { colors, fonts } = THEME;

export interface Beat32Act1Controller {
  root: SVGGElement;
  reset(): void;
  buildIntroTimeline(tl: gsap.core.Timeline): void;
  buildLinearCueTimeline(tl: gsap.core.Timeline): void;
  buildReLUCueTimeline(tl: gsap.core.Timeline): void;
  buildTanhCueTimeline(tl: gsap.core.Timeline): void;
  buildDissolveOutTimeline(tl: gsap.core.Timeline): void;
  setGlobalPaused(paused: boolean): void;
  destroy(): void;
}

export function createBeat32Act1(opts: {
  parent: SVGGElement;
  defs: SVGDefsElement;
  uid: string;
}): Beat32Act1Controller {
  const { parent, defs, uid } = opts;
  const shadowId = `ch3-b32-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const root = svgEl('g', { class: 'ch3-b32-act1-root', opacity: 0 }, parent);
  gsap.set(root, { display: 'none' });

  // ── 1. Clean Single Neuron + Activation Step (Zero Jargon: x -> y only) ────
  const neuronG = svgEl('g', { class: 'ch3-b32-neuron', opacity: 0 }, root);
  const xIn = -225;
  const yTemp = -104;
  const yRain = 104;
  const xSoma = 12;
  const rSoma = 68;
  const xWireStart = xSoma + rSoma + 2;
  const xCapCenter = 224;
  const xStubLeftEnd = 158;
  const xStubRightStart = 290;
  const xClosedEnd = 276;
  const xOpenEnd = 376;

  const edgesG = svgEl('g', {}, neuronG);
  const wireTempD = cubicHorizPath(xIn + 34, yTemp, xSoma - rSoma - 1, -20, 0.45);
  const wireRainD = cubicHorizPath(xIn + 34, yRain, xSoma - rSoma - 1, 20, 0.45);

  svgEl('path', { d: wireTempD, fill: 'none', stroke: colors.orange, 'stroke-width': 3.2, 'stroke-opacity': 0.72, 'stroke-linecap': 'round' }, edgesG);
  svgEl('path', { d: wireRainD, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.8, 'stroke-opacity': 0.72, 'stroke-linecap': 'round' }, edgesG);

  const outWireLeft = svgEl('line', { x1: xWireStart, y1: 0, x2: xClosedEnd, y2: 0, stroke: colors.textPrimary, 'stroke-width': 3.0, 'stroke-linecap': 'round' }, edgesG);
  const outWireRight = svgEl('line', { x1: xStubRightStart, y1: 0, x2: xOpenEnd, y2: 0, stroke: colors.textPrimary, 'stroke-width': 3.0, 'stroke-linecap': 'round', opacity: 0 }, edgesG);

  const outArrowG = svgEl('g', {}, edgesG);
  const outArrowPath = svgEl('path', { d: 'M -10 -6.5 L 0 0 L -10 6.5', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, outArrowG);
  setTransform(outArrowG, xClosedEnd, 0, 1);

  // Clean x and y flow labels flanking the activation capsule
  const wireXLabel = svgText('x', { x: (xWireStart + xStubLeftEnd) * 0.5, y: -15, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 16, 'font-weight': 600, opacity: 0 }, edgesG);
  const wireYLabel = svgText('y', { x: (xStubRightStart + xOpenEnd) * 0.5 - 4, y: -15, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 16, 'font-weight': 600, opacity: 0 }, edgesG);

  const tempNode = svgEl('g', {}, neuronG);
  svgEl('circle', { cx: 0, cy: 0, r: 44, fill: colors.orangeSoft }, tempNode);
  svgEl('circle', { cx: 0, cy: 0, r: 32, fill: '#FFFFFF', stroke: colors.orange, 'stroke-width': 2.5, filter: `url(#${shadowId})` }, tempNode);
  drawSunMark(tempNode, 0.9);
  svgText('Temperature', { x: -50, y: 7, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 20, 'font-weight': 600, 'letter-spacing': '-0.02em' }, tempNode);
  setTransform(tempNode, xIn, yTemp, 1);

  const rainNode = svgEl('g', {}, neuronG);
  svgEl('circle', { cx: 0, cy: 0, r: 44, fill: colors.cobaltSoft }, rainNode);
  svgEl('circle', { cx: 0, cy: 0, r: 32, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.5, filter: `url(#${shadowId})` }, rainNode);
  drawRainMark(rainNode, 0.9);
  svgText('Rainfall', { x: -50, y: 7, 'text-anchor': 'end', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 20, 'font-weight': 600, 'letter-spacing': '-0.02em' }, rainNode);
  setTransform(rainNode, xIn, yRain, 1);

  const somaG = svgEl('g', {}, neuronG);
  svgEl('circle', { cx: 0, cy: 0, r: 84, fill: VIOLET_SOFT }, somaG);
  svgEl('circle', { cx: 0, cy: 0, r: rSoma, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.6, filter: `url(#${shadowId})` }, somaG);
  svgText('Σ', { x: 0, y: 13, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 38, 'font-weight': 600 }, somaG);
  setTransform(somaG, xSoma, 0, 1);

  // Activation Capsule (clean visual icon only — zero φ(z) / f(x) jargon!)
  const capW = 116;
  const capH = 76;
  const capG = svgEl('g', { opacity: 0 }, neuronG);
  const capHalo = svgEl('rect', { x: -(capW * 0.5 + 9), y: -(capH * 0.5 + 9), width: capW + 18, height: capH + 18, rx: 27, fill: 'rgba(17, 17, 20, 0.045)', opacity: 0.7 }, capG);
  const capBg = svgEl('rect', { x: -capW * 0.5, y: -capH * 0.5, width: capW, height: capH, rx: 20, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2.2, 'stroke-dasharray': '7 5', filter: `url(#${shadowId})` }, capG);

  const capMiniG = svgEl('g', { opacity: 0 }, capG);
  svgEl('line', { x1: -32, y1: 0, x2: 32, y2: 0, stroke: '#E5E5EE', 'stroke-width': 1.3 }, capMiniG);
  svgEl('line', { x1: 0, y1: -22, x2: 0, y2: 22, stroke: '#E5E5EE', 'stroke-width': 1.3 }, capMiniG);
  const capMiniCurve = svgEl('path', { d: '', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, capMiniG);

  const miniCurveD = (mode: 'linear' | 'relu' | 'tanh', tBlend = 1): string => {
    const N = 28;
    const parts: string[] = [];
    for (let i = 0; i <= N; i++) {
      const x = lerp(-2.2, 2.2, i / N);
      const y = mode === 'linear' ? x : mode === 'relu' ? (x >= 0 ? x : lerp(x, 0, tBlend)) : Math.tanh(x);
      parts.push(`${i === 0 ? 'M' : 'L'} ${((x / 2.2) * 26).toFixed(1)} ${(-(y / 2.2) * 19).toFixed(1)}`);
    }
    return parts.join(' ');
  };

  let emptyPulseTween: gsap.core.Tween | null = null;
  let isPaused = false;

  const stopEmptyPulse = () => {
    emptyPulseTween?.kill();
    emptyPulseTween = null;
  };

  const startEmptyPulse = () => {
    stopEmptyPulse();
    gsap.set(capHalo, { opacity: 0.45 });
    emptyPulseTween = gsap.to(capHalo, { opacity: 1, duration: 1.05, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    if (isPaused) emptyPulseTween.pause();
  };

  const setGapProgress = (p: number) => {
    const t = clamp(p, 0, 1);
    outWireLeft.setAttribute('x2', lerp(xClosedEnd, xStubLeftEnd, t).toFixed(1));
    const rightEnd = lerp(xClosedEnd, xOpenEnd, t);
    outWireRight.setAttribute('x1', lerp(xClosedEnd, xStubRightStart, t).toFixed(1));
    outWireRight.setAttribute('x2', rightEnd.toFixed(1));
    outWireRight.setAttribute('opacity', clamp(t * 2.2, 0, 1).toFixed(2));
    setTransform(outArrowG, rightEnd, 0, 1);

    const capT = clamp((t - 0.12) / 0.88, 0, 1);
    const capEase = 1 - Math.pow(1 - capT, 3);
    capG.setAttribute('opacity', capEase.toFixed(3));
    setTransform(capG, xCapCenter, lerp(-32, 0, capEase), lerp(0.86, 1, capEase));
    const lblOp = clamp((t - 0.4) / 0.6, 0, 1).toFixed(3);
    wireXLabel.setAttribute('opacity', lblOp);
    wireYLabel.setAttribute('opacity', lblOp);
  };

  const scheduleCapsuleTransition = (
    tl: gsap.core.Timeline,
    mode: 'linear' | 'relu' | 'tanh',
    at: number
  ) => {
    const accent = mode === 'linear' ? colors.textPrimary : mode === 'relu' ? colors.cobalt : VIOLET;
    const haloFill =
      mode === 'linear'
        ? 'rgba(17, 17, 20, 0.055)'
        : mode === 'relu'
          ? 'rgba(0, 102, 255, 0.09)'
          : 'rgba(147, 51, 234, 0.09)';

    tl.call(
      () => {
        stopEmptyPulse();
        capBg.setAttribute('stroke-dasharray', 'none');
        capBg.setAttribute('stroke', accent);
        capHalo.setAttribute('fill', haloFill);
        capHalo.setAttribute('opacity', '0.9');
        outWireRight.setAttribute('stroke', accent);
        outArrowPath.setAttribute('stroke', accent);
        capMiniCurve.setAttribute('stroke', accent);
        if (mode !== 'relu') {
          capMiniCurve.setAttribute('d', miniCurveD(mode, 1));
          prepStrokeDraw(capMiniCurve);
        } else {
          capMiniCurve.style.strokeDasharray = '';
          capMiniCurve.style.strokeDashoffset = '';
          capMiniCurve.setAttribute('d', miniCurveD('relu', 0));
        }
      },
      undefined,
      at
    ).to(capMiniG, { opacity: 1, duration: 0.28, ease: 'power2.out' }, at);

    if (mode === 'relu') {
      const mp = { t: 0 };
      tl.to(
        mp,
        {
          t: 1,
          duration: 0.9,
          ease: 'power3.inOut',
          onUpdate: () => capMiniCurve.setAttribute('d', miniCurveD('relu', mp.t)),
        },
        at + 0.1
      );
    } else {
      tl.to(capMiniCurve, { strokeDashoffset: 0, duration: 0.56, ease: 'power2.out' }, at + 0.04);
    }
  };

  // Whisper bridge from neuron to 1D graph
  const linkG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, root);
  const linkStartX = 465 + xOpenEnd * 0.78 + 20;
  const linkEndX = 1280 - 270 - 30;
  svgEl('line', { x1: linkStartX.toFixed(1), y1: 530, x2: linkEndX.toFixed(1), y2: 530, stroke: colors.borderStrong, 'stroke-width': 1.6, 'stroke-dasharray': '5 6', 'stroke-linecap': 'round' }, linkG);
  const linkPulse = svgEl('circle', { cx: linkStartX.toFixed(1), cy: 530, r: 4.5, fill: colors.textPrimary, opacity: 0 }, root);

  const fireLinkPulse = (tl: gsap.core.Timeline, at: number, color: string) => {
    const p = { x: linkStartX };
    tl.call(() => linkPulse.setAttribute('fill', color), undefined, at)
      .set(linkPulse, { opacity: 0.9, attr: { cx: linkStartX } }, at)
      .to(p, { x: linkEndX, duration: 0.42, ease: 'power2.inOut', onUpdate: () => linkPulse.setAttribute('cx', p.x.toFixed(1)) }, at)
      .to(linkPulse, { opacity: 0, duration: 0.14 }, at + 0.34);
  };

  // ── 2. Spacious Boxless 1D x -> y Graph ────────────────────────────────────
  const cx = 1280;
  const cy = 530;
  const halfX = 270;
  const halfY = 230;
  const pxPerUnit = 86;
  const xMax = 2.4;
  const xToPx = (x: number) => cx + x * pxPerUnit;
  const yToPy = (y: number) => cy - y * pxPerUnit;

  const graphG = svgEl('g', { class: 'ch3-b32-graph', opacity: 0, 'pointer-events': 'none' }, root);
  const xAxisNeg = svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy, stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, graphG);
  const xAxisPos = svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy, stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, graphG);
  const xAxisArrow = svgEl('path', { d: `M ${(cx + halfX - 9).toFixed(1)} ${(cy - 5.5).toFixed(1)} L ${(cx + halfX + 1).toFixed(1)} ${cy.toFixed(1)} L ${(cx + halfX - 9).toFixed(1)} ${(cy + 5.5).toFixed(1)}`, fill: 'none', stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, graphG);
  const yAxisNeg = svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy, stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, graphG);
  const yAxisPos = svgEl('line', { x1: cx, y1: cy, x2: cx, y2: cy, stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, graphG);
  const yAxisArrow = svgEl('path', { d: `M ${(cx - 5.5).toFixed(1)} ${(cy - halfY + 9).toFixed(1)} L ${cx.toFixed(1)} ${(cy - halfY - 1).toFixed(1)} L ${(cx + 5.5).toFixed(1)} ${(cy - halfY + 9).toFixed(1)}`, fill: 'none', stroke: colors.axisLine, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, graphG);
  const originDot = svgEl('circle', { cx, cy, r: 3.4, fill: '#FFFFFF', stroke: colors.textSubtle, 'stroke-width': 1.6, opacity: 0 }, graphG);
  const xAxisLabel = svgText('x', { x: cx + halfX + 18, y: cy + 5.5, fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 17, 'font-weight': 600, opacity: 0 }, graphG);
  const yAxisLabel = svgText('y', { x: cx, y: cy - halfY - 18, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 17, 'font-weight': 600, opacity: 0 }, graphG);

  const asymptotesG = svgEl('g', { opacity: 0 }, graphG);
  const pyPlus1 = yToPy(1);
  const pyMinus1 = yToPy(-1);
  const asymPosLine = svgEl('line', { x1: cx, y1: pyPlus1.toFixed(1), x2: cx, y2: pyPlus1.toFixed(1), stroke: VIOLET, 'stroke-width': 1.35, 'stroke-dasharray': '5 6', 'stroke-opacity': 0.34 }, asymptotesG);
  const asymNegLine = svgEl('line', { x1: cx, y1: pyMinus1.toFixed(1), x2: cx, y2: pyMinus1.toFixed(1), stroke: VIOLET, 'stroke-width': 1.35, 'stroke-dasharray': '5 6', 'stroke-opacity': 0.34 }, asymptotesG);
  for (const [py, lbl] of [[pyPlus1, '+1'], [pyMinus1, '−1']] as const) {
    svgEl('line', { x1: (cx - 6).toFixed(1), y1: py.toFixed(1), x2: (cx + 6).toFixed(1), y2: py.toFixed(1), stroke: VIOLET, 'stroke-width': 1.8, 'stroke-opacity': 0.72 }, asymptotesG);
    svgText(lbl, { x: (cx - 14).toFixed(1), y: (py + 4.5).toFixed(1), 'text-anchor': 'end', fill: VIOLET, 'font-family': fonts.mono, 'font-size': 13, 'font-weight': 600, opacity: 0.88 }, asymptotesG);
  }

  const titleG = svgEl('g', { opacity: 0 }, graphG);
  const titleName = svgText('Linear', { x: cx - halfX + 8, y: cy - halfY + 26, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 28, 'font-weight': 600, 'letter-spacing': '-0.025em' }, titleG);
  const titleFormula = svgText('y = x', { x: cx - halfX + 8, y: cy - halfY + 52, fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 500 }, titleG);

  const linearRefD = `M ${xToPx(-xMax).toFixed(2)} ${yToPy(-xMax).toFixed(2)} L ${xToPx(xMax).toFixed(2)} ${yToPy(xMax).toFixed(2)}`;
  const linearGhostLine = svgEl('path', { d: linearRefD, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.0, 'stroke-dasharray': '6 6', 'stroke-linecap': 'round', opacity: 0 }, graphG);
  const linearPath = svgEl('path', { d: linearRefD, fill: 'none', stroke: colors.textPrimary, 'stroke-width': 3.6, 'stroke-linecap': 'round', opacity: 0 }, graphG);

  const buildReLUD = (bendT: number) =>
    `M ${xToPx(-xMax).toFixed(2)} ${yToPy(-xMax * (1 - bendT)).toFixed(2)} L ${xToPx(0).toFixed(2)} ${yToPy(0).toFixed(2)} L ${xToPx(xMax).toFixed(2)} ${yToPy(xMax).toFixed(2)}`;
  const reluPath = svgEl('path', { d: buildReLUD(0), fill: 'none', stroke: colors.cobalt, 'stroke-width': 4.0, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, graphG);

  const creaseG = svgEl('g', { opacity: 0 }, graphG);
  const creaseRipple = svgEl('circle', { cx, cy, r: 8, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.2, opacity: 0 }, creaseG);
  svgEl('circle', { cx, cy, r: 12.5, fill: 'rgba(0, 102, 255, 0.11)', stroke: colors.cobalt, 'stroke-width': 1.8, 'stroke-opacity': 0.55 }, creaseG);
  svgEl('circle', { cx, cy, r: 4.8, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.5 }, creaseG);

  // Pure Math.tanh(x) — identical across the entire chapter!
  const tanhD = (() => {
    const N = 120;
    const parts: string[] = [];
    for (let i = 0; i <= N; i++) {
      const x = lerp(-xMax, xMax, i / N);
      parts.push(`${i === 0 ? 'M' : 'L'} ${xToPx(x).toFixed(2)} ${yToPy(Math.tanh(x)).toFixed(2)}`);
    }
    return parts.join(' ');
  })();
  const tanhPath = svgEl('path', { d: tanhD, fill: 'none', stroke: VIOLET, 'stroke-width': 4.0, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, graphG);

  const tracerG = svgEl('g', { opacity: 0 }, graphG);
  const dropVert = svgEl('line', { stroke: colors.textPrimary, 'stroke-width': 1.45, 'stroke-dasharray': '4 4', 'stroke-opacity': 0.34 }, tracerG);
  const dropHoriz = svgEl('line', { stroke: colors.textPrimary, 'stroke-width': 1.45, 'stroke-dasharray': '4 4', 'stroke-opacity': 0.34 }, tracerG);
  const tickX = svgEl('circle', { r: 3.3, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 1.2 }, tracerG);
  const tickY = svgEl('circle', { r: 3.3, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 1.2 }, tracerG);
  const beadHalo = svgEl('circle', { r: 14, fill: colors.textPrimary, 'fill-opacity': 0.14 }, tracerG);
  const beadCore = svgEl('circle', { r: 6.4, fill: colors.textPrimary, stroke: '#FFFFFF', 'stroke-width': 2.4 }, tracerG);

  const positionTracer = (x: number, y: number, color: string) => {
    const px = xToPx(x);
    const py = yToPy(y);
    dropVert.setAttribute('x1', px.toFixed(1));
    dropVert.setAttribute('y1', py.toFixed(1));
    dropVert.setAttribute('x2', px.toFixed(1));
    dropVert.setAttribute('y2', cy.toFixed(1));
    dropVert.setAttribute('stroke', color);
    dropHoriz.setAttribute('x1', px.toFixed(1));
    dropHoriz.setAttribute('y1', py.toFixed(1));
    dropHoriz.setAttribute('x2', cx.toFixed(1));
    dropHoriz.setAttribute('y2', py.toFixed(1));
    dropHoriz.setAttribute('stroke', color);
    tickX.setAttribute('cx', px.toFixed(1));
    tickX.setAttribute('cy', cy.toFixed(1));
    tickX.setAttribute('fill', color);
    tickY.setAttribute('cx', cx.toFixed(1));
    tickY.setAttribute('cy', py.toFixed(1));
    tickY.setAttribute('fill', color);
    beadHalo.setAttribute('cx', px.toFixed(1));
    beadHalo.setAttribute('cy', py.toFixed(1));
    beadHalo.setAttribute('fill', color);
    beadCore.setAttribute('cx', px.toFixed(1));
    beadCore.setAttribute('cy', py.toFixed(1));
    beadCore.setAttribute('fill', color);
  };

  const addTracerGlide = (
    tl: gsap.core.Timeline,
    at: number,
    duration: number,
    xFrom: number,
    xTo: number,
    fn: (x: number) => number,
    color: string,
    pulseOriginAtMid = false
  ) => {
    const st = { x: xFrom };
    tl.call(() => {
      st.x = xFrom;
      positionTracer(xFrom, fn(xFrom), color);
    }, undefined, at)
      .to(tracerG, { opacity: 1, duration: 0.24, ease: 'power2.out' }, at)
      .to(
        st,
        {
          x: xTo,
          duration,
          ease: 'sine.inOut',
          onUpdate: () => positionTracer(st.x, fn(st.x), color),
        },
        at + 0.14
      )
      .to(tracerG, { opacity: 0, duration: 0.28, ease: 'power2.out' }, at + duration + 0.18);

    // Pause-safe origin ripple scheduled directly on the main timeline!
    if (pulseOriginAtMid) {
      tl.fromTo(
        creaseRipple,
        { opacity: 0.8, attr: { r: 6 } },
        { opacity: 0, attr: { r: 28 }, duration: 0.65, ease: 'power2.out' },
        at + 0.14 + duration * 0.5
      );
    }
  };

  const setTitle = (tl: gsap.core.Timeline, title: string, formula: string, color: string, at: number) => {
    tl.to(titleG, { opacity: 0, duration: 0.15, ease: 'power2.in' }, at)
      .call(() => {
        titleName.textContent = title;
        titleName.setAttribute('fill', color);
        titleFormula.textContent = formula;
      }, undefined, at + 0.16)
      .to(titleG, { opacity: 1, duration: 0.3, ease: 'power2.out' }, at + 0.18);
  };

  const reset = () => {
    stopEmptyPulse();
    setTransform(neuronG, 970, 530, 1);
    setGapProgress(0);
    capBg.setAttribute('stroke', colors.borderStrong);
    capBg.setAttribute('stroke-dasharray', '7 5');
    capHalo.setAttribute('fill', 'rgba(17, 17, 20, 0.045)');
    outWireRight.setAttribute('stroke', colors.textPrimary);
    outArrowPath.setAttribute('stroke', colors.textPrimary);
    capMiniCurve.style.strokeDasharray = '';
    capMiniCurve.style.strokeDashoffset = '';
    capMiniCurve.setAttribute('d', '');
    gsap.set(
      [
        neuronG,
        capMiniG,
        linkG,
        linkPulse,
        graphG,
        xAxisArrow,
        yAxisArrow,
        originDot,
        xAxisLabel,
        yAxisLabel,
        asymptotesG,
        titleG,
        linearGhostLine,
        linearPath,
        reluPath,
        creaseG,
        creaseRipple,
        tanhPath,
        tracerG,
      ],
      { opacity: 0 }
    );
    xAxisNeg.setAttribute('x2', String(cx));
    xAxisPos.setAttribute('x2', String(cx));
    yAxisNeg.setAttribute('y2', String(cy));
    yAxisPos.setAttribute('y2', String(cy));
    reluPath.setAttribute('d', buildReLUD(0));
    linearPath.style.strokeDasharray = '';
    linearPath.style.strokeDashoffset = '';
    tanhPath.style.strokeDasharray = '';
    tanhPath.style.strokeDashoffset = '';
    asymPosLine.setAttribute('x1', String(cx));
    asymPosLine.setAttribute('x2', String(cx));
    asymNegLine.setAttribute('x1', String(cx));
    asymNegLine.setAttribute('x2', String(cx));
  };

  reset();

  return {
    root,
    reset,

    // Cue `3.2-what-is`: Neuron enters, opens activation step, glides left, draws airy 1D x -> y axes
    buildIntroTimeline(tl: gsap.core.Timeline) {
      const enterP = { s: 0.92 };
      const gapP = { p: 0 };
      const glideP = { x: 970, s: 1 };
      const axesP = { t: 0 };

      tl.set(root, { display: '', opacity: 1 }, 0)
        .to(neuronG, { opacity: 1, duration: 0.44, ease: 'power2.out' }, 0.04)
        .to(enterP, { s: 1, duration: 0.48, ease: 'power3.out', onUpdate: () => setTransform(neuronG, 970, 530, enterP.s) }, 0.04)
        .to(gapP, { p: 1, duration: 0.85, ease: 'power3.inOut', onUpdate: () => setGapProgress(gapP.p) }, 0.55)
        .call(() => startEmptyPulse(), undefined, 1.38)
        .to(glideP, { x: 465, s: 0.78, duration: 1.0, ease: 'power3.inOut', onUpdate: () => setTransform(neuronG, glideP.x, 530, glideP.s) }, 1.48)
        .to(linkG, { opacity: 1, duration: 0.34, ease: 'power2.out' }, 2.48);

      fireLinkPulse(tl, 2.55, colors.textMuted);

      tl.set(graphG, { opacity: 1 }, 2.75)
        .to(
          axesP,
          {
            t: 1,
            duration: 0.85,
            ease: 'power3.out',
            onUpdate: () => {
              const dx = halfX * axesP.t;
              const dy = halfY * axesP.t;
              xAxisNeg.setAttribute('x2', (cx - dx).toFixed(1));
              xAxisPos.setAttribute('x2', (cx + dx).toFixed(1));
              yAxisNeg.setAttribute('y2', (cy + dy).toFixed(1));
              yAxisPos.setAttribute('y2', (cy - dy).toFixed(1));
            },
          },
          2.75
        )
        .to(originDot, { opacity: 1, duration: 0.24 }, 2.86)
        .to([xAxisArrow, yAxisArrow], { opacity: 1, duration: 0.24 }, 3.3)
        .to([xAxisLabel, yAxisLabel], { opacity: 1, duration: 0.32, ease: 'power2.out' }, 3.38);
    },

    // Cue `3.2-linear`
    buildLinearCueTimeline(tl: gsap.core.Timeline) {
      scheduleCapsuleTransition(tl, 'linear', 0.02);
      fireLinkPulse(tl, 0.06, colors.textPrimary);
      setTitle(tl, 'Linear', 'y = x', colors.textPrimary, 0.08);
      tl.call(() => prepStrokeDraw(linearPath), undefined, 0.24)
        .set(linearPath, { opacity: 1 }, 0.24)
        .to(linearPath, { strokeDashoffset: 0, duration: 1.05, ease: 'power2.inOut' }, 0.28);
      addTracerGlide(tl, 1.45, 2.85, -2.05, 2.05, (x) => x, colors.textPrimary, false);
    },

    // Cue `3.2-relu`
    buildReLUCueTimeline(tl: gsap.core.Timeline) {
      const bend = { t: 0 };
      scheduleCapsuleTransition(tl, 'relu', 0.02);
      fireLinkPulse(tl, 0.06, colors.cobalt);
      setTitle(tl, 'ReLU', 'y = max(0, x)', colors.cobalt, 0.08);
      tl.to(linearPath, { opacity: 0, duration: 0.3, ease: 'power2.out' }, 0.12)
        .to(linearGhostLine, { opacity: 0.15, duration: 0.32, ease: 'power2.out' }, 0.12)
        .call(() => reluPath.setAttribute('d', buildReLUD(0)), undefined, 0.22)
        .to(reluPath, { opacity: 1, duration: 0.26, ease: 'power2.out' }, 0.22)
        .to(bend, { t: 1, duration: 1.38, ease: 'power3.inOut', onUpdate: () => reluPath.setAttribute('d', buildReLUD(bend.t)) }, 0.52)
        .to(creaseG, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 1.84)
        .fromTo(creaseRipple, { opacity: 0.85, attr: { r: 6 } }, { opacity: 0, attr: { r: 30 }, duration: 0.78, ease: 'power2.out' }, 1.88);
      addTracerGlide(tl, 2.68, 3.0, -2.1, 2.1, (x) => (x > 0 ? x : 0), colors.cobalt, true);
    },

    // Cue `3.2-tanh`
    buildTanhCueTimeline(tl: gsap.core.Timeline) {
      const asymP = { t: 0 };
      const maxSpan = halfX - 18;
      scheduleCapsuleTransition(tl, 'tanh', 0.02);
      fireLinkPulse(tl, 0.06, VIOLET);
      setTitle(tl, 'tanh', 'y = tanh(x)', VIOLET, 0.08);
      tl.to([reluPath, creaseG, linearGhostLine], { opacity: 0, duration: 0.36, ease: 'power2.out' }, 0.12)
        .to(asymptotesG, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0.32)
        .to(
          asymP,
          {
            t: 1,
            duration: 0.68,
            ease: 'power2.out',
            onUpdate: () => {
              const span = maxSpan * asymP.t;
              asymPosLine.setAttribute('x1', (cx - span).toFixed(1));
              asymPosLine.setAttribute('x2', (cx + span).toFixed(1));
              asymNegLine.setAttribute('x1', (cx - span).toFixed(1));
              asymNegLine.setAttribute('x2', (cx + span).toFixed(1));
            },
          },
          0.32
        )
        .call(() => prepStrokeDraw(tanhPath), undefined, 0.64)
        .set(tanhPath, { opacity: 1 }, 0.64)
        .to(tanhPath, { strokeDashoffset: 0, duration: 1.28, ease: 'power2.inOut' }, 0.68);
      addTracerGlide(tl, 2.15, 3.3, -2.25, 2.25, (x) => Math.tanh(x), VIOLET, false);
    },

    buildDissolveOutTimeline(tl: gsap.core.Timeline) {
      tl.call(() => stopEmptyPulse(), undefined, 0)
        .to(root, { opacity: 0, duration: 0.46, ease: 'power2.inOut' }, 0)
        .set(root, { display: 'none' }, 0.48);
    },

    setGlobalPaused(paused: boolean) {
      isPaused = paused;
      if (paused) emptyPulseTween?.pause();
      else emptyPulseTween?.resume();
    },

    destroy() {
      stopEmptyPulse();
      root.remove();
    },
  };
}
