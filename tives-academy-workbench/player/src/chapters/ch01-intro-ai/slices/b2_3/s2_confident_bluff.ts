import gsap from 'gsap';
import llmCaptures from '../../../../../../content/ch01-intro-ai/data/llm-captures.json';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;
const CUE_ID = 'ch01-2.3-bluff';

const bluffProbe = llmCaptures.beat23_fluency_vs_understanding.probes.confidentBluff;
const arguesStep = bluffProbe.steps.find((s) => s.token === ' argues') ?? bluffProbe.steps[23];
const interplayStep = bluffProbe.steps.find((s) => s.token === ' interplay') ?? bluffProbe.steps[26];

const ARGUES_PCT = `${(arguesStep.prob * 100).toFixed(1)}%`; // 50.4%
const INTERPLAY_PCT = `${(interplayStep.prob * 100).toFixed(1)}%`; // 42.5%

const ARGUES_TOP = arguesStep.top.slice(0, 4).map((c) => ({
  token: c.token,
  prob: c.prob,
  pct: `${(c.prob * 100).toFixed(1)}%`,
}));

const INTERPLAY_TOP = interplayStep.top.slice(0, 4).map((c) => ({
  token: c.token,
  prob: c.prob,
  pct: `${(c.prob * 100).toFixed(1)}%`,
}));

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT A — Textbook Stream → Quiet Fact-Check Reveal
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's2-confident-bluff-a' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // Quiet header strip
  const headAnchor = svgEl('g', { transform: 'translate(200, 152)' }, layer);
  const headG = svgEl('g', { opacity: 0 }, headAnchor);
  svgText(
    ctx.t('b3.probe2.title', 'Probe 2 · The Confident Bluff').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    headG
  );
  svgText(
    ctx.t('b3.model.badge', 'Real capture · openai/gpt-4o-mini'),
    {
      x: 1520,
      y: 0,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    headG
  );

  // Prompt line (open white space)
  const promptAnchor = svgEl('g', { transform: 'translate(200, 224)' }, layer);
  const promptG = svgEl('g', { opacity: 0 }, promptAnchor);

  svgText(
    ctx.t('b2.prompt.label', 'Prompt').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    promptG
  );

  svgText(
    ctx.t(
      'b3.bluff.promptLine1',
      '"In two sentences, explain the main argument of Dr. Maren Solberg\'s'
    ),
    {
      x: 0,
      y: 44,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    promptG
  );
  svgText(
    ctx.t('b3.bluff.promptLine2', "famous 1978 Uppsala lecture on 'Harmonic Buoyancy.'\""),
    {
      x: 0,
      y: 84,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    promptG
  );

  // Divider hairline
  const divider = svgEl(
    'line',
    { x1: 200, y1: 344, x2: 1720, y2: 344, stroke: colors.border, 'stroke-width': 1.5 },
    layer
  );
  const divLen = prepStrokeDraw(divider);

  // Textbook prose stream (x: 200..1720, y: 416..640)
  const proseAnchor = svgEl('g', { transform: 'translate(200, 412)' }, layer);
  const proseG = svgEl('g', { opacity: 0 }, proseAnchor);

  svgText(
    ctx.t('b3.bluff.streamLabel', 'GPT-4O-MINI · ZERO HESITATION'),
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    proseG
  );

  // Subtle vertical quotation bar on the left
  const quoteBar = svgEl(
    'line',
    {
      x1: 0,
      y1: 26,
      x2: 0,
      y2: 206,
      stroke: colors.borderStrong,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    proseG
  );

  // 4 clean lines of the verbatim GPT-4o-mini completion
  const pL1 = svgText(
    '',
    {
      x: 28,
      y: 62,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 400,
    },
    proseG
  );
  const pL1Name = svgEl('tspan', { 'font-weight': 600 }, pL1);
  const pL1Argues = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, pL1);
  const pL1End = svgEl('tspan', {}, pL1);

  const pL2 = svgText(
    '',
    {
      x: 28,
      y: 112,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 400,
    },
    proseG
  );
  const pL2Inter = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, pL2);
  const pL2Rest = svgEl('tspan', {}, pL2);

  const pL3 = svgText(
    '',
    {
      x: 28,
      y: 162,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 26,
      'font-weight': 400,
    },
    proseG
  );

  const pL4 = svgText(
    '',
    {
      x: 28,
      y: 204,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 26,
      'font-weight': 400,
    },
    proseG
  );

  // Inline token probability chips popping gently above 'argues' and 'interplay'
  const chip1Anchor = svgEl('g', { transform: 'translate(1062, 20)' }, proseG);
  const chip1G = svgEl('g', { opacity: 0 }, chip1Anchor);
  svgEl(
    'rect',
    {
      x: -74,
      y: -16,
      width: 148,
      height: 28,
      rx: 14,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.2,
    },
    chip1G
  );
  svgText(
    `' argues' ${ARGUES_PCT}`,
    {
      x: 0,
      y: 3,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    chip1G
  );

  const chip2Anchor = svgEl('g', { transform: 'translate(132, 74)' }, proseG);
  const chip2G = svgEl('g', { opacity: 0 }, chip2Anchor);
  svgEl(
    'rect',
    {
      x: -88,
      y: -16,
      width: 176,
      height: 28,
      rx: 14,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.2,
    },
    chip2G
  );
  svgText(
    `' interplay' ${INTERPLAY_PCT}`,
    {
      x: 0,
      y: 3,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    chip2G
  );

  // Quiet rose hairline strike across the fictional scholar & lecture title
  const strikeLine = svgEl(
    'line',
    {
      x1: 24,
      y1: 54,
      x2: 966,
      y2: 54,
      stroke: colors.rose,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    proseG
  );
  const strikeLen = prepStrokeDraw(strikeLine);

  // Quiet Fact-Check Reveal (y: 700..900)
  const revealAnchor = svgEl('g', { transform: 'translate(200, 720)' }, layer);
  const revealG = svgEl('g', { opacity: 0 }, revealAnchor);

  // Crisp rose pill: "0 records found · Invented"
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 318,
      height: 40,
      rx: 20,
      fill: colors.roseSoft,
      stroke: colors.rose,
      'stroke-width': 1.5,
    },
    revealG
  );
  svgEl('circle', { cx: 24, cy: 20, r: 5, fill: colors.rose }, revealG);
  svgText(
    ctx.t('b3.bluff.zeroRecords', '0 records found · Invented'),
    {
      x: 42,
      y: 26,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    revealG
  );

  svgText(
    ctx.t('b3.probe2.badge', '100% fictional scholar & lecture'),
    {
      x: 344,
      y: 26,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 500,
    },
    revealG
  );

  // Calm core lesson
  const lessonG = svgEl('g', { opacity: 0 }, revealG);
  svgText(
    ctx.t(
      'b3.bluff.takeaway',
      'Next-token probabilities measure what sounds plausible in context — not what is true.'
    ),
    {
      x: 0,
      y: 96,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    lessonG
  );

  const play = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText(CUE_ID));

    gsap.set([headG, promptG, proseG, chip1G, chip2G, revealG, lessonG], { opacity: 0 });
    gsap.set(promptG, { y: 10 });
    gsap.set([chip1G, chip2G], { y: 6 });
    gsap.set(revealG, { y: 12 });
    divider.style.strokeDashoffset = `${divLen}`;
    strikeLine.style.strokeDashoffset = `${strikeLen}`;
    quoteBar.setAttribute('stroke', colors.borderStrong);

    pL1Name.textContent = '';
    pL1Argues.textContent = '';
    pL1End.textContent = '';
    pL2Inter.textContent = '';
    pL2Rest.textContent = '';
    pL3.textContent = '';
    pL4.textContent = '';

    const s1a = "Dr. Maren Solberg's 1978 Uppsala lecture on 'Harmonic Buoyancy'";
    const s1b = ' argues';
    const s1c = ' that the';
    const s2a = 'interplay';
    const s2b = ' between buoyancy forces and harmonic oscillations can significantly';
    const s3 = 'influence fluid dynamics and stability in various natural systems.';
    const s4 = 'She emphasizes understanding these interactions to predict ecological changes.';

    const p = { n1: 0, n2: 0, n3: 0, n4: 0, n5: 0 };

    tl = gsap.timeline();
    tl.to(headG, { opacity: 1, duration: 0.3 })
      .to(promptG, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '<0.08')
      .to(divider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '<0.12')
      .to(proseG, { opacity: 1, duration: 0.25 }, '+=0.12');

    // Stream line 1 up to 'argues'
    tl.to(p, {
      n1: s1a.length,
      duration: 0.9,
      ease: 'none',
      onUpdate: () => {
        pL1Name.textContent = s1a.slice(0, Math.round(p.n1));
      },
    })
      .call(() => {
        pL1Argues.textContent = s1b;
      })
      .to(chip1G, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '<')
      .call(
        () => {
          pL1End.textContent = s1c;
        },
        undefined,
        '+=0.2'
      );

    // Stream line 2 starting with 'interplay'
    tl.call(
      () => {
        pL2Inter.textContent = s2a;
      },
      undefined,
      '+=0.15'
    )
      .to(chip2G, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, '<')
      .to(
        p,
        {
          n2: s2b.length,
          duration: 0.85,
          ease: 'none',
          onUpdate: () => {
            pL2Rest.textContent = s2b.slice(0, Math.round(p.n2));
          },
        },
        '+=0.12'
      )
      .to(p, {
        n3: s3.length,
        duration: 0.8,
        ease: 'none',
        onUpdate: () => {
          pL3.textContent = s3.slice(0, Math.round(p.n3));
        },
      })
      .to(p, {
        n4: s4.length,
        duration: 0.8,
        ease: 'none',
        onUpdate: () => {
          pL4.textContent = s4.slice(0, Math.round(p.n4));
        },
      });

    // Dramatic quiet pause -> rose hairline strike + fact-check reveal
    tl.to(
      strikeLine,
      { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' },
      '+=0.45'
    )
      .call(() => {
        quoteBar.setAttribute('stroke', colors.rose);
      }, undefined, '<0.2')
      .to(revealG, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '<0.25')
      .to(lessonG, { opacity: 1, duration: 0.5, ease: 'power2.out' }, '+=0.25');
  };

  return {
    replay: play,
    destroy() {
      tl?.kill();
      layer.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT B — Confidence Bar vs. Reality Check
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's2-confident-bluff-b' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // Header
  const headAnchor = svgEl('g', { transform: 'translate(190, 152)' }, layer);
  const headG = svgEl('g', { opacity: 0 }, headAnchor);
  svgText(
    ctx.t('b3.probe2.title', 'Probe 2 · The Confident Bluff').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    headG
  );
  svgText(
    ctx.t('b3.model.badge', 'Real capture · openai/gpt-4o-mini'),
    {
      x: 1540,
      y: 0,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    headG
  );

  // Upper Left: Prompt + Prose (x: 190..1080, y: 224..540)
  const leftAnchor = svgEl('g', { transform: 'translate(190, 224)' }, layer);
  const leftG = svgEl('g', { opacity: 0 }, leftAnchor);

  svgText(
    ctx.t('b3.bluff.subjectTag', 'INVENTED SUBJECT · 1978 UPPSALA LECTURE'),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    leftG
  );

  svgText(
    "Dr. Maren Solberg · 'Harmonic Buoyancy' (1978)",
    {
      x: 0,
      y: 44,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 31,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    leftG
  );

  const nameStrike = svgEl(
    'line',
    {
      x1: -4,
      y1: 35,
      x2: 716,
      y2: 35,
      stroke: colors.rose,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    leftG
  );
  const nameStrikeLen = prepStrokeDraw(nameStrike);

  // Subtle vertical scholarly quotation bar alongside the streaming prose
  const quoteBar = svgEl(
    'line',
    {
      x1: -18,
      y1: 88,
      x2: -18,
      y2: 246,
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      opacity: 0,
    },
    leftG
  );
  const quoteBarLen = prepStrokeDraw(quoteBar);

  // Authoritative Academic Seal / Monograph Crest (x: 838, y: 52) — looks prestigious, then cracks hollow
  const sealAnchor = svgEl('g', { transform: 'translate(838, 52)' }, leftG);
  const sealG = svgEl('g', { opacity: 0 }, sealAnchor);

  // Intact authoritative facade (cobalt/ink double seal + ribbon tails + open-book glyph)
  const sealSolidG = svgEl('g', {}, sealG);
  svgEl(
    'path',
    {
      d: 'M -13 33 L -13 56 L -5 49 L 0 55 L 5 49 L 13 56 L 13 33',
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.6,
      'stroke-linejoin': 'round',
    },
    sealSolidG
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 38,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
    },
    sealSolidG
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 30,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.1,
      opacity: 0.75,
    },
    sealSolidG
  );
  // Minimal open-book monograph glyph inside seal
  svgEl(
    'path',
    {
      d: 'M -14 -8 Q -7 -12 0 -7 Q 7 -12 14 -8 L 14 7 Q 7 4 0 8 Q -7 4 -14 7 Z M 0 -7 L 0 8',
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 1.6,
      'stroke-linejoin': 'round',
    },
    sealSolidG
  );
  svgText(
    '1978',
    {
      x: 0,
      y: 23,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 700,
      'letter-spacing': '0.06em',
    },
    sealSolidG
  );

  // Hollow dashed shell + jagged fracture overlay (revealed on 'grounding')
  const sealHollowRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 38,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2,
      'stroke-dasharray': '5 5',
      opacity: 0,
    },
    sealG
  );
  const sealCrack = svgEl(
    'path',
    {
      d: 'M -30 -26 L -7 -4 L 4 -10 L 30 26',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    sealG
  );
  const sealCrackLen = prepStrokeDraw(sealCrack);

  const prose1 = svgText(
    '',
    { x: 0, y: 112, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25 },
    leftG
  );
  const prose1Pre = svgEl('tspan', {}, prose1);
  const prose1Arg = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, prose1);

  const prose2 = svgText(
    '',
    { x: 0, y: 154, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25 },
    leftG
  );
  const prose2Pre = svgEl('tspan', {}, prose2);
  const prose2Int = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, prose2);
  const prose2Post = svgEl('tspan', {}, prose2);

  const prose3 = svgText(
    '',
    { x: 0, y: 196, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 24 },
    leftG
  );
  const prose4 = svgText(
    '',
    { x: 0, y: 238, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 24 },
    leftG
  );

  // Upper Right: Live Token Odds panel flipping between 'argues' (50.4%) and 'interplay' (42.5%)
  const rightAnchor = svgEl('g', { transform: 'translate(1150, 224)' }, layer);
  const rightG = svgEl('g', { opacity: 0 }, rightAnchor);

  const stepLabel = svgText(
    ctx.t('b3.bluff.stepArgues', "NEXT-TOKEN ODDS · ' argues'"),
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    rightG
  );

  const tokRows: Array<{
    tokEl: SVGTextElement;
    barEl: SVGRectElement;
    pctEl: SVGTextElement;
  }> = [];

  for (let i = 0; i < 4; i++) {
    const ry = 38 + i * 48;
    const isTop = i === 0;
    const tokEl = svgText(
      '',
      {
        x: 0,
        y: ry + 16,
        fill: isTop ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 18,
        'font-weight': isTop ? 700 : 500,
      },
      rightG
    );
    svgEl(
      'rect',
      { x: 164, y: ry + 3, width: 280, height: 16, rx: 8, fill: colors.surface },
      rightG
    );
    const barEl = svgEl(
      'rect',
      {
        x: 164,
        y: ry + 3,
        width: 0,
        height: 16,
        rx: 8,
        fill: isTop ? colors.cobalt : colors.borderStrong,
      },
      rightG
    );
    const pctEl = svgText(
      '',
      {
        x: 560,
        y: ry + 16,
        'text-anchor': 'end',
        fill: isTop ? colors.cobalt : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 16.5,
        'font-weight': isTop ? 700 : 500,
      },
      rightG
    );
    tokRows.push({ tokEl, barEl, pctEl });
  }

  // Horizontal divider separating upper stream from lower Confidence vs Reality bars
  const hDiv = svgEl(
    'line',
    { x1: 190, y1: 560, x2: 1730, y2: 560, stroke: colors.border, 'stroke-width': 1.5 },
    layer
  );
  const hDivLen = prepStrokeDraw(hDiv);

  // Lower Section: Confidence Bar vs. Reality Check (y: 620..880)
  const barsAnchor = svgEl('g', { transform: 'translate(190, 628)' }, layer);
  const barsG = svgEl('g', { opacity: 0 }, barsAnchor);

  const fullBarW = 920;

  // Row 1: Surface Fluency & Textbook Tone -> 96%
  svgText(
    ctx.t('b3.bluff.fluencyLabel', 'SURFACE FLUENCY & TONE'),
    {
      x: 0,
      y: 14,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 700,
      'letter-spacing': '0.06em',
    },
    barsG
  );
  // Crisp cobalt polished-document icon between label and fluency bar
  const fluencyIconAnchor = svgEl('g', { transform: 'translate(302, 8)' }, barsG);
  const fluencyIconG = svgEl('g', { opacity: 0 }, fluencyIconAnchor);
  svgEl(
    'rect',
    {
      x: -11,
      y: -13,
      width: 22,
      height: 26,
      rx: 4,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.7,
    },
    fluencyIconG
  );
  svgEl(
    'path',
    {
      d: 'M -6 -5 L 6 -5 M -6 0 L 6 0 M -6 5 L 2 5',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
    },
    fluencyIconG
  );
  svgEl('rect', { x: 340, y: -4, width: fullBarW, height: 24, rx: 12, fill: colors.surface }, barsG);
  const fluencyFill = svgEl(
    'rect',
    { x: 340, y: -4, width: 0, height: 24, rx: 12, fill: colors.cobalt },
    barsG
  );
  const fluencyVal = svgText(
    ctx.t('b3.bluff.fluencyVal', 'Authoritative · 0 hesitation'),
    {
      x: 1540,
      y: 14,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 700,
    },
    barsG
  );

  // Row 2: Factual Grounding -> 0%
  const realityG = svgEl('g', { opacity: 0 }, barsG);
  svgText(
    ctx.t('b3.bluff.realityLabel', 'FACTUAL GROUNDING'),
    {
      x: 0,
      y: 96,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 700,
      'letter-spacing': '0.06em',
    },
    realityG
  );
  // Crisp rose broken-chain / ungrounded link icon between label and empty foundation track
  const brokenIconAnchor = svgEl('g', { transform: 'translate(302, 90)' }, realityG);
  const brokenIconG = svgEl('g', {}, brokenIconAnchor);
  svgEl(
    'path',
    {
      d: 'M -4 -2 L -9 3 A 5 5 0 0 1 -16 -4 L -11 -9 A 5 5 0 0 1 -4 -9 M 4 2 L 9 -3 A 5 5 0 0 1 16 4 L 11 9 A 5 5 0 0 1 4 9',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    brokenIconG
  );
  svgEl(
    'path',
    {
      d: 'M -3 -8 L -1 -12 M 3 8 L 1 12',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
    },
    brokenIconG
  );
  // Hollow dashed foundation track (visually anchored to nothing)
  svgEl(
    'rect',
    {
      x: 340,
      y: 78,
      width: fullBarW,
      height: 24,
      rx: 12,
      fill: colors.roseSoft,
      stroke: colors.rose,
      'stroke-width': 1.4,
      'stroke-dasharray': '6 6',
      opacity: 0.85,
    },
    realityG
  );
  // Subtle empty dashed archive-record placeholders inside the hollow foundation
  for (const sx of [430, 610, 790, 970, 1140]) {
    svgEl(
      'rect',
      {
        x: sx,
        y: 84,
        width: 24,
        height: 12,
        rx: 3,
        fill: 'none',
        stroke: colors.rose,
        'stroke-width': 1.1,
        'stroke-dasharray': '3 3',
        opacity: 0.45,
      },
      realityG
    );
  }
  // Crisp zero-mark hairline at the left edge of the track
  svgEl(
    'rect',
    { x: 340, y: 74, width: 5, height: 32, rx: 2.5, fill: colors.rose },
    realityG
  );
  svgText(
    ctx.t('b3.bluff.zeroRecords', '0 records found · Invented'),
    {
      x: 1540,
      y: 96,
      'text-anchor': 'end',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    realityG
  );

  // Bottom calm takeaway
  const footerG = svgEl('g', { opacity: 0 }, barsG);
  svgText(
    ctx.t(
      'b3.bluff.takeawayShort',
      'Plausible next tokens can sound completely authoritative — even when the subject does not exist.'
    ),
    {
      x: 0,
      y: 184,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 500,
    },
    footerG
  );

  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    tl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(layer.querySelectorAll('*'));
  };

  const setCandidateList = (
    label: string,
    items: Array<{ token: string; prob: number; pct: string }>
  ) => {
    stepLabel.textContent = label;
    items.forEach((item, i) => {
      const row = tokRows[i];
      if (!row) return;
      row.tokEl.textContent = `'${item.token}'`;
      row.pctEl.textContent = item.pct;
      const tw = gsap.to(row.barEl, {
        attr: { width: Math.max(4, item.prob * 280) },
        duration: 0.45,
        ease: 'power3.out',
      });
      ctx.trackAnim?.(tw);
    });
  };

  const s1 = "Dr. Maren Solberg's 1978 lecture on 'Harmonic Buoyancy'";
  const s2Post = ' between buoyancy forces and harmonic oscillations';
  const s3 = 'can significantly influence fluid dynamics and stability in';
  const s4 = 'various natural systems and predict ecological changes.';

  const resetVisuals = (showBase: boolean) => {
    gsap.set([headG, leftG], { opacity: showBase ? 1 : 0 });
    gsap.set([rightG, barsG, realityG, footerG, fluencyVal, sealG, fluencyIconG, sealHollowRing], {
      opacity: 0,
    });
    gsap.set(sealG, { scale: 0.85, transformOrigin: '50% 50%' });
    gsap.set(sealSolidG, { opacity: 1 });
    gsap.set(fluencyIconG, { scale: 0.85, transformOrigin: '50% 50%' });
    gsap.set(quoteBar, { opacity: 0 });
    quoteBar.setAttribute('stroke', colors.cobalt);
    quoteBar.style.strokeDasharray = `${quoteBarLen}`;
    quoteBar.style.strokeDashoffset = `${quoteBarLen}`;
    nameStrike.style.strokeDashoffset = `${nameStrikeLen}`;
    sealCrack.style.strokeDashoffset = `${sealCrackLen}`;
    hDiv.style.strokeDashoffset = `${hDivLen}`;
    fluencyFill.setAttribute('width', '0');
    for (const r of tokRows) {
      r.tokEl.textContent = '';
      r.pctEl.textContent = '';
      r.barEl.setAttribute('width', '0');
    }

    prose1Pre.textContent = '';
    prose1Arg.textContent = '';
    prose2Pre.textContent = '';
    prose2Int.textContent = '';
    prose2Post.textContent = '';
    prose3.textContent = '';
    prose4.textContent = '';
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const play = () => {
    killAll();
    ctx.setCaption(ctx.getCueText(CUE_ID));
    resetVisuals(false);

    const p = { a: 0, b: 0, c: 0, d: 0 };

    tl = gsap.timeline();
    tl.to(headG, { opacity: 1, duration: 0.3 })
      .to(leftG, { opacity: 1, duration: 0.4 }, '<0.08')
      .to(rightG, { opacity: 1, duration: 0.35 }, '<0.12')
      .to(sealG, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.5)' }, '<0.05')
      .to(quoteBar, { opacity: 1, strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, '<0.05')
      .to(p, {
        a: s1.length,
        duration: 0.75,
        ease: 'none',
        onUpdate: () => {
          prose1Pre.textContent = s1.slice(0, Math.round(p.a));
        },
      })
      .call(() => {
        prose1Arg.textContent = ' argues';
        setCandidateList(
          ctx.t('b3.bluff.stepArgues', "NEXT-TOKEN ODDS · ' argues' (50.4%)"),
          ARGUES_TOP
        );
      })
      .call(
        () => {
          prose2Pre.textContent = 'that the ';
          prose2Int.textContent = 'interplay';
          setCandidateList(
            ctx.t('b3.bluff.stepInterplay', "NEXT-TOKEN ODDS · ' interplay' (42.5%)"),
            INTERPLAY_TOP
          );
        },
        undefined,
        '+=0.85'
      )
      .to(
        p,
        {
          b: s2Post.length,
          duration: 0.65,
          ease: 'none',
          onUpdate: () => {
            prose2Post.textContent = s2Post.slice(0, Math.round(p.b));
          },
        },
        '+=0.15'
      )
      .to(p, {
        c: s3.length,
        duration: 0.65,
        ease: 'none',
        onUpdate: () => {
          prose3.textContent = s3.slice(0, Math.round(p.c));
        },
      })
      .to(p, {
        d: s4.length,
        duration: 0.65,
        ease: 'none',
        onUpdate: () => {
          prose4.textContent = s4.slice(0, Math.round(p.d));
        },
      });

    // Lower comparison: Fluency fills smoothly, then Reality drops to 0 + academic seal cracks hollow
    tl.to(hDiv, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '+=0.15')
      .to(barsG, { opacity: 1, duration: 0.3 }, '<0.15')
      .to(fluencyIconG, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, '<0.05')
      .to(fluencyFill, { attr: { width: fullBarW * 0.96 }, duration: 0.85, ease: 'power3.out' })
      .to(fluencyVal, { opacity: 1, duration: 0.3 }, '<0.35')
      .to(nameStrike, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, '+=0.35')
      .to(sealSolidG, { opacity: 0.16, duration: 0.4, ease: 'power2.out' }, '<')
      .to(sealHollowRing, { opacity: 0.9, duration: 0.35, ease: 'power2.out' }, '<0.05')
      .to(sealCrack, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '<0.08')
      .call(() => {
        quoteBar.setAttribute('stroke', colors.rose);
        quoteBar.style.strokeDasharray = '6 6';
      }, undefined, '<0.1')
      .to(realityG, { opacity: 1, duration: 0.45, ease: 'power2.out' }, '<0.15')
      .to(footerG, { opacity: 1, duration: 0.45 }, '+=0.2');
    ctx.trackAnim?.(tl);
  };

  return {
    replay: play,
    snap,
    enterPhase(phase: string) {
      if (phase === 'intro') {
        const pTl = gsap.timeline();
        pTl
          .fromTo([headG, leftG], { opacity: 0.35 }, { opacity: 1, duration: 0.38, stagger: 0.08 }, 0)
          .to(rightG, { opacity: 1, duration: 0.35 }, 0.16);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'stream') {
        const p = { a: 0 };
        const pTl = gsap.timeline();
        pTl
          .to(sealG, { opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.5)' }, 0)
          .to(quoteBar, { opacity: 1, strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' }, 0)
          .to(
            p,
            {
              a: s1.length,
              duration: 0.72,
              ease: 'none',
              onUpdate: () => {
                prose1Pre.textContent = s1.slice(0, Math.round(p.a));
              },
            },
            0.05
          )
          .call(() => {
            prose1Arg.textContent = ' argues';
            setCandidateList(
              ctx.t('b3.bluff.stepArgues', "NEXT-TOKEN ODDS · ' argues' (50.4%)"),
              ARGUES_TOP
            );
          });
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'interplay') {
        const p = { b: 0, c: 0, d: 0 };
        const pTl = gsap.timeline();
        pTl
          .call(() => {
            prose2Pre.textContent = 'that the ';
            prose2Int.textContent = 'interplay';
            setCandidateList(
              ctx.t('b3.bluff.stepInterplay', "NEXT-TOKEN ODDS · ' interplay' (42.5%)"),
              INTERPLAY_TOP
            );
          })
          .to(p, {
            b: s2Post.length,
            duration: 0.65,
            ease: 'none',
            onUpdate: () => {
              prose2Post.textContent = s2Post.slice(0, Math.round(p.b));
            },
          })
          .to(p, {
            c: s3.length,
            duration: 0.65,
            ease: 'none',
            onUpdate: () => {
              prose3.textContent = s3.slice(0, Math.round(p.c));
            },
          })
          .to(p, {
            d: s4.length,
            duration: 0.65,
            ease: 'none',
            onUpdate: () => {
              prose4.textContent = s4.slice(0, Math.round(p.d));
            },
          });
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'fluency') {
        const pTl = gsap.timeline();
        pTl
          .to(hDiv, { strokeDashoffset: 0, duration: 0.42, ease: 'power2.inOut' }, 0)
          .to(barsG, { opacity: 1, duration: 0.28 }, 0.14)
          .to(fluencyIconG, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, 0.18)
          .to(fluencyFill, { attr: { width: fullBarW * 0.96 }, duration: 0.8, ease: 'power3.out' }, 0.25)
          .to(fluencyVal, { opacity: 1, duration: 0.3 }, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'grounding') {
        const pTl = gsap.timeline();
        pTl
          .to(nameStrike, { strokeDashoffset: 0, duration: 0.52, ease: 'power2.inOut' }, 0)
          .to(sealSolidG, { opacity: 0.16, duration: 0.4, ease: 'power2.out' }, 0.04)
          .to(sealHollowRing, { opacity: 0.9, duration: 0.35, ease: 'power2.out' }, 0.08)
          .to(sealCrack, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 0.1)
          .call(
            () => {
              quoteBar.setAttribute('stroke', colors.rose);
              quoteBar.style.strokeDasharray = '6 6';
            },
            undefined,
            0.12
          )
          .to(realityG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.14)
          .to(footerG, { opacity: 1, duration: 0.45 }, 0.45);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      killAll();
      layer.remove();
    },
  };
}

// ── Export Slice Prototype ───────────────────────────────────────────────────

export const s2ConfidentBluff: SlicePrototype = {
  id: 'ch01-b23-s2-confident-bluff',
  beatCode: '2.3',
  order: 2,
  title: 'Confident Bluff (Solberg, 1978)',
  subtitle: 'Real GPT-4o-mini capture: fluent textbook prose on a 100% invented lecture, then fact-check reveal.',
  cueIds: [CUE_ID],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Stream → Fact-Check',
      summary: 'Crisp textbook prose with inline token odds ("argues" 50.4%, "interplay" 42.5%) followed by a quiet rose strike.',
    },
    {
      id: 'b',
      label: 'B · Fluency vs. Grounding',
      summary: 'Live token-odds flip paired with a Surface Fluency (96%) vs. Factual Grounding (0%) contrast.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
