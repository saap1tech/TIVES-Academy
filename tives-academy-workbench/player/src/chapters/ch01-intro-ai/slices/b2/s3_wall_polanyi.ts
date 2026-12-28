import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

type BranchMode = 'fp' | 'fn';

function mountPreviewPill(
  parent: SVGGElement,
  ctx: SliceMountContext,
  initial: BranchMode,
  onSelect: (mode: BranchMode) => void
): { setActive(mode: BranchMode): void } {
  const pillG = svgEl('g', { transform: 'translate(1412, 88)' }, parent);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 348,
      height: 44,
      rx: 22,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    pillG
  );

  const mkSeg = (x: number, w: number, label: string, mode: BranchMode) => {
    const g = svgEl(
      'g',
      {
        transform: `translate(${x}, 4)`,
        cursor: 'pointer',
        role: 'button',
        tabindex: '0',
      },
      pillG
    );
    const bg = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: w,
        height: 36,
        rx: 18,
        fill: 'transparent',
      },
      g
    );
    const txt = svgText(
      label,
      {
        x: w / 2,
        y: 23,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 14,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      g
    );
    const trigger = () => onSelect(mode);
    g.addEventListener('click', trigger);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        trigger();
      }
    });
    return { bg, txt };
  };

  const fpSeg = mkSeg(4, 168, ctx.t('b2.preview.fp', 'Too Strict (FP)'), 'fp');
  const fnSeg = mkSeg(176, 168, ctx.t('b2.preview.fn', 'Too Loose (FN)'), 'fn');

  const setActive = (mode: BranchMode) => {
    const isFp = mode === 'fp';
    fpSeg.bg.setAttribute('fill', isFp ? colors.stageBg : 'transparent');
    fpSeg.bg.setAttribute('stroke', isFp ? colors.border : 'none');
    fpSeg.txt.setAttribute('fill', isFp ? colors.textPrimary : colors.textMuted);

    fnSeg.bg.setAttribute('fill', !isFp ? colors.stageBg : 'transparent');
    fnSeg.bg.setAttribute('stroke', !isFp ? colors.border : 'none');
    fnSeg.txt.setAttribute('fill', !isFp ? colors.textPrimary : colors.textMuted);
  };

  setActive(initial);
  return { setActive };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Whack-a-Mole Wall → Clean Term Reveal
 * ──────────────────────────────────────────────────────────────────────────── */

function drawMiniSenderIcon(
  parent: SVGGElement,
  kind: 'coffee' | 'camera' | 'flight' | 'parcel',
  cx: number,
  cy: number,
  stroke: string,
  fillSoft: string
): void {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy})` }, parent);
  svgEl('circle', { cx: 0, cy: 0, r: 17, fill: fillSoft }, g);
  const s = {
    fill: 'none',
    stroke,
    'stroke-width': 1.9,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  const inner = svgEl('g', { transform: 'scale(0.82)' }, g);
  if (kind === 'coffee') {
    svgEl('path', { d: 'M -7 -2 L -7 6 C -7 8.5 -5 10 -2.5 10 L 2.5 10 C 5 10 7 8.5 7 6 L 7 -2 Z', ...s }, inner);
    svgEl('path', { d: 'M 7 0 L 10 0 C 11.5 0 12 1 12 2.5 C 12 4 11.5 5 10 5 L 7 5', ...s }, inner);
    svgEl('path', { d: 'M -3 -6 C -3 -8 -1.5 -8.5 -1.5 -10 M 2 -6 C 2 -8 3.5 -8.5 3.5 -10', ...s, 'stroke-width': 1.6 }, inner);
  } else if (kind === 'camera') {
    svgEl('rect', { x: -10, y: -5, width: 20, height: 14, rx: 3, ...s }, inner);
    svgEl('path', { d: 'M -4 -5 L -2.5 -8.5 L 2.5 -8.5 L 4 -5', ...s }, inner);
    svgEl('circle', { cx: 0, cy: 2, r: 3.6, ...s }, inner);
  } else if (kind === 'flight') {
    svgEl('path', { d: 'M -9 1 L 10 -8 L 4 9 L 0 3 Z', ...s }, inner);
    svgEl('path', { d: 'M 0 3 L 10 -8', ...s, 'stroke-width': 1.6 }, inner);
  } else {
    svgEl('path', { d: 'M 0 -9.5 L 9 -5 L 9 5 L 0 9.5 L -9 5 L -9 -5 Z', ...s }, inner);
    svgEl('path', { d: 'M -9 -5 L 0 -0.5 L 9 -5 M 0 -0.5 L 0 9.5', ...s, 'stroke-width': 1.6 }, inner);
  }
}

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s3-variant-a' }, ctx.root);

  let mode: BranchMode = ctx.initialBranch === 'fn' ? 'fn' : 'fp';
  let tl: gsap.core.Timeline | null = null;
  let termsTl: gsap.core.Timeline | null = null;
  let handoffTl: gsap.core.Timeline | null = null;

  // ── Phase 1 Layer: Reaction Snapshot + Whack-a-Mole ("parcel" -> "package" -> ...)
  const phase1G = svgEl('g', { class: 'phase-reaction' }, stageG);

  // Branch FP visual group
  const fpG = svgEl('g', { class: 'branch-fp' }, phase1G);
  const fpItems: { text: string; icon: 'coffee' | 'camera' | 'flight' }[] = [
    { text: ctx.t('b2.email.l1', 'FREE coffee in the breakroom until 3pm!'), icon: 'coffee' },
    { text: ctx.t('b2.email.l2', 'Dinner photos are up: photos.app/trip'), icon: 'camera' },
    { text: ctx.t('b2.email.l3', "URGENT: Mom's flight lands at 6, can you grab her?"), icon: 'flight' },
  ];
  const fpCardInners: SVGGElement[] = [];

  fpItems.forEach((item, idx) => {
    const wrap = svgEl('g', { transform: `translate(210, ${244 + idx * 106})` }, fpG);
    const inner = svgEl('g', {}, wrap);
    fpCardInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 730,
        height: 84,
        rx: 16,
        fill: colors.roseSoft,
        stroke: colors.rose,
        'stroke-width': 1.75,
      },
      inner
    );
    drawMiniSenderIcon(inner, item.icon, 36, 42, colors.rose, 'rgba(225, 29, 72, 0.13)');
    svgText(
      item.text,
      {
        x: 68,
        y: 48,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 18.5,
        'font-weight': 500,
      },
      inner
    );
    svgText(
      ctx.t('b2.badge.fp', 'FP · Real'),
      {
        x: 706,
        y: 47,
        'text-anchor': 'end',
        fill: colors.rose,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 700,
      },
      inner
    );
  });

  // Bypass dashed curve sneaking into the parcel scam card on the right
  const bypassPath = svgEl(
    'path',
    {
      d: 'M 952 574 C 988 574, 984 402, 1018 402',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-dasharray': '6 6',
    },
    fpG
  );

  // Polite parcel scam strolling through on the right (FP mode)
  const parcelWrap = svgEl('g', { transform: 'translate(1024, 344)' }, fpG);
  const parcelInner = svgEl('g', {}, parcelWrap);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 686,
      height: 112,
      rx: 18,
      fill: colors.orangeSoft,
      stroke: colors.orange,
      'stroke-width': 2,
    },
    parcelInner
  );
  drawMiniSenderIcon(parcelInner, 'parcel', 40, 56, colors.orange, 'rgba(234, 88, 12, 0.14)');
  svgText(
    ctx.t('b2.badge.slipped', 'SLIPPED INTO INBOX'),
    {
      x: 72,
      y: 38,
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
      'letter-spacing': '0.07em',
    },
    parcelInner
  );
  svgText(
    ctx.t('b2.email.s3', "Hi, your parcel couldn't be delivered. Reply with your address."),
    {
      x: 72,
      y: 76,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 17.5,
      'font-weight': 600,
    },
    parcelInner
  );

  // Branch FN visual group
  const fnG = svgEl('g', { class: 'branch-fn' }, phase1G);
  const fnItems = [
    ctx.t('b2.email.s1', 'FREE gift card! Claim at promo.biz/win'),
    ctx.t('b2.email.s2', 'URGENT: Bank locked! Verify at pay-check.co'),
    ctx.t('b2.email.s3', "Hi, your parcel couldn't be delivered. Reply with your address."),
  ];
  const fnCardInners: SVGGElement[] = [];

  fnItems.forEach((txt, idx) => {
    const wrap = svgEl('g', { transform: `translate(530, ${244 + idx * 108})` }, fnG);
    const inner = svgEl('g', {}, wrap);
    fnCardInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 860,
        height: 88,
        rx: 16,
        fill: colors.orangeSoft,
        stroke: colors.orange,
        'stroke-width': 1.8,
      },
      inner
    );
    svgEl('circle', { cx: 34, cy: 44, r: 6, fill: colors.orange }, inner);
    svgText(
      txt,
      {
        x: 56,
        y: 50,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 20.5,
        'font-weight': 500,
      },
      inner
    );
    svgText(
      ctx.t('b2.badge.fn', 'FN · Scam'),
      {
        x: 834,
        y: 49,
        'text-anchor': 'end',
        fill: colors.orange,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 700,
      },
      inner
    );
  });

  // Cat-and-mouse whack-a-mole strip at bottom of Phase 1: block "parcel" -> "package" -> endless ...
  const whackWrap = svgEl('g', { transform: 'translate(410, 660)' }, phase1G);
  const whackInner = svgEl('g', {}, whackWrap);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 264,
      height: 68,
      rx: 34,
      fill: colors.stageBg,
      stroke: colors.rose,
      'stroke-width': 1.75,
    },
    whackInner
  );
  svgText(
    ctx.t('b2.whack.parcel', 'Block "parcel"'),
    {
      x: 132,
      y: 41,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 19.5,
      'font-weight': 600,
    },
    whackInner
  );
  const strikeLine = svgEl(
    'line',
    {
      x1: 30,
      y1: 35,
      x2: 234,
      y2: 35,
      stroke: colors.rose,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    whackInner
  );

  const arrowPath = svgEl(
    'path',
    {
      d: 'M 288 34 L 414 34 M 402 23 L 416 34 L 402 45',
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    whackInner
  );

  const pkgGroup = svgEl('g', { transform: 'translate(438, 0)' }, whackInner);
  const pkgInner = svgEl('g', {}, pkgGroup);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 286,
      height: 68,
      rx: 34,
      fill: colors.orangeSoft,
      stroke: colors.orange,
      'stroke-width': 1.75,
    },
    pkgInner
  );
  svgText(
    ctx.t('b2.whack.package', 'Scammer: "package"'),
    {
      x: 143,
      y: 41,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19.5,
      'font-weight': 600,
    },
    pkgInner
  );

  // Second arrow into endless mutation echoes
  const arrow2Path = svgEl(
    'path',
    {
      d: 'M 744 34 L 832 34 M 820 24 L 834 34 L 820 44',
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    whackInner
  );

  const echoGroup = svgEl('g', { transform: 'translate(854, 0)' }, whackInner);
  const echoInner = svgEl('g', {}, echoGroup);
  const echoSpecs = [
    { x: 0, w: 120, op: 0.72 },
    { x: 76, w: 112, op: 0.42 },
    { x: 146, w: 100, op: 0.2 },
  ];
  for (const e of echoSpecs) {
    svgEl(
      'rect',
      {
        x: e.x,
        y: 6,
        width: e.w,
        height: 56,
        rx: 28,
        fill: colors.stageBg,
        stroke: colors.orange,
        'stroke-width': 1.5,
        'stroke-dasharray': '5 4',
        opacity: e.op,
      },
      echoInner
    );
  }
  svgText(
    '· · ·',
    {
      x: 60,
      y: 42,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 700,
      opacity: 0.85,
    },
    echoInner
  );

  // ── Phase 2 Layer: Explicit Specification (Snapping IF/ELSE) vs. Polanyi (Brain Intuition)
  const phase2G = svgEl('g', { class: 'phase-terms' }, stageG);

  const termWrap = svgEl('g', { transform: 'translate(960, 192)' }, phase2G);
  const termInner = svgEl('g', {}, termWrap);

  svgText(
    ctx.t('b2.term.explicitSpec', 'Explicit Specification'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 62,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    termInner
  );

  const accentRule = svgEl(
    'line',
    {
      x1: -120,
      y1: 30,
      x2: 120,
      y2: 30,
      stroke: colors.cobalt,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
    },
    termInner
  );

  // ── Left Visual: Brittle IF / ELSE Flowchart Snapping Under Exceptions (centered at x = 550)
  const ruleTreeWrap = svgEl('g', { transform: 'translate(550, 274)' }, phase2G);
  const ruleTreeInner = svgEl('g', {}, ruleTreeWrap);

  const treeBranchesTop: SVGPathElement[] = [];
  const treeBranchesBot: SVGPathElement[] = [];
  const treeExceptionNodes: SVGRectElement[] = [];
  const treeExceptionTexts: SVGTextElement[] = [];

  // Level 0 -> Level 1 connectors
  const l1Coords = [-165, 165];
  for (const tx of l1Coords) {
    const p = svgEl(
      'path',
      {
        d: `M 0 42 C 0 74, ${tx} 68, ${tx} 106`,
        fill: 'none',
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
      },
      ruleTreeInner
    );
    treeBranchesTop.push(p);
  }

  // Level 1 -> Level 2 (4 exception branches)
  const l2Specs = [
    { px: -165, tx: -255, lbl: 'EXCEPT' },
    { px: -165, tx: -75, lbl: 'IF ...' },
    { px: 165, tx: 75, lbl: 'EXCEPT' },
    { px: 165, tx: 255, lbl: 'ELSE ?' },
  ];
  for (const b of l2Specs) {
    const p = svgEl(
      'path',
      {
        d: `M ${b.px} 148 C ${b.px} 180, ${b.tx} 174, ${b.tx} 214`,
        fill: 'none',
        stroke: colors.borderStrong,
        'stroke-width': 2,
        'stroke-linecap': 'round',
      },
      ruleTreeInner
    );
    treeBranchesBot.push(p);
  }

  // Root IF pill
  svgEl(
    'rect',
    {
      x: -74,
      y: 0,
      width: 148,
      height: 42,
      rx: 21,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 2,
    },
    ruleTreeInner
  );
  svgText(
    'IF ( ... )',
    {
      x: 0,
      y: 27,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 700,
    },
    ruleTreeInner
  );

  // Level 1 pills (ELSE IF / AND NOT)
  const l1Labels = ['ELSE IF', 'AND NOT'];
  l1Coords.forEach((cx, i) => {
    svgEl(
      'rect',
      {
        x: cx - 68,
        y: 106,
        width: 136,
        height: 42,
        rx: 21,
        fill: colors.stageBg,
        stroke: colors.textPrimary,
        'stroke-width': 1.8,
      },
      ruleTreeInner
    );
    svgText(
      l1Labels[i],
      {
        x: cx,
        y: 132,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 15.5,
        'font-weight': 600,
      },
      ruleTreeInner
    );
  });

  // Level 2 exception pills
  l2Specs.forEach((b) => {
    const r = svgEl(
      'rect',
      {
        x: b.tx - 58,
        y: 214,
        width: 116,
        height: 38,
        rx: 19,
        fill: colors.stageBg,
        stroke: colors.borderStrong,
        'stroke-width': 1.6,
      },
      ruleTreeInner
    );
    treeExceptionNodes.push(r);
    const t = svgText(
      b.lbl,
      {
        x: b.tx,
        y: 238,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 600,
      },
      ruleTreeInner
    );
    treeExceptionTexts.push(t);
  });

  // Jagged rose fracture line + 3 snap badges across the lower branches
  const snapCrackLine = svgEl(
    'path',
    {
      d: 'M -292 184 L -210 176 L -145 190 L -55 178 L 20 192 L 112 176 L 195 190 L 292 180',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': '7 5',
    },
    ruleTreeInner
  );

  const snapBadges: SVGGElement[] = [];
  for (const bx of [-212, 0, 212]) {
    const bw = svgEl('g', { transform: `translate(${bx}, 182)` }, ruleTreeInner);
    const bi = svgEl('g', {}, bw);
    svgEl('circle', { cx: 0, cy: 0, r: 12, fill: colors.rose }, bi);
    svgEl(
      'path',
      {
        d: 'M -4.2 -4.2 L 4.2 4.2 M 4.2 -4.2 L -4.2 4.2',
        fill: 'none',
        stroke: '#FFFFFF',
        'stroke-width': 2.1,
        'stroke-linecap': 'round',
      },
      bi
    );
    snapBadges.push(bi);
  }

  // Center subtle hairline divider between Left (Rules) and Right (Human Brain)
  const splitDivider = svgEl(
    'line',
    {
      x1: 960,
      y1: 282,
      x2: 960,
      y2: 562,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 6',
    },
    phase2G
  );

  // ── Right Visual: Human Brain Instant Recognition + Unwritable Rule (centered at x = 1370, y = 408)
  const brainWrap = svgEl('g', { transform: 'translate(1370, 408)' }, phase2G);
  const brainInner = svgEl('g', {}, brainWrap);

  // Incoming mini scam envelope (left)
  const envWrap = svgEl('g', { transform: 'translate(-226, -8)' }, brainInner);
  const envInner = svgEl('g', {}, envWrap);
  svgEl(
    'rect',
    {
      x: -30,
      y: -21,
      width: 60,
      height: 42,
      rx: 9,
      fill: colors.orangeSoft,
      stroke: colors.orange,
      'stroke-width': 1.9,
    },
    envInner
  );
  svgEl(
    'path',
    {
      d: 'M -27 -18 L 0 2 L 27 -18',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 1.9,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    envInner
  );

  // Swift connector from envelope -> brain
  const brainInArc = svgEl(
    'path',
    {
      d: 'M -182 -8 L -84 -8',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    brainInner
  );

  // Brain emblem (center)
  const brainPulseRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: -8,
      r: 72,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 1.5,
      opacity: 0.28,
    },
    brainInner
  );
  svgEl('circle', { cx: 0, cy: -8, r: 58, fill: colors.tealSoft }, brainInner);
  // Crisp geometric dual-hemisphere brain silhouette
  const brainStroke = {
    fill: 'none',
    stroke: colors.teal,
    'stroke-width': 2.4,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  svgEl(
    'path',
    {
      d: 'M -3 -40 C -18 -42 -32 -32 -33 -18 C -41 -14 -42 2 -33 10 C -35 22 -24 31 -12 29 C -7 33 -3 31 -3 24 Z',
      ...brainStroke,
    },
    brainInner
  );
  svgEl(
    'path',
    {
      d: 'M 3 -40 C 18 -42 32 -32 33 -18 C 41 -14 42 2 33 10 C 35 22 24 31 12 29 C 7 33 3 31 3 24 Z',
      ...brainStroke,
    },
    brainInner
  );
  // Subtle neural synapse nodes inside brain
  const synapses: [number, number][] = [
    [-19, -18],
    [-14, 6],
    [-26, -4],
    [19, -18],
    [14, 6],
    [26, -4],
  ];
  svgEl(
    'path',
    {
      d: 'M -19 -18 L -26 -4 L -14 6 M 19 -18 L 26 -4 L 14 6 M -14 6 L 14 6',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 1.4,
      opacity: 0.55,
    },
    brainInner
  );
  for (const [sx, sy] of synapses) {
    svgEl('circle', { cx: sx, cy: sy, r: 3.2, fill: colors.teal }, brainInner);
  }

  // Instant outgoing arc + split-second spark bolt -> Scam Verdict Shield (right)
  const brainOutArc = svgEl(
    'path',
    {
      d: 'M 84 -8 L 166 -8 M 156 -17 L 168 -8 L 156 1',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    brainInner
  );
  // Tiny lightning spark above outgoing arc
  svgEl(
    'path',
    {
      d: 'M 126 -38 L 118 -25 L 125 -25 L 121 -14 L 132 -27 L 125 -27 Z',
      fill: colors.teal,
    },
    brainInner
  );

  // Instant Verdict Shield (right)
  const verdictWrap = svgEl('g', { transform: 'translate(216, -8)' }, brainInner);
  const verdictInner = svgEl('g', {}, verdictWrap);
  svgEl('circle', { cx: 0, cy: 0, r: 34, fill: colors.orangeSoft, stroke: colors.orange, 'stroke-width': 1.8 }, verdictInner);
  svgEl(
    'path',
    {
      d: 'M 0 -15 L 13 -10 L 13 1 C 13 9 7 14 0 16.5 C -7 14 -13 9 -13 1 L -13 -10 Z',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.2,
      'stroke-linejoin': 'round',
    },
    verdictInner
  );
  svgEl('line', { x1: 0, y1: -6, x2: 0, y2: 2.5, stroke: colors.orange, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, verdictInner);
  svgEl('circle', { cx: 0, cy: 7.5, r: 1.5, fill: colors.orange }, verdictInner);

  // Below brain: broken dotted arrow -> { ? } illustrating "can't write it down as code"
  const unwritableWrap = svgEl('g', { transform: 'translate(0, 74)' }, brainInner);
  const unwritableInner = svgEl('g', {}, unwritableWrap);
  svgEl(
    'line',
    {
      x1: 0,
      y1: 0,
      x2: 0,
      y2: 36,
      stroke: colors.textSubtle,
      'stroke-width': 1.8,
      'stroke-dasharray': '3 4',
    },
    unwritableInner
  );
  svgEl('circle', { cx: 0, cy: 20, r: 8.5, fill: colors.stageBg, stroke: colors.rose, 'stroke-width': 1.6 }, unwritableInner);
  svgEl(
    'path',
    {
      d: 'M -3 17 L 3 23 M 3 17 L -3 23',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
    },
    unwritableInner
  );
  svgEl(
    'rect',
    {
      x: -44,
      y: 44,
      width: 88,
      height: 34,
      rx: 17,
      fill: colors.surface,
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    unwritableInner
  );
  svgText(
    '{ ? }',
    {
      x: 0,
      y: 67,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 700,
    },
    unwritableInner
  );

  // Polanyi's Paradox takeaway line
  const polanyiWrap = svgEl('g', { transform: 'translate(960, 646)' }, phase2G);
  const polanyiInner = svgEl('g', {}, polanyiWrap);
  svgText(
    ctx.t('b2.term.polanyi', "Polanyi's Paradox: we know far more than we can put into rules"),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 500,
      'letter-spacing': '-0.012em',
    },
    polanyiInner
  );

  // ── Phase 3: Closed-World Chess Handoff Bridge
  const handoffWrap = svgEl('g', { transform: 'translate(960, 822)' }, phase2G);
  const handoffInner = svgEl('g', {}, handoffWrap);

  const handoffDivider = svgEl(
    'line',
    {
      x1: -440,
      y1: -92,
      x2: 440,
      y2: -92,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    handoffInner
  );

  // Crisp 4x4 Closed-World Chess Medallion + Geometric Knight Silhouette
  const chessWrap = svgEl('g', { transform: 'translate(-396, -42)' }, handoffInner);
  const chessInner = svgEl('g', {}, chessWrap);
  const sq = 20;
  const boardSize = sq * 4; // 80
  svgEl(
    'rect',
    {
      x: -4,
      y: -4,
      width: boardSize + 8,
      height: boardSize + 8,
      rx: 14,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 1.8,
    },
    chessInner
  );
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const dark = (r + c) % 2 === 1;
      const highlight = (r === 1 && c === 2) || (r === 2 && c === 1);
      svgEl(
        'rect',
        {
          x: c * sq,
          y: r * sq,
          width: sq,
          height: sq,
          rx: 2,
          fill: highlight ? colors.cobaltSoft : dark ? colors.surface : colors.stageBg,
        },
        chessInner
      );
    }
  }
  // Minimal geometric Knight silhouette centered on the 4x4 board
  svgEl(
    'path',
    {
      d: 'M 28 60 L 52 60 L 50 53 L 45 50 C 47 41 49 32 45 24 C 42 19 37 17 34 15 L 33 20 L 24 27 L 26 32 L 34 30 L 36 33 C 32 38 29 44 30 53 Z',
      fill: colors.cobalt,
      stroke: colors.stageBg,
      'stroke-width': 1.2,
      'stroke-linejoin': 'round',
    },
    chessInner
  );

  const handoffTextWrap = svgEl('g', { transform: 'translate(-286, 6)' }, handoffInner);
  const handoffTextInner = svgEl('g', {}, handoffTextWrap);
  svgText(
    ctx.t('b2.handoff.question', 'Did rule-based code ever work for AI at all?  →'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'start',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 24.5,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    handoffTextInner
  );

  // Quiet top-right preview pill (dev slice board only — never shown in live player)
  if (!ctx.isLivePlayer) {
    const preview = mountPreviewPill(stageG, ctx, mode, (next) => {
      if (next === mode) return;
      mode = next;
      preview.setActive(mode);
      replay();
    });
  }

  const activePhaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    termsTl?.kill();
    handoffTl?.kill();
    tl = null;
    termsTl = null;
    handoffTl = null;
    for (const p of activePhaseTls) p.kill();
    activePhaseTls.length = 0;
    gsap.killTweensOf(stageG.querySelectorAll('*'));
  };

  const resetVisuals = (showFpBase: boolean) => {
    fpG.style.display = mode === 'fp' ? '' : 'none';
    fnG.style.display = mode === 'fn' ? '' : 'none';

    prepStrokeDraw(bypassPath);
    prepStrokeDraw(strikeLine);
    prepStrokeDraw(arrowPath);
    prepStrokeDraw(arrow2Path);
    prepStrokeDraw(accentRule);
    prepStrokeDraw(snapCrackLine);
    prepStrokeDraw(brainInArc);
    prepStrokeDraw(brainOutArc);
    prepStrokeDraw(handoffDivider);
    treeBranchesTop.forEach((p) => prepStrokeDraw(p));
    treeBranchesBot.forEach((p) => {
      p.setAttribute('stroke', colors.borderStrong);
      prepStrokeDraw(p);
    });
    treeExceptionNodes.forEach((r) => {
      r.setAttribute('stroke', colors.borderStrong);
      r.setAttribute('fill', colors.stageBg);
    });
    treeExceptionTexts.forEach((t) => t.setAttribute('fill', colors.textMuted));

    gsap.set(phase1G, { opacity: 1 });
    gsap.set(fpCardInners, { opacity: showFpBase ? 1 : 0, x: showFpBase ? 0 : -24 });
    gsap.set(parcelInner, { opacity: 0, x: 28 });
    gsap.set(fnCardInners, { opacity: 0, y: 18 });
    gsap.set(whackInner, { opacity: 0, y: 18 });
    gsap.set(pkgInner, { opacity: 0, x: -16 });
    gsap.set(echoInner, { opacity: 0, x: -12 });

    gsap.set(termInner, { opacity: 0, y: 20 });
    gsap.set(ruleTreeInner, { opacity: 0, y: 16 });
    gsap.set(snapBadges, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(splitDivider, { opacity: 0 });
    gsap.set(brainInner, { opacity: 0, y: 14 });
    gsap.set(envInner, { opacity: 0, x: -18 });
    gsap.set(verdictInner, { opacity: 0, scale: 0.75, transformOrigin: 'center center' });
    gsap.set(unwritableInner, { opacity: 0, y: 10 });
    gsap.set(brainPulseRing, { scale: 0.9, opacity: 0.25, transformOrigin: 'center center' });
    gsap.set(polanyiInner, { opacity: 0, y: 16 });
    gsap.set(handoffInner, { opacity: 0 });
    gsap.set(chessInner, { opacity: 0, scale: 0.85, transformOrigin: 'center center' });
    gsap.set(handoffTextInner, { opacity: 0, x: -14 });
  };

  const animateWhackStrip = (targetTl: gsap.core.Timeline, at: number) => {
    targetTl
      .to(whackInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power3.out' }, at)
      .to(strikeLine, { strokeDashoffset: 0, duration: 0.28, ease: 'power2.out' }, at + 0.3)
      .to(arrowPath, { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, at + 0.5)
      .to(pkgInner, { opacity: 1, x: 0, duration: 0.36, ease: 'back.out(1.4)' }, at + 0.72)
      .to(arrow2Path, { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out' }, at + 0.96)
      .to(echoInner, { opacity: 1, x: 0, duration: 0.32, ease: 'power2.out' }, at + 1.1);
  };

  const playTermsPhase = () => {
    termsTl?.kill();
    termsTl = gsap.timeline();
    termsTl
      .to(phase1G, { opacity: 0, duration: 0.42, ease: 'power2.inOut' }, 0)
      .to(termInner, { opacity: 1, y: 0, duration: 0.52, ease: 'power3.out' }, 0.32)
      .to(accentRule, { strokeDashoffset: 0, duration: 0.42, ease: 'power2.out' }, 0.56)
      .to(ruleTreeInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.68)
      .to(treeBranchesTop, { strokeDashoffset: 0, duration: 0.36, stagger: 0.08, ease: 'power2.out' }, 0.84)
      .to(treeBranchesBot, { strokeDashoffset: 0, duration: 0.38, stagger: 0.06, ease: 'power2.out' }, 1.12)
      // Snap / fracture under endless exceptions
      .to(snapCrackLine, { strokeDashoffset: 0, duration: 0.42, ease: 'power2.inOut' }, 1.52)
      .call(
        () => {
          treeBranchesBot.forEach((p) => p.setAttribute('stroke', colors.rose));
          treeExceptionNodes.forEach((r) => {
            r.setAttribute('stroke', colors.rose);
            r.setAttribute('fill', colors.roseSoft);
          });
          treeExceptionTexts.forEach((t) => t.setAttribute('fill', colors.rose));
        },
        [],
        1.64
      )
      .to(snapBadges, { opacity: 1, scale: 1, duration: 0.32, stagger: 0.08, ease: 'back.out(1.7)' }, 1.66);
    ctx.trackAnim?.(termsTl);
    return termsTl;
  };

  const playPolanyiPhase = () => {
    const pTl = gsap.timeline();
    pTl
      .to(splitDivider, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0)
      .to(brainInner, { opacity: 1, y: 0, duration: 0.48, ease: 'power3.out' }, 0.06)
      .to(envInner, { opacity: 1, x: 0, duration: 0.36, ease: 'power3.out' }, 0.16)
      .to(brainInArc, { strokeDashoffset: 0, duration: 0.28, ease: 'power2.out' }, 0.34)
      .to(brainPulseRing, { scale: 1.12, opacity: 0.5, duration: 0.28, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.48)
      .to(brainOutArc, { strokeDashoffset: 0, duration: 0.26, ease: 'power2.out' }, 0.56)
      .to(verdictInner, { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(1.6)' }, 0.72)
      .to(unwritableInner, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.92)
      .to(polanyiInner, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.45);
    activePhaseTls.push(pTl);
    ctx.trackAnim?.(pTl);
    return pTl;
  };

  const playHandoffPhase = () => {
    handoffTl?.kill();
    handoffTl = gsap.timeline();
    handoffTl
      .to(handoffInner, { opacity: 1, duration: 0.25, ease: 'power2.out' }, 0)
      .to(handoffDivider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 0.04)
      .to(chessInner, { opacity: 1, scale: 1, duration: 0.48, ease: 'back.out(1.4)' }, 0.16)
      .to(handoffTextInner, { opacity: 1, x: 0, duration: 0.46, ease: 'power3.out' }, 0.26);
    ctx.trackAnim?.(handoffTl);
    return handoffTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-1.2-react'));
    resetVisuals(false);

    tl = gsap.timeline();

    // 1. Branching reaction
    if (mode === 'fp') {
      tl.to(
        fpCardInners,
        { opacity: 1, x: 0, duration: 0.45, stagger: 0.16, ease: 'power3.out' },
        0.12
      )
        .to(bypassPath, { strokeDashoffset: 0, duration: 0.38, ease: 'power2.out' }, 0.62)
        .to(parcelInner, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.74);
    } else {
      tl.to(
        fnCardInners,
        { opacity: 1, y: 0, duration: 0.48, stagger: 0.18, ease: 'power3.out' },
        0.15
      );
    }

    if (!ctx.isLivePlayer) {
      animateWhackStrip(tl, 1.55);
      tl.call(
        () => {
          ctx.setCaption(ctx.getCueText('ch01-1.2-explicit-spec'));
          playTermsPhase();
        },
        [],
        3.65
      )
        .call(() => {
          playPolanyiPhase();
        }, [], 5.8)
        .call(
          () => {
            ctx.setCaption(ctx.getCueText('ch01-1.2-handoff'));
            playHandoffPhase();
          },
          [],
          7.6
        );
    }
    ctx.trackAnim?.(tl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'blockedReal') {
        const pTl = gsap.timeline();
        pTl.fromTo(
          fpCardInners,
          { opacity: 0.25, x: -20 },
          { opacity: 1, x: 0, duration: 0.42, stagger: 0.12, ease: 'power3.out' },
          0
        );
        activePhaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'slippedScam') {
        const pTl = gsap.timeline();
        pTl
          .to(bypassPath, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0)
          .to(parcelInner, { opacity: 1, x: 0, duration: 0.46, ease: 'power3.out' }, 0.12);
        animateWhackStrip(pTl, 0.42);
        activePhaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'explicitSpec' || phase === 'terms') return playTermsPhase();
      if (phase === 'polanyi') return playPolanyiPhase();
      if (phase === 'handoff') return playHandoffPhase();
    },
    destroy() {
      killAll();
      stageG.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Rule Cracks → Minimal Typographic Close
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s3-variant-b' }, ctx.root);

  let mode: BranchMode = 'fp';
  let tl: gsap.core.Timeline | null = null;

  // ── Phase 1: Vertical Rule Wall with Cracks
  const wallPhaseG = svgEl('g', { class: 'phase-wall' }, stageG);

  // Central rigid rule wall (3 stacked blocks)
  const wallX = 830;
  const wallW = 260;
  const wallBlocks: SVGGElement[] = [];
  const wallLabels = [
    ctx.t('b2.rule.free', 'Contains "FREE"'),
    ctx.t('b2.rule.link', 'Has external link'),
    ctx.t('b2.rule.urgent', 'Urgent / ALL CAPS'),
  ];

  wallLabels.forEach((lbl, idx) => {
    const wrap = svgEl('g', { transform: `translate(${wallX}, ${252 + idx * 144})` }, wallPhaseG);
    const inner = svgEl('g', {}, wrap);
    wallBlocks.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: wallW,
        height: 92,
        rx: 14,
        fill: colors.stageBg,
        stroke: colors.textPrimary,
        'stroke-width': 2,
      },
      inner
    );
    svgText(
      lbl,
      {
        x: wallW / 2,
        y: 53,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 16.5,
        'font-weight': 600,
      },
      inner
    );
  });

  // Left bouncing FP chips (for FP branch)
  const fpBouncerG = svgEl('g', { class: 'fp-bouncers' }, wallPhaseG);
  const fpBounceInners: SVGGElement[] = [];
  const fpShort = [
    ctx.t('b2.short.coffee', 'Breakroom coffee'),
    ctx.t('b2.short.photos', 'Dinner photos'),
    ctx.t('b2.short.mom', "Mom's flight"),
  ];

  fpShort.forEach((lbl, idx) => {
    const wrap = svgEl('g', { transform: `translate(310, ${264 + idx * 144})` }, fpBouncerG);
    const inner = svgEl('g', {}, wrap);
    fpBounceInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 340,
        height: 68,
        rx: 34,
        fill: colors.roseSoft,
        stroke: colors.rose,
        'stroke-width': 1.75,
      },
      inner
    );
    svgText(
      `✕  ${lbl}`,
      {
        x: 170,
        y: 41,
        'text-anchor': 'middle',
        fill: colors.rose,
        'font-family': fonts.ui,
        'font-size': 20,
        'font-weight': 600,
      },
      inner
    );
  });

  // Right sneaking scam path (through the gap under the wall!)
  const sneakPath = svgEl(
    'path',
    {
      d: 'M 340 724 C 660 724, 720 724, 960 724 C 1180 724, 1260 724, 1480 724',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      'stroke-dasharray': '8 8',
      'stroke-linecap': 'round',
    },
    wallPhaseG
  );

  const sneakChipWrap = svgEl('g', { transform: 'translate(1220, 686)' }, wallPhaseG);
  const sneakChipInner = svgEl('g', {}, sneakChipWrap);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 440,
      height: 76,
      rx: 38,
      fill: colors.orangeSoft,
      stroke: colors.orange,
      'stroke-width': 2,
    },
    sneakChipInner
  );
  const sneakLabel = svgText(
    ctx.t('b2.short.parcel', '"parcel" scam → Inbox'),
    {
      x: 220,
      y: 45,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 19,
      'font-weight': 600,
    },
    sneakChipInner
  );

  // FN branch extra sneaking scams
  const fnSneakG = svgEl('g', { class: 'fn-sneaks' }, wallPhaseG);
  const fnSneakInners: SVGGElement[] = [];
  const fnLabels = [
    ctx.t('b2.short.gift', '"FREE gift card" → Inbox'),
    ctx.t('b2.short.bank', '"Bank locked" → Inbox'),
  ];
  fnLabels.forEach((lbl, idx) => {
    const wrap = svgEl('g', { transform: `translate(1220, ${320 + idx * 144})` }, fnSneakG);
    const inner = svgEl('g', {}, wrap);
    fnSneakInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 440,
        height: 72,
        rx: 36,
        fill: colors.orangeSoft,
        stroke: colors.orange,
        'stroke-width': 1.8,
      },
      inner
    );
    svgText(
      lbl,
      {
        x: 220,
        y: 43,
        'text-anchor': 'middle',
        fill: colors.orange,
        'font-family': fonts.mono,
        'font-size': 18.5,
        'font-weight': 600,
      },
      inner
    );
  });

  // ── Phase 2: Minimal Typographic Close
  const closeG = svgEl('g', { class: 'phase-close' }, stageG);

  const horizonLine = svgEl(
    'line',
    {
      x1: 320,
      y1: 540,
      x2: 1600,
      y2: 540,
      stroke: colors.borderStrong,
      'stroke-width': 1.75,
    },
    closeG
  );

  const topTitleWrap = svgEl('g', { transform: 'translate(960, 472)' }, closeG);
  const topTitleInner = svgEl('g', {}, topTitleWrap);
  svgText(
    ctx.t('b2.term.explicitSpec', 'Explicit Specification'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 68,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    topTitleInner
  );

  const contrastWrap = svgEl('g', { transform: 'translate(960, 616)' }, closeG);
  const contrastInner = svgEl('g', {}, contrastWrap);

  svgText(
    ctx.t('b2.term.polanyi', "Polanyi's Paradox: we know far more than we can put into rules"),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 500,
    },
    contrastInner
  );

  // Subtle two-pill contrast below Polanyi
  const leftPill = svgEl('g', { transform: 'translate(-290, 48)' }, contrastInner);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 260,
      height: 48,
      rx: 24,
      fill: colors.greenSoft,
    },
    leftPill
  );
  svgText(
    ctx.t('b2.contrast.human', '2 sec human instinct'),
    {
      x: 130,
      y: 30,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
    },
    leftPill
  );

  const rightPill = svgEl('g', { transform: 'translate(30, 48)' }, contrastInner);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 260,
      height: 48,
      rx: 24,
      fill: colors.roseSoft,
    },
    rightPill
  );
  svgText(
    ctx.t('b2.contrast.rules', '∞ brittle rules'),
    {
      x: 130,
      y: 30,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 600,
    },
    rightPill
  );

  // Phase 3: Handoff line
  const handoffWrap = svgEl('g', { transform: 'translate(960, 844)' }, closeG);
  const handoffInner = svgEl('g', {}, handoffWrap);
  svgText(
    ctx.t('b2.handoff.question', 'Did rule-based code ever work for AI at all?  →'),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 600,
    },
    handoffInner
  );

  const preview = mountPreviewPill(stageG, ctx, mode, (next) => {
    if (next === mode) return;
    mode = next;
    preview.setActive(mode);
    replay();
  });

  const replay = () => {
    tl?.kill();

    ctx.setCaption(ctx.getCueText('ch01-1.2-react'));

    fpBouncerG.style.display = mode === 'fp' ? '' : 'none';
    fnSneakG.style.display = mode === 'fn' ? '' : 'none';
    sneakLabel.textContent = ctx.t('b2.short.parcel', '"parcel" scam → Inbox');

    prepStrokeDraw(horizonLine);

    gsap.set(wallPhaseG, { opacity: 1 });
    gsap.set(wallBlocks, { opacity: 0, y: 16 });
    gsap.set(fpBounceInners, { opacity: 0, x: 40 });
    gsap.set(fnSneakInners, { opacity: 0, x: -48 });
    gsap.set(sneakPath, { opacity: 0 });
    gsap.set(sneakChipInner, { opacity: 0, x: -48 });

    gsap.set(topTitleInner, { opacity: 0, y: 18 });
    gsap.set(contrastInner, { opacity: 0, y: 18 });
    gsap.set(handoffInner, { opacity: 0, y: 14 });

    tl = gsap.timeline();

    // 1. Wall blocks appear
    tl.to(
      wallBlocks,
      { opacity: 1, y: 0, duration: 0.42, stagger: 0.12, ease: 'power3.out' },
      0.1
    );

    if (mode === 'fp') {
      // Real messages bounce off the wall in rose
      tl.to(
        fpBounceInners,
        { opacity: 1, x: 0, duration: 0.48, stagger: 0.14, ease: 'back.out(1.3)' },
        0.55
      );
    } else {
      // Scams breeze right past open gaps
      tl.to(
        fnSneakInners,
        { opacity: 1, x: 0, duration: 0.48, stagger: 0.16, ease: 'power3.out' },
        0.55
      );
    }

    // Parcel scam glides under the wall, then morphs to "package"
    tl.to(sneakPath, { opacity: 0.75, duration: 0.35 }, 1.1)
      .to(sneakChipInner, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, 1.2)
      .call(
        () => {
          sneakLabel.textContent = ctx.t('b2.short.package', '"package" scam → Inbox');
        },
        [],
        2.35
      )
      .fromTo(
        sneakChipInner,
        { scale: 1.04 },
        { scale: 1, duration: 0.3, ease: 'power2.out', svgOrigin: '220 38' },
        2.35
      )

      // 2. Wall dissolves into a calm horizon hairline -> Explicit Specification + Polanyi
      .call(() => ctx.setCaption(ctx.getCueText('ch01-1.2-explicit-spec')), [], 3.55)
      .to(wallPhaseG, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, 3.5)
      .to(horizonLine, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.inOut' }, 4.05)
      .to(topTitleInner, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 4.35)
      .to(contrastInner, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 4.95)

      // 3. Handoff
      .call(() => ctx.setCaption(ctx.getCueText('ch01-1.2-handoff')), [], 6.65)
      .to(handoffInner, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 6.75);
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      stageG.remove();
    },
  };
}

export const s3WallPolanyi: SlicePrototype = {
  id: 'b2-s3-wall-polanyi',
  beatCode: '1.2',
  order: 3,
  title: "The Wall & Polanyi's Paradox",
  subtitle: "FP/FN branching reaction → Explicit Specification & Polanyi's Paradox → handoff to 1.3.",
  cueIds: [
    'ch01-1.2-react-fp',
    'ch01-1.2-react-fn',
    'ch01-1.2-explicit-spec',
    'ch01-1.2-handoff',
  ],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Whack-a-Mole Wall → Clean Term Reveal',
      summary: 'FP/FN damage + parcel→package dodge dissolves into bold gallery typography.',
    },
    {
      id: 'b',
      label: 'B · Rule Cracks → Minimal Typographic Close',
      summary: 'Messages bounce/slip past a rigid rule wall, collapsing into a horizon close.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
