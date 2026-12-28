import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import {
  cubicBezierPoint,
  prepStrokeDraw,
  svgEl,
  svgText,
} from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;
const CUE_ID = 'ch01-1.1-cracks-handoff';

// ── Shared Minimal Under-the-Hood Sketches (Open, Borderless) ────────────────

function drawMinimalGraphSketch(
  parent: Element,
  cx: number,
  cy: number
): { bestPath: SVGPathElement; group: SVGGElement } {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy})` }, parent);

  const pts = [
    { x: -160, y: 12, on: true },
    { x: -62, y: -56, on: true },
    { x: -42, y: 62, on: false },
    { x: 56, y: -34, on: true },
    { x: 74, y: 66, on: false },
    { x: 160, y: 6, on: true },
  ];

  const faintEdges: Array<[number, number]> = [
    [0, 2],
    [1, 2],
    [2, 4],
    [3, 4],
    [4, 5],
  ];

  for (const [a, b] of faintEdges) {
    svgEl(
      'line',
      {
        x1: pts[a].x,
        y1: pts[a].y,
        x2: pts[b].x,
        y2: pts[b].y,
        stroke: colors.borderStrong,
        'stroke-width': 2,
        'stroke-dasharray': '5 6',
      },
      g
    );
  }

  const bestPath = svgEl(
    'path',
    {
      d: `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y} L ${pts[3].x} ${pts[3].y} L ${pts[5].x} ${pts[5].y}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );

  for (const p of pts) {
    svgEl(
      'circle',
      {
        cx: p.x,
        cy: p.y,
        r: p.on ? 8 : 5.5,
        fill: '#FFFFFF',
        stroke: p.on ? colors.textPrimary : colors.borderStrong,
        'stroke-width': p.on ? 3 : 2,
      },
      g
    );
  }

  return { bestPath, group: g };
}

function drawMinimalWaveSketch(
  parent: Element,
  cx: number,
  cy: number
): { mainWave: SVGPathElement; pulseDot: SVGCircleElement; group: SVGGElement } {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy})` }, parent);

  // Soft translucent density ribbon
  svgEl(
    'path',
    {
      d: 'M -165 24 C -100 18, -50 -62, 10 -48 C 68 -34, 110 22, 165 10 L 165 44 C 110 54, 68 4, 10 -8 C -50 -20, -100 50, -165 54 Z',
      fill: colors.tealSoft,
    },
    g
  );

  // Secondary quiet historical trace
  svgEl(
    'path',
    {
      d: 'M -165 36 C -105 30, -52 -32, 12 -22 C 72 -12, 112 34, 165 24',
      fill: 'none',
      stroke: colors.teal,
      'stroke-opacity': 0.3,
      'stroke-width': 2,
      'stroke-dasharray': '5 6',
      'stroke-linecap': 'round',
    },
    g
  );

  // Primary predicted congestion curve
  const mainWave = svgEl(
    'path',
    {
      d: 'M -165 36 C -100 30, -50 -48, 10 -34 C 68 -20, 110 34, 165 22',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    g
  );

  const pulseDot = svgEl(
    'circle',
    {
      cx: 10,
      cy: -34,
      r: 7,
      fill: colors.teal,
      stroke: '#FFFFFF',
      'stroke-width': 2.5,
    },
    g
  );

  return { mainWave, pulseDot, group: g };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT A — Fade & Fork (Sequential Video Flow)
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's4-variant-a' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;
  let pulseTween: gsap.core.Tween | null = null;

  // ── Act 1: The AI Effect (AI badge + Translation → checkmark → washes to monochrome)
  const act1 = svgEl('g', { class: 's4a-act1' }, layer);

  const act1Halo = svgEl(
    'circle',
    { cx: 960, cy: 500, r: 120, fill: 'rgba(0, 102, 255, 0.055)' },
    act1
  );

  const aiBadgeAnchor = svgEl('g', { transform: 'translate(960, 412)' }, act1);
  const aiBadgeG = svgEl('g', {}, aiBadgeAnchor);
  const aiBadgeBg = svgEl(
    'rect',
    {
      x: -44,
      y: -22,
      width: 88,
      height: 44,
      rx: 22,
      fill: colors.cobalt,
    },
    aiBadgeG
  );
  const aiBadgeText = svgText(
    ctx.t('b1.s1.aiBadge', 'AI'),
    {
      x: 0,
      y: 7,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    aiBadgeG
  );

  const taskWord = svgText(
    ctx.t('b1.s4.item.translation', 'Translation'),
    {
      x: 960,
      y: 520,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 56,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    act1
  );

  // Simple green checkmark that ticks beside the word
  const checkPath = svgEl(
    'path',
    {
      d: 'M 1140 500 L 1152 512 L 1176 486',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    act1
  );

  const justSoftLabel = svgText(
    ctx.t('b1.s4.justSoftwareLower', 'just software'),
    {
      x: 960,
      y: 586,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 500,
      opacity: 0,
    },
    act1
  );

  // ── Act 2: Minimalist GPS Route Lifts to Reveal Two Simple Sketches ───────
  const act2 = svgEl('g', { class: 's4a-act2', opacity: 0 }, layer);

  // GPS route curtain group (starts centered at y=500, then lifts to y=310)
  const routeCurtain = svgEl('g', { class: 's4a-route' }, act2);

  const routeLine = svgEl(
    'path',
    {
      d: 'M 620 500 C 760 440, 1140 560, 1300 500',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 5,
      'stroke-linecap': 'round',
    },
    routeCurtain
  );

  // Endpoints A & B
  const pinA = svgEl('g', { transform: 'translate(620, 500)', opacity: 0 }, routeCurtain);
  svgEl('circle', { cx: 0, cy: 0, r: 10, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 3.5 }, pinA);
  svgText('A', { x: 0, y: 36, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 600 }, pinA);

  const pinB = svgEl('g', { transform: 'translate(1300, 500)', opacity: 0 }, routeCurtain);
  svgEl('circle', { cx: 0, cy: 0, r: 10, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 3 }, pinB);
  svgText('B', { x: 0, y: 36, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 600 }, pinB);

  const etaPill = svgEl('g', { transform: 'translate(960, 444)', opacity: 0 }, routeCurtain);
  svgEl('rect', { x: -56, y: -20, width: 112, height: 40, rx: 20, fill: colors.surface, stroke: colors.border, 'stroke-width': 1.2 }, etaPill);
  svgText(
    ctx.t('b1.s4.eta', '18 min'),
    {
      x: 0,
      y: 7,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
    },
    etaPill
  );

  // Subtle fork lines connecting lifted route down to the two open sketches
  const forkLeft = svgEl(
    'path',
    {
      d: 'M 960 365 C 960 430, 620 420, 620 480',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 6',
    },
    act2
  );
  const forkRight = svgEl(
    'path',
    {
      d: 'M 960 365 C 960 430, 1300 420, 1300 480',
      fill: 'none',
      stroke: colors.teal,
      'stroke-opacity': 0.45,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 6',
    },
    act2
  );

  // Left sketch: Classic Math
  const leftUnder = svgEl('g', { opacity: 0 }, act2);
  const graphSketch = drawMinimalGraphSketch(leftUnder, 620, 610);
  svgText(
    ctx.t('b1.s4.classicMath', 'Classic Math'),
    {
      x: 620,
      y: 742,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    leftUnder
  );

  // Right sketch: Learning
  const rightUnder = svgEl('g', { opacity: 0 }, act2);
  const waveSketch = drawMinimalWaveSketch(rightUnder, 1300, 610);
  svgText(
    ctx.t('b1.s4.learning', 'Learning'),
    {
      x: 1300,
      y: 742,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    rightUnder
  );

  // ── Act 3: Single Quiet Closing Question ──────────────────────────────────
  const closingQ = svgText(
    ctx.t(
      'b1.s4.closingQuestion',
      "How do you build software when one fixed formula won't cut it?"
    ),
    {
      x: 960,
      y: 924,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 500,
      'letter-spacing': '-0.01em',
      opacity: 0,
    },
    layer
  );

  const replay = () => {
    ctx.setCaption(ctx.getCueText(CUE_ID));
    tl?.kill();
    pulseTween?.kill();

    gsap.set(act1, { opacity: 1, y: 0 });
    gsap.set(act1Halo, { opacity: 1, scale: 1, svgOrigin: '960 500' });
    gsap.set(aiBadgeG, { opacity: 0, y: -12 });
    gsap.set(aiBadgeBg, { fill: colors.cobalt });
    gsap.set(aiBadgeText, { fill: '#FFFFFF' });
    gsap.set(taskWord, { opacity: 0, y: 14, fill: colors.textPrimary });
    gsap.set(justSoftLabel, { opacity: 0, y: 10 });

    gsap.set(act2, { opacity: 0 });
    gsap.set(routeCurtain, { y: 0 });
    gsap.set([pinA, pinB, etaPill, leftUnder, rightUnder, closingQ], { opacity: 0 });

    prepStrokeDraw(checkPath);
    prepStrokeDraw(routeLine);
    prepStrokeDraw(forkLeft);
    prepStrokeDraw(forkRight);
    prepStrokeDraw(graphSketch.bestPath);
    prepStrokeDraw(waveSketch.mainWave);

    tl = gsap.timeline();

    // Act 1: Translation + AI badge -> green check -> cobalt washes into monochrome
    tl.to(taskWord, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.15)
      .to(aiBadgeG, { opacity: 1, y: 0, duration: 0.4, ease: 'back.out(1.7)' }, 0.35)
      .to(checkPath, { strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' }, 1.05)
      // Wash away cobalt into quiet monochrome
      .to(aiBadgeG, { opacity: 0, y: -16, duration: 0.6, ease: 'power2.inOut' }, 1.7)
      .to(act1Halo, { opacity: 0, duration: 0.7, ease: 'power2.inOut' }, 1.7)
      .to(taskWord, { fill: colors.textMuted, duration: 0.65, ease: 'power2.inOut' }, 1.75)
      .to(justSoftLabel, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 2.0)
      // Clear Act 1
      .to(act1, { opacity: 0, y: -22, duration: 0.5, ease: 'power2.inOut' }, 3.15)

      // Act 2: GPS route draws across center
      .set(act2, { opacity: 1 }, 3.6)
      .to(pinA, { opacity: 1, duration: 0.3 }, 3.65)
      .to(routeLine, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, 3.75)
      .to(pinB, { opacity: 1, duration: 0.3 }, 4.35)
      .to(etaPill, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 4.45)

      // Lift route curtain upward to reveal Classic Math & Learning underneath
      .to(routeCurtain, { y: -190, duration: 0.75, ease: 'power3.inOut' }, 5.2)
      .to([forkLeft, forkRight], { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 5.65)
      .to(leftUnder, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 5.95)
      .to(graphSketch.bestPath, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, 6.1)
      .to(rightUnder, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 6.35)
      .to(waveSketch.mainWave, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, 6.5)

      // Act 3: Quiet closing question settles at the bottom
      .fromTo(
        closingQ,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
        7.45
      );

    // Subtle breathing pulse on the wave peak dot
    pulseTween = gsap.to(waveSketch.pulseDot, {
      attr: { r: 10 },
      duration: 1.3,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
      delay: 7.2,
    });
  };

  replay();

  return {
    replay,
    destroy() {
      tl?.kill();
      pulseTween?.kill();
      layer.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT B — Dissolving Boundary
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's4-variant-b' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // ── Act 1: Vertical dashed line, cobalt dot drifts across & turns monochrome
  const act1 = svgEl('g', { class: 's4b-act1' }, layer);

  const boundaryLine = svgEl(
    'line',
    {
      x1: 960,
      y1: 230,
      x2: 960,
      y2: 810,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-dasharray': '8 10',
    },
    act1
  );

  const leftSideLabel = svgText(
    ctx.t('b1.s4.justSoftwareTitle', 'Just Software'),
    {
      x: 560,
      y: 310,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    act1
  );

  const rightSideLabel = svgText(
    ctx.t('b1.s1.aiBadge', 'AI'),
    {
      x: 1360,
      y: 310,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 700,
      opacity: 0,
    },
    act1
  );

  // Drifting dot group
  const dotGroup = svgEl('g', { opacity: 0 }, act1);
  const dotHalo = svgEl('circle', { cx: 0, cy: 0, r: 54, fill: 'rgba(0, 102, 255, 0.09)' }, dotGroup);
  const dotCore = svgEl('circle', { cx: 0, cy: 0, r: 22, fill: colors.cobalt }, dotGroup);
  const dotCaption = svgText(
    ctx.t('b1.s4.worksReliably', 'Works reliably'),
    {
      x: 0,
      y: 84,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 500,
    },
    dotGroup
  );

  // ── Act 2: Two Identical Phone Silhouettes Side-by-Side ───────────────────
  const act2 = svgEl('g', { class: 's4b-act2', opacity: 0 }, layer);

  interface PhoneRefs {
    group: SVGGElement;
    exterior: SVGGElement;
    interior: SVGGElement;
    subLabel: SVGTextElement;
  }

  const buildPhone = (cx: number, title: string, isMl: boolean): PhoneRefs => {
    const anchor = svgEl('g', { transform: `translate(${cx}, 510)` }, act2);
    const group = svgEl('g', { opacity: 0 }, anchor);

    // Minimalist phone outline (no heavy chrome)
    svgEl(
      'rect',
      {
        x: -175,
        y: -255,
        width: 350,
        height: 510,
        rx: 42,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
      },
      group
    );
    // Subtle top speaker bar
    svgEl(
      'line',
      {
        x1: -28,
        y1: -232,
        x2: 28,
        y2: -232,
        stroke: colors.borderStrong,
        'stroke-width': 3.5,
        'stroke-linecap': 'round',
      },
      group
    );

    // Identical exterior view (clean route + 18 min)
    const exterior = svgEl('g', {}, group);
    svgEl(
      'path',
      {
        d: 'M -105 90 C -50 20, 40 -10, 100 -95',
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 5,
        'stroke-linecap': 'round',
      },
      exterior
    );
    svgEl('circle', { cx: -105, cy: 90, r: 8, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 3 }, exterior);
    svgEl('circle', { cx: 100, cy: -95, r: 9, fill: colors.cobalt }, exterior);
    svgText(
      ctx.t('b1.s4.eta', '18 min'),
      {
        x: 0,
        y: 165,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 26,
        'font-weight': 600,
      },
      exterior
    );

    // Interior under-the-hood view (crossfades in)
    const interior = svgEl('g', { opacity: 0 }, group);
    if (!isMl) {
      // Rigid geometric grid path
      for (let gx = -90; gx <= 90; gx += 60) {
        svgEl('line', { x1: gx, y1: -110, x2: gx, y2: 110, stroke: colors.gridLine, 'stroke-width': 1.5 }, interior);
      }
      for (let gy = -90; gy <= 90; gy += 60) {
        svgEl('line', { x1: -110, y1: gy, x2: 110, y2: gy, stroke: colors.gridLine, 'stroke-width': 1.5 }, interior);
      }
      svgEl(
        'path',
        {
          d: 'M -90 90 L -90 30 L 30 30 L 30 -30 L 90 -30 L 90 -90',
          fill: 'none',
          stroke: colors.textPrimary,
          'stroke-width': 4,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        interior
      );
      svgEl('circle', { cx: -90, cy: 90, r: 7, fill: colors.textPrimary }, interior);
      svgEl('circle', { cx: 90, cy: -90, r: 7, fill: colors.textPrimary }, interior);
    } else {
      // Flowing curved prediction wave
      svgEl(
        'path',
        {
          d: 'M -120 45 C -70 35, -35 -68, 12 -52 C 58 -36, 85 30, 120 15 L 120 55 C 85 68, 58 6, 12 -8 C -35 -22, -70 72, -120 78 Z',
          fill: colors.tealSoft,
        },
        interior
      );
      svgEl(
        'path',
        {
          d: 'M -120 60 C -70 50, -35 -50, 12 -34 C 58 -18, 85 45, 120 30',
          fill: 'none',
          stroke: colors.teal,
          'stroke-width': 4,
          'stroke-linecap': 'round',
        },
        interior
      );
      svgEl('circle', { cx: 12, cy: -34, r: 8, fill: colors.teal, stroke: '#FFFFFF', 'stroke-width': 2.5 }, interior);
    }

    // App label above phone
    svgText(
      title,
      {
        x: 0,
        y: -286,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 18,
        'font-weight': 600,
      },
      group
    );

    // Reveal caption below phone
    const subLabel = svgText(
      isMl ? ctx.t('b1.s4.learning', 'Learning') : ctx.t('b1.s4.classicMath', 'Classic Math'),
      {
        x: 0,
        y: 312,
        'text-anchor': 'middle',
        fill: isMl ? colors.teal : colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 28,
        'font-weight': 600,
        opacity: 0,
      },
      group
    );

    return { group, exterior, interior, subLabel };
  };

  const phoneA = buildPhone(640, ctx.t('b1.s4.appA', 'App A'), false);
  const phoneB = buildPhone(1280, ctx.t('b1.s4.appB', 'App B'), true);

  const replay = () => {
    ctx.setCaption(ctx.getCueText(CUE_ID));
    tl?.kill();

    gsap.set(act1, { opacity: 1 });
    gsap.set([leftSideLabel, rightSideLabel], { opacity: 0 });
    gsap.set(dotGroup, { opacity: 0, x: 1360, y: 540 });
    gsap.set(dotCore, { fill: colors.cobalt });
    gsap.set(dotHalo, { fill: 'rgba(0, 102, 255, 0.09)' });
    gsap.set(dotCaption, { fill: colors.cobalt });

    gsap.set(act2, { opacity: 0 });
    gsap.set([phoneA.group, phoneB.group], { opacity: 0, y: 18 });
    gsap.set([phoneA.exterior, phoneB.exterior], { opacity: 1 });
    gsap.set([phoneA.interior, phoneB.interior, phoneA.subLabel, phoneB.subLabel], { opacity: 0 });

    prepStrokeDraw(boundaryLine);

    tl = gsap.timeline();

    // Act 1: Boundary draws, cobalt dot drifts across and turns monochrome gray
    tl.to(boundaryLine, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 0.1)
      .to([leftSideLabel, rightSideLabel], { opacity: 1, duration: 0.4, stagger: 0.1 }, 0.3)
      .to(dotGroup, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.65)
      .to(dotGroup, { x: 560, duration: 1.55, ease: 'power2.inOut' }, 1.25)
      .to(dotCore, { fill: colors.textMuted, duration: 0.85, ease: 'power2.inOut' }, 1.85)
      .to(dotHalo, { fill: 'rgba(113, 113, 122, 0.09)', duration: 0.85, ease: 'power2.inOut' }, 1.85)
      .to(dotCaption, { fill: colors.textMuted, duration: 0.85, ease: 'power2.inOut' }, 1.85)

      // Clear Act 1
      .to(act1, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, 3.45)

      // Act 2: Two identical phones appear -> crossfade interiors
      .set(act2, { opacity: 1 }, 3.95)
      .to([phoneA.group, phoneB.group], { opacity: 1, y: 0, duration: 0.55, stagger: 0.18, ease: 'power3.out' }, 4.0)
      .to([phoneA.exterior, phoneB.exterior], { opacity: 0.1, duration: 0.65, ease: 'power2.inOut' }, 5.3)
      .to([phoneA.interior, phoneB.interior], { opacity: 1, duration: 0.65, stagger: 0.15, ease: 'power2.out' }, 5.45)
      .to([phoneA.subLabel, phoneB.subLabel], { opacity: 1, duration: 0.45, stagger: 0.15, ease: 'power2.out' }, 5.75);
  };

  replay();

  return {
    replay,
    destroy() {
      tl?.kill();
      layer.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT C — Peel Back the Surface
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantC(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's4-variant-c' }, ctx.root);
  const cleanups: Array<() => void> = [];
  let tl: gsap.core.Timeline | null = null;
  let dotTween: gsap.core.Tween | null = null;

  type RoadMode = 'surface' | 'math' | 'ml';
  let currentMode: RoadMode = 'surface';

  // ── Act 1: Minimal Typographic Metamorphosis ("AI" -> "Just software") ────
  const act1 = svgEl('g', { class: 's4c-act1' }, layer);

  const aiWord = svgText(
    ctx.t('b1.s1.aiBadge', 'AI'),
    {
      x: 960,
      y: 528,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 88,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    act1
  );

  const softWord = svgText(
    ctx.t('b1.s4.justSoftwareTitle', 'Just Software'),
    {
      x: 960,
      y: 528,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.display,
      'font-size': 72,
      'font-weight': 600,
      'letter-spacing': '-0.03em',
      opacity: 0,
    },
    act1
  );

  // Single horizontal progress line beneath
  svgEl(
    'line',
    {
      x1: 720,
      y1: 584,
      x2: 1200,
      y2: 584,
      stroke: colors.border,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    act1
  );
  const progLine = svgEl(
    'line',
    {
      x1: 720,
      y1: 584,
      x2: 1200,
      y2: 584,
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    act1
  );

  // ── Act 2: Single Graceful Road Curve Across the Canvas ───────────────────
  const act2 = svgEl('g', { class: 's4c-act2', opacity: 0 }, layer);

  const p0 = { x: 320, y: 560 };
  const p1 = { x: 700, y: 310 };
  const p2 = { x: 1220, y: 760 };
  const p3 = { x: 1600, y: 470 };
  const roadD = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;

  // Surface road layer
  const surfaceLayer = svgEl('g', { class: 's4c-surface', cursor: 'pointer' }, act2);
  svgEl(
    'path',
    {
      d: roadD,
      fill: 'none',
      stroke: colors.surface,
      'stroke-width': 34,
      'stroke-linecap': 'round',
    },
    surfaceLayer
  );
  const roadStroke = svgEl(
    'path',
    {
      d: roadD,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 6,
      'stroke-linecap': 'round',
    },
    surfaceLayer
  );
  svgEl('circle', { cx: p0.x, cy: p0.y, r: 10, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 3.5 }, surfaceLayer);
  svgEl('circle', { cx: p3.x, cy: p3.y, r: 11, fill: colors.cobalt }, surfaceLayer);

  // Moving location dot
  const locDot = svgEl(
    'circle',
    {
      cx: p0.x,
      cy: p0.y,
      r: 11,
      fill: colors.cobalt,
      stroke: '#FFFFFF',
      'stroke-width': 3.5,
    },
    surfaceLayer
  );

  // Layer 1 under the hood: Crisp geometric node-to-node shortest-path segments
  const mathLayer = svgEl('g', { class: 's4c-math', opacity: 0, 'pointer-events': 'none' }, act2);
  const nodePts = [
    p0,
    { x: 560, y: 455 },
    { x: 840, y: 485 },
    { x: 1120, y: 615 },
    { x: 1380, y: 585 },
    p3,
  ];
  // Faint alternate edges
  const altPts = [
    { x: 590, y: 610 },
    { x: 960, y: 380 },
    { x: 1290, y: 440 },
  ];
  const altPairs: Array<[{ x: number; y: number }, { x: number; y: number }]> = [
    [nodePts[0], altPts[0]],
    [altPts[0], nodePts[2]],
    [nodePts[1], altPts[1]],
    [altPts[1], nodePts[3]],
    [nodePts[3], altPts[2]],
    [altPts[2], nodePts[5]],
  ];
  for (const [a, b] of altPairs) {
    svgEl(
      'line',
      {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        stroke: colors.borderStrong,
        'stroke-width': 2,
        'stroke-dasharray': '6 7',
      },
      mathLayer
    );
  }
  const polyD = nodePts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');
  svgEl(
    'path',
    {
      d: polyD,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    mathLayer
  );
  for (const pt of [...nodePts, ...altPts]) {
    const isMain = nodePts.includes(pt);
    svgEl(
      'circle',
      {
        cx: pt.x,
        cy: pt.y,
        r: isMain ? 9 : 6,
        fill: '#FFFFFF',
        stroke: isMain ? colors.textPrimary : colors.borderStrong,
        'stroke-width': isMain ? 3 : 2,
      },
      mathLayer
    );
  }

  // Layer 2 under the hood: Flowing traffic density ribbons (ML Prediction)
  const mlLayer = svgEl('g', { class: 's4c-ml', opacity: 0, 'pointer-events': 'none' }, act2);
  svgEl(
    'path',
    {
      d: roadD,
      fill: 'none',
      stroke: colors.tealSoft,
      'stroke-width': 78,
      'stroke-linecap': 'round',
    },
    mlLayer
  );
  svgEl(
    'path',
    {
      d: `M ${p0.x} ${p0.y - 14} C ${p1.x} ${p1.y - 26}, ${p2.x} ${p2.y - 20}, ${p3.x} ${p3.y - 12}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-opacity': 0.35,
      'stroke-width': 2.5,
      'stroke-dasharray': '7 8',
      'stroke-linecap': 'round',
    },
    mlLayer
  );
  svgEl(
    'path',
    {
      d: roadD,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 5,
      'stroke-linecap': 'round',
    },
    mlLayer
  );
  svgEl(
    'path',
    {
      d: `M ${p0.x} ${p0.y + 18} C ${p1.x} ${p1.y + 24}, ${p2.x} ${p2.y + 22}, ${p3.x} ${p3.y + 14}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-opacity': 0.3,
      'stroke-width': 2.5,
      'stroke-dasharray': '5 9',
      'stroke-linecap': 'round',
    },
    mlLayer
  );

  // Quiet mode title above road
  const modeTitle = svgText(
    ctx.t('b1.s4.eta', '18 min'),
    {
      x: 960,
      y: 250,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 40,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    act2
  );

  // Minimal interactive toggle pills at bottom (click road or pills to peel)
  const modePills: Array<{ id: RoadMode; label: string; x: number; w: number }> = [
    { id: 'surface', label: ctx.t('b1.s4.modeSurface', 'Surface'), x: 742, w: 126 },
    { id: 'math', label: ctx.t('b1.s4.classicMath', 'Classic Math'), x: 882, w: 156 },
    { id: 'ml', label: ctx.t('b1.s4.mlPrediction', 'ML Prediction'), x: 1052, w: 166 },
  ];

  const pillEls = new Map<RoadMode, { rect: SVGRectElement; text: SVGTextElement }>();
  for (const mp of modePills) {
    const g = svgEl(
      'g',
      { transform: `translate(${mp.x}, 856)`, cursor: 'pointer', role: 'button', tabindex: '0' },
      act2
    );
    const rect = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: mp.w,
        height: 40,
        rx: 20,
        fill: colors.surface,
        stroke: colors.border,
        'stroke-width': 1.2,
      },
      g
    );
    const text = svgText(
      mp.label,
      {
        x: mp.w / 2,
        y: 25,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 15,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      g
    );
    const onClick = () => setRoadMode(mp.id);
    g.addEventListener('click', onClick);
    cleanups.push(() => g.removeEventListener('click', onClick));
    pillEls.set(mp.id, { rect, text });
  }

  const setRoadMode = (mode: RoadMode) => {
    currentMode = mode;
    gsap.to(surfaceLayer, { opacity: mode === 'surface' ? 1 : 0.14, duration: 0.45, ease: 'power2.out' });
    gsap.to(mathLayer, { opacity: mode === 'math' ? 1 : 0, duration: 0.45, ease: 'power2.out' });
    gsap.to(mlLayer, { opacity: mode === 'ml' ? 1 : 0, duration: 0.45, ease: 'power2.out' });

    if (mode === 'surface') {
      modeTitle.textContent = ctx.t('b1.s4.eta', '18 min');
      modeTitle.setAttribute('fill', colors.textPrimary);
    } else if (mode === 'math') {
      modeTitle.textContent = ctx.t('b1.s4.classicMath', 'Classic Math');
      modeTitle.setAttribute('fill', colors.textPrimary);
    } else {
      modeTitle.textContent = ctx.t('b1.s4.mlPrediction', 'ML Prediction');
      modeTitle.setAttribute('fill', colors.teal);
    }

    for (const [id, els] of pillEls.entries()) {
      const active = id === mode;
      const activeBg = id === 'ml' ? colors.teal : colors.textPrimary;
      els.rect.setAttribute('fill', active ? activeBg : colors.surface);
      els.rect.setAttribute('stroke', active ? activeBg : colors.border);
      els.text.setAttribute('fill', active ? '#FFFFFF' : colors.textMuted);
    }
  };

  // Clicking the road itself cycles through Surface -> Classic Math -> ML Prediction
  const onRoadClick = () => {
    const order: RoadMode[] = ['surface', 'math', 'ml'];
    const next = order[(order.indexOf(currentMode) + 1) % order.length];
    setRoadMode(next);
  };
  surfaceLayer.addEventListener('click', onRoadClick);
  cleanups.push(() => surfaceLayer.removeEventListener('click', onRoadClick));

  const replay = () => {
    ctx.setCaption(ctx.getCueText(CUE_ID));
    tl?.kill();
    dotTween?.kill();

    gsap.set(act1, { opacity: 1 });
    gsap.set(aiWord, { opacity: 0, scale: 0.96, svgOrigin: '960 510' });
    gsap.set(softWord, { opacity: 0 });
    gsap.set(act2, { opacity: 0 });
    prepStrokeDraw(progLine);
    prepStrokeDraw(roadStroke);

    setRoadMode('surface');

    const dotProg = { t: 0 };
    dotTween = gsap.to(dotProg, {
      t: 1,
      duration: 4.2,
      repeat: -1,
      ease: 'sine.inOut',
      onUpdate: () => {
        const pt = cubicBezierPoint(p0, p1, p2, p3, dotProg.t);
        locDot.setAttribute('cx', pt.x.toFixed(1));
        locDot.setAttribute('cy', pt.y.toFixed(1));
      },
    });

    tl = gsap.timeline();

    // Act 1: "AI" dissolves into "Just Software" as horizontal line completes
    tl.to(aiWord, { opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out' }, 0.15)
      .to(progLine, { strokeDashoffset: 0, duration: 1.5, ease: 'power2.inOut' }, 0.55)
      .to(aiWord, { opacity: 0, duration: 0.65, ease: 'power2.inOut' }, 1.15)
      .to(softWord, { opacity: 1, duration: 0.65, ease: 'power2.inOut' }, 1.35)
      .to(progLine, { attr: { stroke: colors.textMuted }, duration: 0.6 }, 1.35)
      .to(act1, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, 2.75)

      // Act 2: Road sweeps across, then peels to Classic Math, then ML Prediction
      .to(act2, { opacity: 1, duration: 0.45 }, 3.25)
      .to(roadStroke, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, 3.3)
      .call(() => setRoadMode('math'), undefined, 4.95)
      .call(() => setRoadMode('ml'), undefined, 6.75);
  };

  replay();

  return {
    replay,
    destroy() {
      tl?.kill();
      dotTween?.kill();
      for (const fn of cleanups) fn();
      layer.remove();
    },
  };
}

// ── Exported Slice Prototype ─────────────────────────────────────────────────

export const s4Cracks: SlicePrototype = {
  id: 'b1-s4-cracks',
  beatCode: '1.1',
  order: 4,
  title: 'Cracks in the Label & Handoff',
  subtitle: 'The AI Effect, live GPS routing under the hood, and handoff to Beat 1.2.',
  cueIds: [CUE_ID],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Fade & Fork',
      summary:
        'Sequential video flow: cobalt "AI" badge washes into monochrome "just software", then a single minimalist GPS route lifts to reveal Classic Math vs. Learning underneath.',
    },
    {
      id: 'b',
      label: 'B · Dissolving Boundary',
      summary:
        'A cobalt dot drifts across a dashed boundary into monochrome gray, then two identical minimalist phone silhouettes crossfade their interiors to show grid math vs. prediction wave.',
    },
    {
      id: 'c',
      label: 'C · Peel Back the Surface',
      summary:
        'Typographic dissolve from "AI" to "Just Software", followed by a single sweeping road curve that peels back (auto or on click) between Classic Math nodes and ML traffic ribbons.',
    },
  ],
  mount(ctx: SliceMountContext): SliceInstance {
    if (ctx.variant === 'b') return mountVariantB(ctx);
    if (ctx.variant === 'c') return mountVariantC(ctx);
    return mountVariantA(ctx);
  },
};
