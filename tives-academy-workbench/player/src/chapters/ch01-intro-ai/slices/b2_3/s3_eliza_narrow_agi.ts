import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;
const CUE_ELIZA = 'ch01-2.3-eliza';
const CUE_NARROW_AGI = 'ch01-2.3-narrow-vs-agi';

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT A — Sequential Video Flow (ELIZA → Quote → Narrow vs. AGI)
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's3-eliza-agi-a' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // ── Act 1: 1966 ELIZA Monochrome Terminal Exchange (center stage) ──────────
  const act1Anchor = svgEl('g', { transform: 'translate(960, 490)' }, layer);
  const act1G = svgEl('g', { opacity: 0 }, act1Anchor);

  svgText(
    ctx.t('b3.eliza.title', 'ELIZA (1966) · Joseph Weizenbaum, MIT').toUpperCase(),
    {
      x: 0,
      y: -190,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    act1G
  );

  // Minimalist monochrome terminal frame (thin hairline border, pure white interior)
  svgEl(
    'rect',
    {
      x: -440,
      y: -152,
      width: 880,
      height: 280,
      rx: 14,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
    },
    act1G
  );

  // Subtle top bar dots inside terminal
  svgEl(
    'line',
    {
      x1: -440,
      y1: -112,
      x2: 440,
      y2: -112,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    act1G
  );
  for (const dx of [384, 402, 420]) {
    svgEl(
      'circle',
      { cx: dx, cy: -132, r: 4, fill: 'none', stroke: colors.borderStrong, 'stroke-width': 1.3 },
      act1G
    );
  }
  svgText(
    ctx.t('b3.eliza.termHeader', 'MAC TIME-SHARING · DOCTOR SCRIPT (1966)'),
    {
      x: -412,
      y: -127,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.07em',
    },
    act1G
  );

  const userLine = svgText(
    '',
    {
      x: -404,
      y: -48,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
    },
    act1G
  );
  const elizaLine = svgText(
    '',
    {
      x: -404,
      y: 26,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 500,
    },
    act1G
  );

  // Keyword-mirroring swap arrows showing shallow 1966 pattern echoing ("I'm" -> "Why are you", "my" -> "your")
  const mirrorG = svgEl('g', { opacity: 0 }, act1G);
  // Bracket under "I'm" and arrow down to "Why are you"
  svgEl(
    'line',
    { x1: -374, y1: -38, x2: -324, y2: -38, stroke: colors.cobalt, 'stroke-width': 2.2, 'stroke-linecap': 'round' },
    mirrorG
  );
  svgEl(
    'path',
    {
      d: 'M -349 -36 Q -346 -6 -292 0',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-dasharray': '4 4',
      'stroke-linecap': 'round',
    },
    mirrorG
  );
  svgEl(
    'path',
    {
      d: 'M -299 -5 L -290 0 L -298 6',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    mirrorG
  );
  // Bracket under "my work" and arrow down to "your work"
  svgEl(
    'line',
    { x1: -76, y1: -38, x2: 34, y2: -38, stroke: colors.borderStrong, 'stroke-width': 2, 'stroke-linecap': 'round' },
    mirrorG
  );
  svgEl(
    'path',
    {
      d: 'M -20 -36 Q 48 -14 146 0',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-dasharray': '4 4',
      'stroke-linecap': 'round',
    },
    mirrorG
  );
  svgEl(
    'path',
    {
      d: 'M 139 -5 L 148 0 L 140 6',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    mirrorG
  );

  // Subtle rule-rearrangement note at bottom of terminal
  const ruleG = svgEl('g', { opacity: 0 }, act1G);
  svgEl(
    'line',
    { x1: -404, y1: 68, x2: 404, y2: 68, stroke: colors.border, 'stroke-width': 1.2 },
    ruleG
  );
  svgText(
    ctx.t('b3.eliza.ruleNote', 'Symbolic rule: "I\'m [X]"  →  "Why are you [X]?" · Zero understanding'),
    {
      x: -404,
      y: 102,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
    },
    ruleG
  );

  // Caption beneath terminal: The ELIZA Effect
  const elizaEffectText = svgText(
    ctx.t('b3.eliza.effectLine', 'The ELIZA effect — human brains automatically project mind onto fluent text.'),
    {
      x: 0,
      y: 186,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 500,
      opacity: 0,
    },
    act1G
  );

  // ── Act 2: "Competence without comprehension" (starts center, glides up to header) ──
  const quoteAnchor = svgEl('g', { transform: 'translate(960, 500)' }, layer);
  const quoteG = svgEl('g', { opacity: 0 }, quoteAnchor);

  svgText(
    ctx.t('b3.mitchell.quote', '“Competence without comprehension.”'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 56,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    quoteG
  );

  svgText(
    ctx.t(
      'b3.eliza.citation',
      'Weizenbaum (1966), Communications of the ACM · Mitchell (2019), competence without comprehension'
    ),
    {
      x: 0,
      y: 52,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 500,
    },
    quoteG
  );

  // ── Act 3: Narrow AI vs. General AI (AGI) on open white space ──────────────
  const act3Anchor = svgEl('g', { transform: 'translate(0, 0)' }, layer);
  const act3G = svgEl('g', { opacity: 0 }, act3Anchor);

  // Center vertical hairline divider
  const midDivider = svgEl(
    'line',
    {
      x1: 960,
      y1: 396,
      x2: 960,
      y2: 904,
      stroke: colors.border,
      'stroke-width': 1.6,
    },
    act3G
  );
  const midDivLen = prepStrokeDraw(midDivider);

  // Left Column: Narrow AI (x: 220..900)
  const narrowAnchor = svgEl('g', { transform: 'translate(220, 424)' }, act3G);
  const narrowG = svgEl('g', { opacity: 0 }, narrowAnchor);

  // Solid cobalt anchor dot + status tag
  svgEl('circle', { cx: 10, cy: -6, r: 8, fill: colors.cobalt }, narrowG);
  svgText(
    ctx.t('b3.narrow.badge', 'EVERY REAL AI TODAY'),
    {
      x: 32,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 700,
      'letter-spacing': '0.09em',
    },
    narrowG
  );

  svgText(
    ctx.t('b3.narrow.title', 'Narrow AI'),
    {
      x: 0,
      y: 62,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 46,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    narrowG
  );

  // Isolated Sharp-Walled Specialist Islands (y: 108..356)
  const narrowSpecs = [
    {
      cx: 88,
      cy: 174,
      r: 56,
      label: ctx.t('b3.narrow.ex1', 'Chess'),
      accent: false,
      glyph: 'chess' as const,
    },
    {
      cx: 262,
      cy: 156,
      r: 62,
      label: ctx.t('b3.narrow.ex2', 'Spam Filters'),
      accent: false,
      glyph: 'spam' as const,
    },
    {
      cx: 176,
      cy: 294,
      r: 62,
      label: ctx.t('b3.narrow.ex3', 'Photo Search'),
      accent: false,
      glyph: 'photo' as const,
    },
    {
      cx: 472,
      cy: 232,
      r: 86,
      label: ctx.t('b3.narrow.ex4', 'Frontier LLMs'),
      accent: true,
      glyph: 'llm' as const,
    },
  ];

  // Quiet disconnection gap markers between islands (signaling no cross-domain transfer)
  const narrowBarriers = svgEl('g', { opacity: 0 }, narrowG);
  for (const [bx, by] of [
    [172, 166],
    [224, 232],
    [352, 198],
    [328, 286],
  ]) {
    svgEl(
      'path',
      {
        d: `M ${bx - 4} ${by - 4} L ${bx + 4} ${by + 4} M ${bx + 4} ${by - 4} L ${bx - 4} ${by + 4}`,
        fill: 'none',
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
      },
      narrowBarriers
    );
  }

  const narrowIslands: SVGGElement[] = [];
  let llmIslandG: SVGGElement | null = null;
  narrowSpecs.forEach((isl) => {
    const a = svgEl('g', { transform: `translate(${isl.cx}, ${isl.cy})` }, narrowG);
    const inner = svgEl('g', {}, a);
    if (isl.accent) {
      llmIslandG = inner;
      // Subtle outer boundary halo showing Frontier LLMs are larger, yet still bounded
      svgEl(
        'circle',
        {
          cx: 0,
          cy: 0,
          r: isl.r + 8,
          fill: 'none',
          stroke: colors.cobalt,
          'stroke-width': 1.2,
          opacity: 0.24,
        },
        inner
      );
    }
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: isl.r,
        fill: isl.accent ? colors.cobaltSoft : '#FFFFFF',
        stroke: isl.accent ? colors.cobalt : colors.textPrimary,
        'stroke-width': isl.accent ? 2.6 : 1.9,
      },
      inner
    );

    // Minimalist geometric glyph inside each specialist island
    const gStroke = isl.accent ? colors.cobalt : colors.textMuted;
    if (isl.glyph === 'chess') {
      // Minimal rook / crown silhouette
      svgEl(
        'path',
        {
          d: 'M -9 -8 L -9 -22 L -5 -22 L -5 -18 L -2 -18 L -2 -22 L 2 -22 L 2 -18 L 5 -18 L 5 -22 L 9 -22 L 9 -8 Z M -11 -8 L 11 -8',
          fill: 'none',
          stroke: gStroke,
          'stroke-width': 1.7,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        },
        inner
      );
    } else if (isl.glyph === 'spam') {
      // Minimal envelope glyph
      svgEl(
        'rect',
        {
          x: -11,
          y: -23,
          width: 22,
          height: 15,
          rx: 2.5,
          fill: 'none',
          stroke: gStroke,
          'stroke-width': 1.7,
        },
        inner
      );
      svgEl(
        'path',
        {
          d: 'M -10 -22 L 0 -14 L 10 -22',
          fill: 'none',
          stroke: gStroke,
          'stroke-width': 1.6,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        inner
      );
    } else if (isl.glyph === 'photo') {
      // Minimal viewfinder / mountain frame glyph
      svgEl(
        'rect',
        {
          x: -11,
          y: -24,
          width: 22,
          height: 16,
          rx: 2.5,
          fill: 'none',
          stroke: gStroke,
          'stroke-width': 1.7,
        },
        inner
      );
      svgEl(
        'path',
        {
          d: 'M -8 -11 L -2 -17 L 3 -12 L 6 -15 L 9 -11',
          fill: 'none',
          stroke: gStroke,
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        inner
      );
      svgEl('circle', { cx: -5, cy: -20, r: 1.5, fill: gStroke }, inner);
    } else if (isl.glyph === 'llm') {
      // Minimal ranked-token bars glyph (echoes Beats 2.2 & 2.3)
      svgEl(
        'path',
        {
          d: 'M -16 -26 L 16 -26 M -16 -19 L 7 -19 M -16 -12 L -2 -12',
          fill: 'none',
          stroke: colors.cobalt,
          'stroke-width': 2.6,
          'stroke-linecap': 'round',
        },
        inner
      );
    }

    svgText(
      isl.label,
      {
        x: 0,
        y: isl.accent ? 14 : 13,
        'text-anchor': 'middle',
        fill: isl.accent ? colors.cobalt : colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': isl.accent ? 15.5 : 13,
        'font-weight': 700,
      },
      inner
    );
    narrowIslands.push(inner);
  });

  svgText(
    ctx.t('b3.narrow.descLine1', 'Strong inside learned patterns;'),
    {
      x: 0,
      y: 404,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 500,
    },
    narrowG
  );
  svgText(
    ctx.t('b3.narrow.descLine2', 'fragile the moment reality steps outside them.'),
    {
      x: 0,
      y: 440,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 400,
    },
    narrowG
  );

  // Right Column: General AI (AGI) (x: 1040..1720)
  const agiAnchor = svgEl('g', { transform: 'translate(1040, 424)' }, act3G);
  const agiG = svgEl('g', { opacity: 0 }, agiAnchor);

  // Hollow dashed ring + hypothetical tag
  svgEl(
    'circle',
    {
      cx: 10,
      cy: -6,
      r: 8,
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2,
      'stroke-dasharray': '3 3',
    },
    agiG
  );
  svgText(
    ctx.t('b3.agi.badge', 'STILL HYPOTHETICAL'),
    {
      x: 32,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 700,
      'letter-spacing': '0.09em',
    },
    agiG
  );

  svgText(
    ctx.t('b3.agi.title', 'General AI (AGI)'),
    {
      x: 0,
      y: 62,
      fill: colors.textMuted,
      'font-family': fonts.display,
      'font-size': 46,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    agiG
  );

  // Open Interconnected Dashed Horizon Constellation (centered at 196, 232) — cleanly hollow/dashed = hypothetical
  const agiFieldAnchor = svgEl('g', { transform: 'translate(196, 232)' }, agiG);
  const horizonRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 116,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.2,
      'stroke-dasharray': '7 8',
    },
    agiFieldAnchor
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 68,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 6',
    },
    agiFieldAnchor
  );

  const agiConstellationPts = [
    { x: -74, y: -52 },
    { x: 78, y: -46 },
    { x: 92, y: 36 },
    { x: -10, y: 84 },
    { x: -86, y: 34 },
  ];

  // Interconnected dashed cross-domain web
  const agiBridgesG = svgEl('g', { opacity: 0 }, agiFieldAnchor);
  for (let i = 0; i < agiConstellationPts.length; i++) {
    const p1 = agiConstellationPts[i];
    // Connect each node to the center core
    svgEl(
      'line',
      {
        x1: 0,
        y1: 0,
        x2: p1.x,
        y2: p1.y,
        stroke: colors.borderStrong,
        'stroke-width': 1.4,
        'stroke-dasharray': '4 5',
        opacity: 0.72,
      },
      agiBridgesG
    );
    // Connect adjacent perimeter nodes
    const p2 = agiConstellationPts[(i + 1) % agiConstellationPts.length];
    svgEl(
      'line',
      {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        stroke: colors.border,
        'stroke-width': 1.3,
        'stroke-dasharray': '4 5',
      },
      agiBridgesG
    );
  }

  // Hollow dashed center core + perimeter domain nodes (all unfilled to signal unbuilt/hypothetical)
  const agiNodesG = svgEl('g', { opacity: 0 }, agiFieldAnchor);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 16,
      fill: '#FFFFFF',
      stroke: colors.textSubtle,
      'stroke-width': 1.8,
      'stroke-dasharray': '3 3',
    },
    agiNodesG
  );
  for (const pt of agiConstellationPts) {
    svgEl(
      'circle',
      {
        cx: pt.x,
        cy: pt.y,
        r: 9.5,
        fill: '#FFFFFF',
        stroke: colors.textSubtle,
        'stroke-width': 1.8,
        'stroke-dasharray': '3 3',
      },
      agiNodesG
    );
  }

  svgText(
    ctx.t('b3.agi.horizonTag', 'Open world · unbuilt'),
    {
      x: 344,
      y: 238,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
    },
    agiG
  );

  svgText(
    ctx.t('b3.agi.descLine1', 'Flexible, real understanding across'),
    {
      x: 0,
      y: 404,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 500,
    },
    agiG
  );
  svgText(
    ctx.t('b3.agi.descLine2', 'unfamiliar worlds — like a human.'),
    {
      x: 0,
      y: 440,
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 400,
    },
    agiG
  );

  let narrowTl: gsap.core.Timeline | null = null;
  let spinTween: gsap.core.Tween | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    narrowTl?.kill();
    spinTween?.kill();
    tl = null;
    narrowTl = null;
    spinTween = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(layer.querySelectorAll('*'));
  };

  const startHorizonSpin = () => {
    spinTween?.kill();
    spinTween = gsap.to(horizonRing, {
      rotation: 360,
      transformOrigin: '50% 50%',
      duration: 28,
      repeat: -1,
      ease: 'none',
    });
    ctx.trackAnim?.(spinTween);
  };

  const playNarrowAgiPhase = () => {
    narrowTl?.kill();
    gsap.set(narrowIslands, { opacity: 0, scale: 0.84, transformOrigin: '50% 50%' });
    gsap.set([narrowBarriers, agiBridgesG, agiNodesG], { opacity: 0 });
    gsap.set(agiNodesG, { scale: 0.88, transformOrigin: '50% 50%' });
    narrowTl = gsap.timeline();
    narrowTl
      .to(quoteG, { y: -288, scale: 0.72, duration: 0.65, ease: 'power3.inOut' }, 0.05)
      .to(act3G, { opacity: 1, duration: 0.1 }, '<0.2')
      .to(midDivider, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, '<0.1')
      .to(narrowG, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '<0.12')
      .to(
        narrowIslands,
        { opacity: 1, scale: 1, duration: 0.42, stagger: 0.08, ease: 'back.out(1.45)' },
        '<0.1'
      )
      .to(narrowBarriers, { opacity: 0.72, duration: 0.35 }, '<0.25')
      .to(agiG, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, '<0.12')
      .to(agiNodesG, { opacity: 1, scale: 1, duration: 0.45, ease: 'power2.out' }, '<0.12')
      .to(agiBridgesG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, '<0.14');
    ctx.trackAnim?.(narrowTl);
    startHorizonSpin();
    return narrowTl;
  };

  const snap = () => {
    killAll();
    gsap.set([act1G, ruleG, mirrorG, elizaEffectText, quoteG], { opacity: 0 });
    gsap.set(act3Anchor, { y: -70 });
    gsap.set(act3G, { opacity: 1 });
    gsap.set(narrowG, { opacity: 1, y: 0 });
    gsap.set(narrowIslands, { opacity: 1, scale: 1, transformOrigin: '50% 50%' });
    gsap.set(narrowBarriers, { opacity: 0.72 });
    gsap.set(agiG, { opacity: 0, y: 16 });
    gsap.set([agiBridgesG, agiNodesG], { opacity: 0 });
    gsap.set(agiNodesG, { scale: 0.88, transformOrigin: '50% 50%' });
    gsap.set(horizonRing, { rotation: 0 });
    midDivider.style.strokeDashoffset = '0';
  };

  const play = () => {
    killAll();
    ctx.setCaption(ctx.getCueText(CUE_ELIZA));

    gsap.set(act3Anchor, { y: 0 });
    gsap.set([act1G, ruleG, mirrorG, elizaEffectText, quoteG, act3G, narrowG, agiG, narrowBarriers, agiBridgesG, agiNodesG], {
      opacity: 0,
    });
    gsap.set(act1G, { y: 12 });
    gsap.set(quoteG, { y: 14, scale: 1, transformOrigin: '50% 50%' });
    gsap.set([narrowG, agiG], { y: 16 });
    gsap.set(narrowIslands, { opacity: 0, scale: 0.84, transformOrigin: '50% 50%' });
    gsap.set(agiNodesG, { scale: 0.88, transformOrigin: '50% 50%' });
    gsap.set(horizonRing, { rotation: 0 });
    midDivider.style.strokeDashoffset = `${midDivLen}`;

    userLine.textContent = '';
    elizaLine.textContent = '';

    const uStr = "> I'm stressed about my work.";
    const eStr = 'ELIZA: Why are you stressed about your work?';
    const p = { u: 0, e: 0 };

    tl = gsap.timeline();

    // Act 1: ELIZA exchange + keyword-mirroring swap arrows
    tl.to(act1G, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' })
      .to(p, {
        u: uStr.length,
        duration: 0.7,
        ease: 'none',
        onUpdate: () => {
          userLine.textContent = uStr.slice(0, Math.round(p.u));
        },
      })
      .to(
        p,
        {
          e: eStr.length,
          duration: 0.85,
          ease: 'none',
          onUpdate: () => {
            elizaLine.textContent = eStr.slice(0, Math.round(p.e));
          },
        },
        '+=0.2'
      )
      .to(mirrorG, { opacity: 1, duration: 0.4, ease: 'power2.out' }, '+=0.1')
      .to(ruleG, { opacity: 1, duration: 0.4 }, '<0.12')
      .to(elizaEffectText, { opacity: 1, duration: 0.4 }, '<0.15');

    // Act 2: Transition smoothly to "Competence without comprehension"
    tl.to(act1G, { opacity: 0, y: -22, duration: 0.5, ease: 'power2.in' }, '+=3.2')
      .to(quoteG, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, '+=0.1');
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.call(
        () => {
          ctx.setCaption(ctx.getCueText(CUE_NARROW_AGI));
          playNarrowAgiPhase();
        },
        undefined,
        '+=1.1'
      );
    }
  };

  const playNarrowAgiDirect = () => {
    killAll();
    ctx.setCaption(ctx.getCueText(CUE_NARROW_AGI));

    gsap.set([act1G, ruleG, mirrorG, elizaEffectText, quoteG], { opacity: 0 });
    gsap.set(act3Anchor, { y: -70 });
    gsap.set([act3G, narrowG, agiG, narrowBarriers, agiBridgesG, agiNodesG], { opacity: 0 });
    gsap.set([narrowG, agiG], { y: 16 });
    gsap.set(narrowIslands, { opacity: 0, scale: 0.84, transformOrigin: '50% 50%' });
    gsap.set(agiNodesG, { scale: 0.88, transformOrigin: '50% 50%' });
    gsap.set(horizonRing, { rotation: 0 });
    midDivider.style.strokeDashoffset = `${midDivLen}`;

    narrowTl = gsap.timeline();
    narrowTl
      .to(act3G, { opacity: 1, duration: 0.1 }, 0.1)
      .to(midDivider, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, 0.18)
      .to(narrowG, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0.25)
      .to(
        narrowIslands,
        { opacity: 1, scale: 1, duration: 0.42, stagger: 0.08, ease: 'back.out(1.45)' },
        0.34
      )
      .to(narrowBarriers, { opacity: 0.72, duration: 0.35 }, 0.62)
      .to(agiG, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0.48)
      .to(agiNodesG, { opacity: 1, scale: 1, duration: 0.45, ease: 'power2.out' }, 0.62)
      .to(agiBridgesG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0.74);
    ctx.trackAnim?.(narrowTl);
    startHorizonSpin();
    return narrowTl;
  };

  return {
    replay: play,
    snap,
    enterPhase(phase: string) {
      if (phase === 'narrow') {
        midDivider.style.strokeDashoffset = `${midDivLen}`;
        gsap.set(narrowIslands, { opacity: 0, scale: 0.84, transformOrigin: '50% 50%' });
        gsap.set(narrowBarriers, { opacity: 0 });
        const pTl = gsap.timeline();
        pTl
          .fromTo(narrowG, { opacity: 0.25, y: 14 }, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, 0)
          .to(midDivider, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.inOut' }, 0.12)
          .to(
            narrowIslands,
            { opacity: 1, scale: 1, duration: 0.44, stagger: 0.1, ease: 'back.out(1.45)' },
            0.16
          )
          .to(narrowBarriers, { opacity: 0.72, duration: 0.35, ease: 'power2.out' }, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'agi') {
        const pTl = gsap.timeline();
        pTl
          .to(agiG, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0)
          .to(agiNodesG, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.3)' }, 0.16)
          .to(agiBridgesG, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 0.32);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        startHorizonSpin();
        return pTl;
      }
      if (phase === 'close') {
        const pTl = gsap.timeline();
        pTl.to([narrowG, agiG], { opacity: 1, duration: 0.35 }, 0);
        if (llmIslandG) {
          pTl.to(llmIslandG, { scale: 1.045, duration: 0.28, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.08);
        }
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'narrowAgi') return playNarrowAgiPhase();
      if (phase === 'narrowAgiDirect') return playNarrowAgiDirect();
    },
    destroy() {
      killAll();
      layer.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT B — Dual Contrast (ELIZA Anchor → Narrow Specialists vs. AGI Horizon)
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's3-eliza-agi-b' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // ── Top Strip (y: 144..312): Compact ELIZA (1966) → Competence without Comprehension ──
  const topAnchor = svgEl('g', { transform: 'translate(190, 152)' }, layer);
  const topG = svgEl('g', { opacity: 0 }, topAnchor);

  // Left: Minimalist ELIZA snippet
  svgText(
    ctx.t('b3.eliza.title', 'ELIZA (1966) · Joseph Weizenbaum, MIT').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    topG
  );
  svgEl(
    'rect',
    {
      x: 0,
      y: 18,
      width: 620,
      height: 112,
      rx: 10,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    topG
  );
  svgText(
    ctx.t('b3.eliza.compactUser', '> I\'m stressed.'),
    {
      x: 24,
      y: 62,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 500,
    },
    topG
  );
  svgText(
    ctx.t('b3.eliza.compactBot', 'ELIZA: Why are you stressed?'),
    {
      x: 24,
      y: 102,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 21,
      'font-weight': 500,
    },
    topG
  );

  // Subtle connecting arrow
  const arrowPath = svgEl(
    'path',
    {
      d: 'M 648 74 L 744 74 M 734 65 L 745 74 L 734 83',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    topG
  );
  const arrowLen = prepStrokeDraw(arrowPath);

  // Right: Mitchell quote + scholarly citation
  const quoteRightG = svgEl('g', { opacity: 0 }, topG);
  svgText(
    ctx.t('b3.mitchell.quote', '“Competence without comprehension.”'),
    {
      x: 778,
      y: 68,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    quoteRightG
  );
  svgText(
    ctx.t('b3.eliza.citationShort', 'Weizenbaum (1966), CACM · Mitchell (2019)'),
    {
      x: 778,
      y: 108,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    quoteRightG
  );

  // Horizontal hairline separating top anchor from the spatial contrast
  const hDiv = svgEl(
    'line',
    { x1: 190, y1: 332, x2: 1730, y2: 332, stroke: colors.border, 'stroke-width': 1.5 },
    layer
  );
  const hDivLen = prepStrokeDraw(hDiv);

  // ── Left Visual World (x: 190..910, y: 380..910): Narrow AI Specialist Islands ──
  const leftAnchor = svgEl('g', { transform: 'translate(190, 384)' }, layer);
  const leftG = svgEl('g', { opacity: 0 }, leftAnchor);

  svgText(
    ctx.t('b3.narrow.title', 'Narrow AI'),
    {
      x: 0,
      y: 28,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 40,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    leftG
  );
  svgText(
    ctx.t('b3.narrow.badge', 'EVERY REAL AI TODAY'),
    {
      x: 218,
      y: 22,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    leftG
  );

  // 4 crisp isolated specialist circles (solid inside, clear walls outside)
  const islands = [
    { cx: 140, cy: 164, r: 64, label: ctx.t('b3.narrow.ex1', 'Chess'), accent: false },
    { cx: 340, cy: 142, r: 68, label: ctx.t('b3.narrow.ex2', 'Spam'), accent: false },
    { cx: 210, cy: 318, r: 68, label: ctx.t('b3.narrow.ex3', 'Vision'), accent: false },
    { cx: 454, cy: 286, r: 84, label: ctx.t('b3.narrow.ex4', 'LLMs'), accent: true },
  ];

  const islandGroups: SVGGElement[] = [];
  islands.forEach((isl) => {
    const a = svgEl('g', { transform: `translate(${isl.cx}, ${isl.cy})` }, leftG);
    const inner = svgEl('g', { opacity: 0 }, a);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: isl.r,
        fill: isl.accent ? colors.cobaltSoft : colors.surface,
        stroke: isl.accent ? colors.cobalt : colors.textPrimary,
        'stroke-width': isl.accent ? 2.6 : 1.8,
      },
      inner
    );
    svgText(
      isl.label,
      {
        x: 0,
        y: 7,
        'text-anchor': 'middle',
        fill: isl.accent ? colors.cobalt : colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': isl.accent ? 22 : 19,
        'font-weight': 700,
      },
      inner
    );
    islandGroups.push(inner);
  });

  svgText(
    ctx.t(
      'b3.narrow.desc',
      'High competence inside learned patterns; brittle outside them. Every real AI today.'
    ),
    {
      x: 0,
      y: 472,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    leftG
  );

  // Center vertical divider
  const vDiv = svgEl(
    'line',
    { x1: 960, y1: 380, x2: 960, y2: 880, stroke: colors.border, 'stroke-width': 1.5 },
    layer
  );
  const vDivLen = prepStrokeDraw(vDiv);

  // ── Right Visual World (x: 1030..1730, y: 380..910): General AI (AGI) Horizon ──
  const rightAnchor = svgEl('g', { transform: 'translate(1030, 384)' }, layer);
  const rightG = svgEl('g', { opacity: 0 }, rightAnchor);

  svgText(
    ctx.t('b3.agi.title', 'General AI (AGI)'),
    {
      x: 0,
      y: 28,
      fill: colors.textMuted,
      'font-family': fonts.display,
      'font-size': 40,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    rightG
  );
  svgText(
    ctx.t('b3.agi.badge', 'STILL HYPOTHETICAL'),
    {
      x: 334,
      y: 22,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    rightG
  );

  // Open unified dashed horizon field connecting domains
  const agiCenter = svgEl('g', { transform: 'translate(330, 240)' }, rightG);
  const agiOuter = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 152,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.2,
      'stroke-dasharray': '8 8',
    },
    agiCenter
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 86,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 6',
    },
    agiCenter
  );

  const agiNodes = [
    { x: -96, y: -56 },
    { x: 98, y: -48 },
    { x: -64, y: 86 },
    { x: 76, y: 74 },
  ];
  for (let i = 0; i < agiNodes.length; i++) {
    for (let j = i + 1; j < agiNodes.length; j++) {
      svgEl(
        'line',
        {
          x1: agiNodes[i].x,
          y1: agiNodes[i].y,
          x2: agiNodes[j].x,
          y2: agiNodes[j].y,
          stroke: colors.border,
          'stroke-width': 1.4,
          'stroke-dasharray': '4 5',
        },
        agiCenter
      );
    }
  }
  for (const n of agiNodes) {
    svgEl(
      'circle',
      {
        cx: n.x,
        cy: n.y,
        r: 7,
        fill: '#FFFFFF',
        stroke: colors.textSubtle,
        'stroke-width': 2,
      },
      agiCenter
    );
  }
  svgText(
    ctx.t('b3.agi.centerLabel', 'Grounded across worlds'),
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    agiCenter
  );

  svgText(
    ctx.t(
      'b3.agi.desc',
      'Flexible, grounded understanding across unfamiliar worlds. Still hypothetical.'
    ),
    {
      x: 0,
      y: 472,
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    rightG
  );

  const play = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText(CUE_ELIZA));

    gsap.set([topG, quoteRightG, leftG, rightG], { opacity: 0 });
    gsap.set(islandGroups, { opacity: 0, scale: 0.85, transformOrigin: '50% 50%' });
    arrowPath.style.strokeDashoffset = `${arrowLen}`;
    hDiv.style.strokeDashoffset = `${hDivLen}`;
    vDiv.style.strokeDashoffset = `${vDivLen}`;

    tl = gsap.timeline();
    tl.to(topG, { opacity: 1, duration: 0.45, ease: 'power2.out' })
      .to(arrowPath, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '+=0.15')
      .to(quoteRightG, { opacity: 1, duration: 0.45, ease: 'power2.out' }, '<0.15')
      .to(hDiv, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '+=0.25')
      .call(() => {
        ctx.setCaption(ctx.getCueText(CUE_NARROW_AGI));
      })
      .to(leftG, { opacity: 1, duration: 0.4 }, '<0.1')
      .to(
        islandGroups,
        {
          opacity: 1,
          scale: 1,
          duration: 0.45,
          stagger: 0.1,
          ease: 'back.out(1.4)',
        },
        '<0.1'
      )
      .to(vDiv, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '+=0.1')
      .to(rightG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, '<0.15')
      .to(
        agiOuter,
        {
          rotation: 360,
          transformOrigin: '50% 50%',
          duration: 34,
          repeat: -1,
          ease: 'none',
        },
        '<'
      );
  };

  return {
    replay: play,
    destroy() {
      tl?.kill();
      layer.remove();
    },
  };
}

// ── Export Slice Prototype ───────────────────────────────────────────────────

export const s3ElizaNarrowAgi: SlicePrototype = {
  id: 'ch01-b23-s3-eliza-narrow-agi',
  beatCode: '2.3',
  order: 3,
  title: 'ELIZA (1966) → Narrow AI vs. AGI',
  subtitle: 'Weizenbaum (1966) & Mitchell (2019) lead cleanly into Narrow AI vs. General AI (AGI).',
  cueIds: [CUE_ELIZA, CUE_NARROW_AGI],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Sequential Video Flow',
      summary: '3-act flow: monochrome 1966 ELIZA terminal → Mitchell quote → Narrow AI vs. General AI.',
    },
    {
      id: 'b',
      label: 'B · Specialists vs. Horizon',
      summary: 'ELIZA & Mitchell anchored at top above Narrow specialist islands vs. open AGI horizon.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
