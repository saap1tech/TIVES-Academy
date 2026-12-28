import gsap from 'gsap';
import { clamp, createSoftShadowDef, svgEl, svgText } from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';
import {
  BEAT22_DATA,
  createCursor,
  createProbPanel,
  getTierCapture,
  layoutTokens,
  renderWrappedPrompt,
} from './shared';

const { colors, fonts } = THEME;

// First 8 real steps from Llama 3.3 70B ("he saw a vast, empty concrete basin")
const DEMO_STEP_COUNT = 8;

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const { svg, defs, root, uid, t, getCueText, setCaption } = ctx;
  const shadowId = `s1a-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const large = getTierCapture('large');
  const demoSteps = large.steps.slice(0, DEMO_STEP_COUNT);

  const stageG = svgEl('g', {}, root);

  // Subtle top kicker
  const kickerOuter = svgEl('g', { transform: 'translate(220, 155)' }, stageG);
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

  // Prompt label
  const promptLabelOuter = svgEl('g', { transform: 'translate(220, 215)' }, stageG);
  const promptLabelInner = svgEl('g', { opacity: 0 }, promptLabelOuter);
  svgText(
    t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    promptLabelInner
  );

  // Editorial prompt text (open white canvas)
  const promptOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const promptInner = svgEl('g', { opacity: 0 }, promptOuter);
  const promptRes = renderWrappedPrompt({
    svg,
    parent: promptInner,
    text: BEAT22_DATA.prompt,
    x: 220,
    y: 268,
    maxWidth: 1460,
    lineHeight: 54,
    fontSize: 34,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.cobalt,
    highlightSoft: colors.cobaltSoft,
  });

  // Layout the 8 real completion tokens continuing smoothly on the next line or after prompt
  const tokenLayout = layoutTokens({
    svg,
    tokens: demoSteps.map((s) => s.token),
    startX: 220,
    startY: promptRes.endY + 62,
    maxWidth: 1460,
    lineHeight: 58,
    fontFamily: fonts.ui,
    fontSize: 38,
    fontWeight: 600,
    spaceBeforeFirst: false,
  });

  const tokenInners: SVGGElement[] = [];
  const tokenTexts: SVGTextElement[] = [];
  const tokenBgs: SVGRectElement[] = [];

  for (const tok of tokenLayout.tokens) {
    const outer = svgEl('g', { transform: `translate(${tok.x.toFixed(1)}, ${tok.y.toFixed(1)})` }, stageG);
    const inner = svgEl('g', { opacity: 0 }, outer);
    const bg = svgEl(
      'rect',
      {
        x: -5,
        y: -34,
        width: Math.max(12, tok.width + 10),
        height: 44,
        rx: 7,
        fill: colors.cobaltSoft,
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
        'font-size': 38,
        'font-weight': 600,
      },
      inner
    );
    tokenInners.push(inner);
    tokenTexts.push(txt);
    tokenBgs.push(bg);
  }

  // Subtle context-window framing (expands as each token appends)
  const startCursorX = tokenLayout.tokens[0]?.x ?? 220;
  const startCursorY = tokenLayout.tokens[0]?.y ?? promptRes.endY + 62;
  const contextOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const contextInner = svgEl('g', { opacity: 0 }, contextOuter);
  svgEl(
    'rect',
    {
      x: 196,
      y: 228,
      width: 1504,
      height: startCursorY - 228 + 20,
      rx: 14,
      fill: colors.surface,
      'fill-opacity': 0.45,
      stroke: colors.border,
      'stroke-width': 1.1,
    },
    contextInner
  );
  // Crisp cobalt left accent bar on context frame
  svgEl(
    'rect',
    {
      x: 196,
      y: 242,
      width: 3.5,
      height: startCursorY - 228 - 8,
      rx: 1.75,
      fill: colors.cobalt,
      opacity: 0.75,
    },
    contextInner
  );
  // Live expanding underline tracking how far generated context reaches
  const contextSpanLine = svgEl(
    'line',
    {
      x1: 220,
      y1: startCursorY + 14,
      x2: 220,
      y2: startCursorY + 14,
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.5,
    },
    contextInner
  );

  // Move contextInner behind prompt & tokens
  stageG.insertBefore(contextOuter, promptOuter);

  // Moving cursor (positioned purely via GSAP x/y — no SVG transform attr!)
  const cursor = createCursor(stageG, 40, colors.cobalt);
  gsap.set(cursor.group, { x: startCursorX, y: startCursorY, opacity: 0 });

  // Floating ranked-candidates dropdown anchored beneath cursor (purely GSAP x/y)
  const panelW = 390;
  const panelOffsetY = 46;
  const panel = createProbPanel({
    parent: stageG,
    width: panelW,
    rowCount: 5,
    rowHeight: 38,
    headerLabel: t('b2.panel.nextToken', 'Next-token odds'),
    compact: true,
    shadowFilterId: shadowId,
  });
  gsap.set(panel.outer, { x: startCursorX - 12, y: startCursorY + panelOffsetY, opacity: 0 });

  // Curved input-feed arrow: Context -> Predictor panel (redrawn per token step)
  const feedArrowG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, stageG);
  const feedPath = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    feedArrowG
  );
  const feedHead = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    feedArrowG
  );
  const feedDot = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 3.8,
      fill: colors.cobalt,
      opacity: 0,
    },
    feedArrowG
  );

  const updateFeedArrow = (cursorX: number, cursorY: number, panelX: number, panelY: number) => {
    const sx = cursorX + 2;
    const sy = cursorY + 14;
    const ex = clamp(cursorX + 18, panelX + 26, panelX + panelW - 26);
    const ey = panelY - 4;
    const midY = (sy + ey) / 2;
    feedPath.setAttribute(
      'd',
      `M ${sx.toFixed(1)} ${sy.toFixed(1)} C ${sx.toFixed(1)} ${midY.toFixed(1)}, ${ex.toFixed(1)} ${midY.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`
    );
    feedHead.setAttribute(
      'd',
      `M ${(ex - 5).toFixed(1)} ${(ey - 6).toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)} L ${(ex + 5).toFixed(1)} ${(ey - 6).toFixed(1)}`
    );
    feedDot.setAttribute('cx', sx.toFixed(1));
    feedDot.setAttribute('cy', sy.toFixed(1));
  };

  // Physical flying token pill that detaches from Row #1 and glides into the sentence
  const flyingTokenG = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, stageG);
  const flyingTokenBg = svgEl(
    'rect',
    {
      x: -8,
      y: -30,
      width: 90,
      height: 38,
      rx: 8,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.6,
    },
    flyingTokenG
  );
  const flyingTokenTxt = svgText(
    '',
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 32,
      'font-weight': 700,
    },
    flyingTokenG
  );

  // Minimal 4-step loop phase strip at bottom with physical autoregressive return arc
  const phases = [
    t('b2.loop.rank', '1 · Rank'),
    t('b2.loop.pick', '2 · Pick'),
    t('b2.loop.append', '3 · Append'),
    t('b2.loop.repeat', '4 · Repeat'),
  ];
  const phaseOuter = svgEl('g', { transform: 'translate(960, 868)' }, stageG);
  const phaseInner = svgEl('g', { opacity: 0 }, phaseOuter);
  const phasePills: Array<{ rect: SVGRectElement; txt: SVGTextElement }> = [];
  const pillW = 148;
  const pillGap = 24;
  const totalPhaseW = phases.length * pillW + (phases.length - 1) * pillGap;
  const phaseStartX = -totalPhaseW / 2;

  for (let i = 0; i < phases.length; i++) {
    const px = phaseStartX + i * (pillW + pillGap);
    const rect = svgEl(
      'rect',
      {
        x: px,
        y: -18,
        width: pillW,
        height: 36,
        rx: 18,
        fill: colors.surface,
        stroke: colors.border,
        'stroke-width': 1.2,
      },
      phaseInner
    );
    const txt = svgText(
      phases[i],
      {
        x: px + pillW / 2,
        y: 5,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 600,
      },
      phaseInner
    );
    phasePills.push({ rect, txt });
    if (i < phases.length - 1) {
      svgText(
        '→',
        {
          x: px + pillW + pillGap / 2,
          y: 5,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.ui,
          'font-size': 15,
        },
        phaseInner
      );
    }
  }

  // Curved return-loop arrow sweeping from 4 · Repeat back into 1 · Rank
  const loopRightX = phaseStartX + totalPhaseW;
  const loopLeftX = phaseStartX;
  const loopY = 48;
  const returnLoopPath = svgEl(
    'path',
    {
      d: `M ${(loopRightX - 30).toFixed(1)} 20 L ${(loopRightX - 30).toFixed(1)} ${(loopY - 12).toFixed(1)} Q ${(loopRightX - 30).toFixed(1)} ${loopY.toFixed(1)}, ${(loopRightX - 46).toFixed(1)} ${loopY.toFixed(1)} L ${(loopLeftX + 46).toFixed(1)} ${loopY.toFixed(1)} Q ${(loopLeftX + 30).toFixed(1)} ${loopY.toFixed(1)}, ${(loopLeftX + 30).toFixed(1)} ${(loopY - 12).toFixed(1)} L ${(loopLeftX + 30).toFixed(1)} 24`,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
    },
    phaseInner
  );
  const returnArrowHead = svgEl(
    'path',
    {
      d: `M ${(loopLeftX + 24).toFixed(1)} 30 L ${(loopLeftX + 30).toFixed(1)} 22 L ${(loopLeftX + 36).toFixed(1)} 30`,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    phaseInner
  );
  const loopPulseDot = svgEl(
    'circle',
    {
      cx: loopRightX - 30,
      cy: loopY,
      r: 4.5,
      fill: colors.cobalt,
      opacity: 0,
    },
    phaseInner
  );

  const setActivePhase = (activeIdx: number) => {
    for (let i = 0; i < phasePills.length; i++) {
      const active = i === activeIdx;
      phasePills[i].rect.setAttribute('fill', active ? colors.cobaltSoft : colors.surface);
      phasePills[i].rect.setAttribute('stroke', active ? colors.cobalt : colors.border);
      phasePills[i].txt.setAttribute('fill', active ? colors.cobalt : colors.textMuted);
    }
    const isRepeat = activeIdx === 3;
    returnLoopPath.setAttribute('stroke', isRepeat ? colors.cobalt : colors.borderStrong);
    returnLoopPath.setAttribute('stroke-width', isRepeat ? '2.4' : '1.8');
    returnArrowHead.setAttribute('stroke', isRepeat ? colors.cobalt : colors.borderStrong);
    returnArrowHead.setAttribute('stroke-width', isRepeat ? '2.4' : '1.8');
  };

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

  const resetVisuals = (showPromptBase: boolean) => {
    panel.clear();
    setActivePhase(-1);

    gsap.set([kickerInner, promptLabelInner, promptInner], {
      opacity: showPromptBase ? 1 : 0,
      y: showPromptBase ? 0 : 8,
    });
    gsap.set(contextInner, { opacity: showPromptBase ? 1 : 0 });
    contextSpanLine.setAttribute('x2', '220');
    gsap.set(phaseInner, { opacity: 0, y: 8 });
    gsap.set(tokenInners, { opacity: 0, y: 6 });
    gsap.set(tokenBgs, { opacity: 0 });
    for (const txt of tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    const initPanelX = clamp(startCursorX - 16, 200, 1720 - panelW);
    const initPanelY = startCursorY + panelOffsetY;
    gsap.set(cursor.group, { x: startCursorX, y: startCursorY, opacity: 0 });
    gsap.set(panel.outer, {
      x: initPanelX,
      y: initPanelY,
      opacity: 0,
    });
    updateFeedArrow(startCursorX, startCursorY, initPanelX, initPanelY);
    gsap.set(feedArrowG, { opacity: 0 });
    gsap.set(feedDot, { opacity: 0 });
    gsap.set(flyingTokenG, { opacity: 0, x: initPanelX + 26, y: initPanelY + 56, scale: 0.92 });
    gsap.set(loopPulseDot, { opacity: 0, attr: { cx: loopRightX - 30, cy: loopY } });
  };

  const ensureBlink = () => {
    blinkTween?.kill();
    blinkTween = gsap.to(cursor.bar, {
      opacity: 0.15,
      duration: 0.48,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    ctx.trackAnim?.(blinkTween);
  };

  const appendLoopSteps = (targetTl: gsap.core.Timeline) => {
    for (let i = 0; i < demoSteps.length; i++) {
      const step = demoSteps[i];
      const tok = tokenLayout.tokens[i];
      const isSlow = i < 3;
      const rankDur = isSlow ? 0.3 : 0.18;
      const pickDur = isSlow ? 0.22 : 0.12;
      const flyDur = isSlow ? 0.24 : 0.15;
      const panelX = clamp(tok.x - 16, 200, 1720 - panelW);
      const panelY = tok.y + panelOffsetY;

      // 1. Rank: glide dropdown under cursor, pulse feed-in arrow from context -> panel
      targetTl.call(() => {
        setActivePhase(0);
        updateFeedArrow(tok.x, tok.y, panelX, panelY);
        panel.setStep(step.top, colors.cobalt, colors.cobaltSoft, { animateBars: true });
      });
      targetTl.to(panel.outer, { x: panelX, y: panelY, duration: 0.2, ease: 'power2.out' });
      targetTl.to(feedArrowG, { opacity: 0.85, duration: 0.14 }, '<');
      targetTl.fromTo(
        feedDot,
        { opacity: 0.95, attr: { cx: tok.x + 2, cy: tok.y + 14 } },
        {
          opacity: 0,
          attr: { cx: clamp(tok.x + 18, panelX + 26, panelX + panelW - 26), cy: panelY - 4 },
          duration: 0.22,
          ease: 'power2.in',
          immediateRender: false,
        },
        '<'
      );
      targetTl.to({}, { duration: rankDur });

      // 2. Pick: highlight #1 candidate
      targetTl.call(() => {
        setActivePhase(1);
        panel.highlightPick(colors.cobalt, colors.cobaltSoft);
      });
      targetTl.to({}, { duration: pickDur });

      // 3. Append: detach winning token from Row #1 and glide it up into the sentence
      targetTl.call(() => {
        setActivePhase(2);
        flyingTokenTxt.textContent = tok.display;
        flyingTokenBg.setAttribute('width', String(Math.max(36, tok.width + 16)));
        gsap.set(flyingTokenG, {
          x: panelX + 36,
          y: panelY + 62,
          scale: 0.82,
          opacity: 0.96,
        });
      });
      targetTl.to(flyingTokenG, {
        x: tok.x,
        y: tok.y,
        scale: 1,
        duration: flyDur,
        ease: 'power2.inOut',
      });
      targetTl.call(() => {
        tokenTexts[i].setAttribute('fill', colors.cobalt);
      });
      targetTl.set(flyingTokenG, { opacity: 0 });
      targetTl.to(tokenInners[i], { opacity: 1, y: 0, duration: 0.12, ease: 'power2.out' });
      targetTl.to(tokenBgs[i], { opacity: 1, duration: 0.12 }, '<');

      // 4. Repeat: expand context bracket, shift cursor right, zip pulse along return-loop arc
      const nextCursorX = tok.x + tok.width + 4;
      const nextCursorY = tok.y;
      targetTl.call(() => setActivePhase(3));
      targetTl.to(cursor.group, { x: nextCursorX, y: nextCursorY, duration: 0.2, ease: 'power2.inOut' });
      targetTl.to(
        contextSpanLine,
        { attr: { x2: nextCursorX }, duration: 0.2, ease: 'power2.inOut' },
        '<'
      );
      targetTl.to(tokenBgs[i], { opacity: 0, duration: 0.28 }, '<');
      targetTl.fromTo(
        loopPulseDot,
        { opacity: 1, attr: { cx: loopRightX - 30, cy: loopY } },
        {
          opacity: 0.25,
          attr: { cx: loopLeftX + 30, cy: loopY },
          duration: isSlow ? 0.26 : 0.16,
          ease: 'power2.inOut',
          immediateRender: false,
        },
        '<'
      );
      targetTl.set(loopPulseDot, { opacity: 0 });
      targetTl.call(() => {
        tokenTexts[i].setAttribute('fill', colors.textPrimary);
      });
    }
    targetTl.to(feedArrowG, { opacity: 0.35, duration: 0.25 });
    targetTl.call(() => setActivePhase(-1));
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    setCaption(getCueText('ch01-2.2-setup'));
    resetVisuals(false);
    ensureBlink();

    tl = gsap.timeline();
    tl.to([kickerInner, promptLabelInner], { opacity: 1, y: 0, duration: 0.4, stagger: 0.08, ease: 'power2.out' })
      .to([contextInner, promptInner], { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, '-=0.18')
      .to(phaseInner, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, '-=0.25')
      .to([cursor.group, feedArrowG], { opacity: 1, duration: 0.25 }, '-=0.1')
      .to(panel.outer, { opacity: 1, duration: 0.3, ease: 'power2.out' }, '+=0.1');

    appendLoopSteps(tl);
    ctx.trackAnim?.(tl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'prompt') {
        const pTl = gsap.timeline();
        pTl
          .fromTo([kickerInner, promptLabelInner], { opacity: 0.4, y: 6 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.06 }, 0)
          .fromTo([contextInner, promptInner], { opacity: 0.4, y: 6 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0.08);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'panel') {
        ensureBlink();
        const pTl = gsap.timeline();
        pTl
          .call(() => {
            setActivePhase(0);
            panel.setStep(demoSteps[0].top, colors.cobalt, colors.cobaltSoft, { animateBars: true });
          })
          .to(cursor.group, { opacity: 1, duration: 0.25 }, 0)
          .to(feedArrowG, { opacity: 0.85, duration: 0.25 }, 0.04)
          .to(panel.outer, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.06)
          .to(phaseInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.12);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'loop') {
        const pTl = gsap.timeline();
        appendLoopSteps(pTl);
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

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const { svg, defs, root, uid, t, getCueText, setCaption } = ctx;
  const shadowId = `s1b-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const large = getTierCapture('large');
  const demoSteps = large.steps.slice(0, DEMO_STEP_COUNT);

  const stageG = svgEl('g', {}, root);

  // Subtle top kicker
  const kickerOuter = svgEl('g', { transform: 'translate(190, 155)' }, stageG);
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

  // Left column: editorial prompt + live completion
  const promptLabelOuter = svgEl('g', { transform: 'translate(190, 230)' }, stageG);
  const promptLabelInner = svgEl('g', { opacity: 0 }, promptLabelOuter);
  svgText(
    t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 12.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    promptLabelInner
  );

  const promptOuter = svgEl('g', { transform: 'translate(0, 0)' }, stageG);
  const promptInner = svgEl('g', { opacity: 0 }, promptOuter);
  const promptRes = renderWrappedPrompt({
    svg,
    parent: promptInner,
    text: BEAT22_DATA.prompt,
    x: 190,
    y: 282,
    maxWidth: 920,
    lineHeight: 50,
    fontSize: 31,
    color: colors.textMuted,
    highlightPhrase: 'drained for repairs all summer',
    highlightColor: colors.cobalt,
    highlightSoft: colors.cobaltSoft,
  });

  // Subtle divider between prompt and generated stream
  const dividerY = promptRes.endY + 34;
  const dividerLine = svgEl(
    'line',
    {
      x1: 190,
      y1: dividerY,
      x2: 1110,
      y2: dividerY,
      stroke: colors.border,
      'stroke-width': 1.2,
      opacity: 0,
    },
    stageG
  );

  const tokenLayout = layoutTokens({
    svg,
    tokens: demoSteps.map((s) => s.token),
    startX: 190,
    startY: dividerY + 64,
    maxWidth: 920,
    lineHeight: 58,
    fontFamily: fonts.ui,
    fontSize: 38,
    fontWeight: 600,
    spaceBeforeFirst: false,
  });

  const tokenInners: SVGGElement[] = [];
  const tokenTexts: SVGTextElement[] = [];
  const tokenBgs: SVGRectElement[] = [];

  for (const tok of tokenLayout.tokens) {
    const outer = svgEl('g', { transform: `translate(${tok.x.toFixed(1)}, ${tok.y.toFixed(1)})` }, stageG);
    const inner = svgEl('g', { opacity: 0 }, outer);
    const bg = svgEl(
      'rect',
      {
        x: -5,
        y: -34,
        width: Math.max(12, tok.width + 10),
        height: 44,
        rx: 7,
        fill: colors.cobaltSoft,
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
        'font-size': 38,
        'font-weight': 600,
      },
      inner
    );
    tokenInners.push(inner);
    tokenTexts.push(txt);
    tokenBgs.push(bg);
  }

  // Cursor (pure GSAP x/y)
  const startCursorX = tokenLayout.tokens[0]?.x ?? 190;
  const startCursorY = tokenLayout.tokens[0]?.y ?? dividerY + 64;
  const cursor = createCursor(stageG, 40, colors.cobalt);
  gsap.set(cursor.group, { x: startCursorX, y: startCursorY, opacity: 0 });

  // Right margin probability rail (static outer transform, animated inner)
  const railX = 1200;
  const railY = 250;
  const railW = 530;
  const panel = createProbPanel({
    parent: stageG,
    width: railW,
    rowCount: 5,
    rowHeight: 54,
    headerLabel: t('b2.panel.nextToken', 'Next-token odds'),
    compact: false,
    shadowFilterId: shadowId,
  });
  panel.outer.setAttribute('transform', `translate(${railX}, ${railY})`);
  gsap.set(panel.inner, { opacity: 0, y: 12 });

  // Delicate curved cobalt leader line from cursor to row #1 of the right rail
  const leaderPath = svgEl(
    'path',
    {
      d: '',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 5',
      opacity: 0,
    },
    stageG
  );

  const updateLeader = (cx: number, cy: number) => {
    const startX = cx + 12;
    const startY = cy - 12;
    const endX = railX - 8;
    const endY = railY + 75;
    const midX = (startX + endX) / 2;
    leaderPath.setAttribute(
      'd',
      `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${midX.toFixed(1)} ${startY.toFixed(1)}, ${midX.toFixed(1)} ${endY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`
    );
  };

  // Bottom takeaway line
  const footOuter = svgEl('g', { transform: 'translate(960, 915)' }, stageG);
  const footInner = svgEl('g', { opacity: 0 }, footOuter);
  svgText(
    t('b2.callout.sameEngine', 'Exact same next-token probability picker — only scale changed'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 500,
    },
    footInner
  );

  let tl: gsap.core.Timeline | null = null;
  let blinkTween: gsap.core.Tween | null = null;

  const replay = () => {
    tl?.kill();
    blinkTween?.kill();

    setCaption(getCueText('ch01-2.2-setup'));
    panel.clear();

    gsap.set([kickerInner, promptLabelInner, promptInner, footInner], { opacity: 0, y: 8 });
    gsap.set(panel.inner, { opacity: 0, y: 12 });
    gsap.set([dividerLine, leaderPath], { opacity: 0 });
    gsap.set(tokenInners, { opacity: 0, y: 6 });
    gsap.set(tokenBgs, { opacity: 0 });
    for (const txt of tokenTexts) txt.setAttribute('fill', colors.textPrimary);

    gsap.set(cursor.group, { x: startCursorX, y: startCursorY, opacity: 0 });
    updateLeader(startCursorX, startCursorY);

    blinkTween = gsap.to(cursor.bar, {
      opacity: 0.15,
      duration: 0.48,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });

    tl = gsap.timeline();
    tl.to([kickerInner, promptLabelInner], { opacity: 1, y: 0, duration: 0.35, stagger: 0.08 })
      .to(promptInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '-=0.15')
      .to(dividerLine, { opacity: 1, duration: 0.3 }, '-=0.2')
      .to(panel.inner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '-=0.2')
      .to([cursor.group, leaderPath], { opacity: 1, duration: 0.25 }, '-=0.1');

    for (let i = 0; i < demoSteps.length; i++) {
      const step = demoSteps[i];
      const tok = tokenLayout.tokens[i];
      const isSlow = i < 4 || i === 5 || i === 7;
      const rankDur = isSlow ? 0.45 : 0.25;
      const pickDur = isSlow ? 0.34 : 0.18;

      tl.call(() => {
        updateLeader(tok.x, tok.y);
        panel.setStep(step.top, colors.cobalt, colors.cobaltSoft, { animateBars: true });
      });
      tl.to({}, { duration: rankDur });

      tl.call(() => {
        panel.highlightPick(colors.cobalt, colors.cobaltSoft);
      });
      tl.to({}, { duration: pickDur });

      tl.call(() => {
        tokenTexts[i].setAttribute('fill', colors.cobalt);
      });
      tl.to(tokenInners[i], { opacity: 1, y: 0, duration: 0.22, ease: 'power2.out' });
      tl.to(tokenBgs[i], { opacity: 1, duration: 0.16 }, '<');

      const nextX = tok.x + tok.width + 4;
      const nextY = tok.y;
      tl.to(cursor.group, {
        x: nextX,
        y: nextY,
        duration: 0.22,
        ease: 'power2.inOut',
        onUpdate: () => {
          const cx = Number(gsap.getProperty(cursor.group, 'x'));
          const cy = Number(gsap.getProperty(cursor.group, 'y'));
          updateLeader(cx, cy);
        },
      });
      tl.to(tokenBgs[i], { opacity: 0, duration: 0.35 }, '<');
      tl.call(() => {
        tokenTexts[i].setAttribute('fill', colors.textPrimary);
      });
    }

    tl.to(footInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '+=0.15');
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

export const s1TokenLoop: SlicePrototype = {
  id: 'b22-s1-token-loop',
  beatCode: '2.2',
  order: 1,
  title: 'Next-Token Prediction Loop',
  subtitle: 'Ranked candidate tokens + probabilities beside the cursor → pick → append → repeat.',
  cueIds: ['ch01-2.2-setup'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Floating Cursor Dropdown',
      summary: 'Ranked top-5 probability dropdown glides directly beneath the moving cursor as each token appends.',
    },
    {
      id: 'b',
      label: 'B · Inline Margin Probability Rail',
      summary: 'Dedicated right-hand probability rail linked to the live cursor by a dynamic cobalt leader line.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
