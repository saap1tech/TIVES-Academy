import gsap from 'gsap';
import { THEME } from '../theme';
import { cubicBezierPoint, prepStrokeDraw, svgEl, svgText } from '../svg';
import type { SliceDefinition, SliceInstance } from './types';

const { colors, fonts, stage } = THEME;

type VariantId = 'clean-diagram' | 'tactile-minimal' | 'function-forward';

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

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Clean Diagram (Gallery Minimal)
 * ──────────────────────────────────────────────────────────────────────────── */

function renderCleanDiagram(svg: SVGSVGElement): VariantHandle {
  const root = svgEl('g', { class: 'variant-clean-diagram' }, svg);

  // ── Curved Flow Connectors (rendered behind nodes so ports sit crisply on top)
  const pathsGroup = svgEl('g', { class: 'connectors' }, root);

  const upperP0 = { x: 726, y: 406 };
  const upperP1 = { x: 892, y: 406 };
  const upperP2 = { x: 898, y: 540 };
  const mergePt = { x: 1036, y: 540 };

  const lowerP0 = { x: 726, y: 674 };
  const lowerP1 = { x: 892, y: 674 };
  const lowerP2 = { x: 898, y: 540 };

  const upperPath = svgEl(
    'path',
    {
      d: `M ${upperP0.x} ${upperP0.y} C ${upperP1.x} ${upperP1.y}, ${upperP2.x} ${upperP2.y}, ${mergePt.x} ${mergePt.y}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.5,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    pathsGroup
  );

  const lowerPath = svgEl(
    'path',
    {
      d: `M ${lowerP0.x} ${lowerP0.y} C ${lowerP1.x} ${lowerP1.y}, ${lowerP2.x} ${lowerP2.y}, ${mergePt.x} ${mergePt.y}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-opacity': 0.72,
      'stroke-linecap': 'round',
    },
    pathsGroup
  );

  const outStem = svgEl(
    'path',
    {
      d: `M ${mergePt.x + 6} ${mergePt.y} L 1184 ${mergePt.y}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
    },
    pathsGroup
  );

  const outHead = svgEl(
    'path',
    {
      d: 'M 1170 529 L 1186 540 L 1170 551',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    pathsGroup
  );

  const mergeDot = svgEl(
    'circle',
    {
      cx: mergePt.x,
      cy: mergePt.y,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    pathsGroup
  );

  // Subtle ambient traveling dots
  const pulseWarm = svgEl(
    'circle',
    { cx: upperP0.x, cy: upperP0.y, r: 4, fill: colors.orange, opacity: 0 },
    pathsGroup
  );
  const pulseCool = svgEl(
    'circle',
    { cx: lowerP0.x, cy: lowerP0.y, r: 4, fill: colors.cobalt, opacity: 0 },
    pathsGroup
  );
  const pulseOut = svgEl(
    'circle',
    { cx: mergePt.x + 6, cy: mergePt.y, r: 4, fill: colors.green, opacity: 0 },
    pathsGroup
  );

  // ── Temperature Node (Top Left)
  const tempNode = svgEl('g', { class: 'node-temperature' }, root);
  svgEl(
    'rect',
    {
      x: 310,
      y: 326,
      width: 410,
      height: 160,
      rx: 16,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    tempNode
  );

  const tempIcon = svgEl('g', { class: 'icon-temperature' }, tempNode);
  svgEl(
    'circle',
    { cx: 384, cy: 406, r: 34, fill: colors.orangeSoft },
    tempIcon
  );
  // Crisp minimalist thermometer + subtle warmth rays
  svgEl(
    'path',
    {
      d: 'M 380 385 A 4 4 0 0 1 388 385 L 388 410 A 9 9 0 1 1 380 410 Z',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    tempIcon
  );
  svgEl(
    'circle',
    { cx: 384, cy: 417, r: 4.3, fill: colors.orange },
    tempIcon
  );
  svgEl(
    'line',
    {
      x1: 384,
      y1: 396,
      x2: 384,
      y2: 414,
      stroke: colors.orange,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    tempIcon
  );
  // Tiny degree ticks
  svgEl(
    'line',
    {
      x1: 393,
      y1: 392,
      x2: 397,
      y2: 392,
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.7,
    },
    tempIcon
  );
  svgEl(
    'line',
    {
      x1: 393,
      y1: 400,
      x2: 396,
      y2: 400,
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.7,
    },
    tempIcon
  );

  svgText(
    'Temperature',
    {
      x: 440,
      y: 398,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    tempNode
  );
  svgText(
    '24 °C',
    {
      x: 440,
      y: 435,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 500,
    },
    tempNode
  );
  svgEl(
    'circle',
    {
      cx: 720,
      cy: 406,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.orange,
      'stroke-width': 2.5,
    },
    tempNode
  );

  // ── Rainfall Node (Bottom Left)
  const rainNode = svgEl('g', { class: 'node-rainfall' }, root);
  svgEl(
    'rect',
    {
      x: 310,
      y: 594,
      width: 410,
      height: 160,
      rx: 16,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    rainNode
  );

  const rainIcon = svgEl('g', { class: 'icon-rainfall' }, rainNode);
  svgEl(
    'circle',
    { cx: 384, cy: 674, r: 34, fill: colors.cobaltSoft },
    rainIcon
  );
  // Crisp geometric water droplet
  svgEl(
    'path',
    {
      d: 'M 384 654 C 384 654 398 671 398 680.5 A 14 14 0 1 1 370 680.5 C 370 671 384 654 384 654 Z',
      fill: 'rgba(0, 102, 255, 0.14)',
      stroke: colors.cobalt,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    rainIcon
  );
  svgEl(
    'path',
    {
      d: 'M 378 681 A 6.5 6.5 0 0 0 383 687',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    rainIcon
  );

  svgText(
    'Rainfall',
    {
      x: 440,
      y: 666,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rainNode
  );
  svgText(
    '68 mm',
    {
      x: 440,
      y: 703,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 500,
    },
    rainNode
  );
  svgEl(
    'circle',
    {
      cx: 720,
      cy: 674,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.cobalt,
      'stroke-width': 2.5,
    },
    rainNode
  );

  // ── Yield Node (Right)
  const yieldNode = svgEl('g', { class: 'node-yield' }, root);
  svgEl(
    'rect',
    {
      x: 1200,
      y: 448,
      width: 410,
      height: 184,
      rx: 18,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    yieldNode
  );
  svgEl(
    'circle',
    {
      cx: 1200,
      cy: 540,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.green,
      'stroke-width': 2.5,
    },
    yieldNode
  );

  const yieldIcon = svgEl('g', { class: 'icon-yield' }, yieldNode);
  svgEl(
    'circle',
    { cx: 1278, cy: 540, r: 36, fill: colors.greenSoft },
    yieldIcon
  );
  // Minimalist geometric sprout / leaves
  svgEl(
    'line',
    {
      x1: 1278,
      y1: 558,
      x2: 1278,
      y2: 530,
      stroke: colors.green,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    yieldIcon
  );
  svgEl(
    'path',
    {
      d: 'M 1278 542 C 1278 529 1266 522 1258 525 C 1258 536 1267 543 1278 542 Z',
      fill: 'rgba(22, 163, 74, 0.2)',
      stroke: colors.green,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    yieldIcon
  );
  svgEl(
    'path',
    {
      d: 'M 1278 536 C 1278 521 1291 515 1299 518 C 1299 530 1289 537 1278 536 Z',
      fill: 'rgba(22, 163, 74, 0.2)',
      stroke: colors.green,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    yieldIcon
  );

  svgText(
    'Yield',
    {
      x: 1338,
      y: 528,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    yieldNode
  );

  const yieldMeta = svgEl('g', { class: 'yield-indicators' }, yieldNode);
  svgEl(
    'circle',
    { cx: 1344, cy: 562, r: 5, fill: colors.green },
    yieldMeta
  );
  svgText(
    'Good',
    {
      x: 1357,
      y: 568,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 500,
    },
    yieldMeta
  );
  svgText(
    '/',
    {
      x: 1418,
      y: 568,
      fill: colors.axisLine,
      'font-family': fonts.mono,
      'font-size': 18,
    },
    yieldMeta
  );
  svgEl(
    'circle',
    { cx: 1446, cy: 562, r: 5, fill: colors.rose },
    yieldMeta
  );
  svgText(
    'Poor',
    {
      x: 1459,
      y: 568,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 500,
    },
    yieldMeta
  );

  // ── GSAP Choreography
  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;

  const play = () => {
    mainTl?.kill();
    idleTl?.kill();

    prepStrokeDraw(upperPath);
    prepStrokeDraw(lowerPath);
    prepStrokeDraw(outStem);
    prepStrokeDraw(outHead);

    gsap.set([tempNode, rainNode], { opacity: 0, x: -20 });
    gsap.set(tempIcon, { scale: 0.82, svgOrigin: '384 406' });
    gsap.set(rainIcon, { scale: 0.82, svgOrigin: '384 674' });
    gsap.set(mergeDot, { scale: 0, opacity: 0, svgOrigin: `${mergePt.x} ${mergePt.y}` });
    gsap.set(yieldNode, { opacity: 0, x: -14 });
    gsap.set(yieldIcon, { scale: 0.8, svgOrigin: '1278 540' });
    gsap.set(yieldMeta, { opacity: 0, y: 6 });
    gsap.set([pulseWarm, pulseCool, pulseOut], { opacity: 0 });

    mainTl = gsap.timeline();

    // 1. Input cards arrive
    mainTl
      .to(tempNode, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.05)
      .to(tempIcon, { scale: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0.1)
      .to(rainNode, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.18)
      .to(rainIcon, { scale: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0.23)

      // 2. Curved paths draw smoothly into the merge junction
      .to(
        [upperPath, lowerPath],
        {
          strokeDashoffset: 0,
          duration: 0.58,
          ease: 'power2.inOut',
          stagger: 0.08,
        },
        0.42
      )
      .to(
        mergeDot,
        { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(2)' },
        0.92
      )
      .to(outStem, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, 1.0)
      .to(outHead, { strokeDashoffset: 0, duration: 0.2, ease: 'power2.out' }, 1.24)

      // 3. Yield node settles in
      .to(yieldNode, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 1.15)
      .to(yieldIcon, { scale: 1, duration: 0.46, ease: 'back.out(1.7)' }, 1.26)
      .to(yieldMeta, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 1.38);

    // 4. Calm periodic pulse gliding along the curves
    const state = { t: 0, out: 0 };
    idleTl = gsap.timeline({ delay: 2.1, repeat: -1, repeatDelay: 2.2 });
    idleTl
      .set(state, { t: 0, out: 0 })
      .to([pulseWarm, pulseCool], { opacity: 0.85, duration: 0.16 }, 0)
      .to(
        state,
        {
          t: 1,
          duration: 0.95,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pA = cubicBezierPoint(upperP0, upperP1, upperP2, mergePt, state.t);
            const pB = cubicBezierPoint(lowerP0, lowerP1, lowerP2, mergePt, state.t);
            pulseWarm.setAttribute('cx', pA.x.toFixed(1));
            pulseWarm.setAttribute('cy', pA.y.toFixed(1));
            pulseCool.setAttribute('cx', pB.x.toFixed(1));
            pulseCool.setAttribute('cy', pB.y.toFixed(1));
          },
        },
        0
      )
      .to([pulseWarm, pulseCool], { opacity: 0, duration: 0.14 }, 0.85)
      .set(pulseOut, { attr: { cx: mergePt.x + 6, cy: mergePt.y } }, 0.92)
      .to(pulseOut, { opacity: 0.9, duration: 0.1 }, 0.92)
      .to(
        pulseOut,
        { attr: { cx: 1184 }, duration: 0.42, ease: 'power1.out' },
        0.92
      )
      .to(pulseOut, { opacity: 0, duration: 0.16 }, 1.26);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      idleTl?.kill();
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Tactile Minimal (Organic & Playful)
 * ──────────────────────────────────────────────────────────────────────────── */

function renderTactileMinimal(svg: SVGSVGElement): VariantHandle {
  const root = svgEl('g', { class: 'variant-tactile-minimal' }, svg);
  const defs = svgEl('defs', {}, root);

  // Clip path to reveal dotted arcs left-to-right cleanly without stretching dots
  const clip = svgEl('clipPath', { id: 'tactile-arc-clip' }, defs);
  const clipRect = svgEl('rect', { x: 740, y: 310, width: 0, height: 460 }, clip);

  // ── Dotted Flow Arcs (Center)
  const flowGroup = svgEl(
    'g',
    { class: 'dotted-flows', 'clip-path': 'url(#tactile-arc-clip)' },
    root
  );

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

  // Tiny directional chevrons near arrival
  const chevronTop = svgEl(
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
    root
  );

  const chevronBot = svgEl(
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
    root
  );

  // ── Temperature Emblem + Open Typography (Top Left)
  const tempGroup = svgEl('g', { class: 'tactile-temp' }, root);
  const sunCx = 420;
  const sunCy = 374;

  const sunHalo = svgEl(
    'circle',
    { cx: sunCx, cy: sunCy, r: 66, fill: 'rgba(234, 88, 12, 0.065)' },
    tempGroup
  );
  // Heat dial track + warm arc
  const dialTrack = svgEl(
    'circle',
    {
      cx: sunCx,
      cy: sunCy,
      r: 52,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 2,
      'stroke-dasharray': '4 7',
    },
    tempGroup
  );
  const dialArc = svgEl(
    'path',
    {
      d: describeArc(sunCx, sunCy, 52, 220, 18),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    tempGroup
  );

  const sunRays = svgEl('g', { class: 'sun-rays' }, tempGroup);
  const rayEls: SVGLineElement[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = i * 45;
    const inner = polarToSvg(sunCx, sunCy, 27, angle);
    const outer = polarToSvg(sunCx, sunCy, 37, angle);
    rayEls.push(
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
      )
    );
  }

  const sunCore = svgEl(
    'circle',
    { cx: sunCx, cy: sunCy, r: 18, fill: colors.orange },
    tempGroup
  );

  const tempLabel = svgEl('g', { class: 'tactile-temp-label' }, tempGroup);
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

  // ── Rainfall Emblem + Open Typography (Bottom Left)
  const rainGroup = svgEl('g', { class: 'tactile-rain' }, root);
  const rainCx = 420;
  const rainCy = 696;

  const rainHalo = svgEl(
    'circle',
    { cx: rainCx, cy: rainCy, r: 66, fill: 'rgba(0, 102, 255, 0.06)' },
    rainGroup
  );

  // Subtle concentric water ripple below drop
  const rainRipple = svgEl(
    'ellipse',
    {
      cx: rainCx,
      cy: rainCy + 34,
      rx: 28,
      ry: 7,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-opacity': 0.25,
    },
    rainGroup
  );

  // Sculpted central cobalt water drop
  const rainDrop = svgEl(
    'path',
    {
      d: `M ${rainCx} ${rainCy - 30} C ${rainCx} ${rainCy - 30} ${rainCx + 20} ${rainCy - 5} ${rainCx + 20} ${rainCy + 8} A 20 20 0 1 1 ${rainCx - 20} ${rainCy + 8} C ${rainCx - 20} ${rainCy - 5} ${rainCx} ${rainCy - 30} ${rainCx} ${rainCy - 30} Z`,
      fill: colors.cobalt,
    },
    rainGroup
  );
  // Tiny inner highlight on droplet
  const rainHighlight = svgEl(
    'path',
    {
      d: `M ${rainCx - 9} ${rainCy + 7} A 10 10 0 0 0 ${rainCx - 2} ${rainCy + 17}`,
      fill: 'none',
      stroke: colors.stageBg,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    rainGroup
  );

  // Animated falling rain strokes around droplet
  const rainStreaksSpec = [
    { x: rainCx - 38, y: rainCy - 24, len: 18, delay: 0.0 },
    { x: rainCx + 36, y: rainCy - 26, len: 16, delay: 0.35 },
    { x: rainCx - 30, y: rainCy + 8, len: 14, delay: 0.7 },
    { x: rainCx + 30, y: rainCy + 6, len: 15, delay: 0.5 },
  ];
  const rainStreaks = rainStreaksSpec.map((s) =>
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
        'stroke-opacity': 0.65,
      },
      rainGroup
    )
  );

  const rainLabel = svgEl('g', { class: 'tactile-rain-label' }, rainGroup);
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

  // ── Yield Sprout + Subtle Semicircular Yield Gauge (Right)
  const yieldGroup = svgEl('g', { class: 'tactile-yield' }, root);
  const yCx = 1425;
  const yCy = 550;
  const gaugeR = 114;

  // Gauge neutral track
  const gaugeTrack = svgEl(
    'path',
    {
      d: describeArc(yCx, yCy, gaugeR, 200, -20),
      fill: 'none',
      stroke: colors.gridLine,
      'stroke-width': 8,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );

  // Poor zone (left half)
  const gaugePoor = svgEl(
    'path',
    {
      d: describeArc(yCx, yCy, gaugeR, 200, 96),
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.42,
    },
    yieldGroup
  );

  // Good zone (right half)
  const gaugeGood = svgEl(
    'path',
    {
      d: describeArc(yCx, yCy, gaugeR, 84, -20),
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.88,
    },
    yieldGroup
  );

  // Gauge indicator knob
  const initKnob = polarToSvg(yCx, yCy, gaugeR, 90);
  const gaugeKnob = svgEl(
    'circle',
    {
      cx: initKnob.x,
      cy: initKnob.y,
      r: 9,
      fill: colors.stageBg,
      stroke: colors.green,
      'stroke-width': 4,
    },
    yieldGroup
  );

  const gaugeLabels = svgEl('g', { class: 'gauge-labels' }, yieldGroup);
  svgText(
    'Poor',
    {
      x: yCx - 122,
      y: yCy + 70,
      'text-anchor': 'middle',
      fill: colors.rose,
      'fill-opacity': 0.8,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    gaugeLabels
  );
  svgText(
    'Good',
    {
      x: yCx + 122,
      y: yCy + 70,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    gaugeLabels
  );

  // Sprout centerpiece
  const soilArc = svgEl(
    'path',
    {
      d: `M ${yCx - 50} ${yCy + 36} Q ${yCx} ${yCy + 26} ${yCx + 50} ${yCy + 36}`,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );

  const sproutStem = svgEl(
    'path',
    {
      d: `M ${yCx} ${yCy + 31} L ${yCx} ${yCy - 40}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 4.2,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );

  const leafLeft = svgEl(
    'path',
    {
      d: `M ${yCx} ${yCy - 8} C ${yCx - 2} ${yCy - 38} ${yCx - 32} ${yCy - 48} ${yCx - 48} ${yCy - 38} C ${yCx - 46} ${yCy - 12} ${yCx - 22} ${yCy - 2} ${yCx} ${yCy - 8} Z`,
      fill: colors.green,
    },
    yieldGroup
  );

  const leafRight = svgEl(
    'path',
    {
      d: `M ${yCx} ${yCy - 22} C ${yCx + 2} ${yCy - 56} ${yCx + 36} ${yCy - 66} ${yCx + 54} ${yCy - 52} C ${yCx + 50} ${yCy - 24} ${yCx + 24} ${yCy - 14} ${yCx} ${yCy - 22} Z`,
      fill: colors.green,
      'fill-opacity': 0.88,
    },
    yieldGroup
  );

  const yieldTitle = svgText(
    'Yield',
    {
      x: yCx,
      y: yCy + 106,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 40,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    yieldGroup
  );

  // ── GSAP Choreography
  let mainTl: gsap.core.Timeline | null = null;
  const ambientAnims: gsap.core.Animation[] = [];

  const killAmbient = () => {
    while (ambientAnims.length) {
      ambientAnims.pop()?.kill();
    }
  };

  const play = () => {
    mainTl?.kill();
    killAmbient();

    prepStrokeDraw(dialArc);
    prepStrokeDraw(soilArc);
    prepStrokeDraw(sproutStem);
    prepStrokeDraw(gaugePoor);
    prepStrokeDraw(gaugeGood);

    gsap.set(clipRect, { attr: { width: 0 } });
    gsap.set([upperArc, lowerArc], { strokeDashoffset: 0 });
    gsap.set([chevronTop, chevronBot], { opacity: 0, x: -8 });

    gsap.set(sunHalo, { scale: 0.6, opacity: 0, svgOrigin: `${sunCx} ${sunCy}` });
    gsap.set(dialTrack, { opacity: 0 });
    gsap.set(sunCore, { scale: 0, svgOrigin: `${sunCx} ${sunCy}` });
    gsap.set(rayEls, { scale: 0, opacity: 0, svgOrigin: `${sunCx} ${sunCy}` });
    gsap.set(sunRays, { rotation: 0, svgOrigin: `${sunCx} ${sunCy}` });
    gsap.set(tempLabel, { opacity: 0, y: 12 });

    gsap.set(rainHalo, { scale: 0.6, opacity: 0, svgOrigin: `${rainCx} ${rainCy}` });
    gsap.set(rainRipple, { scaleX: 0.4, opacity: 0, svgOrigin: `${rainCx} ${rainCy + 34}` });
    gsap.set([rainDrop, rainHighlight], { opacity: 0, y: -22 });
    gsap.set(rainStreaks, { opacity: 0, x: 4, y: -12 });
    gsap.set(rainLabel, { opacity: 0, y: 12 });

    gsap.set(gaugeTrack, { opacity: 0 });
    gaugeKnob.setAttribute('cx', initKnob.x.toFixed(2));
    gaugeKnob.setAttribute('cy', initKnob.y.toFixed(2));
    gsap.set(gaugeKnob, { opacity: 0, attr: { r: 2 } });
    gsap.set(gaugeLabels, { opacity: 0, y: 6 });
    gsap.set(leafLeft, { scale: 0, rotation: 16, svgOrigin: `${yCx} ${yCy - 8}` });
    gsap.set(leafRight, { scale: 0, rotation: -16, svgOrigin: `${yCx} ${yCy - 22}` });
    gsap.set(yieldTitle, { opacity: 0, y: 10 });

    const knobState = { angle: 90 };

    mainTl = gsap.timeline();

    // 1. Sun / Temperature pops playfully
    mainTl
      .to(sunHalo, { opacity: 1, scale: 1, duration: 0.45, ease: 'power2.out' }, 0.05)
      .to(dialTrack, { opacity: 1, duration: 0.35 }, 0.1)
      .to(sunCore, { scale: 1, duration: 0.42, ease: 'back.out(1.9)' }, 0.08)
      .to(
        rayEls,
        {
          scale: 1,
          opacity: 1,
          duration: 0.32,
          stagger: 0.03,
          ease: 'back.out(1.8)',
        },
        0.16
      )
      .to(dialArc, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.2)
      .to(tempLabel, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.18)

      // 2. Raindrop lands + ripple + rain strokes
      .to(rainHalo, { opacity: 1, scale: 1, duration: 0.45, ease: 'power2.out' }, 0.24)
      .to(
        [rainDrop, rainHighlight],
        { opacity: 1, y: 0, duration: 0.46, ease: 'back.out(1.6)' },
        0.28
      )
      .to(
        rainRipple,
        { opacity: 1, scaleX: 1, duration: 0.42, ease: 'power2.out' },
        0.46
      )
      .to(rainLabel, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.32)

      // 3. Dotted arcs sweep rightward
      .to(clipRect, { attr: { width: 490 }, duration: 0.7, ease: 'power2.inOut' }, 0.56)
      .to(
        [chevronTop, chevronBot],
        { opacity: 1, x: 0, duration: 0.24, ease: 'power2.out', stagger: 0.06 },
        1.14
      )

      // 4. Sprout grows + Yield gauge swings to Good
      .to(soilArc, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0.96)
      .to(sproutStem, { strokeDashoffset: 0, duration: 0.36, ease: 'power2.out' }, 1.1)
      .to(
        leafLeft,
        { scale: 1, rotation: 0, duration: 0.44, ease: 'back.out(1.8)' },
        1.24
      )
      .to(
        leafRight,
        { scale: 1, rotation: 0, duration: 0.46, ease: 'back.out(1.8)' },
        1.32
      )
      .to(gaugeTrack, { opacity: 1, duration: 0.3 }, 1.12)
      .to(
        [gaugePoor, gaugeGood],
        { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out', stagger: 0.08 },
        1.18
      )
      .to(gaugeKnob, { opacity: 1, attr: { r: 9 }, duration: 0.28, ease: 'back.out(2)' }, 1.38)
      .to(
        knobState,
        {
          angle: 26,
          duration: 0.65,
          ease: 'back.out(1.4)',
          onUpdate: () => {
            const p = polarToSvg(yCx, yCy, gaugeR, knobState.angle);
            gaugeKnob.setAttribute('cx', p.x.toFixed(2));
            gaugeKnob.setAttribute('cy', p.y.toFixed(2));
          },
        },
        1.42
      )
      .to(gaugeLabels, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 1.45)
      .to(yieldTitle, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 1.38);

    // 5. Calm continuous ambient life (slow sun spin, gentle falling rain, drifting flow dots)
    ambientAnims.push(
      gsap.to(sunRays, {
        rotation: 360,
        duration: 42,
        repeat: -1,
        ease: 'none',
        svgOrigin: `${sunCx} ${sunCy}`,
      })
    );

    ambientAnims.push(
      gsap.to([upperArc, lowerArc], {
        strokeDashoffset: -18.1,
        duration: 1.05,
        repeat: -1,
        ease: 'none',
      })
    );

    rainStreaks.forEach((streak, idx) => {
      const spec = rainStreaksSpec[idx];
      const streakTl = gsap.timeline({
        delay: 0.45 + spec.delay,
        repeat: -1,
        repeatDelay: 0.35,
      });
      streakTl
        .set(streak, { x: 4, y: -12, opacity: 0 })
        .to(streak, { x: 0, y: 1, opacity: 0.72, duration: 0.45, ease: 'power1.out' })
        .to(streak, { x: -5, y: 15, opacity: 0, duration: 0.65, ease: 'power1.in' });
      ambientAnims.push(streakTl);
    });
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
 * VARIANT C — Function-Forward (Mathematical Editorial)
 * ──────────────────────────────────────────────────────────────────────────── */

function renderFunctionForward(svg: SVGSVGElement): VariantHandle {
  // Optical centering shift (+7px so entire expression balances around x=960)
  const root = svgEl(
    'g',
    { class: 'variant-function-forward', transform: 'translate(7, 0)' },
    svg
  );

  // ── Tall Minimalist Vector Parentheses
  const parenOpen = svgEl(
    'path',
    {
      d: 'M 282 444 C 254 478, 254 552, 282 586',
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
    },
    root
  );

  const parenClose = svgEl(
    'path',
    {
      d: 'M 1012 444 C 1040 478, 1040 552, 1012 586',
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
    },
    root
  );

  // ── Term 1: Temperature
  const tempTerm = svgEl('g', { class: 'term-temperature' }, root);
  const tempPill = svgEl(
    'rect',
    {
      x: 308,
      y: 468,
      width: 368,
      height: 94,
      rx: 14,
      fill: 'rgba(234, 88, 12, 0.055)',
    },
    tempTerm
  );
  const tempText = svgText(
    'Temperature',
    {
      x: 492,
      y: 532,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 52,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    tempTerm
  );
  const tempBar = svgEl(
    'rect',
    {
      x: 328,
      y: 558,
      width: 328,
      height: 4,
      rx: 2,
      fill: colors.orange,
    },
    tempTerm
  );

  const tempMicro = svgEl('g', { class: 'micro-temp' }, root);
  svgEl(
    'line',
    {
      x1: 492,
      y1: 576,
      x2: 492,
      y2: 594,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    },
    tempMicro
  );
  svgEl(
    'circle',
    { cx: 472, cy: 616, r: 4, fill: colors.orange },
    tempMicro
  );
  svgText(
    '°C',
    {
      x: 484,
      y: 623,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 500,
    },
    tempMicro
  );

  // ── Comma
  const comma = svgText(
    ',',
    {
      x: 702,
      y: 534,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 52,
      'font-weight': 400,
    },
    root
  );

  // ── Term 2: Rainfall
  const rainTerm = svgEl('g', { class: 'term-rainfall' }, root);
  const rainPill = svgEl(
    'rect',
    {
      x: 730,
      y: 468,
      width: 256,
      height: 94,
      rx: 14,
      fill: 'rgba(0, 102, 255, 0.055)',
    },
    rainTerm
  );
  const rainText = svgText(
    'Rainfall',
    {
      x: 858,
      y: 532,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 52,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    rainTerm
  );
  const rainBar = svgEl(
    'rect',
    {
      x: 750,
      y: 558,
      width: 216,
      height: 4,
      rx: 2,
      fill: colors.cobalt,
    },
    rainTerm
  );

  const rainMicro = svgEl('g', { class: 'micro-rain' }, root);
  svgEl(
    'line',
    {
      x1: 858,
      y1: 576,
      x2: 858,
      y2: 594,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    },
    rainMicro
  );
  svgEl(
    'circle',
    { cx: 838, cy: 616, r: 4, fill: colors.cobalt },
    rainMicro
  );
  svgText(
    'mm',
    {
      x: 850,
      y: 623,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 500,
    },
    rainMicro
  );

  // ── Arrow ─────────▶
  const arrowShaft = svgEl(
    'path',
    {
      d: 'M 1076 515 L 1356 515',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
    },
    root
  );

  const arrowHead = svgEl(
    'path',
    {
      d: 'M 1338 499 L 1360 515 L 1338 531',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    root
  );

  // ── Output Term: Yield
  const yieldTerm = svgEl('g', { class: 'term-yield' }, root);
  const yieldPill = svgEl(
    'rect',
    {
      x: 1412,
      y: 468,
      width: 232,
      height: 94,
      rx: 14,
      fill: 'rgba(22, 163, 74, 0.075)',
    },
    yieldTerm
  );
  const yieldText = svgText(
    'Yield',
    {
      x: 1528,
      y: 532,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 54,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    yieldTerm
  );
  const yieldBar = svgEl(
    'rect',
    {
      x: 1432,
      y: 558,
      width: 192,
      height: 4,
      rx: 2,
      fill: colors.green,
    },
    yieldTerm
  );

  const yieldMicro = svgEl('g', { class: 'micro-yield' }, root);
  svgEl(
    'line',
    {
      x1: 1528,
      y1: 576,
      x2: 1528,
      y2: 594,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
    },
    yieldMicro
  );
  const yieldMicroText = svgEl(
    'text',
    {
      x: 1528,
      y: 623,
      'text-anchor': 'middle',
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 500,
    },
    yieldMicro
  );
  const tGood = svgEl('tspan', { fill: colors.green }, yieldMicroText);
  tGood.textContent = 'good';
  const tSlash = svgEl('tspan', { fill: colors.textSubtle }, yieldMicroText);
  tSlash.textContent = ' / ';
  const tPoor = svgEl('tspan', { fill: colors.textMuted }, yieldMicroText);
  tPoor.textContent = 'poor';

  // ── GSAP Choreography
  let mainTl: gsap.core.Timeline | null = null;

  const play = () => {
    mainTl?.kill();

    prepStrokeDraw(parenOpen);
    prepStrokeDraw(parenClose);
    prepStrokeDraw(arrowShaft);
    prepStrokeDraw(arrowHead);

    gsap.set([tempPill, rainPill, yieldPill], { opacity: 0 });
    gsap.set([tempText, rainText], { opacity: 0, y: 12 });
    gsap.set(comma, { opacity: 0 });
    gsap.set(yieldText, { opacity: 0, x: -12 });

    gsap.set(tempBar, { scaleX: 0, svgOrigin: '328 560' });
    gsap.set(rainBar, { scaleX: 0, svgOrigin: '750 560' });
    gsap.set(yieldBar, { scaleX: 0, svgOrigin: '1432 560' });

    gsap.set([tempMicro, rainMicro, yieldMicro], { opacity: 0, y: 10 });

    mainTl = gsap.timeline();

    // 1. Opening paren + Temperature term
    mainTl
      .to(parenOpen, { strokeDashoffset: 0, duration: 0.36, ease: 'power2.out' }, 0.05)
      .to(tempText, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 0.14)
      .to(tempPill, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.2)
      .to(tempBar, { scaleX: 1, duration: 0.4, ease: 'power3.out' }, 0.22)

      // 2. Comma + Rainfall term + Closing paren
      .to(comma, { opacity: 1, duration: 0.25 }, 0.34)
      .to(rainText, { opacity: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 0.38)
      .to(rainPill, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.44)
      .to(rainBar, { scaleX: 1, duration: 0.38, ease: 'power3.out' }, 0.46)
      .to(parenClose, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 0.56)

      // 3. Arrow draws smoothly across while micro-annotations glide in sequentially
      .to(arrowShaft, { strokeDashoffset: 0, duration: 0.48, ease: 'power3.inOut' }, 0.72)
      .to(arrowHead, { strokeDashoffset: 0, duration: 0.2, ease: 'power2.out' }, 1.14)
      .to(tempMicro, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, 0.78)
      .to(rainMicro, { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' }, 0.94)

      // 4. Yield arrives + underline + good / poor annotation
      .to(yieldText, { opacity: 1, x: 0, duration: 0.44, ease: 'power3.out' }, 1.12)
      .to(yieldPill, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 1.18)
      .to(yieldBar, { scaleX: 1, duration: 0.38, ease: 'power3.out' }, 1.2)
      .to(yieldMicro, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 1.32);
  };

  play();

  return {
    replay: play,
    destroy: () => {
      mainTl?.kill();
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.1a Opening Structure
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_1a_opening: SliceDefinition = {
  id: 's1_1a_opening',
  code: '1.1a',
  title: 'Opening Structure',
  narration: 'Plant yields depend on the environment.',
  defaultVariant: 'clean-diagram',
  variants: [
    { id: 'clean-diagram', label: 'A: Clean Diagram' },
    { id: 'tactile-minimal', label: 'B: Tactile Minimal' },
    { id: 'function-forward', label: 'C: Function-Forward' },
  ],
  mount(container, options): SliceInstance {
    const svg = svgEl('svg', {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      preserveAspectRatio: 'xMidYMid meet',
      role: 'img',
      'aria-label': 'Temperature and Rainfall determine Plant Yield',
    });
    container.replaceChildren(svg);

    let activeHandle: VariantHandle | null = null;

    const renderVariant = (variantId: string) => {
      activeHandle?.destroy();
      const id = variantId as VariantId;
      if (id === 'tactile-minimal') {
        activeHandle = renderTactileMinimal(svg);
      } else if (id === 'function-forward') {
        activeHandle = renderFunctionForward(svg);
      } else {
        activeHandle = renderCleanDiagram(svg);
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
