import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

export type ZoneVisualId = 'not-ai' | 'symbolic' | 'ml' | 'dl' | 'genai';

interface ZoneVisual {
  id: ZoneVisualId;
  key: string;
  fallback: string;
  shortFallback: string;
  accent: string;
  soft: string;
  hint: string;
}

const ZONES: readonly ZoneVisual[] = [
  {
    id: 'not-ai',
    key: 'b1.zone.notAi',
    fallback: 'Not AI · Ordinary Software',
    shortFallback: 'Not AI',
    accent: colors.textMuted,
    soft: '#F5F5F7',
    hint: 'Fixed instructions',
  },
  {
    id: 'symbolic',
    key: 'b1.zone.symbolic',
    fallback: 'Symbolic AI',
    shortFallback: 'Symbolic AI',
    accent: colors.textPrimary,
    soft: '#FAFAFC',
    hint: 'Human rules + search',
  },
  {
    id: 'ml',
    key: 'b1.zone.ml',
    fallback: 'Machine Learning',
    shortFallback: 'Machine Learning',
    accent: colors.cobalt,
    soft: colors.cobaltSoft,
    hint: 'Clues + statistical odds',
  },
  {
    id: 'dl',
    key: 'b1.zone.dl',
    fallback: 'Deep Learning',
    shortFallback: 'Deep Learning',
    accent: colors.violet,
    soft: colors.violetSoft,
    hint: 'Layered features from raw data',
  },
  {
    id: 'genai',
    key: 'b1.zone.genai',
    fallback: 'Generative AI',
    shortFallback: 'Generative AI',
    accent: colors.teal,
    soft: colors.tealSoft,
    hint: 'Creates new text & media',
  },
];

export function drawZoneIcon(parent: Element, id: ZoneVisualId, stroke: string): void {
  if (id === 'not-ai') {
    // Fixed deterministic input -> output box (rigid rule, no learning)
    svgEl(
      'rect',
      { x: -16, y: -12, width: 32, height: 24, rx: 5, fill: 'none', stroke, 'stroke-width': 2.1 },
      parent
    );
    svgEl('circle', { cx: -9, cy: 0, r: 2.3, fill: stroke }, parent);
    svgEl(
      'path',
      {
        d: 'M -5 0 L 9 0 M 4.5 -4.5 L 9 0 L 4.5 4.5',
        fill: 'none',
        stroke,
        'stroke-width': 2.1,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      parent
    );
  } else if (id === 'symbolic') {
    // Minimal rule / decision tree
    svgEl('circle', { cx: 0, cy: -13, r: 4.2, fill: stroke }, parent);
    svgEl('circle', { cx: -12.5, cy: 10.5, r: 3.8, fill: '#FFFFFF', stroke, 'stroke-width': 2.1 }, parent);
    svgEl('circle', { cx: 12.5, cy: 10.5, r: 3.8, fill: '#FFFFFF', stroke, 'stroke-width': 2.1 }, parent);
    svgEl(
      'path',
      {
        d: 'M -2 -9 L -10.5 6.8 M 2 -9 L 10.5 6.8',
        fill: 'none',
        stroke,
        'stroke-width': 2,
        'stroke-linecap': 'round',
      },
      parent
    );
    // Subtle horizontal rule ticks on branches
    svgEl(
      'path',
      {
        d: 'M -9.5 -2 L -5 -2 M 5 -2 L 9.5 -2',
        fill: 'none',
        stroke,
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
        opacity: 0.55,
      },
      parent
    );
  } else if (id === 'ml') {
    // Two data clusters separated by a learned statistical boundary
    svgEl(
      'line',
      {
        x1: -15,
        y1: 12,
        x2: 15,
        y2: -12,
        stroke,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
      },
      parent
    );
    // Class A (filled dots, upper-left)
    for (const [cx, cy] of [
      [-11, -6],
      [-3, -10],
      [-12, 2],
    ]) {
      svgEl('circle', { cx, cy, r: 2.8, fill: stroke }, parent);
    }
    // Class B (hollow dots, lower-right)
    for (const [cx, cy] of [
      [11, 5],
      [3, 10],
      [12, -2],
    ]) {
      svgEl('circle', { cx, cy, r: 2.6, fill: '#FFFFFF', stroke, 'stroke-width': 1.8 }, parent);
    }
  } else if (id === 'dl') {
    // Three stacked neural layers
    const xs = [-13, 0, 13];
    const ys = [-10, 0, 10];
    for (let i = 0; i < 2; i++) {
      for (const y1 of ys) {
        for (const y2 of ys) {
          svgEl(
            'line',
            {
              x1: xs[i],
              y1,
              x2: xs[i + 1],
              y2,
              stroke,
              'stroke-width': 1.15,
              opacity: 0.36,
            },
            parent
          );
        }
      }
    }
    for (const x of xs) {
      for (const y of ys) {
        svgEl('circle', { cx: x, cy: y, r: 2.9, fill: stroke }, parent);
      }
    }
  } else {
    // Generative 4-point spark + miniature trailing sparks
    svgEl(
      'path',
      {
        d: 'M -2 -15 Q 0 -2 13 0 Q 0 2 -2 15 Q -4 2 -17 0 Q -4 -2 -2 -15 Z',
        fill: stroke,
      },
      parent
    );
    svgEl(
      'path',
      {
        d: 'M 12 -14 Q 13 -9 18 -8 Q 13 -7 12 -2 Q 11 -7 6 -8 Q 11 -9 12 -14 Z',
        fill: stroke,
        opacity: 0.65,
      },
      parent
    );
    svgEl('circle', { cx: 12, cy: 10, r: 2.2, fill: stroke, opacity: 0.45 }, parent);
  }
}

// ── Variant A: 5-Zone Horizontal Spectrum Rail ───────────────────────────────

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // Header kicker & title (clean top margin y = 165..225)
  const headerWrap = svgEl('g', { transform: 'translate(960, 185)' }, g);
  const headerInner = svgEl('g', { opacity: 0 }, headerWrap);
  svgText(
    t('part.kicker', 'CHAPTER 01 · PART 1.3'),
    {
      x: 0,
      y: -32,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    headerInner
  );
  svgText(
    t('b1.title', '"AI or Not?" Categorization Lab'),
    {
      x: 0,
      y: 18,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 46,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    headerInner
  );

  // Horizontal spine line connecting all 5 zones (y = 530)
  const railPath = svgEl(
    'line',
    {
      x1: 240,
      y1: 530,
      x2: 1680,
      y2: 530,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    g
  );
  prepStrokeDraw(railPath);

  // Dashed vertical boundary separating Not AI (zone 0) from AI family (zones 1..4)
  const boundaryWrap = svgEl('g', { transform: 'translate(495, 530)' }, g);
  const boundaryInner = svgEl('g', { opacity: 0 }, boundaryWrap);
  svgEl(
    'line',
    {
      x1: 0,
      y1: -195,
      x2: 0,
      y2: 185,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-dasharray': '7 7',
    },
    boundaryInner
  );
  svgText(
    t('b1.setup.aiBoundary', 'AI FAMILY →'),
    {
      x: 16,
      y: -178,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    boundaryInner
  );

  // 5 zone nodes along x = 320, 650, 960, 1270, 1580
  const xs = [320, 650, 960, 1270, 1580];
  const nodeInners: SVGGElement[] = [];

  ZONES.forEach((z, idx) => {
    const wrap = svgEl('g', { transform: `translate(${xs[idx]}, 530)` }, g);
    const inner = svgEl('g', { opacity: 0 }, wrap);
    nodeInners.push(inner);

    // Subtle open circle emblem on the rail
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 52,
        fill: '#FFFFFF',
        stroke: z.accent,
        'stroke-width': idx === 0 ? 2 : 2.6,
      },
      inner
    );
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 44,
        fill: z.soft,
      },
      inner
    );

    const iconG = svgEl('g', {}, inner);
    drawZoneIcon(iconG, z.id, z.accent);

    // Number pill above node
    svgText(
      `0${idx + 1}`,
      {
        x: 0,
        y: -74,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 14,
        'font-weight': 600,
      },
      inner
    );

    // Zone title below node
    const label = idx === 0 ? t(z.key, z.fallback).split('·')[0].trim() : t(z.key, z.fallback);
    svgText(
      label,
      {
        x: 0,
        y: 96,
        'text-anchor': 'middle',
        fill: idx === 0 ? colors.textPrimary : z.accent,
        'font-family': fonts.display,
        'font-size': 25,
        'font-weight': 700,
        'letter-spacing': '-0.02em',
      },
      inner
    );

    // Concise mechanism sub-line
    svgText(
      t(`b1.setup.hint.${z.id}`, z.hint),
      {
        x: 0,
        y: 128,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 16,
        'font-weight': 500,
      },
      inner
    );
  });

  // Bottom spectrum axis (y = 835)
  const axisWrap = svgEl('g', { transform: 'translate(960, 835)' }, g);
  const axisInner = svgEl('g', { opacity: 0 }, axisWrap);
  svgEl(
    'line',
    {
      x1: -640,
      y1: 0,
      x2: 640,
      y2: 0,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    axisInner
  );
  svgText(
    t('b1.setup.axisLeft', '← Explicit human instructions'),
    {
      x: -640,
      y: 34,
      'text-anchor': 'start',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    axisInner
  );
  svgText(
    t('b1.setup.axisMid', 'Judge by what runs under the hood'),
    {
      x: 0,
      y: 34,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 17,
      'font-weight': 600,
    },
    axisInner
  );
  svgText(
    t('b1.setup.axisRight', 'Inferred from data →'),
    {
      x: 640,
      y: 34,
      'text-anchor': 'end',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
    },
    axisInner
  );

  let tl: gsap.core.Timeline | null = null;

  const replay = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-3.1-setup'));

    gsap.set(headerInner, { opacity: 0, y: 18 });
    gsap.set(railPath, { strokeDashoffset: railPath.getTotalLength() });
    gsap.set(boundaryInner, { opacity: 0 });
    gsap.set(nodeInners, { opacity: 0, y: 20, scale: 0.92, transformOrigin: '0px 0px' });
    gsap.set(axisInner, { opacity: 0, y: 12 });

    tl = gsap.timeline();
    tl.to(headerInner, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' })
      .to(railPath, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, '-=0.2')
      .to(
        nodeInners,
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.5,
          stagger: 0.12,
          ease: 'back.out(1.4)',
        },
        '-=0.35'
      )
      .to(boundaryInner, { opacity: 1, duration: 0.45, ease: 'power2.out' }, '-=0.3')
      .to(axisInner, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, '-=0.15');
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      g.remove();
    },
  };
}

// ── Variant B: Nested Rings + Not AI Outside ─────────────────────────────────

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // Subtle top-left title block
  const titleWrap = svgEl('g', { transform: 'translate(200, 175)' }, g);
  const titleInner = svgEl('g', { opacity: 0 }, titleWrap);
  svgText(
    t('part.kicker', 'CHAPTER 01 · PART 1.3'),
    {
      x: 0,
      y: -26,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
      'letter-spacing': '0.14em',
    },
    titleInner
  );
  svgText(
    t('b1.title', '"AI or Not?" Categorization Lab'),
    {
      x: 0,
      y: 18,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 40,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    titleInner
  );

  // Left: Outside AI island ("Not AI · Ordinary Software") at (410, 560)
  const notAiWrap = svgEl('g', { transform: 'translate(410, 560)' }, g);
  const notAiInner = svgEl('g', { opacity: 0 }, notAiWrap);
  svgEl(
    'rect',
    {
      x: -185,
      y: -150,
      width: 370,
      height: 300,
      rx: 28,
      fill: '#F8F8FA',
      stroke: colors.borderStrong,
      'stroke-width': 2,
    },
    notAiInner
  );
  const notAiBadgeWrap = svgEl('g', { transform: 'translate(0, -56)' }, notAiInner);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 34, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2 },
    notAiBadgeWrap
  );
  svgEl('circle', { cx: 0, cy: 0, r: 28, fill: '#F5F5F7' }, notAiBadgeWrap);
  const notAiIconG = svgEl('g', { transform: 'scale(0.95)' }, notAiBadgeWrap);
  drawZoneIcon(notAiIconG, 'not-ai', colors.textMuted);
  svgText(
    t('b1.zone.notAi', 'Not AI · Ordinary Software').split('·')[0].trim(),
    {
      x: 0,
      y: 26,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    notAiInner
  );
  svgText(
    t('b1.setup.ordinarySub', 'Ordinary Software'),
    {
      x: 0,
      y: 62,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 500,
    },
    notAiInner
  );
  svgText(
    t('b1.setup.hint.not-ai', 'Fixed deterministic rules'),
    {
      x: 0,
      y: 102,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14,
    },
    notAiInner
  );

  // Dividing dashed vertical line at x = 675
  const divWrap = svgEl('g', { transform: 'translate(675, 560)' }, g);
  const divInner = svgEl('g', { opacity: 0 }, divWrap);
  svgEl(
    'line',
    {
      x1: 0,
      y1: -280,
      x2: 0,
      y2: 280,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-dasharray': '8 8',
    },
    divInner
  );

  // Right: Nested 4-ring AI family centered around (1190, 560)
  const ringsWrap = svgEl('g', { transform: 'translate(1190, 560)' }, g);

  const ringSpecs: {
    id: ZoneVisualId;
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    fill: string;
    stroke: string;
    sw: number;
    label: string;
    labelX: number;
    labelY: number;
    labelColor: string;
    fontSize: number;
    badgeX: number;
    badgeY: number;
  }[] = [
    {
      id: 'symbolic',
      cx: 0,
      cy: 0,
      rx: 430,
      ry: 315,
      fill: '#FAFAFC',
      stroke: colors.textPrimary,
      sw: 2.2,
      label: t('b1.zone.symbolic', 'Symbolic AI'),
      labelX: 0,
      labelY: -252,
      labelColor: colors.textPrimary,
      fontSize: 25,
      badgeX: -368,
      badgeY: 0,
    },
    {
      id: 'ml',
      cx: 34,
      cy: 30,
      rx: 340,
      ry: 240,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      sw: 2.6,
      label: t('b1.zone.ml', 'Machine Learning'),
      labelX: 34,
      labelY: -158,
      labelColor: colors.cobalt,
      fontSize: 25,
      badgeX: -245,
      badgeY: 30,
    },
    {
      id: 'dl',
      cx: 62,
      cy: 58,
      rx: 246,
      ry: 168,
      fill: colors.violetSoft,
      stroke: colors.violet,
      sw: 2.6,
      label: t('b1.zone.dl', 'Deep Learning'),
      labelX: 62,
      labelY: -62,
      labelColor: colors.violet,
      fontSize: 24,
      badgeX: -122,
      badgeY: 58,
    },
    {
      id: 'genai',
      cx: 88,
      cy: 92,
      rx: 148,
      ry: 92,
      fill: colors.tealSoft,
      stroke: colors.teal,
      sw: 2.8,
      label: t('b1.zone.genai', 'Generative AI'),
      labelX: 88,
      labelY: 128,
      labelColor: colors.teal,
      fontSize: 24,
      badgeX: 88,
      badgeY: 62,
    },
  ];

  const ringGroups: {
    fill: SVGElement;
    stroke: SVGGeometryElement;
    label: SVGTextElement;
    badgeInner: SVGGElement;
  }[] = [];

  for (const r of ringSpecs) {
    const rGroup = svgEl('g', {}, ringsWrap);
    const fillEl = svgEl(
      'ellipse',
      { cx: r.cx, cy: r.cy, rx: r.rx, ry: r.ry, fill: r.fill, opacity: 0 },
      rGroup
    );
    const strokeEl = svgEl(
      'ellipse',
      {
        cx: r.cx,
        cy: r.cy,
        rx: r.rx,
        ry: r.ry,
        fill: 'none',
        stroke: r.stroke,
        'stroke-width': r.sw,
      },
      rGroup
    );
    prepStrokeDraw(strokeEl);
    const labelEl = svgText(
      r.label,
      {
        x: r.labelX,
        y: r.labelY,
        'text-anchor': 'middle',
        fill: r.labelColor,
        'font-family': fonts.display,
        'font-size': r.fontSize,
        'font-weight': 700,
        'letter-spacing': '-0.02em',
        opacity: 0,
      },
      rGroup
    );

    // Unmistakable mechanism emblem medallion inside each ring
    const badgeWrap = svgEl('g', { transform: `translate(${r.badgeX}, ${r.badgeY})` }, rGroup);
    const badgeInner = svgEl('g', { opacity: 0 }, badgeWrap);
    svgEl(
      'circle',
      { cx: 0, cy: 0, r: 30, fill: '#FFFFFF', stroke: r.stroke, 'stroke-width': 2 },
      badgeInner
    );
    svgEl('circle', { cx: 0, cy: 0, r: 24, fill: r.fill }, badgeInner);
    const badgeIconG = svgEl('g', { transform: 'scale(0.86)' }, badgeInner);
    drawZoneIcon(badgeIconG, r.id, r.stroke);

    ringGroups.push({ fill: fillEl, stroke: strokeEl, label: labelEl, badgeInner });
  }

  // Bottom prompt tagline with 5-zone color legend dots
  const footWrap = svgEl('g', { transform: 'translate(960, 934)' }, g);
  const footInner = svgEl('g', { opacity: 0 }, footWrap);
  ZONES.forEach((z, idx) => {
    svgEl(
      'circle',
      {
        cx: (idx - 2) * 22,
        cy: -26,
        r: 4.5,
        fill: idx === 0 ? '#FFFFFF' : z.accent,
        stroke: z.accent,
        'stroke-width': idx === 0 ? 1.8 : 0,
      },
      footInner
    );
  });
  svgText(
    t('b1.setup.prompt', '5 zones · 11 everyday systems · sort by mechanism, not hype'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    footInner
  );

  let tl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    tl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(g.querySelectorAll('*'));
  };

  const resetVisuals = (showTitleBase: boolean) => {
    gsap.set(titleInner, { opacity: showTitleBase ? 1 : 0, y: showTitleBase ? 0 : 14 });
    gsap.set(notAiInner, { opacity: 0, x: -24 });
    gsap.set(divInner, { opacity: 0 });
    gsap.set(footInner, { opacity: 0, y: 10 });
    for (const rg of ringGroups) {
      gsap.set(rg.fill, { opacity: 0 });
      gsap.set(rg.stroke, { strokeDashoffset: rg.stroke.getTotalLength() });
      gsap.set(rg.label, { opacity: 0, y: 8 });
      gsap.set(rg.badgeInner, { opacity: 0, scale: 0.72, transformOrigin: '0px 0px' });
    }
  };

  const revealRing = (idx: number): gsap.core.Timeline => {
    const rg = ringGroups[idx];
    const pTl = gsap.timeline();
    pTl
      .to(rg.stroke, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 0)
      .to(rg.fill, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.22)
      .to(rg.badgeInner, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.6)' }, 0.24)
      .to(rg.label, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.28);
    phaseTls.push(pTl);
    ctx.trackAnim?.(pTl);
    return pTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-3.1-setup'));
    resetVisuals(false);

    tl = gsap.timeline();
    tl.to(titleInner, { opacity: 1, y: 0, duration: 0.48, ease: 'power3.out' })
      .to(notAiInner, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, '-=0.2')
      .to(divInner, { opacity: 1, duration: 0.35, ease: 'power2.out' }, '-=0.25');

    ringGroups.forEach((rg, idx) => {
      const offset = idx === 0 ? '-=0.15' : '-=0.28';
      tl!.to(rg.stroke, { strokeDashoffset: 0, duration: 0.58, ease: 'power2.inOut' }, offset)
        .to(rg.fill, { opacity: 1, duration: 0.4, ease: 'power2.out' }, '-=0.35')
        .to(rg.badgeInner, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.6)' }, '-=0.32')
        .to(rg.label, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, '-=0.28');
    });

    tl.to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '-=0.1');
    ctx.trackAnim?.(tl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'intro') {
        const pTl = gsap.timeline();
        pTl.fromTo(titleInner, { opacity: 0.3, y: 12 }, { opacity: 1, y: 0, duration: 0.48, ease: 'power3.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'notAi') {
        const pTl = gsap.timeline();
        pTl
          .to(notAiInner, { opacity: 1, x: 0, duration: 0.48, ease: 'power3.out' }, 0)
          .to(divInner, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.25);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'symbolic') return revealRing(0);
      if (phase === 'ml') return revealRing(1);
      if (phase === 'dl') return revealRing(2);
      if (phase === 'genai') return revealRing(3);
      if (phase === 'prompt') {
        const pTl = gsap.timeline();
        pTl.to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      killAll();
      g.remove();
    },
  };
}

export const s1SetupZones: SlicePrototype = {
  id: 'ch01-b31-s1-setup-zones',
  beatCode: '3.1',
  order: 1,
  title: 'The 5-Zone Capstone Map',
  subtitle: 'Introduce the 5 Part 1.2 zones before the 11-card categorization lab begins.',
  cueIds: ['ch01-3.1-setup'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Spectrum Rail',
      summary: '5-zone horizontal spine from Not AI across the AI boundary to Generative AI.',
    },
    {
      id: 'b',
      label: 'B · Nested Rings',
      summary: 'Not AI island on the left beside the nested AI ⊃ ML ⊃ DL ⊃ GenAI map.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
