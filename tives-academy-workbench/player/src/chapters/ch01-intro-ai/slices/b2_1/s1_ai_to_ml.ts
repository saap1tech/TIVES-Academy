import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** Clean minimalist chess knight path centered around (0, 0), approx 56x64 */
const KNIGHT_PATH =
  'M -18 26 L 20 26 L 20 20 L 14 14 C 14 2 18 -10 10 -20 C 6 -25 0 -27 -6 -26 L -12 -30 L -11 -22 C -18 -17 -22 -9 -22 -4 C -22 0 -18 2 -14 1 L -6 -1 C -10 5 -13 11 -13 17 L -18 20 Z';

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // ── Left: Concentric AI -> ML Rings (center at 520, 480) ──────────────────
  const mapWrap = svgEl('g', { transform: 'translate(520, 480)' }, g);

  // Outer ring: Artificial Intelligence (r = 300)
  const aiRingInner = svgEl('g', {}, mapWrap);
  const aiFill = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 300, fill: '#FAFAFC', opacity: 0 },
    aiRingInner
  );
  const aiStroke = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 300,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    aiRingInner
  );
  prepStrokeDraw(aiStroke);

  const aiLabel = svgText(
    t('b1.ring.ai', 'Artificial Intelligence'),
    {
      x: 0,
      y: -252,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 26,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    aiRingInner
  );

  // Symbolic AI anchor in upper-left band of outer ring (mini chessboard + knight + rule search arcs)
  const symWrap = svgEl('g', { transform: 'translate(-162, -132)' }, mapWrap);
  const symInner = svgEl('g', { opacity: 0 }, symWrap);

  // Subtle 3x3 miniature chessboard behind the knight
  const miniSq = 20;
  const miniBoard = svgEl('g', { transform: 'translate(-30, -34)' }, symInner);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      svgEl(
        'rect',
        {
          x: c * miniSq,
          y: r * miniSq,
          width: miniSq,
          height: miniSq,
          fill: (r + c) % 2 === 1 ? '#EFEFF4' : '#FFFFFF',
          stroke: colors.borderStrong,
          'stroke-width': 0.9,
        },
        miniBoard
      );
    }
  }
  // Crisp dashed L-move search arcs showing explicit human-coded rules & move search
  const symArc1 = svgEl(
    'path',
    {
      d: 'M 0 -4 Q -4 -24 -20 -24',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.8,
      'stroke-dasharray': '3.5 3',
      'stroke-linecap': 'round',
    },
    symInner
  );
  const symArc2 = svgEl(
    'path',
    {
      d: 'M 0 -4 Q 4 -24 20 -24',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 1.8,
      'stroke-dasharray': '3.5 3',
      'stroke-linecap': 'round',
    },
    symInner
  );
  prepStrokeDraw(symArc1);
  prepStrokeDraw(symArc2);
  const symNodes = [
    svgEl('circle', { cx: -20, cy: -24, r: 3.2, fill: colors.textPrimary, opacity: 0 }, symInner),
    svgEl('circle', { cx: 20, cy: -24, r: 3.2, fill: colors.textPrimary, opacity: 0 }, symInner),
  ];

  svgEl(
    'path',
    {
      d: KNIGHT_PATH,
      fill: colors.textPrimary,
      transform: 'translate(0, -2) scale(0.56)',
    },
    symInner
  );
  svgText(
    t('b1.ring.symbolic', 'Symbolic AI'),
    {
      x: 0,
      y: 48,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    symInner
  );

  // Inner ring: Machine Learning (r = 185, shifted gently down-right inside AI)
  const mlWrap = svgEl('g', { transform: 'translate(35, 52)' }, mapWrap);
  const mlInner = svgEl('g', {}, mlWrap);
  const mlFill = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 185, fill: colors.cobaltSoft, opacity: 0 },
    mlInner
  );
  const mlStroke = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 185,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
    },
    mlInner
  );
  prepStrokeDraw(mlStroke);

  const mlLabel = svgText(
    t('b1.ring.ml', 'Machine Learning'),
    {
      x: 0,
      y: -18,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 28,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    mlInner
  );

  // Subtle learned decision-boundary scatter inside ML ring (pictorial hint of statistical separation)
  const mlScatterWrap = svgEl('g', { transform: 'translate(0, 62)' }, mlInner);
  const mlScatterInner = svgEl('g', { opacity: 0 }, mlScatterWrap);
  const mlBoundaryPath = svgEl(
    'path',
    {
      d: 'M -68 24 C -24 14 22 -14 68 -24',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    mlScatterInner
  );
  prepStrokeDraw(mlBoundaryPath);
  const greenPts: [number, number][] = [
    [-54, -12],
    [-34, -22],
    [-16, -8],
    [-42, 4],
    [-4, -24],
  ];
  const rosePts: [number, number][] = [
    [14, 18],
    [34, 8],
    [54, 14],
    [26, 28],
    [48, -4],
  ];
  for (const [px, py] of greenPts) {
    svgEl('circle', { cx: px, cy: py, r: 4.5, fill: colors.green, opacity: 0.78 }, mlScatterInner);
  }
  for (const [px, py] of rosePts) {
    svgEl('circle', { cx: px, cy: py, r: 4.5, fill: colors.rose, opacity: 0.78 }, mlScatterInner);
  }

  // Subtle bridge line connecting ML ring to the right-hand ML breakdown
  const mlBridgePath = svgEl(
    'path',
    {
      d: 'M 744 532 C 835 532 848 250 936 250',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.8,
      'stroke-dasharray': '5 5',
      opacity: 0.45,
    },
    g
  );
  prepStrokeDraw(mlBridgePath);

  // ── Bottom Spectrum Axis: Human specifies <-> Machine infers ──────────────
  const axisWrap = svgEl('g', { transform: 'translate(220, 885)' }, g);
  const axisInner = svgEl('g', { opacity: 0 }, axisWrap);
  const axisW = 1480;

  svgEl(
    'line',
    {
      x1: 0,
      y1: 0,
      x2: axisW,
      y2: 0,
      stroke: colors.borderStrong,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    axisInner
  );
  svgEl('circle', { cx: 0, cy: 0, r: 5.5, fill: colors.textPrimary }, axisInner);
  svgEl('circle', { cx: axisW, cy: 0, r: 5.5, fill: colors.cobalt }, axisInner);

  svgText(
    t('b1.axis.human', 'Human specifies'),
    {
      x: 0,
      y: 36,
      'text-anchor': 'start',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    axisInner
  );
  svgText(
    t('b1.axis.machine', 'Machine infers'),
    {
      x: axisW,
      y: 36,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    axisInner
  );

  // Sliding marker on axis (static wrapper at 0,0; animate inner marker via x)
  const markerWrap = svgEl('g', { transform: 'translate(0, 0)' }, axisInner);
  const markerDot = svgEl('g', {}, markerWrap);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 16, fill: colors.cobaltSoft },
    markerDot
  );
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 8.5,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 3,
    },
    markerDot
  );

  // ── Right: Human-Chosen Clues + Counted Odds on Past Emails ───────────────
  const rightWrap = svgEl('g', { transform: 'translate(960, 200)' }, g);

  // Section 1: Human-chosen clues
  const cluesHeader = svgText(
    t('b1.s1.cluesLabel', '1 · Human picks clues'),
    {
      x: 0,
      y: 0,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
      opacity: 0,
    },
    rightWrap
  );

  const clueTexts = [
    t('b1.s1.clueSender', 'Known sender?'),
    t('b1.s1.clueLinks', 'Link count'),
    t('b1.s1.clueWords', '"FREE" / "parcel"'),
  ];
  const clueNodes: SVGGElement[] = [];
  const clueX = [0, 250, 456];
  const clueW = [234, 190, 260];

  clueTexts.forEach((label, idx) => {
    const cw = svgEl('g', { transform: `translate(${clueX[idx]}, 24)` }, rightWrap);
    const ci = svgEl('g', { opacity: 0 }, cw);
    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: clueW[idx],
        height: 52,
        rx: 26,
        fill: '#F5F5F7',
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
      },
      ci
    );

    // Crisp miniature clue icon inside each pill
    const iconG = svgEl('g', { transform: 'translate(22, 26)' }, ci);
    if (idx === 0) {
      // Known sender: minimal user-head + shoulders glyph
      svgEl('circle', { cx: 0, cy: -5, r: 4.5, fill: 'none', stroke: colors.cobalt, 'stroke-width': 1.8 }, iconG);
      svgEl(
        'path',
        { d: 'M -7 7 C -7 2 7 2 7 7', fill: 'none', stroke: colors.cobalt, 'stroke-width': 1.8, 'stroke-linecap': 'round' },
        iconG
      );
    } else if (idx === 1) {
      // Link count: minimal interlocking chain link glyph
      svgEl(
        'rect',
        { x: -8, y: -4.5, width: 10, height: 6, rx: 3, fill: 'none', stroke: colors.cobalt, 'stroke-width': 1.7, transform: 'rotate(-28)' },
        iconG
      );
      svgEl(
        'rect',
        { x: -1, y: -1.5, width: 10, height: 6, rx: 3, fill: 'none', stroke: colors.cobalt, 'stroke-width': 1.7, transform: 'rotate(-28)' },
        iconG
      );
    } else {
      // Keyword flag: minimal tag / quote-spark glyph
      svgEl(
        'path',
        { d: 'M -7 -5 L 1 -5 L 7 1 L 1 7 L -7 7 Z', fill: 'none', stroke: colors.orange, 'stroke-width': 1.7, 'stroke-linejoin': 'round' },
        iconG
      );
      svgEl('circle', { cx: -3, cy: 1, r: 1.5, fill: colors.orange }, iconG);
    }

    svgText(
      label,
      {
        x: (clueW[idx] + 24) / 2,
        y: 33,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 19,
        'font-weight': 600,
      },
      ci
    );
    clueNodes.push(ci);
  });

  // Thin vertical clue-collector lines feeding clues into past-email statistical tally
  const clueFlowPath = svgEl(
    'path',
    {
      d: 'M 117 82 L 117 108 L 586 108 L 586 82 M 345 82 L 345 128',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightWrap
  );
  prepStrokeDraw(clueFlowPath);

  // Section 2: Past labeled emails dot stream
  const pastHeader = svgText(
    t('b1.s1.pastLabel', '2 · Machine counts odds across millions of past emails'),
    {
      x: 0,
      y: 156,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
      opacity: 0,
    },
    rightWrap
  );

  const dotField = svgEl('g', { transform: 'translate(0, 182)' }, rightWrap);
  const dotEls: SVGCircleElement[] = [];
  // Deterministic 3x18 dot grid representing labeled real (green) and spam (rose) emails
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 18; col++) {
      const isSpam = (row * 7 + col * 5) % 3 === 0;
      const dot = svgEl(
        'circle',
        {
          cx: col * 39 + 12,
          cy: row * 25 + 10,
          r: 6,
          fill: isSpam ? colors.rose : colors.green,
          opacity: 0,
        },
        dotField
      );
      dotEls.push(dot);
    }
  }
  // Translucent cobalt tally-sweep beam passing across labeled emails as counts accumulate
  const tallySweep = svgEl(
    'rect',
    {
      x: 0,
      y: -2,
      width: 24,
      height: 76,
      rx: 12,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.4,
      opacity: 0,
    },
    dotField
  );

  // Helper to build a 3-clue pictorial signal readout (sender status + link-count gauge + word flag)
  const buildSignalStrip = (
    parent: Element,
    opts: { knownSender: boolean; linkLevel: 1 | 4; wordColor: string }
  ) => {
    const strip = svgEl('g', { transform: 'translate(0, 16)' }, parent);

    // 1. Sender badge (green check vs. rose cross)
    const sColor = opts.knownSender ? colors.green : colors.rose;
    const sSoft = opts.knownSender ? colors.greenSoft : colors.roseSoft;
    svgEl('rect', { x: 0, y: 0, width: 32, height: 24, rx: 12, fill: sSoft, stroke: sColor, 'stroke-width': 1.3 }, strip);
    if (opts.knownSender) {
      svgEl(
        'path',
        { d: 'M 10.5 12.2 L 14.5 16 L 21.5 8.5', fill: 'none', stroke: sColor, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
        strip
      );
    } else {
      svgEl(
        'path',
        { d: 'M 12 8.5 L 20 15.5 M 20 8.5 L 12 15.5', fill: 'none', stroke: sColor, 'stroke-width': 2, 'stroke-linecap': 'round' },
        strip
      );
    }

    // 2. Link-count 4-bar miniature signal meter
    const meterG = svgEl('g', { transform: 'translate(44, 0)' }, strip);
    svgEl('rect', { x: 0, y: 0, width: 44, height: 24, rx: 12, fill: '#F5F5F7', stroke: colors.borderStrong, 'stroke-width': 1.2 }, meterG);
    for (let b = 0; b < 4; b++) {
      const h = 5 + b * 2.5;
      const active = b < opts.linkLevel;
      svgEl(
        'rect',
        {
          x: 9 + b * 7,
          y: 18 - h,
          width: 4.5,
          height: h,
          rx: 1.5,
          fill: active ? (opts.linkLevel === 1 ? colors.green : colors.rose) : '#D8D8E0',
        },
        meterG
      );
    }

    // 3. Word-flag miniature badge
    const wordG = svgEl('g', { transform: 'translate(100, 0)' }, strip);
    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 32,
        height: 24,
        rx: 12,
        fill: opts.wordColor === colors.orange ? colors.orangeSoft : colors.roseSoft,
        stroke: opts.wordColor,
        'stroke-width': 1.3,
      },
      wordG
    );
    svgEl('line', { x1: 16, y1: 6.5, x2: 16, y2: 13.5, stroke: opts.wordColor, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, wordG);
    svgEl('circle', { cx: 16, cy: 17.5, r: 1.4, fill: opts.wordColor }, wordG);

    // Subtle arrow showing combined clues -> statistical bar
    svgEl(
      'path',
      {
        d: 'M 146 12 L 172 12 M 166 7.5 L 172 12 L 166 16.5',
        fill: 'none',
        stroke: colors.borderStrong,
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      strip
    );

    return strip;
  };

  // Section 3: Two concrete odds bars with pictorial clue-combination signals
  const oddsWrap = svgEl('g', { transform: 'translate(0, 314)' }, rightWrap);
  const barTotalW = 716;

  // Example 1: "FREE" + coworker -> 2% spam (98% real green + 2% rose cap)
  const ex1Wrap = svgEl('g', { transform: 'translate(0, 0)' }, oddsWrap);
  const ex1Inner = svgEl('g', { opacity: 0 }, ex1Wrap);
  svgText(
    t('b1.s1.exCoworker', '"FREE"  +  coworker'),
    {
      x: 0,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    ex1Inner
  );
  svgText(
    t('b1.s1.exCoworkerOdds', '2% spam · almost always real'),
    {
      x: barTotalW,
      y: 0,
      'text-anchor': 'end',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
    },
    ex1Inner
  );
  buildSignalStrip(ex1Inner, { knownSender: true, linkLevel: 1, wordColor: colors.orange });
  svgEl(
    'rect',
    { x: 0, y: 52, width: barTotalW, height: 14, rx: 7, fill: '#F0F0F5' },
    ex1Inner
  );
  const ex1Bar = svgEl(
    'rect',
    { x: 0, y: 52, width: 0, height: 14, rx: 7, fill: colors.green },
    ex1Inner
  );
  const ex1SpamCap = svgEl(
    'rect',
    { x: barTotalW - 16, y: 52, width: 16, height: 14, rx: 7, fill: colors.rose, opacity: 0 },
    ex1Inner
  );

  // Example 2: "parcel" + stranger -> 97% spam (97% rose + 3% green cap)
  const ex2Wrap = svgEl('g', { transform: 'translate(0, 128)' }, oddsWrap);
  const ex2Inner = svgEl('g', { opacity: 0 }, ex2Wrap);
  svgText(
    t('b1.s1.exStranger', '"parcel"  +  stranger'),
    {
      x: 0,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    ex2Inner
  );
  svgText(
    t('b1.s1.exStrangerOdds', '97% spam · almost always spam'),
    {
      x: barTotalW,
      y: 0,
      'text-anchor': 'end',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
    },
    ex2Inner
  );
  buildSignalStrip(ex2Inner, { knownSender: false, linkLevel: 4, wordColor: colors.rose });
  svgEl(
    'rect',
    { x: 0, y: 52, width: barTotalW, height: 14, rx: 7, fill: '#F0F0F5' },
    ex2Inner
  );
  const ex2Bar = svgEl(
    'rect',
    { x: 0, y: 52, width: 0, height: 14, rx: 7, fill: colors.rose },
    ex2Inner
  );
  const ex2RealCap = svgEl(
    'rect',
    { x: barTotalW - 20, y: 52, width: 20, height: 14, rx: 7, fill: colors.green, opacity: 0 },
    ex2Inner
  );

  let tl: gsap.core.Timeline | null = null;
  let mlTl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    mlTl?.kill();
    tl = null;
    mlTl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(g.querySelectorAll('*'));
  };

  const resetVisuals = (showAiBase: boolean) => {
    prepStrokeDraw(aiStroke);
    prepStrokeDraw(mlStroke);
    prepStrokeDraw(symArc1);
    prepStrokeDraw(symArc2);
    prepStrokeDraw(mlBoundaryPath);
    prepStrokeDraw(mlBridgePath);
    prepStrokeDraw(clueFlowPath);
    if (showAiBase) {
      gsap.set(aiStroke, { strokeDashoffset: 0 });
      gsap.set([aiFill, aiLabel, axisInner], { opacity: 1 });
    } else {
      gsap.set([aiFill, aiLabel, axisInner], { opacity: 0 });
    }
    gsap.set(
      [
        symInner,
        ...symNodes,
        mlFill,
        mlLabel,
        mlScatterInner,
        cluesHeader,
        pastHeader,
        tallySweep,
        ex1Inner,
        ex1SpamCap,
        ex2Inner,
        ex2RealCap,
      ],
      { opacity: 0 }
    );
    gsap.set(tallySweep, { x: 0 });
    gsap.set(clueNodes, { opacity: 0, y: 14 });
    gsap.set(dotEls, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(markerDot, { x: 180 });
    gsap.set(ex1Bar, { attr: { width: 0 } });
    gsap.set(ex2Bar, { attr: { width: 0 } });
  };

  const playMlPhase = () => {
    mlTl?.kill();
    mlTl = gsap.timeline();
    mlTl
      .to(markerDot, { x: 560, duration: 0.75, ease: 'power2.inOut' }, 0.05)
      .to(mlStroke, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, 0.1)
      .to(mlFill, { opacity: 1, duration: 0.45 }, 0.55)
      .to(mlLabel, { opacity: 1, duration: 0.4 }, 0.65)
      .to(mlScatterInner, { opacity: 1, duration: 0.4 }, 0.75)
      .to(mlBoundaryPath, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, 0.85)
      .to(mlBridgePath, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 1.1)
      .to(cluesHeader, { opacity: 1, duration: 0.35 }, 1.2)
      .to(
        clueNodes,
        { opacity: 1, y: 0, duration: 0.42, stagger: 0.18, ease: 'power2.out' },
        1.4
      )
      .to(clueFlowPath, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 4.0)
      .to(pastHeader, { opacity: 1, duration: 0.35 }, 4.2)
      .to(
        dotEls,
        { opacity: 0.85, scale: 1, duration: 0.3, stagger: { amount: 0.85, from: 'start' }, ease: 'back.out(1.4)' },
        4.4
      )
      .fromTo(
        tallySweep,
        { opacity: 0, x: 0 },
        { opacity: 0.85, x: 676, duration: 1.05, ease: 'power1.inOut', immediateRender: false },
        4.45
      )
      .to(tallySweep, { opacity: 0, duration: 0.25 }, 5.45)
      .to(ex1Inner, { opacity: 1, duration: 0.35 }, 7.2)
      .to(ex1Bar, { attr: { width: barTotalW - 22 }, duration: 0.7, ease: 'power2.out' }, 7.4)
      .to(ex1SpamCap, { opacity: 1, duration: 0.25 }, 7.95)
      .to(ex2Inner, { opacity: 1, duration: 0.35 }, 8.8)
      .to(ex2Bar, { attr: { width: barTotalW - 26 }, duration: 0.7, ease: 'power2.out' }, 9.0)
      .to(ex2RealCap, { opacity: 1, duration: 0.25 }, 9.55);
    ctx.trackAnim?.(mlTl);
    return mlTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-2.1-framing-symbolic'));
    resetVisuals(false);

    tl = gsap.timeline();

    // 1. Axis & Outer AI ring + Symbolic AI
    tl.to(axisInner, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.05)
      .to(aiStroke, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.inOut' }, 0.1)
      .to(aiFill, { opacity: 1, duration: 0.45 }, 0.55)
      .to(aiLabel, { opacity: 1, duration: 0.4 }, 0.65)
      .fromTo(
        symInner,
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', immediateRender: false },
        0.85
      )
      .to([symArc1, symArc2], { strokeDashoffset: 0, duration: 0.45, stagger: 0.12, ease: 'power2.out' }, 1.05)
      .to(symNodes, { opacity: 1, duration: 0.25, stagger: 0.1 }, 1.3);
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.add(() => {
        ctx.setCaption(ctx.getCueText('ch01-2.1-machine-learning'));
        playMlPhase();
      }, 1.75);
    }
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'axis') {
        prepStrokeDraw(aiStroke);
        const pTl = gsap.timeline();
        pTl
          .fromTo(axisInner, { opacity: 0.3 }, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0)
          .to(aiStroke, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, 0.05)
          .to([aiFill, aiLabel], { opacity: 1, duration: 0.42 }, 0.5);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'symbolic') {
        const pTl = gsap.timeline();
        pTl
          .fromTo(symInner, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0)
          .to([symArc1, symArc2], { strokeDashoffset: 0, duration: 0.48, stagger: 0.14, ease: 'power2.out' }, 0.25)
          .to(symNodes, { opacity: 1, duration: 0.25, stagger: 0.12 }, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'mlRing') {
        const pTl = gsap.timeline();
        pTl
          .to(markerDot, { x: 560, duration: 0.75, ease: 'power2.inOut' }, 0)
          .to(mlStroke, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, 0.05)
          .to(mlFill, { opacity: 1, duration: 0.42 }, 0.48)
          .to(mlLabel, { opacity: 1, duration: 0.38 }, 0.58)
          .to(mlScatterInner, { opacity: 1, duration: 0.4 }, 0.7)
          .to(mlBoundaryPath, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.82);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'clues') {
        const pTl = gsap.timeline();
        pTl
          .to(mlBridgePath, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, 0)
          .to(cluesHeader, { opacity: 1, duration: 0.35 }, 0.12);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'clueSender') {
        const pTl = gsap.timeline();
        pTl.to(clueNodes[0], { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'clueLinks') {
        const pTl = gsap.timeline();
        pTl.to(clueNodes[1], { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'clueWords') {
        const pTl = gsap.timeline();
        pTl.to(clueNodes[2], { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'pastEmails') {
        const pTl = gsap.timeline();
        pTl
          .to(clueFlowPath, { strokeDashoffset: 0, duration: 0.4, ease: 'power2.out' }, 0)
          .to(pastHeader, { opacity: 1, duration: 0.35 }, 0.1)
          .to(
            dotEls,
            { opacity: 0.85, scale: 1, duration: 0.28, stagger: { amount: 0.85, from: 'start' }, ease: 'back.out(1.4)' },
            0.22
          )
          .fromTo(
            tallySweep,
            { opacity: 0, x: 0 },
            { opacity: 0.85, x: 676, duration: 1.05, ease: 'power1.inOut', immediateRender: false },
            0.28
          )
          .to(tallySweep, { opacity: 0, duration: 0.25 }, 1.25);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'exCoworker') {
        const pTl = gsap.timeline();
        pTl
          .to(ex1Inner, { opacity: 1, duration: 0.35 }, 0)
          .to(ex1Bar, { attr: { width: barTotalW - 22 }, duration: 0.7, ease: 'power2.out' }, 0.18)
          .to(ex1SpamCap, { opacity: 1, duration: 0.25 }, 0.72);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'exStranger') {
        const pTl = gsap.timeline();
        pTl
          .to(ex2Inner, { opacity: 1, duration: 0.35 }, 0)
          .to(ex2Bar, { attr: { width: barTotalW - 26 }, duration: 0.7, ease: 'power2.out' }, 0.18)
          .to(ex2RealCap, { opacity: 1, duration: 0.25 }, 0.72);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'ml') return playMlPhase();
    },
    destroy() {
      killAll();
      root.innerHTML = '';
    },
  };
}

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // ── Top Full-Width Spectrum: Human specifies <-> Machine infers ───────────
  const topAxisWrap = svgEl('g', { transform: 'translate(220, 175)' }, g);
  const topAxisInner = svgEl('g', { opacity: 0 }, topAxisWrap);
  const axisW = 1480;

  svgEl(
    'line',
    {
      x1: 0,
      y1: 0,
      x2: axisW,
      y2: 0,
      stroke: colors.borderStrong,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    topAxisInner
  );
  svgText(
    t('b1.axis.human', 'Human specifies'),
    {
      x: 0,
      y: -22,
      'text-anchor': 'start',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 700,
    },
    topAxisInner
  );
  svgText(
    t('b1.axis.machine', 'Machine infers'),
    {
      x: axisW,
      y: -22,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 700,
    },
    topAxisInner
  );

  // Two stops on the spectrum
  const stopSym = svgEl('g', { transform: 'translate(240, 0)' }, topAxisInner);
  const stopSymInner = svgEl('g', { opacity: 0 }, stopSym);
  svgEl('circle', { cx: 0, cy: 0, r: 9, fill: colors.textPrimary }, stopSymInner);
  svgText(
    t('b1.ring.symbolic', 'Symbolic AI'),
    {
      x: 0,
      y: 34,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 600,
    },
    stopSymInner
  );

  const stopMl = svgEl('g', { transform: 'translate(760, 0)' }, topAxisInner);
  const stopMlInner = svgEl('g', { opacity: 0 }, stopMl);
  svgEl('circle', { cx: 0, cy: 0, r: 15, fill: colors.cobaltSoft }, stopMlInner);
  svgEl('circle', { cx: 0, cy: 0, r: 9, fill: colors.cobalt }, stopMlInner);
  svgText(
    t('b1.ring.ml', 'Machine Learning'),
    {
      x: 0,
      y: 34,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 700,
    },
    stopMlInner
  );

  // Hairline center divider
  const divider = svgEl(
    'line',
    {
      x1: 920,
      y1: 280,
      x2: 920,
      y2: 900,
      stroke: colors.border,
      'stroke-width': 1.5,
      opacity: 0,
    },
    g
  );

  // ── Left Stage: Symbolic AI (Chess rules & search) ────────────────────────
  const leftWrap = svgEl('g', { transform: 'translate(530, 560)' }, g);
  const leftInner = svgEl('g', { opacity: 0 }, leftWrap);

  svgText(
    t('b1.ring.ai', 'Artificial Intelligence'),
    {
      x: 0,
      y: -220,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    leftInner
  );
  svgText(
    t('b1.ring.symbolic', 'Symbolic AI'),
    {
      x: 0,
      y: -182,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    leftInner
  );

  // Minimal 3x3 chessboard
  const boardWrap = svgEl('g', { transform: 'translate(-114, -120)' }, leftInner);
  const sq = 76;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      svgEl(
        'rect',
        {
          x: c * sq,
          y: r * sq,
          width: sq,
          height: sq,
          fill: (r + c) % 2 === 1 ? '#F2F2F7' : '#FFFFFF',
          stroke: colors.border,
          'stroke-width': 1.2,
        },
        boardWrap
      );
    }
  }
  // Knight in center-bottom
  svgEl(
    'path',
    {
      d: KNIGHT_PATH,
      fill: colors.textPrimary,
      transform: 'translate(114, 190) scale(0.75)',
    },
    boardWrap
  );
  // Explicit move-search arcs
  const movePath1 = svgEl(
    'path',
    {
      d: 'M 114 166 Q 114 100 38 38',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-dasharray': '6 6',
    },
    boardWrap
  );
  const movePath2 = svgEl(
    'path',
    {
      d: 'M 114 166 Q 114 100 190 38',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-dasharray': '6 6',
    },
    boardWrap
  );
  svgEl('circle', { cx: 38, cy: 38, r: 6, fill: colors.textPrimary }, boardWrap);
  svgEl('circle', { cx: 190, cy: 38, r: 6, fill: colors.textPrimary }, boardWrap);

  svgText(
    t('b1.s1.symbolicNote', 'Rules & scoring written by hand'),
    {
      x: 0,
      y: 168,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 500,
    },
    leftInner
  );

  // ── Right Stage: Machine Learning (Clues -> Past-Email Tally -> Odds) ─────
  const rightWrap = svgEl('g', { transform: 'translate(1350, 560)' }, g);
  const rightInner = svgEl('g', { opacity: 0 }, rightWrap);

  svgText(
    t('b1.ring.ml', 'Machine Learning'),
    {
      x: 0,
      y: -182,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    rightInner
  );

  // Central tally ring
  const tallyRing = svgEl(
    'circle',
    {
      cx: -10,
      cy: -6,
      r: 86,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 2.6,
    },
    rightInner
  );
  prepStrokeDraw(tallyRing);

  svgText(
    t('b1.s1.tallyTop', 'Past'),
    {
      x: -10,
      y: -12,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 700,
    },
    rightInner
  );
  svgText(
    t('b1.s1.tallyBottom', 'emails'),
    {
      x: -10,
      y: 18,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 700,
    },
    rightInner
  );

  // Two incoming clue labels (left of tally ring) -> two outgoing odds (right of tally ring)
  const flow1 = svgEl('g', { opacity: 0 }, rightInner);
  svgText(
    t('b1.s1.exCoworker', '"FREE" + coworker'),
    {
      x: -135,
      y: -62,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    flow1
  );
  svgEl(
    'line',
    {
      x1: -120,
      y1: -68,
      x2: -86,
      y2: -46,
      stroke: colors.green,
      'stroke-width': 2.2,
    },
    flow1
  );
  svgEl(
    'line',
    {
      x1: 72,
      y1: -46,
      x2: 122,
      y2: -68,
      stroke: colors.green,
      'stroke-width': 2.6,
    },
    flow1
  );
  svgText(
    t('b1.s1.shortReal', '2% spam'),
    {
      x: 138,
      y: -60,
      'text-anchor': 'start',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 700,
    },
    flow1
  );

  const flow2 = svgEl('g', { opacity: 0 }, rightInner);
  svgText(
    t('b1.s1.exStranger', '"parcel" + stranger'),
    {
      x: -135,
      y: 54,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    flow2
  );
  svgEl(
    'line',
    {
      x1: -120,
      y1: 48,
      x2: -86,
      y2: 34,
      stroke: colors.rose,
      'stroke-width': 2.2,
    },
    flow2
  );
  svgEl(
    'line',
    {
      x1: 72,
      y1: 34,
      x2: 122,
      y2: 48,
      stroke: colors.rose,
      'stroke-width': 2.6,
    },
    flow2
  );
  svgText(
    t('b1.s1.shortSpam', '97% spam'),
    {
      x: 138,
      y: 56,
      'text-anchor': 'start',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 700,
    },
    flow2
  );

  svgText(
    t('b1.s1.mlNote', 'Human picks clues · machine counts odds'),
    {
      x: 0,
      y: 168,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    rightInner
  );

  let tl: gsap.core.Timeline | null = null;

  const replay = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-2.1-framing-symbolic'));

    prepStrokeDraw(tallyRing);
    gsap.set([topAxisInner, stopSymInner, stopMlInner, divider, leftInner, rightInner, flow1, flow2], {
      opacity: 0,
    });
    gsap.set([movePath1, movePath2], { opacity: 0 });

    tl = gsap.timeline();

    tl.to(topAxisInner, { opacity: 1, duration: 0.45 }, 0.05)
      .to(stopSymInner, { opacity: 1, duration: 0.4 }, 0.35)
      .fromTo(
        leftInner,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
        0.5
      )
      .to([movePath1, movePath2], { opacity: 0.8, duration: 0.45, stagger: 0.15 }, 1.0)
      // Step to ML
      .add(() => ctx.setCaption(ctx.getCueText('ch01-2.1-machine-learning')), 1.85)
      .to(divider, { opacity: 1, duration: 0.4 }, 1.85)
      .to(stopMlInner, { opacity: 1, duration: 0.45 }, 1.95)
      .fromTo(
        rightInner,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
        2.1
      )
      .to(tallyRing, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut' }, 2.3)
      .fromTo(flow1, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.5 }, 3.1)
      .fromTo(flow2, { opacity: 0, x: -12 }, { opacity: 1, x: 0, duration: 0.5 }, 3.7);
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      tl = null;
      root.innerHTML = '';
    },
  };
}

export const s1AiToMl: SlicePrototype = {
  id: 'ch01-b21-s1',
  beatCode: '2.1',
  order: 1,
  title: 'AI (Symbolic) → Machine Learning',
  subtitle: 'Earn the outer AI ring and inner ML ring via human-chosen clues & counted odds.',
  cueIds: ['ch01-2.1-framing-symbolic', 'ch01-2.1-machine-learning'],
  variants: [
    {
      id: 'a',
      label: 'A · Concentric Rings + Odds Bars',
      summary: 'Nested AI → ML rings on the left with human-chosen clues and past-email odds bars on the right.',
    },
    {
      id: 'b',
      label: 'B · Spectrum Axis + Split Stage',
      summary: 'Top human-to-machine spectrum with Symbolic AI chess search vs. ML clue-to-odds tally.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
