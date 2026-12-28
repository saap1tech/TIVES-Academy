import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { cubicBezierPoint, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** Minimalist Inputs emblem (3 clean incoming bars/dots) centered at (cx, cy). */
function buildInputsEmblem(parent: SVGGElement, cx: number, cy: number, accent: string): SVGGElement {
  const g = svgEl('g', { class: 'emblem-inputs' }, parent);
  const rows = [-16, 0, 16];
  const lens = [34, 46, 28];
  rows.forEach((dy, i) => {
    svgEl('circle', { cx: cx - 22, cy: cy + dy, r: 4.5, fill: accent, 'fill-opacity': 0.85 }, g);
    svgEl(
      'line',
      {
        x1: cx - 10,
        y1: cy + dy,
        x2: cx - 10 + lens[i],
        y2: cy + dy,
        stroke: colors.borderStrong,
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
      },
      g
    );
  });
  return g;
}

/** Minimalist Human Rules emblem (crisp rigid 2×2 grid + rule bars) centered at (cx, cy). */
function buildRulesEmblem(parent: SVGGElement, cx: number, cy: number): SVGGElement {
  const g = svgEl('g', { class: 'emblem-rules' }, parent);
  svgEl(
    'rect',
    {
      x: cx - 32,
      y: cy - 32,
      width: 64,
      height: 64,
      rx: 12,
      fill: colors.surface,
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
    },
    g
  );
  // Crisp IF-THEN steps inside
  svgEl(
    'path',
    {
      d: `M ${cx - 18} ${cy - 12} L ${cx + 4} ${cy - 12} M ${cx - 18} ${cy} L ${cx + 18} ${cy} M ${cx - 18} ${cy + 12} L ${cx + 10} ${cy + 12}`,
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    g
  );
  svgEl('circle', { cx: cx + 16, cy: cy - 12, r: 3.5, fill: colors.textPrimary }, g);
  return g;
}

/** Minimalist Exact Answer emblem (crisp solid badge + checkmark) centered at (cx, cy). */
function buildExactAnswerEmblem(parent: SVGGElement, cx: number, cy: number): SVGGElement {
  const g = svgEl('g', { class: 'emblem-answer' }, parent);
  svgEl(
    'rect',
    {
      x: cx - 30,
      y: cy - 30,
      width: 60,
      height: 60,
      rx: 12,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    g
  );
  svgEl(
    'path',
    {
      d: `M ${cx - 12} ${cy + 1} L ${cx - 3} ${cy + 10} L ${cx + 14} ${cy - 10}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );
  return g;
}

/** Minimalist Examples / Feedback emblem (colored data points + feedback arc) centered at (cx, cy). */
function buildExamplesEmblem(parent: SVGGElement, cx: number, cy: number): SVGGElement {
  const g = svgEl('g', { class: 'emblem-examples' }, parent);
  const pts = [
    { dx: -22, dy: -16, r: 5.5, fill: colors.cobalt },
    { dx: -4, dy: -22, r: 4.5, fill: colors.teal },
    { dx: 16, dy: -12, r: 5.5, fill: colors.green },
    { dx: -16, dy: 6, r: 5, fill: colors.orange },
    { dx: 6, dy: 4, r: 6, fill: colors.cobalt },
    { dx: 24, dy: 14, r: 4.5, fill: colors.teal },
    { dx: -6, dy: 22, r: 5, fill: colors.green },
  ];
  for (const p of pts) {
    svgEl('circle', { cx: cx + p.dx, cy: cy + p.dy, r: p.r, fill: p.fill, 'fill-opacity': 0.88 }, g);
  }
  // Subtle circular feedback loop arc around cluster
  svgEl(
    'path',
    {
      d: `M ${cx + 32} ${cy - 22} A 38 38 0 1 1 ${cx - 26} ${cy - 28}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2,
      'stroke-dasharray': '4 5',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.72,
    },
    g
  );
  return g;
}

/** Soft Probability Density Curve + Cloud representing Statistical Pattern centered at (cx, cy). */
function buildProbabilityCurve(
  parent: SVGGElement,
  defs: SVGDefsElement,
  uid: string,
  cx: number,
  cy: number,
  width = 210,
  height = 88
): { group: SVGGElement; curvePath: SVGPathElement; areaPath: SVGPathElement; cloudDots: SVGCircleElement[] } {
  const g = svgEl('g', { class: 'emblem-stat-pattern' }, parent);
  const gradId = `${uid}-prob-grad`;

  const grad = svgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, defs);
  svgEl('stop', { offset: '0%', 'stop-color': colors.cobalt, 'stop-opacity': 0.24 }, grad);
  svgEl('stop', { offset: '100%', 'stop-color': colors.teal, 'stop-opacity': 0.02 }, grad);

  const xL = cx - width / 2;
  const xR = cx + width / 2;
  const baseY = cy + height * 0.42;
  const peakY = cy - height * 0.52;

  const curveD = `M ${xL} ${baseY} C ${xL + width * 0.24} ${baseY}, ${cx - width * 0.16} ${peakY}, ${cx} ${peakY} C ${cx + width * 0.16} ${peakY}, ${xR - width * 0.24} ${baseY}, ${xR} ${baseY}`;
  const areaD = `${curveD} L ${xR} ${baseY} L ${xL} ${baseY} Z`;

  // Baseline
  svgEl(
    'line',
    {
      x1: xL - 8,
      y1: baseY,
      x2: xR + 8,
      y2: baseY,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
    },
    g
  );

  const areaPath = svgEl('path', { d: areaD, fill: `url(#${gradId})` }, g);
  const curvePath = svgEl(
    'path',
    {
      d: curveD,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
    },
    g
  );

  // Soft probabilistic scatter points under the curve
  const dotOffsets = [
    { dx: -44, dy: 20, r: 3.5, fill: colors.cobalt },
    { dx: -24, dy: 8, r: 4, fill: colors.teal },
    { dx: -8, dy: -8, r: 4.5, fill: colors.cobalt },
    { dx: 12, dy: 4, r: 4, fill: colors.teal },
    { dx: 30, dy: 16, r: 3.5, fill: colors.cobalt },
    { dx: 0, dy: 18, r: 3.5, fill: colors.cobalt },
  ];
  const cloudDots = dotOffsets.map((d) =>
    svgEl(
      'circle',
      {
        cx: cx + d.dx,
        cy: cy + d.dy,
        r: d.r,
        fill: d.fill,
        'fill-opacity': 0.65,
      },
      g
    )
  );

  return { group: g, curvePath, areaPath, cloudDots };
}

function buildApproxNote(parent: SVGGElement, text: string, y: number): SVGGElement {
  const g = svgEl('g', { class: 'approx-note' }, parent);
  svgEl('circle', { cx: 960, cy: y - 34, r: 5, fill: colors.teal }, g);
  svgText(
    text,
    {
      x: 960,
      y,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 500,
      'letter-spacing': '-0.01em',
    },
    g
  );
  return g;
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Animated Pipeline Morph (Explicit rises, flips into Induction)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s3-variant-a' }, ctx.root);

  const explicitTitle = ctx.t('b3.pipe.explicit.title', 'Explicit Specification');
  const explicitFlow = ctx.t('b3.pipe.explicit.flow', 'Inputs + Human Rules → Answer');
  const inductionTitle = ctx.t('b3.pipe.induction.title', 'Statistical Induction');
  const inductionFlow = ctx.t(
    'b3.pipe.induction.flow',
    'Inputs + Examples (or Feedback) → Statistical Pattern'
  );
  const approxText = ctx.t(
    'b3.note.approx',
    'Probabilistic approximation — never "the one true rulebook"'
  );

  // ── Row 1: Explicit Specification (starts centered at y=460, rises cleanly by -180 to y=280)
  const explicitRow = svgEl('g', { class: 'row-explicit' }, root);
  const r1Y = 460;

  svgText(
    explicitTitle,
    {
      x: 340,
      y: r1Y - 76,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 30,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    explicitRow
  );
  svgText(
    explicitFlow,
    {
      x: 1580,
      y: r1Y - 76,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    explicitRow
  );

  buildInputsEmblem(explicitRow, 410, r1Y, colors.textMuted);
  svgText(
    '+',
    {
      x: 590,
      y: r1Y + 11,
      'text-anchor': 'middle',
      fill: colors.axisLine,
      'font-family': fonts.ui,
      'font-size': 34,
      'font-weight': 500,
    },
    explicitRow
  );
  buildRulesEmblem(explicitRow, 790, r1Y);

  const r1Arrow = svgEl(
    'path',
    {
      d: `M 880 ${r1Y} L 1310 ${r1Y}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    explicitRow
  );
  const r1Head = svgEl(
    'path',
    {
      d: `M 1296 ${r1Y - 10} L 1312 ${r1Y} L 1296 ${r1Y + 10}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    explicitRow
  );
  buildExactAnswerEmblem(explicitRow, 1455, r1Y);

  // ── Curved Flip Arc between Row 1 (after rise, y≈280) and Row 2 (y=610)
  const flipArc = svgEl(
    'path',
    {
      d: 'M 790 342 C 790 430, 790 445, 790 508',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-dasharray': '5 6',
      'stroke-linecap': 'round',
    },
    root
  );
  const flipHead = svgEl(
    'path',
    {
      d: 'M 780 496 L 790 510 L 800 496',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    root
  );

  // ── Row 2: Statistical Induction (y=610)
  const inductionRow = svgEl('g', { class: 'row-induction' }, root);
  const r2Y = 610;

  svgText(
    inductionTitle,
    {
      x: 340,
      y: r2Y - 76,
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    inductionRow
  );
  svgText(
    inductionFlow,
    {
      x: 1580,
      y: r2Y - 76,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'fill-opacity': 0.85,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    inductionRow
  );

  buildInputsEmblem(inductionRow, 410, r2Y, colors.cobalt);
  svgText(
    '+',
    {
      x: 590,
      y: r2Y + 11,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'fill-opacity': 0.6,
      'font-family': fonts.ui,
      'font-size': 34,
      'font-weight': 500,
    },
    inductionRow
  );
  buildExamplesEmblem(inductionRow, 790, r2Y);

  const r2Arrow = svgEl(
    'path',
    {
      d: `M 880 ${r2Y} L 1285 ${r2Y}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    inductionRow
  );
  const r2Head = svgEl(
    'path',
    {
      d: `M 1271 ${r2Y - 10} L 1287 ${r2Y} L 1271 ${r2Y + 10}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    inductionRow
  );

  const prob = buildProbabilityCurve(inductionRow, ctx.defs, ctx.uid, 1455, r2Y, 220, 92);

  // ── Bottom Probabilistic Approximation Note
  const note = buildApproxNote(root, approxText, 880);

  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;

  const replay = () => {
    mainTl?.kill();
    idleTl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-1.3-statistical-induction'));

    prepStrokeDraw(r1Arrow);
    prepStrokeDraw(r2Arrow);
    prepStrokeDraw(flipArc);
    prepStrokeDraw(prob.curvePath);

    gsap.set(explicitRow, { opacity: 0, y: 0 });
    gsap.set(r1Head, { opacity: 0 });
    gsap.set(flipHead, { opacity: 0 });
    gsap.set(inductionRow, { opacity: 0, y: 18 });
    gsap.set(r2Head, { opacity: 0 });
    gsap.set(prob.areaPath, { opacity: 0 });
    gsap.set(prob.cloudDots, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(note, { opacity: 0, y: 14 });

    mainTl = gsap.timeline();
    mainTl
      // Phase 1: Explicit Specification appears centered
      .to(explicitRow, { opacity: 1, duration: 0.55, ease: 'power3.out' }, 0.08)
      .to(r1Arrow, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, 0.35)
      .to(r1Head, { opacity: 1, duration: 0.2 }, 0.78)

      // Phase 2: Explicit rises & softens; Flip arc drops into Statistical Induction
      .to(explicitRow, { y: -180, opacity: 0.48, duration: 0.75, ease: 'power3.inOut' }, 1.45)
      .to(flipArc, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 2.0)
      .to(flipHead, { opacity: 1, duration: 0.2 }, 2.38)
      .to(inductionRow, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 2.35)
      .to(r2Arrow, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, 2.75)
      .to(r2Head, { opacity: 1, duration: 0.2 }, 3.22)
      .to(prob.curvePath, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.out' }, 3.25)
      .to(prob.areaPath, { opacity: 1, duration: 0.5 }, 3.55)
      .to(prob.cloudDots, { opacity: 1, scale: 1, duration: 0.35, stagger: 0.05, ease: 'back.out(1.7)' }, 3.65)

      // Phase 3: Approximation note + transition caption to handoff
      .to(note, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 4.1)
      .call(
        () => {
          const handoff = ctx.getCueText('ch01-1.3-handoff');
          if (handoff) ctx.setCaption(handoff);
        },
        [],
        5.2
      );

    idleTl = gsap.timeline({ delay: 4.8, repeat: -1, yoyo: true });
    idleTl.to(prob.areaPath, { opacity: 0.65, duration: 2.2, ease: 'sine.inOut' });
  };

  return {
    replay,
    destroy: () => {
      mainTl?.kill();
      idleTl?.kill();
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Vertical Flip & Two-Pillar Settle (Handoff to Part 1.2)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s3-variant-b' }, ctx.root);

  const explicitTitle = ctx.t('b3.pipe.explicit.title', 'Explicit Specification');
  const explicitFlow = ctx.t('b3.pipe.explicit.flow', 'Inputs + Human Rules → Answer');
  const inductionTitle = ctx.t('b3.pipe.induction.title', 'Statistical Induction');
  const inductionFlow = ctx.t(
    'b3.pipe.induction.flow',
    'Inputs + Examples (or Feedback) → Statistical Pattern'
  );
  const approxText = ctx.t(
    'b3.note.approx',
    'Probabilistic approximation — never "the one true rulebook"'
  );

  // Center vertical divide line (x=960)
  const divideLine = svgEl(
    'line',
    {
      x1: 960,
      y1: 205,
      x2: 960,
      y2: 718,
      stroke: colors.border,
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
    },
    root
  );

  // ── Left Pillar: Explicit Specification / Symbolic AI (cx=540)
  const leftPillar = svgEl('g', { class: 'pillar-explicit' }, root);
  const lx = 540;

  svgText(
    ctx.t('b3.s3.pillar1', 'PILLAR 01 · SYMBOLIC AI'),
    {
      x: lx,
      y: 228,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    leftPillar
  );
  svgText(
    explicitTitle,
    {
      x: lx,
      y: 276,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 34,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    leftPillar
  );

  // Top incoming clean input bars feeding into rigid rule gate
  const leftInputBars = [-30, 0, 30].map((dx) =>
    svgEl(
      'rect',
      {
        x: lx + dx - 8,
        y: 326,
        width: 16,
        height: 8,
        rx: 3,
        fill: colors.borderStrong,
      },
      leftPillar
    )
  );
  svgEl(
    'line',
    {
      x1: lx,
      y1: 338,
      x2: lx,
      y2: 368,
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
    },
    leftPillar
  );

  // Rigid Rulebook + Precision Gear Gate (cy=404)
  const ruleGateG = svgEl('g', { class: 'rigid-rule-gate' }, leftPillar);
  svgEl(
    'rect',
    {
      x: lx - 66,
      y: 370,
      width: 132,
      height: 68,
      rx: 12,
      fill: colors.surface,
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
    },
    ruleGateG
  );
  // Crisp IF-THEN structured rule lines inside left half
  svgEl(
    'path',
    {
      d: `M ${lx - 48} 390 L ${lx - 14} 390 M ${lx - 48} 404 L ${lx - 4} 404 M ${lx - 48} 418 L ${lx - 20} 418`,
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    ruleGateG
  );
  svgEl('circle', { cx: lx - 4, cy: 390, r: 3.2, fill: colors.textPrimary }, ruleGateG);
  svgEl('circle', { cx: lx - 10, cy: 418, r: 3.2, fill: colors.textPrimary }, ruleGateG);

  // Precision 6-tooth gear on right side of rule gate (outer anchor + inner rotating group)
  const gearAnchor = svgEl('g', { transform: `translate(${lx + 34}, 404)` }, ruleGateG);
  const leftGear = svgEl('g', { class: 'rule-gear' }, gearAnchor);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 12, fill: colors.stageBg, stroke: colors.textPrimary, 'stroke-width': 2.2 },
    leftGear
  );
  svgEl('circle', { cx: 0, cy: 0, r: 4, fill: colors.textPrimary }, leftGear);
  for (let i = 0; i < 6; i++) {
    const rad = (i * Math.PI) / 3;
    svgEl(
      'line',
      {
        x1: (Math.cos(rad) * 12).toFixed(1),
        y1: (Math.sin(rad) * 12).toFixed(1),
        x2: (Math.cos(rad) * 17.5).toFixed(1),
        y2: (Math.sin(rad) * 17.5).toFixed(1),
        stroke: colors.textPrimary,
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
      },
      leftGear
    );
  }

  const leftStem = svgEl(
    'path',
    {
      d: `M ${lx} 438 L ${lx} 524`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    leftPillar
  );
  const leftHead = svgEl(
    'path',
    {
      d: `M ${lx - 9} 512 L ${lx} 526 L ${lx + 9} 512`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    leftPillar
  );

  // Deterministic traveling data packet along left rail
  const leftPacketAnchor = svgEl('g', { transform: `translate(${lx}, 332)` }, leftPillar);
  const leftPacket = svgEl(
    'rect',
    {
      x: -5.5,
      y: -5.5,
      width: 11,
      height: 11,
      rx: 2.5,
      fill: colors.textPrimary,
    },
    leftPacketAnchor
  );

  // Exact answer stamp emblem (outer anchor + inner pulse group)
  const answerAnchor = svgEl('g', { transform: `translate(${lx}, 574)` }, leftPillar);
  const answerInner = svgEl('g', { class: 'exact-answer-inner' }, answerAnchor);
  buildExactAnswerEmblem(answerInner, 0, 0);

  svgText(
    explicitFlow,
    {
      x: lx,
      y: 668,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    leftPillar
  );

  // ── Right Pillar: Statistical Induction / Learning (cx=1380)
  const rightPillar = svgEl('g', { class: 'pillar-induction' }, root);
  const rx = 1380;

  svgText(
    ctx.t('b3.s3.pillar2', 'PILLAR 02 · STATISTICAL LEARNING'),
    {
      x: rx,
      y: 228,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    rightPillar
  );
  svgText(
    inductionTitle,
    {
      x: rx,
      y: 276,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 34,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    rightPillar
  );

  // Top stream of diverse labeled examples (colored data dots)
  const exampleDotsSpec = [
    { x: rx - 62, y: 332, r: 5, fill: colors.cobalt },
    { x: rx - 34, y: 326, r: 4.5, fill: colors.teal },
    { x: rx - 10, y: 336, r: 5.5, fill: colors.orange },
    { x: rx + 16, y: 327, r: 4.5, fill: colors.green },
    { x: rx + 40, y: 335, r: 5, fill: colors.cobalt },
    { x: rx + 64, y: 329, r: 4.5, fill: colors.teal },
  ];
  const exampleDots = exampleDotsSpec.map((d) =>
    svgEl('circle', { cx: d.x, cy: d.y, r: d.r, fill: d.fill, 'fill-opacity': 0.9 }, rightPillar)
  );

  // Mini weighted connection web (3 -> 4 -> 2 neural/brain-like nod, y=378..452)
  const webGroup = svgEl('g', { class: 'weighted-web' }, rightPillar);
  const webL1 = [
    { x: rx - 48, y: 378 },
    { x: rx, y: 378 },
    { x: rx + 48, y: 378 },
  ];
  const webL2 = [
    { x: rx - 66, y: 416 },
    { x: rx - 22, y: 416 },
    { x: rx + 22, y: 416 },
    { x: rx + 66, y: 416 },
  ];
  const webL3 = [
    { x: rx - 26, y: 452 },
    { x: rx + 26, y: 452 },
  ];

  const webEdges: SVGLineElement[] = [];
  const strongWebEdges: SVGLineElement[] = [];

  webL1.forEach((a, i) => {
    webL2.forEach((b, j) => {
      const strong = (i === 0 && j === 1) || (i === 1 && j === 2) || (i === 2 && j === 2);
      const e = svgEl(
        'line',
        {
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          stroke: strong ? colors.cobalt : colors.borderStrong,
          'stroke-width': strong ? 2.2 : 1.15,
          'stroke-opacity': strong ? 0.72 : 0.45,
          'stroke-linecap': 'round',
        },
        webGroup
      );
      webEdges.push(e);
      if (strong) strongWebEdges.push(e);
    });
  });

  webL2.forEach((a, i) => {
    webL3.forEach((b, j) => {
      const strong = (i === 1 && j === 0) || (i === 2 && j === 1) || (i === 3 && j === 1);
      const e = svgEl(
        'line',
        {
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          stroke: strong ? colors.teal : colors.borderStrong,
          'stroke-width': strong ? 2.2 : 1.15,
          'stroke-opacity': strong ? 0.75 : 0.45,
          'stroke-linecap': 'round',
        },
        webGroup
      );
      webEdges.push(e);
      if (strong) strongWebEdges.push(e);
    });
  });

  const webNodes: SVGCircleElement[] = [];
  for (const pt of [...webL1, ...webL2, ...webL3]) {
    webNodes.push(
      svgEl(
        'circle',
        {
          cx: pt.x,
          cy: pt.y,
          r: 4.5,
          fill: colors.stageBg,
          stroke: colors.cobalt,
          'stroke-width': 2,
        },
        webGroup
      )
    );
  }

  const rightStem = svgEl(
    'path',
    {
      d: `M ${rx} 462 L ${rx} 516`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    rightPillar
  );
  const rightHead = svgEl(
    'path',
    {
      d: `M ${rx - 9} 504 L ${rx} 518 L ${rx + 9} 504`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightPillar
  );

  // Curved Trial-and-Error Feedback Loop Arc on the right side of Pillar 2
  const fbP0 = { x: rx + 114, y: 576 };
  const fbP1 = { x: rx + 168, y: 540 };
  const fbP2 = { x: rx + 168, y: 438 };
  const fbP3 = { x: rx + 84, y: 412 };

  const feedbackArc = svgEl(
    'path',
    {
      d: `M ${fbP0.x} ${fbP0.y} C ${fbP1.x} ${fbP1.y}, ${fbP2.x} ${fbP2.y}, ${fbP3.x} ${fbP3.y}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-dasharray': '5 5',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.85,
    },
    rightPillar
  );
  const feedbackHead = svgEl(
    'path',
    {
      d: `M ${fbP3.x + 11} ${fbP3.y - 7} L ${fbP3.x - 1} ${fbP3.y - 1} L ${fbP3.x + 8} ${fbP3.y + 9}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightPillar
  );
  const feedbackDot = svgEl(
    'circle',
    { cx: fbP0.x, cy: fbP0.y, r: 4.8, fill: colors.teal, opacity: 0 },
    rightPillar
  );

  // Output: Probability Curve + Soft Decision Boundary
  const prob = buildProbabilityCurve(rightPillar, ctx.defs, ctx.uid, rx, 580, 232, 84);
  const softBoundary = svgEl(
    'line',
    {
      x1: rx + 26,
      y1: 534,
      x2: rx + 26,
      y2: 618,
      stroke: colors.teal,
      'stroke-width': 1.8,
      'stroke-dasharray': '4 4',
      'stroke-linecap': 'round',
      'stroke-opacity': 0.78,
    },
    rightPillar
  );

  svgText(
    inductionFlow,
    {
      x: rx,
      y: 668,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'fill-opacity': 0.88,
      'font-family': fonts.mono,
      'font-size': 16.5,
      'font-weight': 500,
    },
    rightPillar
  );

  // Center Pivot Arrow across the divide
  const pivotArrow = svgEl('g', { class: 'pivot-bridge' }, root);
  svgEl(
    'circle',
    { cx: 960, cy: 472, r: 24, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 2.2 },
    pivotArrow
  );
  svgEl(
    'path',
    {
      d: 'M 950 472 L 970 472 M 962 464 L 971 472 L 962 480',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    pivotArrow
  );

  // ── Part 2 Handoff Teaser: Minimal 4-tier ascending AI Family Tree silhouette (y=748..796)
  const teaserGroup = svgEl('g', { class: 'part2-family-teaser' }, root);
  const teaserCurve = svgEl(
    'path',
    {
      d: 'M 810 792 C 885 788, 1020 772, 1110 752',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-dasharray': '4 5',
      'stroke-linecap': 'round',
    },
    teaserGroup
  );
  const teaserArrowTip = svgEl(
    'path',
    {
      d: 'M 1101 747 L 1112 752 L 1104 761',
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    teaserGroup
  );
  const teaserTiers = [
    { x: 810, y: 792, r: 6, fill: colors.textMuted },
    { x: 910, y: 782, r: 6.5, fill: colors.cobalt },
    { x: 1010, y: 768, r: 7, fill: colors.teal },
    { x: 1110, y: 752, r: 8, fill: colors.violet },
  ];
  const teaserNodes = teaserTiers.map((tier) => {
    const g = svgEl('g', { class: 'teaser-node' }, teaserGroup);
    svgEl(
      'circle',
      { cx: tier.x, cy: tier.y, r: tier.r + 5, fill: tier.fill, 'fill-opacity': 0.12 },
      g
    );
    svgEl('circle', { cx: tier.x, cy: tier.y, r: tier.r, fill: tier.fill }, g);
    return g;
  });

  const note = buildApproxNote(root, approxText, 875);

  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    mainTl?.kill();
    idleTl?.kill();
    mainTl = null;
    idleTl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(root.querySelectorAll('*'));
  };

  const resetVisuals = (showLeftBase: boolean) => {
    prepStrokeDraw(divideLine);
    prepStrokeDraw(leftStem);
    prepStrokeDraw(rightStem);
    prepStrokeDraw(feedbackArc);
    prepStrokeDraw(prob.curvePath);
    prepStrokeDraw(teaserCurve);

    gsap.set(leftPillar, { opacity: showLeftBase ? 1 : 0, x: showLeftBase ? 0 : -24, scale: 1 });
    gsap.set(leftHead, { opacity: showLeftBase ? 1 : 0 });
    if (showLeftBase) gsap.set(leftStem, { strokeDashoffset: 0 });
    gsap.set(leftInputBars, { opacity: showLeftBase ? 1 : 0.3 });
    gsap.set(leftGear, { rotation: 0, svgOrigin: '0 0' });
    gsap.set(leftPacket, { opacity: 0, y: 0 });
    gsap.set(answerInner, { scale: 1, svgOrigin: '0 0' });

    gsap.set(pivotArrow, { scale: 0, opacity: 0, svgOrigin: '960 472' });
    gsap.set(rightPillar, { opacity: 0, x: 24, scale: 1 });
    gsap.set(exampleDots, { opacity: 0, y: -10 });
    gsap.set(webEdges, { opacity: 0 });
    gsap.set(webNodes, { opacity: 0, scale: 0.5, transformOrigin: 'center center' });
    gsap.set(rightHead, { opacity: 0 });
    gsap.set(feedbackHead, { opacity: 0 });
    gsap.set(feedbackDot, { opacity: 0, attr: { cx: fbP0.x, cy: fbP0.y } });
    gsap.set(prob.group, { opacity: 1 });
    gsap.set(prob.areaPath, { opacity: 0 });
    gsap.set(prob.cloudDots, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(softBoundary, { opacity: 0 });
    gsap.set(teaserArrowTip, { opacity: 0 });
    gsap.set(teaserNodes, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(note, { opacity: 0, y: 14 });
  };

  const buildLeftPacketPass = (tl: gsap.core.Timeline, startAt: number) => {
    tl.set(leftPacket, { opacity: 0, y: 0 }, startAt)
      .to(leftPacket, { opacity: 1, duration: 0.12 }, startAt)
      .to(leftPacket, { y: 72, duration: 0.34, ease: 'power1.in' }, startAt + 0.05)
      .to(leftGear, { rotation: '+=60', duration: 0.32, ease: 'power2.inOut' }, startAt + 0.34)
      .to(leftPacket, { y: 210, duration: 0.42, ease: 'power1.out' }, startAt + 0.42)
      .to(leftPacket, { opacity: 0, duration: 0.14 }, startAt + 0.78)
      .to(answerInner, { scale: 1.08, duration: 0.14, ease: 'power2.out' }, startAt + 0.8)
      .to(answerInner, { scale: 1, duration: 0.22, ease: 'power2.inOut' }, startAt + 0.94);
  };

  const buildFeedbackPulse = (tl: gsap.core.Timeline, startAt: number) => {
    const fbState = { t: 0 };
    tl.set(fbState, { t: 0 }, startAt)
      .to(feedbackDot, { opacity: 0.95, duration: 0.14 }, startAt)
      .to(
        fbState,
        {
          t: 1,
          duration: 1.05,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt = cubicBezierPoint(fbP0, fbP1, fbP2, fbP3, fbState.t);
            feedbackDot.setAttribute('cx', pt.x.toFixed(1));
            feedbackDot.setAttribute('cy', pt.y.toFixed(1));
          },
        },
        startAt
      )
      .to(feedbackDot, { opacity: 0, duration: 0.16 }, startAt + 0.92)
      .to(strongWebEdges, { strokeOpacity: 1, duration: 0.24, stagger: 0.03 }, startAt + 0.85)
      .to(strongWebEdges, { strokeOpacity: 0.74, duration: 0.4 }, startAt + 1.15);
  };

  const startIdle = (delay = 0.6) => {
    idleTl?.kill();
    idleTl = gsap.timeline({ delay, repeat: -1, repeatDelay: 1.4 });
    idleTl.to(prob.areaPath, { opacity: 0.62, duration: 1.1, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0);
    buildFeedbackPulse(idleTl, 0.2);
    ctx.trackAnim?.(idleTl);
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-1.3-statistical-induction'));
    resetVisuals(false);

    mainTl = gsap.timeline();
    mainTl
      .to(leftPillar, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, 0.08)
      .to(leftInputBars, { opacity: 1, duration: 0.28, stagger: 0.06 }, 0.22)
      .to(leftStem, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0.45)
      .to(leftHead, { opacity: 1, duration: 0.2 }, 0.74)
      .to(divideLine, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.inOut' }, 1.1)
      .to(pivotArrow, { scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(1.8)' }, 1.38)
      .to(rightPillar, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, 1.55)
      .to(exampleDots, { opacity: 0.9, y: 0, duration: 0.32, stagger: 0.05, ease: 'power2.out' }, 1.72)
      .to(webEdges, { opacity: 1, duration: 0.35, stagger: 0.012 }, 1.88)
      .to(webNodes, { opacity: 1, scale: 1, duration: 0.28, stagger: 0.03, ease: 'back.out(1.6)' }, 1.92)
      .to(rightStem, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 2.15)
      .to(rightHead, { opacity: 1, duration: 0.2 }, 2.42)
      .to(prob.curvePath, { strokeDashoffset: 0, duration: 0.72, ease: 'power2.out' }, 2.48)
      .to(prob.areaPath, { opacity: 1, duration: 0.48 }, 2.78)
      .to(prob.cloudDots, { opacity: 1, scale: 1, duration: 0.35, stagger: 0.05, ease: 'back.out(1.7)' }, 2.88)
      .to(softBoundary, { opacity: 0.78, duration: 0.35 }, 3.0)
      .to(feedbackArc, { strokeDashoffset: 0, duration: 0.52, ease: 'power2.out' }, 3.05)
      .to(feedbackHead, { opacity: 1, duration: 0.2 }, 3.48)
      .to(note, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 3.55)
      .to(teaserCurve, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 4.25)
      .to(teaserNodes, { opacity: 1, scale: 1, duration: 0.32, stagger: 0.1, ease: 'back.out(1.8)' }, 4.35)
      .to(teaserArrowTip, { opacity: 1, duration: 0.22 }, 4.78)
      .call(
        () => {
          const handoff = ctx.getCueText('ch01-1.3-handoff');
          if (handoff) ctx.setCaption(handoff);
        },
        [],
        4.3
      );

    buildLeftPacketPass(mainTl, 0.35);
    buildFeedbackPulse(mainTl, 3.52);

    ctx.trackAnim?.(mainTl);
    startIdle(4.8);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'explicit') {
        prepStrokeDraw(leftStem);
        gsap.set(leftHead, { opacity: 0 });
        const pTl = gsap.timeline();
        pTl
          .fromTo(leftPillar, { opacity: 0.25, x: -18 }, { opacity: 1, x: 0, duration: 0.48, ease: 'power3.out' }, 0)
          .to(leftInputBars, { opacity: 1, duration: 0.25, stagger: 0.05 }, 0.12)
          .to(leftStem, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0.28)
          .to(leftHead, { opacity: 1, duration: 0.2 }, 0.58);
        buildLeftPacketPass(pTl, 0.35);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'pivot') {
        const pTl = gsap.timeline();
        pTl
          .to(divideLine, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.inOut' }, 0)
          .to(pivotArrow, { scale: 1, opacity: 1, duration: 0.38, ease: 'back.out(1.8)' }, 0.25);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'examples') {
        const pTl = gsap.timeline();
        pTl
          .to(rightPillar, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, 0)
          .to(exampleDots, { opacity: 0.9, y: 0, duration: 0.32, stagger: 0.05, ease: 'power2.out' }, 0.15)
          .to(webEdges, { opacity: 1, duration: 0.35, stagger: 0.012 }, 0.32)
          .to(webNodes, { opacity: 1, scale: 1, duration: 0.28, stagger: 0.03, ease: 'back.out(1.6)' }, 0.36)
          .to(rightStem, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0.55)
          .to(rightHead, { opacity: 1, duration: 0.2 }, 0.85)
          .to(feedbackArc, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, 0.88)
          .to(feedbackHead, { opacity: 1, duration: 0.2 }, 1.32);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'pattern') {
        const pTl = gsap.timeline();
        pTl
          .to(prob.curvePath, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.out' }, 0)
          .to(prob.areaPath, { opacity: 1, duration: 0.48 }, 0.28)
          .to(prob.cloudDots, { opacity: 1, scale: 1, duration: 0.35, stagger: 0.05, ease: 'back.out(1.7)' }, 0.38)
          .to(softBoundary, { opacity: 0.78, duration: 0.35 }, 0.48);
        buildFeedbackPulse(pTl, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        startIdle(1.7);
        return pTl;
      }
      if (phase === 'approx') {
        const pTl = gsap.timeline();
        pTl
          .to(note, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 0)
          .to(strongWebEdges, { strokeOpacity: 1, duration: 0.35, stagger: 0.04 }, 0.3)
          .to(strongWebEdges, { strokeOpacity: 0.74, duration: 0.45 }, 0.85);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'leftPulse') {
        const pTl = gsap.timeline();
        pTl
          .to(leftPillar, { opacity: 1, duration: 0.25 }, 0)
          .to(rightPillar, { opacity: 0.42, duration: 0.35, ease: 'power2.out' }, 0);
        buildLeftPacketPass(pTl, 0.1);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'rightPulse') {
        const pTl = gsap.timeline();
        pTl
          .to(leftPillar, { opacity: 0.55, duration: 0.35, ease: 'power2.out' }, 0)
          .to(rightPillar, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0)
          .to(leftPillar, { opacity: 1, duration: 0.5, ease: 'power2.inOut' }, 1.6)
          .to(teaserCurve, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 2.0)
          .to(teaserNodes, { opacity: 1, scale: 1, duration: 0.32, stagger: 0.1, ease: 'back.out(1.8)' }, 2.1)
          .to(teaserArrowTip, { opacity: 1, duration: 0.22 }, 2.55);
        buildFeedbackPulse(pTl, 0.12);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy: () => {
      killAll();
      ctx.defs.querySelector(`#${ctx.uid}-prob-grad`)?.remove();
      root.remove();
    },
  };
}

export const s3PipelineFlip: SlicePrototype = {
  id: 'ch01-b3-s3-pipeline-flip',
  beatCode: '1.3',
  order: 3,
  title: 'The Pipeline Flip · Statistical Induction',
  subtitle: 'Explicit rules flip into statistical learning from examples/feedback → probabilistic pattern.',
  cueIds: ['ch01-1.3-statistical-induction', 'ch01-1.3-handoff'],
  variants: [
    {
      id: 'a',
      label: 'A · Animated Pipeline Morph',
      summary: 'Explicit Specification rises & softens while a curved flip drops into Statistical Induction + probability curve.',
    },
    {
      id: 'b',
      label: 'B · Two-Pillar Settle',
      summary: 'Vertical flip across a clean divide into the two-pillar map (Symbolic AI vs. Statistical Learning) for Part 1.2.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
