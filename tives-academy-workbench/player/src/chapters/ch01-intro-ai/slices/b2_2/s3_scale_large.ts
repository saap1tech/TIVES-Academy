import gsap from 'gsap';
import { createSoftShadowDef, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';
import {
  BEAT22_DATA,
  createCursor,
  createEngineLoopIcon,
  createNeuralWebGlyph,
  createProbPanel,
  createScaleMeter,
  getTierCapture,
  layoutTokens,
  renderWrappedPrompt,
  type EngineLoopIconHandle,
} from './shared';

const { colors, fonts } = THEME;

const LARGE_SPOTLIGHTS = new Set(['vast', 'empty', 'concrete', 'basin', 'replaced', 'cracked', 'leaves']);

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const { svg, defs, root, uid, t, getCueText, setCaption } = ctx;
  const shadowId = `s3a-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const large = getTierCapture('large');
  const stageG = svgEl('g', {}, root);

  // Top bar: Kicker + Scale Meter
  const kickerOuter = svgEl('g', { transform: 'translate(190, 152)' }, stageG);
  const kickerInner = svgEl('g', { opacity: 0 }, kickerOuter);
  svgText(
    t('b2.title', 'Scaling Up Autocomplete').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    kickerInner
  );

  const scaleMeter = createScaleMeter({
    parent: stageG,
    x: 1290,
    y: 148,
    labels: {
      small: t('b2.scale.smallShort', '3B'),
      medium: t('b2.scale.medShort', '9B'),
      large: t('b2.scale.largeShort', '70B'),
    },
  });
  gsap.set(scaleMeter.outer, { opacity: 0 });

  // Prompt block (top-left)
  const promptOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const promptInner = svgEl('g', { opacity: 0 }, promptOuter);
  svgText(
    t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 190,
      y: 218,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    promptInner
  );

  const promptRes = renderWrappedPrompt({
    svg,
    parent: promptInner,
    text: BEAT22_DATA.prompt,
    x: 190,
    y: 262,
    maxWidth: 960,
    lineHeight: 40,
    fontSize: 25,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.teal,
    highlightSoft: colors.tealSoft,
  });

  const sepY = promptRes.endY + 28;
  const sepLine = svgEl(
    'line',
    {
      x1: 190,
      y1: sepY,
      x2: 1150,
      y2: sepY,
      stroke: colors.border,
      'stroke-width': 1.2,
      opacity: 0,
    },
    stageG
  );

  // Large 70B badge
  const badgeOuter = svgEl('g', { transform: `translate(190, ${sepY + 26})` }, stageG);
  const badgeInner = svgEl('g', { opacity: 0 }, badgeOuter);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 345,
      height: 36,
      rx: 18,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 1.3,
    },
    badgeInner
  );
  svgEl('circle', { cx: 18, cy: 18, r: 5, fill: colors.teal }, badgeInner);
  svgText(
    t('b2.tier.large', 'Large · 70B (Llama 3.3 70B)'),
    {
      x: 32,
      y: 23,
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    badgeInner
  );

  // Layout all real 70B tokens
  const streamStartY = sepY + 106;
  const laid = layoutTokens({
    svg,
    tokens: large.steps.map((s) => s.token),
    startX: 190,
    startY: streamStartY,
    maxWidth: 950,
    lineHeight: 44,
    fontFamily: fonts.ui,
    fontSize: 27,
    fontWeight: 500,
    spaceBeforeFirst: false,
  });

  const tokenInners: SVGGElement[] = [];
  const tokenTexts: SVGTextElement[] = [];
  const tokenHighlights: SVGRectElement[] = [];
  const tokenUnderlines: SVGLineElement[] = [];
  const tokenMeta: Array<{
    x: number;
    y: number;
    width: number;
    cleanWord: string;
    isSpotlight: boolean;
  }> = [];

  for (const tok of laid.tokens) {
    const cleanWord = tok.display.toLowerCase().replace(/[^a-z]/g, '');
    const isSpot = LARGE_SPOTLIGHTS.has(cleanWord);
    const outer = svgEl('g', { transform: `translate(${tok.x.toFixed(1)}, ${tok.y.toFixed(1)})` }, stageG);
    const inner = svgEl('g', { opacity: 0 }, outer);

    const hl = svgEl(
      'rect',
      {
        x: -4,
        y: -23,
        width: Math.max(10, tok.width + 8),
        height: 31,
        rx: 5,
        fill: colors.tealSoft,
        opacity: 0,
      },
      inner
    );

    const ul = svgEl(
      'line',
      {
        x1: 0,
        y1: 5,
        x2: tok.width.toFixed(1),
        y2: 5,
        stroke: colors.teal,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
        opacity: 0,
      },
      inner
    );

    const txt = svgText(
      tok.display,
      {
        x: 0,
        y: 0,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 27,
        'font-weight': isSpot ? 700 : 500,
      },
      inner
    );

    tokenInners.push(inner);
    tokenTexts.push(txt);
    tokenHighlights.push(hl);
    tokenUnderlines.push(ul);
    tokenMeta.push({ x: tok.x, y: tok.y, width: tok.width, cleanWord, isSpotlight: isSpot });
  }

  // World-model coherence arcs connecting "drained for repairs all summer" -> "empty" & "replaced"
  const emptyIdx = tokenMeta.findIndex((m) => m.cleanWord === 'empty');
  const replacedIdx = tokenMeta.findIndex((m) => m.cleanWord === 'replaced');
  const hlBox = promptRes.highlightBox ?? { x: 460, y: 240, width: 320, height: 30 };
  const anchorX = hlBox.x + hlBox.width * 0.45;
  const anchorY = hlBox.y + hlBox.height + 2;

  const buildCoherenceArc = (targetIdx: number): SVGPathElement | null => {
    if (targetIdx < 0) return null;
    const m = tokenMeta[targetIdx];
    const tx = m.x + m.width / 2;
    const ty = m.y - 25;
    const ctrlX = Math.min(anchorX, tx) - 45;
    const ctrlY = (anchorY + ty) / 2;
    return svgEl(
      'path',
      {
        d: `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${tx.toFixed(1)} ${ty.toFixed(1)}`,
        fill: 'none',
        stroke: colors.teal,
        'stroke-width': 1.8,
        opacity: 0,
        'pointer-events': 'none',
      },
      stageG
    );
  };

  const emptyArc = buildCoherenceArc(emptyIdx);
  const replacedArc = buildCoherenceArc(replacedIdx);

  // Live cursor (pure GSAP x/y)
  const startPos = tokenMeta[0] ?? { x: 190, y: streamStartY, width: 0 };
  const cursor = createCursor(stageG, 29, colors.teal);
  gsap.set(cursor.group, { x: startPos.x, y: startPos.y, opacity: 0 });

  // Right-hand ranked probability panel
  const panel = createProbPanel({
    parent: stageG,
    width: 510,
    rowCount: 5,
    rowHeight: 54,
    headerLabel: t('b2.panel.nextToken', 'Next-token odds'),
    compact: false,
    shadowFilterId: shadowId,
  });
  panel.outer.setAttribute('transform', 'translate(1220, 265)');
  gsap.set(panel.inner, { opacity: 0, y: 12 });

  // Signature probability callout pill beneath probability panel ("empty 98% · replaced 100%")
  const statOuter = svgEl('g', { transform: 'translate(1220, 620)' }, stageG);
  const statInner = svgEl('g', { opacity: 0 }, statOuter);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 510,
      height: 82,
      rx: 12,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 1.2,
    },
    statInner
  );
  svgText(
    t('b2.large.coherenceTitle', 'LONG-RANGE CONTEXT LOCKED'),
    {
      x: 20,
      y: 28,
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    statInner
  );
  svgText(
    t('b2.large.coherenceStats', 'empty 98%  ·  basin 69%  ·  replaced 100%'),
    {
      x: 20,
      y: 58,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    statInner
  );

  // Finale takeaway bar at bottom
  const footOuter = svgEl('g', { transform: 'translate(960, 912)' }, stageG);
  const footInner = svgEl('g', { opacity: 0 }, footOuter);
  svgEl(
    'rect',
    {
      x: -440,
      y: -26,
      width: 880,
      height: 50,
      rx: 25,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    footInner
  );
  svgText(
    t('b2.callout.sameEngine', 'Exact same next-token probability picker — only scale changed'),
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    footInner
  );

  let tl: gsap.core.Timeline | null = null;
  let blinkTween: gsap.core.Tween | null = null;

  const replay = () => {
    tl?.kill();
    blinkTween?.kill();

    setCaption(getCueText('ch01-2.2-large'));
    panel.clear();
    scaleMeter.setActive('medium', false);

    gsap.set([kickerInner, promptInner, badgeInner, statInner, footInner], { opacity: 0, y: 8 });
    gsap.set([scaleMeter.outer, sepLine], { opacity: 0 });
    gsap.set(panel.inner, { opacity: 0, y: 12 });
    gsap.set(tokenInners, { opacity: 0, y: 4 });
    gsap.set(tokenHighlights, { opacity: 0 });
    gsap.set(tokenUnderlines, { opacity: 0 });
    for (const txt of tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    if (emptyArc) {
      prepStrokeDraw(emptyArc);
      gsap.set(emptyArc, { opacity: 0 });
    }
    if (replacedArc) {
      prepStrokeDraw(replacedArc);
      gsap.set(replacedArc, { opacity: 0 });
    }

    gsap.set(cursor.group, { x: startPos.x, y: startPos.y, opacity: 0 });

    blinkTween = gsap.to(cursor.bar, {
      opacity: 0.15,
      duration: 0.45,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    tl = gsap.timeline();
    tl.to([kickerInner, scaleMeter.outer], { opacity: 1, y: 0, duration: 0.35 })
      .call(() => scaleMeter.setActive('large', true))
      .to(promptInner, { opacity: 1, y: 0, duration: 0.4 }, '-=0.1')
      .to([sepLine, badgeInner, panel.inner], { opacity: 1, y: 0, duration: 0.38, stagger: 0.06 }, '-=0.15')
      .to(cursor.group, { opacity: 1, duration: 0.2 }, '-=0.1');

    for (let i = 0; i < large.steps.length; i++) {
      const step = large.steps[i];
      const meta = tokenMeta[i];
      const spot = meta.isSpotlight;

      tl.call(() => {
        panel.setStep(step.top, colors.teal, colors.tealSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });

      if (spot) {
        tl.to({}, { duration: 0.28 });
        tl.call(() => panel.highlightPick(colors.teal, colors.tealSoft));
        tl.to({}, { duration: 0.36 });
      } else {
        tl.to({}, { duration: 0.05 });
      }

      tl.call(() => {
        if (spot) tokenTexts[i].setAttribute('fill', colors.teal);
      });
      tl.to(tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.16 : 0.05, ease: 'power2.out' });
      if (spot) {
        tl.to(tokenHighlights[i], { opacity: 1, duration: 0.16 }, '<');
        tl.to(tokenUnderlines[i], { opacity: 1, duration: 0.18 }, '<');
      }
      tl.to(cursor.group, { x: meta.x + meta.width + 3, y: meta.y, duration: spot ? 0.12 : 0.045 }, '<');

      if (i === emptyIdx && emptyArc) {
        tl.to(emptyArc, { opacity: 0.55, strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, '<');
        tl.to(emptyArc, { opacity: 0.18, duration: 0.6 }, '+=0.35');
      }
      if (i === replacedIdx && replacedArc) {
        tl.to(replacedArc, { opacity: 0.55, strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, '<');
        tl.to(replacedArc, { opacity: 0.18, duration: 0.6 }, '+=0.35');
      }
    }

    // Settle panel on "replaced" (100%) or "empty" (98%) so final frame is ultra-informative
    const emptyStep = large.steps.find((s) => s.token.trim() === 'empty');
    tl.call(() => {
      if (emptyStep) {
        panel.setStep(emptyStep.top, colors.teal, colors.tealSoft, { pickedIndex: 0 });
      }
    });
    tl.to(cursor.group, { opacity: 0, duration: 0.25 })
      .to(statInner, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, '-=0.1')
      .to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '+=0.1');
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      blinkTween?.kill();
      root.innerHTML = '';
    },
  };
}

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const { svg, defs, root, uid, t, getCueText, setCaption } = ctx;
  const shadowId = `s3b-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const large = getTierCapture('large');
  const stageG = svgEl('g', {}, root);

  // Left Column: Sculptural 3B -> 9B -> 70B Scale Ladder (x: 175..505)
  const ladderOuter = svgEl('g', { transform: 'translate(175, 165)' }, stageG);
  const ladderInner = svgEl('g', { opacity: 0 }, ladderOuter);

  svgText(
    t('b2.ladder.title', 'SCALE PROGRESSION').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    ladderInner
  );

  const ladderTiers: Array<{
    tier: 'small' | 'medium' | 'large';
    code: string;
    mult: string;
    name: string;
    excerpt: string;
    verdict: string;
    barW: number;
    color: string;
    soft: string;
    y: number;
    isHero: boolean;
  }> = [
    {
      tier: 'small',
      code: t('b2.scale.smallShort', '3B'),
      mult: '×1',
      name: t('b2.ladder.smallName', 'Llama 3.2 3B'),
      excerpt: '“…fish swimming in the murky water”',
      verdict: t('b2.ladder.smallTag', 'Forgets drained pool'),
      barW: 24,
      color: colors.rose,
      soft: colors.roseSoft,
      y: 52,
      isHero: false,
    },
    {
      tier: 'medium',
      code: t('b2.scale.medShort', '9B'),
      mult: '×3',
      name: t('b2.ladder.medName', 'Qwen 3.5 9B'),
      excerpt: '“…green algae and floating debris”',
      verdict: t('b2.ladder.medTag', 'Water seams still leak'),
      barW: 68,
      color: colors.orange,
      soft: colors.orangeSoft,
      y: 250,
      isHero: false,
    },
    {
      tier: 'large',
      code: t('b2.scale.largeShort', '70B'),
      mult: '×23',
      name: t('b2.ladder.largeName', 'Llama 3.3 70B'),
      excerpt: '“…vast, empty concrete basin”',
      verdict: t('b2.ladder.largeTag', 'Tracks full scene'),
      barW: 260,
      color: colors.teal,
      soft: colors.tealSoft,
      y: 448,
      isHero: true,
    },
  ];

  const ladderCardInners: SVGGElement[] = [];
  const ladderBarFills: SVGRectElement[] = [];
  const ladderEngineIcons: EngineLoopIconHandle[] = [];

  for (const lt of ladderTiers) {
    const cOuter = svgEl('g', { transform: `translate(0, ${lt.y})` }, ladderInner);
    const cInner = svgEl('g', { opacity: 0 }, cOuter);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 315,
        height: 164,
        rx: 14,
        fill: lt.isHero ? lt.soft : '#FFFFFF',
        stroke: lt.isHero ? lt.color : colors.border,
        'stroke-width': lt.isHero ? 1.8 : 1.2,
      },
      cInner
    );

    svgText(
      lt.code,
      {
        x: 18,
        y: 35,
        fill: lt.color,
        'font-family': fonts.mono,
        'font-size': 23,
        'font-weight': 700,
      },
      cInner
    );

    svgText(
      lt.mult,
      {
        x: 78,
        y: 34,
        fill: lt.color,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 700,
        opacity: 0.78,
      },
      cInner
    );

    svgText(
      lt.name,
      {
        x: 114,
        y: 34,
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 11.5,
        'font-weight': 500,
      },
      cInner
    );

    // Neural-web density glyph in top-right corner of card
    createNeuralWebGlyph({
      parent: cInner,
      x: 232,
      y: 10,
      width: 66,
      height: 34,
      tier: lt.tier,
      accent: lt.color,
      accentSoft: lt.isHero ? '#FFFFFF' : lt.soft,
    });

    // Proportional parameter bar track
    svgEl(
      'rect',
      {
        x: 18,
        y: 54,
        width: 278,
        height: 8,
        rx: 4,
        fill: lt.isHero ? '#FFFFFF' : colors.surface,
      },
      cInner
    );
    const fillRect = svgEl(
      'rect',
      {
        x: 18,
        y: 54,
        width: 0,
        height: 8,
        rx: 4,
        fill: lt.color,
      },
      cInner
    );
    ladderBarFills.push(fillRect);

    svgText(
      lt.excerpt,
      {
        x: 18,
        y: 96,
        fill: lt.isHero ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 15.5,
        'font-weight': lt.isHero ? 600 : 400,
      },
      cInner
    );

    svgText(
      lt.verdict,
      {
        x: 18,
        y: 136,
        fill: lt.color,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 600,
      },
      cInner
    );

    // Identical next-token engine icon in bottom-right of every card (lights up on sameEngine)
    const engineIcon = createEngineLoopIcon({
      parent: cInner,
      x: 280,
      y: 132,
      radius: 16,
      accent: colors.textSubtle,
    });
    ladderEngineIcons.push(engineIcon);

    ladderCardInners.push(cInner);
  }

  // Vertical hairline divider
  const vDiv = svgEl(
    'line',
    {
      x1: 528,
      y1: 155,
      x2: 528,
      y2: 830,
      stroke: colors.border,
      'stroke-width': 1.2,
      opacity: 0,
    },
    stageG
  );

  // Right Stage: Prompt + 70B Live Stream + Probability Panel
  const rightPromptOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const rightPromptInner = svgEl('g', { opacity: 0 }, rightPromptOuter);
  svgText(
    t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 565,
      y: 165,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    rightPromptInner
  );

  const promptRes = renderWrappedPrompt({
    svg,
    parent: rightPromptInner,
    text: BEAT22_DATA.prompt,
    x: 565,
    y: 206,
    maxWidth: 1170,
    lineHeight: 38,
    fontSize: 23.5,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.teal,
    highlightSoft: colors.tealSoft,
  });

  const streamTopY = promptRes.endY + 42;
  const badgeOuter = svgEl('g', { transform: `translate(565, ${streamTopY})` }, stageG);
  const badgeInner = svgEl('g', { opacity: 0 }, badgeOuter);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 345,
      height: 34,
      rx: 17,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 1.3,
    },
    badgeInner
  );
  svgEl('circle', { cx: 18, cy: 17, r: 4.5, fill: colors.teal }, badgeInner);
  svgText(
    t('b2.tier.large', 'Large · 70B (Llama 3.3 70B)'),
    {
      x: 32,
      y: 22,
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
    },
    badgeInner
  );

  // Streaming 70B text (x: 565..1245)
  const laid = layoutTokens({
    svg,
    tokens: large.steps.map((s) => s.token),
    startX: 565,
    startY: streamTopY + 78,
    maxWidth: 685,
    lineHeight: 40,
    fontFamily: fonts.ui,
    fontSize: 24,
    fontWeight: 500,
    spaceBeforeFirst: false,
  });

  const tokenInners: SVGGElement[] = [];
  const tokenTexts: SVGTextElement[] = [];
  const tokenHighlights: SVGRectElement[] = [];
  const tokenUnderlines: SVGLineElement[] = [];
  const tokenMeta: Array<{
    x: number;
    y: number;
    width: number;
    cleanWord: string;
    isSpotlight: boolean;
  }> = [];

  for (const tok of laid.tokens) {
    const cleanWord = tok.display.toLowerCase().replace(/[^a-z]/g, '');
    const isSpot = LARGE_SPOTLIGHTS.has(cleanWord);
    const outer = svgEl('g', { transform: `translate(${tok.x.toFixed(1)}, ${tok.y.toFixed(1)})` }, stageG);
    const inner = svgEl('g', { opacity: 0 }, outer);

    const hl = svgEl(
      'rect',
      {
        x: -3,
        y: -21,
        width: Math.max(8, tok.width + 6),
        height: 28,
        rx: 5,
        fill: colors.tealSoft,
        opacity: 0,
      },
      inner
    );
    const ul = svgEl(
      'line',
      {
        x1: 0,
        y1: 5,
        x2: tok.width.toFixed(1),
        y2: 5,
        stroke: colors.teal,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        opacity: 0,
      },
      inner
    );
    const txt = svgText(
      tok.display,
      {
        x: 0,
        y: 0,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 24,
        'font-weight': isSpot ? 700 : 500,
      },
      inner
    );

    tokenInners.push(inner);
    tokenTexts.push(txt);
    tokenHighlights.push(hl);
    tokenUnderlines.push(ul);
    tokenMeta.push({ x: tok.x, y: tok.y, width: tok.width, cleanWord, isSpotlight: isSpot });
  }

  // Long-range coherence arcs connecting "drained for repairs all summer" -> "empty" & "replaced"
  const emptyIdx = tokenMeta.findIndex((m) => m.cleanWord === 'empty');
  const replacedIdx = tokenMeta.findIndex((m) => m.cleanWord === 'replaced');
  const hlBox = promptRes.highlightBox ?? { x: 820, y: 185, width: 320, height: 28 };
  const anchorX = hlBox.x + hlBox.width * 0.42;
  const anchorY = hlBox.y + hlBox.height + 2;

  const buildCoherenceArc = (targetIdx: number): SVGPathElement | null => {
    if (targetIdx < 0) return null;
    const m = tokenMeta[targetIdx];
    const tx = m.x + m.width / 2;
    const ty = m.y - 22;
    const ctrlX = Math.min(anchorX, tx) - 36;
    const ctrlY = (anchorY + ty) / 2;
    return svgEl(
      'path',
      {
        d: `M ${anchorX.toFixed(1)} ${anchorY.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(1)}, ${tx.toFixed(1)} ${ty.toFixed(1)}`,
        fill: 'none',
        stroke: colors.teal,
        'stroke-width': 1.7,
        opacity: 0,
        'pointer-events': 'none',
      },
      stageG
    );
  };

  const emptyArc = buildCoherenceArc(emptyIdx);
  const replacedArc = buildCoherenceArc(replacedIdx);

  const startPos = tokenMeta[0] ?? { x: 565, y: streamTopY + 78, width: 0 };
  const cursor = createCursor(stageG, 26, colors.teal);
  gsap.set(cursor.group, { x: startPos.x, y: startPos.y, opacity: 0 });

  // Live top-5 probability panel on far right (x: 1285..1745)
  const panel = createProbPanel({
    parent: stageG,
    width: 460,
    rowCount: 5,
    rowHeight: 46,
    headerLabel: t('b2.panel.nextToken', 'Next-token odds'),
    compact: true,
    shadowFilterId: shadowId,
  });
  panel.outer.setAttribute('transform', `translate(1285, ${streamTopY})`);
  gsap.set(panel.inner, { opacity: 0, y: 12 });

  // Same-Engine X-Ray Reveal strip (open editorial space: x: 565..1745, y: 646..814)
  const sameEngineOuter = svgEl('g', { transform: 'translate(565, 646)' }, stageG);
  const sameEngineInner = svgEl('g', { opacity: 0 }, sameEngineOuter);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 1180,
      height: 166,
      rx: 16,
      fill: '#FFFFFF',
      stroke: colors.border,
      'stroke-width': 1.3,
      filter: `url(#${shadowId})`,
    },
    sameEngineInner
  );

  svgText(
    t('b2.engine.coreLabel', 'SAME CORE LOOP').toUpperCase(),
    {
      x: 24,
      y: 28,
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 11.5,
      'font-weight': 700,
      'letter-spacing': '0.09em',
    },
    sameEngineInner
  );

  // Horizontal dashed equivalence rail connecting the 3 identical core icons
  svgEl(
    'line',
    {
      x1: 86,
      y1: 96,
      x2: 676,
      y2: 96,
      stroke: colors.cobalt,
      'stroke-width': 1.6,
      'stroke-dasharray': '5 5',
      opacity: 0.45,
    },
    sameEngineInner
  );

  const xrayConfigs: Array<{
    tier: 'small' | 'medium' | 'large';
    code: string;
    x: number;
    y: number;
    w: number;
    h: number;
    accent: string;
    soft: string;
  }> = [
    {
      tier: 'small',
      code: t('b2.scale.smallShort', '3B'),
      x: 28,
      y: 58,
      w: 116,
      h: 76,
      accent: colors.rose,
      soft: colors.roseSoft,
    },
    {
      tier: 'medium',
      code: t('b2.scale.medShort', '9B'),
      x: 204,
      y: 48,
      w: 172,
      h: 94,
      accent: colors.orange,
      soft: colors.orangeSoft,
    },
    {
      tier: 'large',
      code: t('b2.scale.largeShort', '70B'),
      x: 436,
      y: 38,
      w: 256,
      h: 112,
      accent: colors.teal,
      soft: colors.tealSoft,
    },
  ];

  const xrayEngineIcons: EngineLoopIconHandle[] = [];
  for (let i = 0; i < xrayConfigs.length; i++) {
    const cfg = xrayConfigs[i];
    // Scaled neural-web silhouette behind the identical engine icon
    const glyph = createNeuralWebGlyph({
      parent: sameEngineInner,
      x: cfg.x,
      y: cfg.y,
      width: cfg.w,
      height: cfg.h,
      tier: cfg.tier,
      accent: cfg.accent,
      accentSoft: cfg.soft,
    });
    glyph.inner.setAttribute('opacity', '0.78');

    svgText(
      cfg.code,
      {
        x: cfg.x + 10,
        y: cfg.y + 18,
        fill: cfg.accent,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 700,
      },
      sameEngineInner
    );

    // Exact same next-token loop icon centered inside each scaled shell
    const coreIcon = createEngineLoopIcon({
      parent: sameEngineInner,
      x: cfg.x + cfg.w / 2,
      y: 96,
      radius: 21,
      accent: colors.cobalt,
    });
    coreIcon.setHighlight(true, colors.cobalt, '#FFFFFF');
    xrayEngineIcons.push(coreIcon);

    // Crisp "=" equivalence pill between scaled shells
    if (i < xrayConfigs.length - 1) {
      const nextCfg = xrayConfigs[i + 1];
      const eqX = (cfg.x + cfg.w + nextCfg.x) / 2;
      svgEl(
        'circle',
        { cx: eqX, cy: 96, r: 12, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.2 },
        sameEngineInner
      );
      svgText(
        '=',
        {
          x: eqX,
          y: 101,
          'text-anchor': 'middle',
          fill: colors.cobalt,
          'font-family': fonts.mono,
          'font-size': 15,
          'font-weight': 700,
        },
        sameEngineInner
      );
    }
  }

  // Right side of X-Ray strip: concise 4-step Act 1 loop reminder (Rank -> Pick -> Append -> Repeat)
  svgEl(
    'line',
    { x1: 726, y1: 28, x2: 726, y2: 140, stroke: colors.border, 'stroke-width': 1.1 },
    sameEngineInner
  );

  const miniSteps = [
    t('b2.loop.rank', '1 · Rank'),
    t('b2.loop.pick', '2 · Pick'),
    t('b2.loop.append', '3 · Append'),
    t('b2.loop.repeat', '4 · Repeat'),
  ];
  for (let i = 0; i < miniSteps.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const px = 754 + col * 204;
    const py = 52 + row * 54;
    svgEl(
      'rect',
      {
        x: px,
        y: py,
        width: 178,
        height: 36,
        rx: 18,
        fill: i === 3 ? colors.cobaltSoft : colors.surface,
        stroke: i === 3 ? colors.cobalt : colors.border,
        'stroke-width': 1.1,
      },
      sameEngineInner
    );
    svgText(
      miniSteps[i],
      {
        x: px + 89,
        y: py + 23,
        'text-anchor': 'middle',
        fill: i === 3 ? colors.cobalt : colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 600,
      },
      sameEngineInner
    );
  }
  // Subtle arrow between col 0 -> col 1 on both rows
  svgText('→', { x: 944, y: 75, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-size': 15 }, sameEngineInner);
  svgText('→', { x: 944, y: 129, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-size': 15 }, sameEngineInner);

  // Bottom takeaway footer
  const footOuter = svgEl('g', { transform: 'translate(960, 912)' }, stageG);
  const footInner = svgEl('g', { opacity: 0 }, footOuter);
  svgEl(
    'rect',
    {
      x: -440,
      y: -26,
      width: 880,
      height: 50,
      rx: 25,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    footInner
  );
  svgText(
    t('b2.callout.sameEngine', 'Exact same next-token probability picker — only scale changed'),
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    footInner
  );

  let tl: gsap.core.Timeline | null = null;
  let blinkTween: gsap.core.Tween | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    blinkTween?.kill();
    tl = null;
    blinkTween = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(stageG.querySelectorAll('*'));
  };

  const resetVisuals = (showBase: boolean) => {
    panel.clear();
    gsap.set([ladderInner, vDiv, rightPromptInner], { opacity: showBase ? 1 : 0, y: showBase ? 0 : 8 });
    gsap.set([badgeInner, sameEngineInner, footInner], { opacity: 0, y: 8 });
    gsap.set(ladderCardInners, { opacity: showBase ? 1 : 0, y: showBase ? 0 : 10 });
    for (let i = 0; i < ladderBarFills.length; i++) {
      ladderBarFills[i].setAttribute('width', showBase ? String(ladderTiers[i].barW) : '0');
    }
    for (let i = 0; i < ladderEngineIcons.length; i++) {
      ladderEngineIcons[i].setHighlight(false, ladderTiers[i].color, ladderTiers[i].soft);
      gsap.set(ladderEngineIcons[i].pulseRing, { opacity: 0, attr: { r: 20 } });
    }
    for (const ic of xrayEngineIcons) {
      gsap.set(ic.pulseRing, { opacity: 0, attr: { r: 25 } });
    }
    gsap.set(panel.inner, { opacity: 0, y: 12 });

    gsap.set(tokenInners, { opacity: 0, y: 3 });
    gsap.set(tokenHighlights, { opacity: 0 });
    gsap.set(tokenUnderlines, { opacity: 0 });
    for (const txt of tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    if (emptyArc) {
      prepStrokeDraw(emptyArc);
      gsap.set(emptyArc, { opacity: 0 });
    }
    if (replacedArc) {
      prepStrokeDraw(replacedArc);
      gsap.set(replacedArc, { opacity: 0 });
    }
    gsap.set(cursor.group, { x: startPos.x, y: startPos.y, opacity: 0 });
  };

  const ensureBlink = () => {
    blinkTween?.kill();
    blinkTween = gsap.to(cursor.bar, {
      opacity: 0.15,
      duration: 0.45,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    ctx.trackAnim?.(blinkTween);
  };

  const appendSameEnginePulse = (targetTl: gsap.core.Timeline, atTime = 0) => {
    targetTl.call(
      () => {
        for (let i = 0; i < ladderEngineIcons.length; i++) {
          ladderEngineIcons[i].setHighlight(true, ladderTiers[i].color, ladderTiers[i].soft);
        }
      },
      undefined,
      atTime
    );
    const ladderRings = ladderEngineIcons.map((ic) => ic.pulseRing);
    const xrayRings = xrayEngineIcons.map((ic) => ic.pulseRing);
    targetTl.fromTo(
      ladderRings,
      { opacity: 0.85, attr: { r: 17 } },
      { opacity: 0, attr: { r: 27 }, duration: 0.72, ease: 'power2.out', immediateRender: false },
      atTime + 0.05
    );
    targetTl.fromTo(
      xrayRings,
      { opacity: 0.85, attr: { r: 22 } },
      { opacity: 0, attr: { r: 34 }, duration: 0.75, ease: 'power2.out', immediateRender: false },
      atTime + 0.18
    );
  };

  const appendLargeStream = (targetTl: gsap.core.Timeline) => {
    for (let i = 0; i < large.steps.length; i++) {
      const step = large.steps[i];
      const meta = tokenMeta[i];
      const spot = meta.isSpotlight;

      targetTl.call(() => {
        panel.setStep(step.top, colors.teal, colors.tealSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });

      if (spot) {
        targetTl.to({}, { duration: 0.2 });
        targetTl.call(() => panel.highlightPick(colors.teal, colors.tealSoft));
        targetTl.to({}, { duration: 0.25 });
      } else {
        targetTl.to({}, { duration: 0.042 });
      }

      targetTl.call(() => {
        if (spot) tokenTexts[i].setAttribute('fill', colors.teal);
      });
      targetTl.to(tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.14 : 0.042 });
      if (spot) {
        targetTl.to(tokenHighlights[i], { opacity: 1, duration: 0.14 }, '<');
        targetTl.to(tokenUnderlines[i], { opacity: 1, duration: 0.16 }, '<');
      }
      targetTl.to(cursor.group, { x: meta.x + meta.width + 3, y: meta.y, duration: spot ? 0.09 : 0.036 }, '<');

      if (i === emptyIdx && emptyArc) {
        targetTl.to(emptyArc, { opacity: 0.55, strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' }, '<');
        targetTl.to(emptyArc, { opacity: 0.16, duration: 0.55 }, '+=0.3');
      }
      if (i === replacedIdx && replacedArc) {
        targetTl.to(replacedArc, { opacity: 0.55, strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' }, '<');
        targetTl.to(replacedArc, { opacity: 0.16, duration: 0.55 }, '+=0.3');
      }
    }

    const replacedStep = large.steps.find((s) => s.token.trim() === 'replaced');
    targetTl.call(() => {
      if (replacedStep) {
        panel.setStep(replacedStep.top, colors.teal, colors.tealSoft, { pickedIndex: 0 });
      }
    });
    targetTl.to(cursor.group, { opacity: 0, duration: 0.25 });
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    setCaption(getCueText('ch01-2.2-large'));
    resetVisuals(false);
    ensureBlink();

    tl = gsap.timeline();
    tl.to([ladderInner, vDiv], { opacity: 1, y: 0, duration: 0.35 })
      .to(ladderCardInners, { opacity: 1, y: 0, duration: 0.36, stagger: 0.12, ease: 'power2.out' }, '-=0.1');

    // Animate proportional scale bars
    for (let i = 0; i < ladderTiers.length; i++) {
      tl.to(
        ladderBarFills[i],
        { attr: { width: ladderTiers[i].barW }, duration: 0.42, ease: 'power2.out' },
        i === 0 ? '-=0.25' : '-=0.3'
      );
    }

    tl.to(rightPromptInner, { opacity: 1, y: 0, duration: 0.38 }, '-=0.2')
      .to([badgeInner, panel.inner], { opacity: 1, y: 0, duration: 0.35, stagger: 0.06 }, '-=0.15')
      .to(cursor.group, { opacity: 1, duration: 0.2 }, '-=0.1');

    appendLargeStream(tl);
    const sameAt = tl.duration() + 0.1;
    tl.to(sameEngineInner, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' }, sameAt)
      .to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, sameAt + 0.1);
    appendSameEnginePulse(tl, sameAt + 0.05);
    ctx.trackAnim?.(tl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'ladder') {
        ensureBlink();
        for (const bar of ladderBarFills) bar.setAttribute('width', '0');
        const pTl = gsap.timeline();
        pTl
          .fromTo(ladderCardInners, { opacity: 0.25, y: 10 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.1, ease: 'power2.out' }, 0);
        for (let i = 0; i < ladderTiers.length; i++) {
          pTl.to(ladderBarFills[i], { attr: { width: ladderTiers[i].barW }, duration: 0.38, ease: 'power2.out' }, 0.08 + i * 0.12);
        }
        pTl
          .to([badgeInner, panel.inner], { opacity: 1, y: 0, duration: 0.35, stagger: 0.06 }, 0.25)
          .to(cursor.group, { opacity: 1, duration: 0.2 }, 0.45);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'stream') {
        const pTl = gsap.timeline();
        appendLargeStream(pTl);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'sameEngine') {
        const pTl = gsap.timeline();
        pTl
          .to(sameEngineInner, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' }, 0)
          .to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0.08);
        appendSameEnginePulse(pTl, 0.05);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'handoff') {
        const pTl = gsap.timeline();
        appendSameEnginePulse(pTl, 0.15);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      killAll();
      defs.querySelector(`#${shadowId}`)?.remove();
      root.innerHTML = '';
    },
  };
}

export const s3ScaleLarge: SlicePrototype = {
  id: 'b22-s3-scale-large',
  beatCode: '2.2',
  order: 3,
  title: 'Large (70B): Coherent World-Tracking',
  subtitle: 'Scaling the exact same next-token engine locks onto “empty” (98%) and “replaced” (100%).',
  cueIds: ['ch01-2.2-large', 'ch01-2.2-handoff'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Full-Canvas Spotlight + Coherence Arcs',
      summary: 'Expansive 70B spotlight with teal coherence arcs linking “drained for repairs” to “empty” (98%) and “replaced” (100%).',
    },
    {
      id: 'b',
      label: 'B · 3B → 9B → 70B Scale Ladder Finale',
      summary: 'Vertical parameter scale ladder on the left recaps 3B and 9B while 70B streams live on the right.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
