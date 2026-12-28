import gsap from 'gsap';
import { createSoftShadowDef, svgEl, svgText } from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';
import {
  BEAT22_DATA,
  createCursor,
  createNeuralWebGlyph,
  createProbPanel,
  createScaleMeter,
  getTierCapture,
  layoutTokens,
  renderWrappedPrompt,
  type TierCapture,
} from './shared';

const { colors, fonts } = THEME;

const SMALL_SPOTLIGHTS = new Set(['fish', 'swimming', 'murky', 'water']);
const MEDIUM_SPOTLIGHTS = new Set(['green', 'algae', 'floating', 'debris', 'obscured']);
const MEDIUM_POSITIVE_SPOTLIGHTS = new Set(['green', 'algae']);

interface StreamBuildResult {
  group: SVGGElement;
  prefixInner: SVGGElement | null;
  tokenInners: SVGGElement[];
  tokenTexts: SVGTextElement[];
  tokenHighlights: SVGRectElement[];
  tokenUnderlines: SVGLineElement[];
  tokenPositions: Array<{
    x: number;
    y: number;
    width: number;
    isSpotlight: boolean;
    spotAccent: string;
    spotSoft: string;
  }>;
  startCursorX: number;
  startCursorY: number;
}

function buildTierTokenStream(opts: {
  svg: SVGSVGElement;
  parent: Element;
  capture: TierCapture;
  x: number;
  y: number;
  maxWidth: number;
  lineHeight: number;
  fontSize: number;
  spotlights: Set<string>;
  accent: string;
  accentSoft: string;
  positiveSpotlights?: Set<string>;
}): StreamBuildResult {
  const {
    svg,
    parent,
    capture,
    x,
    y,
    maxWidth,
    lineHeight,
    fontSize,
    spotlights,
    accent,
    accentSoft,
    positiveSpotlights,
  } = opts;

  const group = svgEl('g', {}, parent);
  const allTokens: string[] = [];
  const hasPrefix = Boolean(capture.missingPrefixFromLogprobs);
  if (hasPrefix) {
    allTokens.push(capture.missingPrefixFromLogprobs);
  }
  for (const s of capture.steps) {
    allTokens.push(s.token);
  }

  const laid = layoutTokens({
    svg,
    tokens: allTokens,
    startX: x,
    startY: y,
    maxWidth,
    lineHeight,
    fontFamily: fonts.ui,
    fontSize,
    fontWeight: 500,
    spaceBeforeFirst: false,
  });

  let prefixInner: SVGGElement | null = null;
  const tokenInners: SVGGElement[] = [];
  const tokenTexts: SVGTextElement[] = [];
  const tokenHighlights: SVGRectElement[] = [];
  const tokenUnderlines: SVGLineElement[] = [];
  const tokenPositions: Array<{
    x: number;
    y: number;
    width: number;
    isSpotlight: boolean;
    spotAccent: string;
    spotSoft: string;
  }> = [];

  for (let i = 0; i < laid.tokens.length; i++) {
    const tok = laid.tokens[i];
    const outer = svgEl('g', { transform: `translate(${tok.x.toFixed(1)}, ${tok.y.toFixed(1)})` }, group);
    const inner = svgEl('g', { opacity: 0 }, outer);

    if (hasPrefix && i === 0) {
      svgText(
        tok.display,
        {
          x: 0,
          y: 0,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': fontSize,
          'font-weight': 500,
        },
        inner
      );
      prefixInner = inner;
      continue;
    }

    const cleanWord = tok.display.toLowerCase().replace(/[^a-z]/g, '');
    const isSpot = spotlights.has(cleanWord);
    const isPositiveSpot = Boolean(positiveSpotlights?.has(cleanWord));
    const spotAccent = isPositiveSpot ? colors.green : accent;
    const spotSoft = isPositiveSpot ? colors.greenSoft : accentSoft;

    const hl = svgEl(
      'rect',
      {
        x: -4,
        y: -(fontSize * 0.86),
        width: Math.max(10, tok.width + 8),
        height: fontSize * 1.15,
        rx: 5,
        fill: spotSoft,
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
        stroke: spotAccent,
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
        'font-size': fontSize,
        'font-weight': isSpot ? 700 : 500,
      },
      inner
    );

    tokenInners.push(inner);
    tokenTexts.push(txt);
    tokenHighlights.push(hl);
    tokenUnderlines.push(ul);
    tokenPositions.push({
      x: tok.x,
      y: tok.y,
      width: tok.width,
      isSpotlight: isSpot,
      spotAccent,
      spotSoft,
    });
  }

  const firstPos = tokenPositions[0] ?? {
    x,
    y,
    width: 0,
    isSpotlight: false,
    spotAccent: accent,
    spotSoft: accentSoft,
  };

  return {
    group,
    prefixInner,
    tokenInners,
    tokenTexts,
    tokenHighlights,
    tokenUnderlines,
    tokenPositions,
    startCursorX: firstPos.x,
    startCursorY: firstPos.y,
  };
}

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const { svg, defs, root, uid, t, getCueText, setCaption } = ctx;
  const shadowId = `s2a-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const small = getTierCapture('small');
  const medium = getTierCapture('medium');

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
      y: 222,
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
    y: 266,
    maxWidth: 960,
    lineHeight: 42,
    fontSize: 26,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.cobalt,
    highlightSoft: colors.cobaltSoft,
  });

  // Hairline rule separating prompt from model completion
  const sepY = promptRes.endY + 32;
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

  // Active model pill badge
  const badgeOuter = svgEl('g', { transform: `translate(190, ${sepY + 32})` }, stageG);
  const badgeInner = svgEl('g', { opacity: 0 }, badgeOuter);
  const badgeRect = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 320,
      height: 36,
      rx: 18,
      fill: colors.roseSoft,
      stroke: colors.rose,
      'stroke-width': 1.3,
    },
    badgeInner
  );
  const badgeDot = svgEl('circle', { cx: 18, cy: 18, r: 5, fill: colors.rose }, badgeInner);
  const badgeText = svgText(
    t('b2.tier.small', 'Small · 3B (Llama 3.2 3B)'),
    {
      x: 32,
      y: 23,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    badgeInner
  );

  // Completion area for Small & Medium (overlaid cleanly in same slot)
  const streamStartY = sepY + 114;
  const smallStream = buildTierTokenStream({
    svg,
    parent: stageG,
    capture: small,
    x: 190,
    y: streamStartY,
    maxWidth: 950,
    lineHeight: 48,
    fontSize: 30,
    spotlights: SMALL_SPOTLIGHTS,
    accent: colors.rose,
    accentSoft: colors.roseSoft,
  });

  const medStream = buildTierTokenStream({
    svg,
    parent: stageG,
    capture: medium,
    x: 190,
    y: streamStartY,
    maxWidth: 950,
    lineHeight: 48,
    fontSize: 30,
    spotlights: MEDIUM_SPOTLIGHTS,
    accent: colors.orange,
    accentSoft: colors.orangeSoft,
  });

  // Live cursor (pure GSAP x/y)
  const cursor = createCursor(stageG, 32, colors.rose);
  gsap.set(cursor.group, { x: smallStream.startCursorX, y: smallStream.startCursorY, opacity: 0 });

  // Diagnostic callout below stream
  const diagOuter = svgEl('g', { transform: 'translate(190, 875)' }, stageG);
  const diagInner = svgEl('g', { opacity: 0 }, diagOuter);
  const diagBar = svgEl('rect', { x: 0, y: -22, width: 4, height: 32, rx: 2, fill: colors.rose }, diagInner);
  const diagText = svgText(
    '',
    {
      x: 18,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
    },
    diagInner
  );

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

  const setModelBadge = (tier: 'small' | 'medium') => {
    const isSmall = tier === 'small';
    const col = isSmall ? colors.rose : colors.orange;
    const soft = isSmall ? colors.roseSoft : colors.orangeSoft;
    badgeRect.setAttribute('fill', soft);
    badgeRect.setAttribute('stroke', col);
    badgeDot.setAttribute('fill', col);
    badgeText.setAttribute('fill', col);
    badgeText.textContent = isSmall
      ? t('b2.tier.small', 'Small · 3B (Llama 3.2 3B)')
      : t('b2.tier.medium', 'Medium · 9B (Qwen 3.5 9B)');
    cursor.bar.setAttribute('fill', col);
  };

  let tl: gsap.core.Timeline | null = null;
  let blinkTween: gsap.core.Tween | null = null;

  const replay = () => {
    tl?.kill();
    blinkTween?.kill();

    setCaption(getCueText('ch01-2.2-small'));
    panel.clear();
    scaleMeter.setActive('small', false);
    setModelBadge('small');

    gsap.set([kickerInner, promptInner, badgeInner, diagInner], { opacity: 0, y: 8 });
    gsap.set([scaleMeter.outer, sepLine], { opacity: 0 });
    gsap.set(panel.inner, { opacity: 0, y: 12 });

    // Reset both streams
    gsap.set(smallStream.group, { opacity: 1 });
    gsap.set(medStream.group, { opacity: 0 });
    if (smallStream.prefixInner) gsap.set(smallStream.prefixInner, { opacity: 0 });
    gsap.set(smallStream.tokenInners, { opacity: 0, y: 4 });
    gsap.set(smallStream.tokenHighlights, { opacity: 0 });
    gsap.set(smallStream.tokenUnderlines, { opacity: 0 });
    for (const txt of smallStream.tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    gsap.set(medStream.tokenInners, { opacity: 0, y: 4 });
    gsap.set(medStream.tokenHighlights, { opacity: 0 });
    gsap.set(medStream.tokenUnderlines, { opacity: 0 });
    for (const txt of medStream.tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    gsap.set(cursor.group, { x: smallStream.startCursorX, y: smallStream.startCursorY, opacity: 0 });

    blinkTween = gsap.to(cursor.bar, {
      opacity: 0.15,
      duration: 0.45,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    tl = gsap.timeline();
    tl.to([kickerInner, scaleMeter.outer], { opacity: 1, y: 0, duration: 0.35 })
      .to(promptInner, { opacity: 1, y: 0, duration: 0.42 }, '-=0.18')
      .to([sepLine, badgeInner, panel.inner], { opacity: 1, y: 0, duration: 0.38, stagger: 0.06 }, '-=0.15')
      .to(cursor.group, { opacity: 1, duration: 0.2 }, '-=0.1');

    // Act 1: Small (3B)
    if (smallStream.prefixInner) {
      tl.to(smallStream.prefixInner, { opacity: 1, duration: 0.18 });
    }
    for (let i = 0; i < small.steps.length; i++) {
      const step = small.steps[i];
      const pos = smallStream.tokenPositions[i];
      const spot = pos.isSpotlight;

      tl.call(() => {
        panel.setStep(step.top, colors.rose, colors.roseSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });

      if (spot) {
        tl.to({}, { duration: 0.32 });
        tl.call(() => panel.highlightPick(colors.rose, colors.roseSoft));
        tl.to({}, { duration: 0.38 });
      } else {
        tl.to({}, { duration: 0.08 });
      }

      tl.call(() => {
        if (spot) smallStream.tokenTexts[i].setAttribute('fill', colors.rose);
      });
      tl.to(smallStream.tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.18 : 0.08, ease: 'power2.out' });
      if (spot) {
        tl.to(smallStream.tokenHighlights[i], { opacity: 1, duration: 0.18 }, '<');
        tl.to(smallStream.tokenUnderlines[i], { opacity: 1, duration: 0.2 }, '<');
      }
      tl.to(cursor.group, { x: pos.x + pos.width + 3, y: pos.y, duration: spot ? 0.15 : 0.06 }, '<');
    }

    // Small diagnostic verdict
    tl.call(() => {
      diagBar.setAttribute('fill', colors.rose);
      diagText.textContent = t(
        'b2.diag.small',
        'Local fluency — completely forgets the pool was drained.'
      );
    });
    tl.to(diagInner, { opacity: 1, y: 0, duration: 0.35 });
    tl.to({}, { duration: 1.35 });

    // Clean wipe to Medium (9B)
    tl.to([smallStream.group, diagInner, cursor.group], { opacity: 0, duration: 0.35 });
    tl.call(() => {
      setCaption(getCueText('ch01-2.2-medium'));
      scaleMeter.setActive('medium', true);
      setModelBadge('medium');
      panel.clear();
      gsap.set(cursor.group, { x: medStream.startCursorX, y: medStream.startCursorY });
    });
    tl.to([medStream.group, cursor.group], { opacity: 1, duration: 0.3 });

    // Act 2: Medium (9B)
    for (let i = 0; i < medium.steps.length; i++) {
      const step = medium.steps[i];
      const pos = medStream.tokenPositions[i];
      const spot = pos.isSpotlight;

      tl.call(() => {
        panel.setStep(step.top, colors.orange, colors.orangeSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });

      if (spot) {
        tl.to({}, { duration: 0.3 });
        tl.call(() => panel.highlightPick(colors.orange, colors.orangeSoft));
        tl.to({}, { duration: 0.36 });
      } else {
        tl.to({}, { duration: 0.075 });
      }

      tl.call(() => {
        if (spot) medStream.tokenTexts[i].setAttribute('fill', colors.orange);
      });
      tl.to(medStream.tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.18 : 0.075, ease: 'power2.out' });
      if (spot) {
        tl.to(medStream.tokenHighlights[i], { opacity: 1, duration: 0.18 }, '<');
        tl.to(medStream.tokenUnderlines[i], { opacity: 1, duration: 0.2 }, '<');
      }
      tl.to(cursor.group, { x: pos.x + pos.width + 3, y: pos.y, duration: spot ? 0.14 : 0.055 }, '<');
    }

    // Medium diagnostic verdict
    tl.call(() => {
      diagBar.setAttribute('fill', colors.orange);
      diagText.textContent = t(
        'b2.diag.medium',
        'Drops the fish — yet water seams (“floating debris”) still leak through.'
      );
    });
    tl.to(diagInner, { opacity: 1, y: 0, duration: 0.35 });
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
  const shadowId = `s2b-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const small = getTierCapture('small');
  const medium = getTierCapture('medium');

  const stageG = svgEl('g', {}, root);

  // Top prompt banner (shared across both bands)
  const promptOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const promptInner = svgEl('g', { opacity: 0 }, promptOuter);
  svgText(
    t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 185,
      y: 148,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    promptInner
  );

  renderWrappedPrompt({
    svg,
    parent: promptInner,
    text: BEAT22_DATA.prompt,
    x: 185,
    y: 188,
    maxWidth: 1550,
    lineHeight: 38,
    fontSize: 25,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.cobalt,
    highlightSoft: colors.cobaltSoft,
  });

  // Top-right live scale meter (3B -> 9B -> 70B)
  const scaleMeter = createScaleMeter({
    parent: stageG,
    x: 1315,
    y: 126,
    labels: {
      small: t('b2.scale.smallShort', '3B'),
      medium: t('b2.scale.medShort', '9B'),
      large: t('b2.scale.largeShort', '70B'),
    },
  });
  gsap.set(scaleMeter.outer, { opacity: 0 });

  // Helper to create one horizontal comparison band
  const createBand = (opts: {
    tier: 'small' | 'medium';
    yTop: number;
    tierLabel: string;
    scaleTag: string;
    capacityBarW: number;
    verdict: string;
    accent: string;
    accentSoft: string;
    capture: TierCapture;
    spotlights: Set<string>;
    positiveSpotlights?: Set<string>;
  }) => {
    const bandOuter = svgEl('g', { transform: `translate(0, ${opts.yTop})` }, stageG);
    const bandInner = svgEl('g', { opacity: 0 }, bandOuter);

    // Subtle top rule
    svgEl(
      'line',
      {
        x1: 185,
        y1: 0,
        x2: 1735,
        y2: 0,
        stroke: colors.border,
        'stroke-width': 1.2,
      },
      bandInner
    );

    // Tier pill
    svgEl(
      'rect',
      {
        x: 185,
        y: 22,
        width: 300,
        height: 32,
        rx: 16,
        fill: opts.accentSoft,
        stroke: opts.accent,
        'stroke-width': 1.2,
      },
      bandInner
    );
    svgEl('circle', { cx: 202, cy: 38, r: 4.5, fill: opts.accent }, bandInner);
    svgText(
      opts.tierLabel,
      {
        x: 215,
        y: 43,
        fill: opts.accent,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 700,
      },
      bandInner
    );

    // Verdict tag beside tier pill
    const verdictOuter = svgEl('g', { transform: 'translate(505, 43)' }, bandInner);
    const verdictInner = svgEl('g', { opacity: 0 }, verdictOuter);
    svgText(
      opts.verdict,
      {
        x: 0,
        y: 0,
        fill: opts.accent,
        'font-family': fonts.ui,
        'font-size': 17,
        'font-weight': 600,
      },
      verdictInner
    );

    const stream = buildTierTokenStream({
      svg,
      parent: bandInner,
      capture: opts.capture,
      x: 185,
      y: 98,
      maxWidth: 990,
      lineHeight: 40,
      fontSize: 25,
      spotlights: opts.spotlights,
      positiveSpotlights: opts.positiveSpotlights,
      accent: opts.accent,
      accentSoft: opts.accentSoft,
    });

    const cursor = createCursor(bandInner, 27, opts.accent);
    gsap.set(cursor.group, { x: stream.startCursorX, y: stream.startCursorY, opacity: 0 });

    // Bottom editorial micro-strip: Neural-Web Capacity + Context-Reach Span (y: 204..262)
    const capOuter = svgEl('g', { transform: 'translate(185, 206)' }, bandInner);
    const capInner = svgEl('g', { opacity: 1 }, capOuter);

    createNeuralWebGlyph({
      parent: capInner,
      x: 0,
      y: 0,
      width: 82,
      height: 48,
      tier: opts.tier,
      accent: opts.accent,
      accentSoft: opts.accentSoft,
    });

    // Parameter scale bar beside neural glyph
    svgText(
      opts.scaleTag,
      {
        x: 96,
        y: 17,
        fill: opts.accent,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 700,
      },
      capInner
    );
    const capTrackW = 196;
    svgEl(
      'rect',
      {
        x: 96,
        y: 26,
        width: capTrackW,
        height: 7,
        rx: 3.5,
        fill: colors.surface,
        stroke: colors.border,
        'stroke-width': 0.8,
      },
      capInner
    );
    const capBarFill = svgEl(
      'rect',
      {
        x: 96,
        y: 26,
        width: 0,
        height: 7,
        rx: 3.5,
        fill: opts.accent,
      },
      capInner
    );
    // Subtle logarithmic tick marks (3B, 9B, 70B)
    for (const tickX of [26, 78, 192]) {
      svgEl(
        'line',
        {
          x1: 96 + tickX,
          y1: 35,
          x2: 96 + tickX,
          y2: 40,
          stroke: colors.borderStrong,
          'stroke-width': 1,
        },
        capInner
      );
    }

    // Context-reach span diagram (x: 530..1170 inside band)
    const reachOuter = svgEl('g', { transform: 'translate(530, 206)' }, bandInner);
    const reachInner = svgEl('g', { opacity: 0 }, reachOuter);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 642,
        height: 48,
        rx: 10,
        fill: colors.surface,
        'fill-opacity': 0.55,
        stroke: colors.border,
        'stroke-width': 1,
      },
      reachInner
    );

    const yLine = 26;
    const xDrained = 28;
    const xDeepEnd = 330;
    const xOut = 612;

    // Long-range segment: "drained all summer" <-> "deep end"
    if (opts.tier === 'small') {
      // Broken dashed link with rose X mark
      svgEl(
        'line',
        {
          x1: xDrained + 10,
          y1: yLine,
          x2: xDeepEnd - 10,
          y2: yLine,
          stroke: colors.borderStrong,
          'stroke-width': 1.6,
          'stroke-dasharray': '4 5',
        },
        reachInner
      );
      const midX = (xDrained + xDeepEnd) / 2;
      svgEl(
        'circle',
        { cx: midX, cy: yLine, r: 9.5, fill: '#FFFFFF', stroke: colors.rose, 'stroke-width': 1.5 },
        reachInner
      );
      svgEl(
        'path',
        {
          d: `M ${(midX - 3.5).toFixed(1)} ${(yLine - 3.5).toFixed(1)} L ${(midX + 3.5).toFixed(1)} ${(yLine + 3.5).toFixed(1)} M ${(midX + 3.5).toFixed(1)} ${(yLine - 3.5).toFixed(1)} L ${(midX - 3.5).toFixed(1)} ${(yLine + 3.5).toFixed(1)}`,
          stroke: colors.rose,
          'stroke-width': 1.8,
          'stroke-linecap': 'round',
        },
        reachInner
      );
      // Short local link: "deep end" -> output (solid rose)
      svgEl(
        'line',
        {
          x1: xDeepEnd + 10,
          y1: yLine,
          x2: xOut - 10,
          y2: yLine,
          stroke: colors.rose,
          'stroke-width': 2.4,
          'stroke-linecap': 'round',
        },
        reachInner
      );
    } else {
      // Medium: partial green link to "drained" (catches neglect) + dashed orange leak to output
      svgEl(
        'line',
        {
          x1: xDrained + 10,
          y1: yLine,
          x2: xDeepEnd - 10,
          y2: yLine,
          stroke: colors.green,
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
          opacity: 0.78,
        },
        reachInner
      );
      const midX = (xDrained + xDeepEnd) / 2;
      svgEl(
        'circle',
        { cx: midX, cy: yLine, r: 9.5, fill: '#FFFFFF', stroke: colors.green, 'stroke-width': 1.5 },
        reachInner
      );
      svgEl(
        'path',
        {
          d: `M ${(midX - 4).toFixed(1)} ${(yLine + 0.3).toFixed(1)} L ${(midX - 1).toFixed(1)} ${(yLine + 3.4).toFixed(1)} L ${(midX + 4.4).toFixed(1)} ${(yLine - 3.2).toFixed(1)}`,
          fill: 'none',
          stroke: colors.green,
          'stroke-width': 1.8,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        reachInner
      );
      // Orange leaking dashed link: "deep end" -> output
      svgEl(
        'line',
        {
          x1: xDeepEnd + 10,
          y1: yLine,
          x2: xOut - 10,
          y2: yLine,
          stroke: colors.orange,
          'stroke-width': 2.2,
          'stroke-dasharray': '5 4',
          'stroke-linecap': 'round',
        },
        reachInner
      );
    }

    // Anchor nodes & ultra-compact cue words from the English prompt
    svgEl('circle', { cx: xDrained, cy: yLine, r: 5, fill: colors.cobalt }, reachInner);
    svgText(
      '"drained"',
      {
        x: xDrained + 10,
        y: 15,
        fill: colors.cobalt,
        'font-family': fonts.mono,
        'font-size': 10.5,
        'font-weight': 600,
      },
      reachInner
    );

    svgEl('circle', { cx: xDeepEnd, cy: yLine, r: 4.5, fill: colors.textPrimary }, reachInner);
    svgText(
      '"deep end"',
      {
        x: xDeepEnd,
        y: 15,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 10.5,
        'font-weight': 600,
      },
      reachInner
    );

    svgEl('circle', { cx: xOut, cy: yLine, r: 5, fill: opts.accent }, reachInner);
    svgText(
      opts.tier === 'small' ? 'fish · water' : 'algae / floating',
      {
        x: xOut - 10,
        y: 15,
        'text-anchor': 'end',
        fill: opts.accent,
        'font-family': fonts.mono,
        'font-size': 10.5,
        'font-weight': 700,
      },
      reachInner
    );

    const panel = createProbPanel({
      parent: bandInner,
      width: 500,
      rowCount: 5,
      rowHeight: 36,
      headerLabel: t('b2.panel.nextToken', 'Next-token odds'),
      compact: true,
      shadowFilterId: shadowId,
    });
    panel.outer.setAttribute('transform', 'translate(1235, 22)');

    return {
      bandInner,
      verdictInner,
      reachInner,
      capBarFill,
      capacityBarW: opts.capacityBarW,
      stream,
      cursor,
      panel,
    };
  };

  const topBand = createBand({
    tier: 'small',
    yTop: 280,
    tierLabel: t('b2.tier.small', 'Small · 3B (Llama 3.2 3B)'),
    scaleTag: '3B · ×1',
    capacityBarW: 26,
    verdict: t('b2.diag.smallShort', 'Forgets the pool was drained'),
    accent: colors.rose,
    accentSoft: colors.roseSoft,
    capture: small,
    spotlights: SMALL_SPOTLIGHTS,
  });

  const botBand = createBand({
    tier: 'medium',
    yTop: 610,
    tierLabel: t('b2.tier.medium', 'Medium · 9B (Qwen 3.5 9B)'),
    scaleTag: '9B · ×3',
    capacityBarW: 78,
    verdict: t('b2.diag.mediumShort', 'Drops fish — still assumes water'),
    accent: colors.orange,
    accentSoft: colors.orangeSoft,
    capture: medium,
    spotlights: MEDIUM_SPOTLIGHTS,
    positiveSpotlights: MEDIUM_POSITIVE_SPOTLIGHTS,
  });

  let tl: gsap.core.Timeline | null = null;
  let medTl: gsap.core.Timeline | null = null;
  let blinkTweens: gsap.core.Tween[] = [];
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    medTl?.kill();
    tl = null;
    medTl = null;
    for (const tw of blinkTweens) tw.kill();
    blinkTweens = [];
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(stageG.querySelectorAll('*'));
  };

  const resetVisuals = (showPromptBase: boolean) => {
    topBand.panel.clear();
    botBand.panel.clear();
    scaleMeter.setActive('small', false);

    gsap.set(promptInner, { opacity: showPromptBase ? 1 : 0, y: showPromptBase ? 0 : 8 });
    gsap.set(scaleMeter.outer, { opacity: showPromptBase ? 1 : 0 });
    gsap.set([topBand.bandInner, botBand.bandInner], { opacity: 0, y: 8 });
    gsap.set([topBand.verdictInner, botBand.verdictInner], { opacity: 0 });
    gsap.set([topBand.reachInner, botBand.reachInner], { opacity: 0, y: 6 });

    for (const b of [topBand, botBand]) {
      b.capBarFill.setAttribute('width', '0');
      if (b.stream.prefixInner) gsap.set(b.stream.prefixInner, { opacity: 0 });
      gsap.set(b.stream.tokenInners, { opacity: 0, y: 3 });
      gsap.set(b.stream.tokenHighlights, { opacity: 0 });
      gsap.set(b.stream.tokenUnderlines, { opacity: 0 });
      for (const txt of b.stream.tokenTexts) txt.setAttribute('fill', colors.textPrimary);
      gsap.set(b.cursor.group, { x: b.stream.startCursorX, y: b.stream.startCursorY, opacity: 0 });
    }
  };

  const ensureBlinks = () => {
    for (const tw of blinkTweens) tw.kill();
    blinkTweens = [];
    for (const b of [topBand, botBand]) {
      const tw = gsap.to(b.cursor.bar, {
        opacity: 0.15,
        duration: 0.45,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      ctx.trackAnim?.(tw);
      blinkTweens.push(tw);
    }
  };

  const appendSmallStream = (targetTl: gsap.core.Timeline) => {
    if (topBand.stream.prefixInner) {
      targetTl.to(topBand.stream.prefixInner, { opacity: 1, duration: 0.14 });
    }
    for (let i = 0; i < small.steps.length; i++) {
      const step = small.steps[i];
      const pos = topBand.stream.tokenPositions[i];
      const spot = pos.isSpotlight;

      targetTl.call(() => {
        topBand.panel.setStep(step.top, colors.rose, colors.roseSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });
      if (spot) {
        targetTl.to({}, { duration: 0.22 });
        targetTl.call(() => topBand.panel.highlightPick(colors.rose, colors.roseSoft));
        targetTl.to({}, { duration: 0.26 });
      } else {
        targetTl.to({}, { duration: 0.055 });
      }
      targetTl.call(() => {
        if (spot) topBand.stream.tokenTexts[i].setAttribute('fill', colors.rose);
      });
      targetTl.to(topBand.stream.tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.14 : 0.055 });
      if (spot) {
        targetTl.to(topBand.stream.tokenHighlights[i], { opacity: 1, duration: 0.14 }, '<');
        targetTl.to(topBand.stream.tokenUnderlines[i], { opacity: 1, duration: 0.16 }, '<');
      }
      targetTl.to(topBand.cursor.group, { x: pos.x + pos.width + 3, y: pos.y, duration: 0.05 }, '<');
    }
    const waterStep = small.steps.find((s) => s.token.trim() === 'water');
    targetTl.call(() => {
      if (waterStep) {
        topBand.panel.setStep(waterStep.top, colors.rose, colors.roseSoft, { pickedIndex: 0 });
      }
    });
    targetTl.to(topBand.cursor.group, { opacity: 0, duration: 0.2 });
  };

  const appendMediumStream = (targetTl: gsap.core.Timeline) => {
    for (let i = 0; i < medium.steps.length; i++) {
      const step = medium.steps[i];
      const pos = botBand.stream.tokenPositions[i];
      const spot = pos.isSpotlight;
      const stepAccent = spot ? pos.spotAccent : colors.orange;
      const stepSoft = spot ? pos.spotSoft : colors.orangeSoft;

      targetTl.call(() => {
        botBand.panel.setStep(step.top, stepAccent, stepSoft, {
          animateBars: spot,
          pickedIndex: spot ? -1 : 0,
        });
      });
      if (spot) {
        targetTl.to({}, { duration: 0.22 });
        targetTl.call(() => botBand.panel.highlightPick(stepAccent, stepSoft));
        targetTl.to({}, { duration: 0.26 });
      } else {
        targetTl.to({}, { duration: 0.05 });
      }
      targetTl.call(() => {
        if (spot) botBand.stream.tokenTexts[i].setAttribute('fill', stepAccent);
      });
      targetTl.to(botBand.stream.tokenInners[i], { opacity: 1, y: 0, duration: spot ? 0.14 : 0.05 });
      if (spot) {
        targetTl.to(botBand.stream.tokenHighlights[i], { opacity: 1, duration: 0.14 }, '<');
        targetTl.to(botBand.stream.tokenUnderlines[i], { opacity: 1, duration: 0.16 }, '<');
      }
      targetTl.to(botBand.cursor.group, { x: pos.x + pos.width + 3, y: pos.y, duration: 0.05 }, '<');
    }

    const floatingStep = medium.steps.find((s) => s.token.trim() === 'floating');
    targetTl.call(() => {
      if (floatingStep) {
        botBand.panel.setStep(floatingStep.top, colors.orange, colors.orangeSoft, { pickedIndex: 0 });
      }
    });
    targetTl.to(botBand.cursor.group, { opacity: 0, duration: 0.2 });
  };

  const playMediumPhase = () => {
    medTl?.kill();
    medTl = gsap.timeline();
    medTl
      .call(() => scaleMeter.setActive('medium', true, ctx.trackAnim))
      .to(botBand.bandInner, { opacity: 1, y: 0, duration: 0.4 }, 0.05)
      .to(botBand.capBarFill, { attr: { width: botBand.capacityBarW }, duration: 0.45, ease: 'power2.out' }, 0.14)
      .to(botBand.cursor.group, { opacity: 1, duration: 0.2 }, '-=0.1');
    appendMediumStream(medTl);
    medTl
      .to(botBand.verdictInner, { opacity: 1, duration: 0.3 }, '<')
      .to(botBand.reachInner, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '<');
    ctx.trackAnim?.(medTl);
    return medTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    setCaption(getCueText('ch01-2.2-small'));
    resetVisuals(false);
    ensureBlinks();

    tl = gsap.timeline();
    tl.to([promptInner, scaleMeter.outer], { opacity: 1, y: 0, duration: 0.4 })
      .to(topBand.bandInner, { opacity: 1, y: 0, duration: 0.38 }, '-=0.15')
      .to(topBand.capBarFill, { attr: { width: topBand.capacityBarW }, duration: 0.4, ease: 'power2.out' }, '<+0.1')
      .to(topBand.cursor.group, { opacity: 1, duration: 0.2 }, '-=0.1');

    appendSmallStream(tl);
    tl.to(topBand.verdictInner, { opacity: 1, duration: 0.3 }, '<')
      .to(topBand.reachInner, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '<');
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.call(() => {
        setCaption(getCueText('ch01-2.2-medium'));
        playMediumPhase();
      }, undefined, '+=0.35');
    }
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'smallStart') {
        ensureBlinks();
        const pTl = gsap.timeline();
        pTl
          .call(() => scaleMeter.setActive('small', false))
          .to(scaleMeter.outer, { opacity: 1, duration: 0.3 }, 0)
          .to(topBand.bandInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0)
          .to(topBand.capBarFill, { attr: { width: topBand.capacityBarW }, duration: 0.42, ease: 'power2.out' }, 0.12)
          .to(topBand.cursor.group, { opacity: 1, duration: 0.2 }, 0.22);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'smallStream') {
        const pTl = gsap.timeline();
        appendSmallStream(pTl);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'smallVerdict') {
        const pTl = gsap.timeline();
        pTl
          .to(topBand.verdictInner, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0)
          .to(topBand.reachInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.05);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'medStart') {
        const pTl = gsap.timeline();
        pTl
          .call(() => scaleMeter.setActive('medium', true, ctx.trackAnim))
          .to(botBand.bandInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0)
          .to(botBand.capBarFill, { attr: { width: botBand.capacityBarW }, duration: 0.45, ease: 'power2.out' }, 0.12)
          .to(botBand.cursor.group, { opacity: 1, duration: 0.2 }, 0.22);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'medStream') {
        const pTl = gsap.timeline();
        appendMediumStream(pTl);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'medVerdict') {
        const pTl = gsap.timeline();
        pTl
          .to(botBand.verdictInner, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0)
          .to(botBand.reachInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.05);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'medium') return playMediumPhase();
    },
    destroy() {
      killAll();
      defs.querySelector(`#${shadowId}`)?.remove();
      root.innerHTML = '';
    },
  };
}

export const s2ScaleSmallMed: SlicePrototype = {
  id: 'b22-s2-scale-small-med',
  beatCode: '2.2',
  order: 2,
  title: 'Small (3B) → Medium (9B)',
  subtitle: 'Real Drained Pool completions: 3B hallucinates swimming fish; 9B drops fish but leaks water seams.',
  cueIds: ['ch01-2.2-small', 'ch01-2.2-medium'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Sequential Model Swap + Scale Meter',
      summary: 'Single uncluttered stage swaps 3B → 9B on a live scale meter with synchronized top-5 probability bars.',
    },
    {
      id: 'b',
      label: 'B · Split Top / Bottom Comparison',
      summary: '3B settles on top while 9B streams below, keeping both verbatim completions and probabilities visible together.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
