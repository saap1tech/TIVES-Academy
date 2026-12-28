import gsap from 'gsap';
import deepBlueImgUrl from '../../../../assets/images/deep-blue.jpg';
import kasparovImgUrl from '../../../../assets/images/kasparov-chess.jpg';
import { THEME } from '../../../../engine/theme';
import { cubicBezierPoint, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** Minimalist geometric chess knight silhouette drawn in local space (0..100, 0..100). */
function knightPathD(): string {
  return [
    'M 24 86 L 76 86 L 76 77 L 68 74',
    'C 68 58 72 44 66 30',
    'C 62 21 53 15 44 13',
    'L 39 6 L 34 15',
    'C 26 21 20 31 19 41',
    'L 27 45 L 36 39',
    'C 39 37 42 39 41 43',
    'C 39 51 31 61 29 74',
    'L 24 77 Z',
  ].join(' ');
}

/** Minimalist geometric chess king silhouette drawn in local space (0..100, 0..100). */
function kingPathD(): string {
  return [
    'M 46 8 L 54 8 L 54 16 L 62 16 L 62 23 L 54 23 L 54 31',
    'C 65 33 74 42 74 52 C 74 60 69 66 64 72 L 73 77 L 73 86 L 27 86 L 27 77 L 36 72',
    'C 31 66 26 60 26 52 C 26 42 35 33 46 31 L 46 23 L 38 23 L 38 16 L 46 16 Z',
  ].join(' ');
}

function buildBottomAnchor(
  parent: SVGGElement,
  title: string,
  subtitle: string,
  yTitle: number,
  accentLine = false
): { group: SVGGElement; bar?: SVGLineElement; titleEl: SVGTextElement; subEl: SVGTextElement } {
  const group = svgEl('g', { class: 'b3-s1-anchor' }, parent);
  let bar: SVGLineElement | undefined;
  if (accentLine) {
    bar = svgEl(
      'line',
      {
        x1: 928,
        y1: yTitle - 44,
        x2: 992,
        y2: yTitle - 44,
        stroke: colors.cobalt,
        'stroke-width': 3,
        'stroke-linecap': 'round',
      },
      group
    );
  }
  const titleEl = svgText(
    title,
    {
      x: 960,
      y: yTitle,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    group
  );
  const subEl = svgText(
    subtitle,
    {
      x: 960,
      y: yTitle + 40,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 400,
      'letter-spacing': '-0.01em',
    },
    group
  );
  return { group, bar, titleEl, subEl };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Chessboard & Search Fan (Horizontal video flow)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s1-variant-a' }, ctx.root);

  // ── Left: Minimalist 4×4 Chessboard (x: 240..560, y: 280..600)
  const boardX = 240;
  const boardY = 280;
  const cell = 80;
  const boardSize = cell * 4;

  const boardGroup = svgEl('g', { class: 'chess-board' }, root);

  // Subtle outer frame
  svgEl(
    'rect',
    {
      x: boardX - 10,
      y: boardY - 10,
      width: boardSize + 20,
      height: boardSize + 20,
      rx: 18,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    boardGroup
  );

  // 4×4 squares
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const isDark = (r + c) % 2 === 1;
      const isTarget = r === 1 && c === 3;
      svgEl(
        'rect',
        {
          x: boardX + c * cell,
          y: boardY + r * cell,
          width: cell,
          height: cell,
          rx: 4,
          fill: isTarget ? colors.cobaltSoft : isDark ? colors.surface : colors.stageBg,
          stroke: isTarget ? colors.cobalt : 'none',
          'stroke-width': isTarget ? 1.5 : 0,
          'stroke-opacity': isTarget ? 0.45 : 0,
        },
        boardGroup
      );
    }
  }

  // Quiet coordinate labels (files & ranks)
  const files = ['c', 'd', 'e', 'f'];
  const ranks = ['7', '6', '5', '4'];
  for (let i = 0; i < 4; i++) {
    svgText(
      files[i],
      {
        x: boardX + i * cell + cell / 2,
        y: boardY + boardSize + 32,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 500,
      },
      boardGroup
    );
    svgText(
      ranks[i],
      {
        x: boardX - 24,
        y: boardY + i * cell + cell / 2 + 5,
        'text-anchor': 'end',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 500,
      },
      boardGroup
    );
  }

  // Crisp L-shaped legal move line: (col 1, row 2) -> (col 3, row 1)
  const startCx = boardX + 1.5 * cell; // 360
  const startCy = boardY + 2.5 * cell; // 480
  const elbowX = boardX + 3.5 * cell; // 520
  const elbowY = startCy; // 480
  const endCx = elbowX; // 520
  const endCy = boardY + 1.5 * cell; // 400

  const movePath = svgEl(
    'path',
    {
      d: `M ${startCx} ${startCy} L ${elbowX} ${elbowY} L ${endCx} ${endCy}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': '7 7',
      'stroke-opacity': 0.85,
    },
    boardGroup
  );

  const targetDot = svgEl(
    'circle',
    {
      cx: endCx,
      cy: endCy,
      r: 8,
      fill: colors.cobalt,
    },
    boardGroup
  );

  // Geometric Knight positioned in static wrapper, animated via inner group
  const knightPos = svgEl(
    'g',
    { transform: `translate(${startCx - 30}, ${startCy - 32}) scale(0.62)` },
    boardGroup
  );
  const knightAnim = svgEl('g', { class: 'knight-anim' }, knightPos);
  svgEl('path', { d: knightPathD(), fill: colors.textPrimary }, knightAnim);

  // Minimal "1997" stamp above board (open typography, no pill)
  const yearEl = svgText(
    '1997 · Nf6',
    {
      x: boardX,
      y: boardY - 28,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    boardGroup
  );

  // ── Right: Strategic Search Tree Fanning Out (x: 690..1640, y: 210..670)
  const treeGroup = svgEl('g', { class: 'search-tree' }, root);

  const rootPt = { x: 690, y: 440 };

  // Connector from board edge to tree root
  const bridgePath = svgEl(
    'path',
    {
      d: `M ${boardX + boardSize + 18} 440 L ${rootPt.x - 14} 440`,
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    treeGroup
  );

  // Tier 1 (3 branches)
  const tier1 = [
    { x: 960, y: 270, opt: false, score: '−0.6' },
    { x: 960, y: 440, opt: true, score: '+1.9' },
    { x: 960, y: 610, opt: false, score: '+0.2' },
  ];

  // Tier 2 (3 children per Tier 1 node = 9 nodes)
  const tier2: Array<{ x: number; y: number; parentIdx: number; opt: boolean; score?: string }> = [];
  const t2Offsets = [-82, 0, 82];
  tier1.forEach((p, pi) => {
    t2Offsets.forEach((dy, ci) => {
      const opt = pi === 1 && ci === 0;
      tier2.push({
        x: 1270,
        y: p.y + dy * 0.72,
        parentIdx: pi,
        opt,
        score: opt ? '+2.8' : pi === 1 && ci === 1 ? '−1.4' : undefined,
      });
    });
  });

  // Tier 3 (3 micro-leaves per Tier 2 node = 27 leaves)
  const tier3: Array<{ x: number; y: number; parentIdx: number; opt: boolean }> = [];
  const t3Offsets = [-22, 0, 22];
  tier2.forEach((p, pi) => {
    t3Offsets.forEach((dy, ci) => {
      tier3.push({
        x: 1580,
        y: p.y + dy,
        parentIdx: pi,
        opt: p.opt && ci === 1,
      });
    });
  });

  const t1Paths: SVGPathElement[] = [];
  const t2Paths: SVGPathElement[] = [];
  const t3Paths: SVGPathElement[] = [];
  const optPaths: SVGPathElement[] = [];
  const t1Nodes: SVGCircleElement[] = [];
  const t2Nodes: SVGCircleElement[] = [];
  const t3Nodes: SVGCircleElement[] = [];
  const scoreEls: SVGTextElement[] = [];

  const bezierCurve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const mx = (a.x + b.x) / 2;
    return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  };

  // Draw Tier 1 paths
  for (const n of tier1) {
    const p = svgEl(
      'path',
      {
        d: bezierCurve(rootPt, n),
        fill: 'none',
        stroke: n.opt ? colors.cobalt : colors.borderStrong,
        'stroke-width': n.opt ? 3.2 : 1.8,
        'stroke-linecap': 'round',
        'stroke-opacity': n.opt ? 0.95 : 0.75,
      },
      treeGroup
    );
    t1Paths.push(p);
    if (n.opt) optPaths.push(p);
  }

  // Draw Tier 2 paths
  for (const n of tier2) {
    const parent = tier1[n.parentIdx];
    const p = svgEl(
      'path',
      {
        d: bezierCurve(parent, n),
        fill: 'none',
        stroke: n.opt ? colors.cobalt : colors.borderStrong,
        'stroke-width': n.opt ? 3 : 1.5,
        'stroke-linecap': 'round',
        'stroke-opacity': n.opt ? 0.95 : 0.55,
      },
      treeGroup
    );
    t2Paths.push(p);
    if (n.opt) optPaths.push(p);
  }

  // Draw Tier 3 paths
  for (const n of tier3) {
    const parent = tier2[n.parentIdx];
    const p = svgEl(
      'path',
      {
        d: bezierCurve(parent, n),
        fill: 'none',
        stroke: n.opt ? colors.cobalt : colors.border,
        'stroke-width': n.opt ? 2.8 : 1.25,
        'stroke-linecap': 'round',
        'stroke-opacity': n.opt ? 0.95 : 0.75,
      },
      treeGroup
    );
    t3Paths.push(p);
    if (n.opt) optPaths.push(p);
  }

  // Root node
  const rootNode = svgEl(
    'circle',
    {
      cx: rootPt.x,
      cy: rootPt.y,
      r: 10,
      fill: colors.stageBg,
      stroke: colors.cobalt,
      'stroke-width': 3.5,
    },
    treeGroup
  );

  // Tier 1 nodes + scores
  for (const n of tier1) {
    t1Nodes.push(
      svgEl(
        'circle',
        {
          cx: n.x,
          cy: n.y,
          r: n.opt ? 8 : 5.5,
          fill: n.opt ? colors.cobalt : colors.stageBg,
          stroke: n.opt ? colors.cobalt : colors.axisLine,
          'stroke-width': 2.4,
        },
        treeGroup
      )
    );
    scoreEls.push(
      svgText(
        n.score,
        {
          x: n.x,
          y: n.y - 16,
          'text-anchor': 'middle',
          fill: n.opt ? colors.cobalt : colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
          'font-weight': n.opt ? 600 : 500,
        },
        treeGroup
      )
    );
  }

  // Tier 2 nodes
  for (const n of tier2) {
    t2Nodes.push(
      svgEl(
        'circle',
        {
          cx: n.x,
          cy: n.y,
          r: n.opt ? 7.5 : 4.5,
          fill: n.opt ? colors.cobalt : colors.stageBg,
          stroke: n.opt ? colors.cobalt : colors.borderStrong,
          'stroke-width': 2,
        },
        treeGroup
      )
    );
    if (n.score) {
      scoreEls.push(
        svgText(
          n.score,
          {
            x: n.x,
            y: n.y - 14,
            'text-anchor': 'middle',
            fill: n.opt ? colors.cobalt : colors.textSubtle,
            'font-family': fonts.mono,
            'font-size': 15,
            'font-weight': n.opt ? 600 : 500,
          },
          treeGroup
        )
      );
    }
  }

  // Tier 3 leaf nodes
  for (const n of tier3) {
    t3Nodes.push(
      svgEl(
        'circle',
        {
          cx: n.x,
          cy: n.y,
          r: n.opt ? 7 : 3.2,
          fill: n.opt ? colors.cobalt : colors.borderStrong,
        },
        treeGroup
      )
    );
  }

  // Subtle optimal-path pulse dot
  const optT1 = tier1[1];
  const optT2 = tier2.find((n) => n.opt)!;
  const optT3 = tier3.find((n) => n.opt)!;

  const pulseDot = svgEl(
    'circle',
    { cx: rootPt.x, cy: rootPt.y, r: 5.5, fill: colors.cobalt, opacity: 0 },
    treeGroup
  );

  // Quiet mono metric above tree
  const rateLabel = svgText(
    '200,000,000 positions / sec',
    {
      x: 1580,
      y: 205,
      'text-anchor': 'end',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 500,
      'fill-opacity': 0.85,
    },
    treeGroup
  );

  // ── Bottom Anchor Typography
  const anchor = buildBottomAnchor(
    root,
    ctx.t('b3.anchor.deepBlue', 'Deep Blue (1997) · Symbolic AI'),
    ctx.t('b3.anchor.deepBlueSub', 'Explicit rules + strategic search in a closed world'),
    845,
    false
  );

  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;

  const replay = () => {
    mainTl?.kill();
    idleTl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-1.3-deep-blue'));

    prepStrokeDraw(bridgePath);
    for (const p of [...t1Paths, ...t2Paths, ...t3Paths]) prepStrokeDraw(p);

    gsap.set(boardGroup, { opacity: 0, x: -24 });
    gsap.set(yearEl, { opacity: 0 });
    gsap.set(knightAnim, { scale: 0.78, opacity: 0, svgOrigin: '50 50' });
    gsap.set([movePath, targetDot], { opacity: 0 });
    gsap.set(rootNode, { scale: 0, opacity: 0, svgOrigin: `${rootPt.x} ${rootPt.y}` });
    gsap.set([...t1Nodes, ...t2Nodes, ...t3Nodes], { opacity: 0 });
    gsap.set([...scoreEls, rateLabel], { opacity: 0, y: 6 });
    gsap.set(anchor.group, { opacity: 0, y: 16 });
    gsap.set(pulseDot, { opacity: 0 });

    mainTl = gsap.timeline();

    mainTl
      .to(boardGroup, { opacity: 1, x: 0, duration: 0.55, ease: 'power3.out' }, 0.05)
      .to(yearEl, { opacity: 1, duration: 0.35 }, 0.2)
      .to(knightAnim, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.6)' }, 0.25)
      .to([movePath, targetDot], { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.55)
      .to(bridgePath, { strokeDashoffset: 0, duration: 0.32, ease: 'power2.out' }, 0.78)
      .to(rootNode, { scale: 1, opacity: 1, duration: 0.28, ease: 'back.out(2)' }, 0.98)
      .to(t1Paths, { strokeDashoffset: 0, duration: 0.52, ease: 'power2.out', stagger: 0.06 }, 1.1)
      .to(t1Nodes, { opacity: 1, duration: 0.26, stagger: 0.05 }, 1.48)
      .to(t2Paths, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out', stagger: 0.025 }, 1.62)
      .to(t2Nodes, { opacity: 1, duration: 0.24, stagger: 0.02 }, 1.98)
      .to(t3Paths, { strokeDashoffset: 0, duration: 0.44, ease: 'power2.out', stagger: 0.012 }, 2.15)
      .to(t3Nodes, { opacity: 1, duration: 0.22, stagger: 0.01 }, 2.48)
      .to(scoreEls, { opacity: 1, y: 0, duration: 0.35, stagger: 0.06, ease: 'power2.out' }, 2.55)
      .to(rateLabel, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 2.65)
      .to(anchor.group, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 2.95);

    // Calm optimal-branch search pulse
    const seg1Mid = (rootPt.x + optT1.x) / 2;
    const seg2Mid = (optT1.x + optT2.x) / 2;
    const seg3Mid = (optT2.x + optT3.x) / 2;
    const pState = { t: 0 };

    idleTl = gsap.timeline({ delay: 3.7, repeat: -1, repeatDelay: 1.8 });
    idleTl
      .set(pState, { t: 0 })
      .to(pulseDot, { opacity: 0.9, duration: 0.14 }, 0)
      .to(
        pState,
        {
          t: 3,
          duration: 1.35,
          ease: 'power1.inOut',
          onUpdate: () => {
            let pt: { x: number; y: number };
            if (pState.t < 1) {
              pt = cubicBezierPoint(
                rootPt,
                { x: seg1Mid, y: rootPt.y },
                { x: seg1Mid, y: optT1.y },
                optT1,
                pState.t
              );
            } else if (pState.t < 2) {
              pt = cubicBezierPoint(
                optT1,
                { x: seg2Mid, y: optT1.y },
                { x: seg2Mid, y: optT2.y },
                optT2,
                pState.t - 1
              );
            } else {
              pt = cubicBezierPoint(
                optT2,
                { x: seg3Mid, y: optT2.y },
                { x: seg3Mid, y: optT3.y },
                optT3,
                pState.t - 2
              );
            }
            pulseDot.setAttribute('cx', pt.x.toFixed(1));
            pulseDot.setAttribute('cy', pt.y.toFixed(1));
          },
        },
        0
      )
      .to(pulseDot, { opacity: 0, duration: 0.18 }, 1.2);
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
 * VARIANT B — Historic Matchup → Combinatorial Explosion → Symbolic Engine
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s1-variant-b' }, ctx.root);

  // Scoped clipPaths for the two documentary photographs (cleaned up in destroy)
  const dbClipId = `b3s1-db-clip-${ctx.uid}`;
  const gkClipId = `b3s1-gk-clip-${ctx.uid}`;
  const dbClip = svgEl('clipPath', { id: dbClipId }, ctx.defs);
  svgEl('rect', { x: 0, y: 0, width: 320, height: 410, rx: 22 }, dbClip);
  const gkClip = svgEl('clipPath', { id: gkClipId }, ctx.defs);
  svgEl('rect', { x: 0, y: 0, width: 320, height: 410, rx: 22 }, gkClip);

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 1: HISTORIC MATCHUP (IBM Deep Blue vs. Garry Kasparov, May 1997)
  // ═══════════════════════════════════════════════════════════════════════════
  const stage1 = svgEl('g', { class: 's1-matchup' }, root);

  // Quiet top date/match stamp
  const matchHeader = svgText(
    '1997 · NEW YORK · GAME 6',
    {
      x: 960,
      y: 196,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    stage1
  );

  // Left Documentary Photo Card: IBM Deep Blue RS/6000 SP
  const dbAnchor = svgEl('g', { transform: 'translate(230, 255)' }, stage1);
  const dbCard = svgEl('g', { opacity: 0 }, dbAnchor);
  svgEl(
    'rect',
    {
      x: -4,
      y: -4,
      width: 328,
      height: 418,
      rx: 25,
      fill: colors.stageBg,
      stroke: colors.cobalt,
      'stroke-opacity': 0.32,
      'stroke-width': 1.8,
    },
    dbCard
  );
  const dbImg = svgEl(
    'image',
    {
      href: deepBlueImgUrl,
      x: 0,
      y: 0,
      width: 320,
      height: 410,
      preserveAspectRatio: 'xMidYMid slice',
      'clip-path': `url(#${dbClipId})`,
    },
    dbCard
  );
  dbImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', deepBlueImgUrl);
  // Crisp caption footer pill beneath photo
  svgEl(
    'rect',
    {
      x: 68,
      y: 432,
      width: 184,
      height: 34,
      rx: 17,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-opacity': 0.35,
      'stroke-width': 1.2,
    },
    dbCard
  );
  svgText(
    'IBM DEEP BLUE',
    {
      x: 160,
      y: 454,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
      'letter-spacing': '0.07em',
    },
    dbCard
  );

  // Right Documentary Photo Card: Garry Kasparov over the chessboard (facing left toward Deep Blue)
  const gkAnchor = svgEl('g', { transform: 'translate(1370, 255)' }, stage1);
  const gkCard = svgEl('g', { opacity: 0 }, gkAnchor);
  svgEl(
    'rect',
    {
      x: -4,
      y: -4,
      width: 328,
      height: 418,
      rx: 25,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
    },
    gkCard
  );
  const gkImg = svgEl(
    'image',
    {
      href: kasparovImgUrl,
      x: 0,
      y: 0,
      width: 320,
      height: 410,
      preserveAspectRatio: 'xMidYMid slice',
      'clip-path': `url(#${gkClipId})`,
    },
    gkCard
  );
  gkImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', kasparovImgUrl);
  svgEl(
    'rect',
    {
      x: 56,
      y: 432,
      width: 208,
      height: 34,
      rx: 17,
      fill: colors.surface,
      stroke: colors.borderStrong,
      'stroke-width': 1.2,
    },
    gkCard
  );
  svgText(
    'GARRY KASPAROV',
    {
      x: 160,
      y: 454,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
      'letter-spacing': '0.07em',
    },
    gkCard
  );

  // Center Live 8×8 Game-6 Chessboard (iconic 8. Nxe6 sacrifice)
  const heroBoardAnchor = svgEl('g', { transform: 'translate(960, 460)' }, stage1);
  const heroBoardG = svgEl('g', { opacity: 0 }, heroBoardAnchor);
  const hCell = 46;
  const hHalf = hCell * 4; // 184
  svgEl(
    'rect',
    {
      x: -hHalf - 10,
      y: -hHalf - 10,
      width: hHalf * 2 + 20,
      height: hHalf * 2 + 20,
      rx: 18,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
    },
    heroBoardG
  );
  let heroTargetSq: SVGRectElement | null = null;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const dark = (r + c) % 2 === 1;
      const isSacSq = r === 2 && c === 4; // e6
      const sq = svgEl(
        'rect',
        {
          x: -hHalf + c * hCell,
          y: -hHalf + r * hCell,
          width: hCell,
          height: hCell,
          fill: isSacSq ? colors.cobaltSoft : dark ? colors.surface : colors.stageBg,
          stroke: isSacSq ? colors.cobalt : 'none',
          'stroke-width': isSacSq ? 1.5 : 0,
        },
        heroBoardG
      );
      if (isSacSq) heroTargetSq = sq;
    }
  }
  const sqCenter = (c: number, r: number) => ({
    x: -hHalf + (c + 0.5) * hCell,
    y: -hHalf + (r + 0.5) * hCell,
  });

  // Minimalist Game 6 pieces (simplified key pieces for clarity)
  const drawMiniPiece = (
    parent: Element,
    col: number,
    row: number,
    glyph: string,
    isWhite: boolean
  ) => {
    const pt = sqCenter(col, row);
    const g = svgEl('g', { transform: `translate(${pt.x}, ${pt.y})` }, parent);
    svgText(
      glyph,
      {
        x: 0,
        y: 11,
        'text-anchor': 'middle',
        fill: isWhite ? colors.cobalt : colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 30,
        'font-weight': 700,
      },
      g
    );
    return g;
  };
  // Key Black pieces (Kasparov)
  drawMiniPiece(heroBoardG, 4, 0, '♚', false); // e8
  drawMiniPiece(heroBoardG, 3, 0, '♛', false); // d8
  drawMiniPiece(heroBoardG, 5, 0, '♝', false); // f8
  drawMiniPiece(heroBoardG, 6, 0, '♞', false); // g8
  drawMiniPiece(heroBoardG, 2, 1, '♟', false); // c7
  drawMiniPiece(heroBoardG, 5, 1, '♟', false); // f7
  drawMiniPiece(heroBoardG, 6, 1, '♟', false); // g7
  const capturedPawn = drawMiniPiece(heroBoardG, 4, 2, '♟', false); // e6 (captured by 8. Nxe6!)
  // Key White pieces (Deep Blue)
  drawMiniPiece(heroBoardG, 4, 7, '♔', true); // e1
  drawMiniPiece(heroBoardG, 3, 7, '♕', true); // d1
  drawMiniPiece(heroBoardG, 5, 4, '♗', true); // f4
  drawMiniPiece(heroBoardG, 3, 4, '♙', true); // d4
  drawMiniPiece(heroBoardG, 4, 6, '♙', true); // e2
  drawMiniPiece(heroBoardG, 5, 6, '♙', true); // f2

  // Hero Knight jumping d4 (c=3, r=4) → e6 (c=4, r=2) (8. Nxe6!)
  const hkFrom = sqCenter(3, 4);
  const hkTo = sqCenter(4, 2);
  const heroMoveArc = svgEl(
    'path',
    {
      d: `M ${hkFrom.x} ${hkFrom.y} Q ${(hkFrom.x + hkTo.x) / 2 - 22} ${(hkFrom.y + hkTo.y) / 2}, ${hkTo.x} ${hkTo.y}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      'stroke-dasharray': '5 4',
      'stroke-linecap': 'round',
    },
    heroBoardG
  );
  const heroKnightAnchor = svgEl('g', { transform: `translate(${hkFrom.x}, ${hkFrom.y})` }, heroBoardG);
  const heroKnightInner = svgEl('g', {}, heroKnightAnchor);
  svgEl('circle', { cx: 0, cy: 0, r: 19, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.8 }, heroKnightInner);
  const hkScale = svgEl('g', { transform: 'translate(-15, -16) scale(0.31)' }, heroKnightInner);
  svgEl('path', { d: knightPathD(), fill: colors.cobalt }, hkScale);

  // Match score pill beneath center board
  const matchScoreG = svgEl('g', { transform: 'translate(960, 704)', opacity: 0 }, stage1);
  svgEl(
    'rect',
    { x: -118, y: -19, width: 236, height: 38, rx: 19, fill: colors.stageBg, stroke: colors.borderStrong, 'stroke-width': 1.4 },
    matchScoreG
  );
  svgText('3½', { x: -46, y: 7, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 700 }, matchScoreG);
  svgText('–', { x: 0, y: 7, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 16, 'font-weight': 500 }, matchScoreG);
  svgText('2½', { x: 46, y: 7, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 600 }, matchScoreG);

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 2: SPREADSHEET SINGLE PATH vs. CHESS COMBINATORIAL EXPLOSION
  // ═══════════════════════════════════════════════════════════════════════════
  const stage2 = svgEl('g', { class: 's1-explosion', opacity: 0 }, root);

  // Left: Calm single-path spreadsheet formula (=SUM)
  const sheetG = svgEl('g', { transform: 'translate(360, 440)' }, stage2);
  svgEl('rect', { x: -150, y: -116, width: 300, height: 232, rx: 20, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.5 }, sheetG);
  // 3x3 mini spreadsheet cells
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      svgEl(
        'rect',
        {
          x: -114 + c * 76,
          y: -86 + r * 36,
          width: 72,
          height: 30,
          rx: 5,
          fill: colors.stageBg,
          stroke: colors.border,
          'stroke-width': 1.1,
        },
        sheetG
      );
      svgText(
        String([12, 8, 5, 4, 7, 3, 1, 2, 0][r * 3 + c]),
        {
          x: -78 + c * 76,
          y: -66 + r * 36,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 13,
          'font-weight': 500,
        },
        sheetG
      );
    }
  }
  const sheetArrow = svgEl('path', { d: 'M -92 52 H 50 M 40 44 L 52 52 L 40 60', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, sheetG);
  svgEl('rect', { x: -118, y: 34, width: 120, height: 36, rx: 10, fill: colors.stageBg, stroke: colors.textPrimary, 'stroke-width': 1.6 }, sheetG);
  svgText('=SUM(...)', { x: -58, y: 57, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 14.5, 'font-weight': 600 }, sheetG);
  svgEl('rect', { x: 60, y: 34, width: 58, height: 36, rx: 10, fill: colors.textPrimary }, sheetG);
  svgText('42', { x: 89, y: 58, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.mono, 'font-size': 15.5, 'font-weight': 700 }, sheetG);
  svgText('1 → 1', { x: 0, y: 152, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 16, 'font-weight': 600 }, sheetG);

  // Vertical hairline divider
  svgEl('line', { x1: 590, y1: 240, x2: 590, y2: 740, stroke: colors.border, 'stroke-width': 1.4 }, stage2);

  // Right: Horizontal Combinatorial Fan (1 → 20 → 400 → 197,281)
  const expRoot = { x: 700, y: 410 };
  const expPly1X = 910;
  const expPly2X = 1170;
  const expPly3X = 1460;
  const expPly1Ys = [250, 330, 410, 490, 570];
  const expPly1Paths: SVGPathElement[] = [];
  const expPly2Paths: SVGPathElement[] = [];
  const expPly3Paths: SVGPathElement[] = [];

  const hCurve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const mx = (a.x + b.x) / 2;
    return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
  };

  expPly1Ys.forEach((y1) => {
    expPly1Paths.push(
      svgEl(
        'path',
        {
          d: hCurve(expRoot, { x: expPly1X, y: y1 }),
          fill: 'none',
          stroke: colors.cobalt,
          'stroke-width': 2.4,
          'stroke-linecap': 'round',
        },
        stage2
      )
    );
    for (const dy2 of [-26, 0, 26]) {
      const y2 = y1 + dy2;
      expPly2Paths.push(
        svgEl(
          'path',
          {
            d: hCurve({ x: expPly1X, y: y1 }, { x: expPly2X, y: y2 }),
            fill: 'none',
            stroke: colors.cobalt,
            'stroke-opacity': 0.58,
            'stroke-width': 1.5,
            'stroke-linecap': 'round',
          },
          stage2
        )
      );
      for (const dy3 of [-11, 0, 11]) {
        const y3 = y2 + dy3;
        expPly3Paths.push(
          svgEl(
            'path',
            {
              d: hCurve({ x: expPly2X, y: y2 }, { x: expPly3X, y: y3 }),
              fill: 'none',
              stroke: colors.cobalt,
              'stroke-opacity': 0.28,
              'stroke-width': 1.05,
              'stroke-linecap': 'round',
            },
            stage2
          )
        );
      }
    }
  });

  // Origin knight medallion on left of fan
  const expOrigin = svgEl('g', { transform: `translate(${expRoot.x}, ${expRoot.y})` }, stage2);
  svgEl('circle', { cx: 0, cy: 0, r: 28, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 2.2 }, expOrigin);
  svgEl('path', { d: knightPathD(), fill: colors.cobalt, transform: 'translate(-15, -16) scale(0.31)' }, expOrigin);

  // Branch count badges at top of each ply
  const expCount1 = svgText('20', { x: expPly1X, y: 214, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 22, 'font-weight': 700, opacity: 0 }, stage2);
  const expCount2 = svgText('400', { x: expPly2X, y: 214, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 22, 'font-weight': 700, opacity: 0 }, stage2);
  const expCount3 = svgText('197,281 …', { x: expPly3X, y: 214, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 22, 'font-weight': 700, opacity: 0 }, stage2);

  // Universe Scale Bar Comparison underneath fan (y = 664..744)
  const scaleGroup = svgEl('g', { class: 'scale-compare' }, stage2);
  const scX = 710;
  const scRow1Y = 678;
  const scRow2Y = 730;
  // Row 1: Atom glyph + ~10^80
  const atomG = svgEl('g', { transform: `translate(${scX}, ${scRow1Y})` }, scaleGroup);
  svgEl('circle', { cx: 0, cy: 0, r: 3.2, fill: colors.textMuted }, atomG);
  svgEl('ellipse', { cx: 0, cy: 0, rx: 14, ry: 5.5, fill: 'none', stroke: colors.textSubtle, 'stroke-width': 1.4, transform: 'rotate(32)' }, atomG);
  svgEl('ellipse', { cx: 0, cy: 0, rx: 14, ry: 5.5, fill: 'none', stroke: colors.textSubtle, 'stroke-width': 1.4, transform: 'rotate(-32)' }, atomG);
  const atomBar = svgEl('rect', { x: scX + 32, y: scRow1Y - 5, width: 170, height: 10, rx: 5, fill: colors.borderStrong }, scaleGroup);
  svgText('~10⁸⁰', { x: scX + 216, y: scRow1Y + 6, fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 600 }, scaleGroup);

  // Row 2: Chess tree glyph + ~10^120
  const miniTreeG = svgEl('g', { transform: `translate(${scX}, ${scRow2Y})` }, scaleGroup);
  svgEl('path', { d: 'M -10 0 L 0 0 M 0 0 L 11 -9 M 0 0 L 11 0 M 0 0 L 11 9', fill: 'none', stroke: colors.cobalt, 'stroke-width': 2, 'stroke-linecap': 'round' }, miniTreeG);
  svgEl('circle', { cx: -10, cy: 0, r: 2.8, fill: colors.cobalt }, miniTreeG);
  const gamesBar = svgEl('rect', { x: scX + 32, y: scRow2Y - 5, width: 650, height: 10, rx: 5, fill: colors.cobalt }, scaleGroup);
  svgText('~10¹²⁰', { x: scX + 698, y: scRow2Y + 6, fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 20, 'font-weight': 700 }, scaleGroup);

  // ═══════════════════════════════════════════════════════════════════════════
  // STAGE 3: DEEP BLUE'S SYMBOLIC ENGINE (Rules + Scoring + Minimax Search)
  // ═══════════════════════════════════════════════════════════════════════════
  const stage3 = svgEl('g', { class: 's1-engine', opacity: 0 }, root);

  // Outer closed-world frame that draws in softly on [[anchor]]
  const closedWorldFrame = svgEl(
    'rect',
    {
      x: 170,
      y: 120,
      width: 1580,
      height: 626,
      rx: 28,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-dasharray': '7 7',
      opacity: 0,
    },
    stage3
  );
  const closedTag = svgText(
    ctx.t('b3.s1.closedWorld', 'CLOSED WORLD · 64 SQUARES'),
    {
      x: 960,
      y: 102,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
      opacity: 0,
    },
    stage3
  );

  // ── Left Column: Live Tactical 4×4 Focus Board (cx=390, cy=435)
  const boardGroup = svgEl('g', { class: 'engine-board' }, stage3);
  const bCx = 390;
  const bCy = 440;
  const cell = 64;
  const gridLeft = bCx - cell * 2;
  const gridTop = bCy - cell * 2;
  svgEl(
    'rect',
    {
      x: gridLeft - 10,
      y: gridTop - 10,
      width: cell * 4 + 20,
      height: cell * 4 + 20,
      rx: 16,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
    },
    boardGroup
  );
  let targetSquareRect: SVGRectElement | null = null;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const isDark = (r + c) % 2 === 1;
      const isTarget = r === 1 && c === 3; // f6
      const sq = svgEl(
        'rect',
        {
          x: gridLeft + c * cell,
          y: gridTop + r * cell,
          width: cell,
          height: cell,
          rx: 4,
          fill: isTarget ? colors.cobaltSoft : isDark ? colors.surface : colors.stageBg,
          stroke: isTarget ? colors.cobalt : 'none',
          'stroke-width': isTarget ? 1.8 : 0,
        },
        boardGroup
      );
      if (isTarget) targetSquareRect = sq;
    }
  }
  const files = ['c', 'd', 'e', 'f'];
  const ranks = ['7', '6', '5', '4'];
  for (let i = 0; i < 4; i++) {
    svgText(files[i], { x: gridLeft + (i + 0.5) * cell, y: gridTop + cell * 4 + 22, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 }, boardGroup);
    svgText(ranks[i], { x: gridLeft - 16, y: gridTop + (i + 0.5) * cell + 4.5, 'text-anchor': 'end', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 }, boardGroup);
  }
  // Opposing King on f7
  const kingCx = gridLeft + 3.5 * cell;
  const kingCy = gridTop + 0.5 * cell;
  svgEl(
    'path',
    {
      d: kingPathD(),
      fill: colors.surface,
      stroke: colors.textMuted,
      'stroke-width': 4.2,
      'stroke-linejoin': 'round',
      transform: `translate(${kingCx - 24}, ${kingCy - 25}) scale(0.48)`,
    },
    boardGroup
  );
  // Knight on d5 → f6
  const kStartCx = gridLeft + 1.5 * cell;
  const kStartCy = gridTop + 2.5 * cell;
  const kBestCx = gridLeft + 3.5 * cell;
  const kBestCy = gridTop + 1.5 * cell;
  const kAlt1Cx = gridLeft + 2.5 * cell;
  const kAlt1Cy = gridTop + 0.5 * cell;
  const kAlt2Cx = gridLeft + 0.5 * cell;
  const kAlt2Cy = gridTop + 0.5 * cell;

  const altMovePaths = [
    svgEl('path', { d: `M ${kStartCx} ${kStartCy} L ${kStartCx} ${kAlt1Cy} L ${kAlt1Cx} ${kAlt1Cy}`, fill: 'none', stroke: colors.borderStrong, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '5 5' }, boardGroup),
    svgEl('path', { d: `M ${kStartCx} ${kStartCy} L ${kStartCx} ${kAlt2Cy} L ${kAlt2Cx} ${kAlt2Cy}`, fill: 'none', stroke: colors.borderStrong, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '5 5' }, boardGroup),
  ];
  const bestMoveBoardPath = svgEl(
    'path',
    {
      d: `M ${kStartCx} ${kStartCy} L ${kBestCx} ${kStartCy} L ${kBestCx} ${kBestCy}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': '5 5',
    },
    boardGroup
  );
  const boardTargetRing = svgEl(
    'circle',
    { cx: kBestCx, cy: kBestCy, r: 22, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.6, opacity: 0 },
    boardGroup
  );
  const knightAnchor = svgEl('g', { transform: `translate(${kStartCx}, ${kStartCy})` }, boardGroup);
  const knightInner = svgEl('g', { class: 'knight-inner' }, knightAnchor);
  const knightScaleWrap = svgEl('g', { transform: 'translate(-25, -26) scale(0.51)' }, knightInner);
  svgEl('path', { d: knightPathD(), fill: colors.textPrimary }, knightScaleWrap);

  // ── Top-Right: Explicit Human-Written Rules & Board-Scoring Formula Strip (x=660..1690, y=156..270)
  const rulesCard = svgEl('g', { class: 'rules-strip', opacity: 0 }, stage3);
  svgEl(
    'rect',
    { x: 660, y: 158, width: 1020, height: 108, rx: 20, fill: '#FAFAFC', stroke: colors.borderStrong, 'stroke-width': 1.4 },
    rulesCard
  );
  // Piece value pills (purely symbolic, works identically in EN & FR)
  const pieceWeights: ReadonlyArray<readonly [string, string, number]> = [
    ['♙', '1', 735],
    ['♘', '3', 855],
    ['♖', '5', 975],
    ['♕', '9', 1095],
  ];
  const rulePills: SVGGElement[] = [];
  for (const [glyph, val, px] of pieceWeights) {
    const pgAnchor = svgEl('g', { transform: `translate(${px}, 212)` }, rulesCard);
    const pg = svgEl('g', { opacity: 0 }, pgAnchor);
    svgEl('rect', { x: -48, y: -26, width: 96, height: 52, rx: 14, fill: colors.stageBg, stroke: colors.borderStrong, 'stroke-width': 1.3 }, pg);
    svgText(`${glyph} = ${val}`, { x: 0, y: 8, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 19, 'font-weight': 700 }, pg);
    rulePills.push(pg);
  }
  // Mathematical board-scoring formula box on right of strip
  svgEl('line', { x1: 1172, y1: 180, x2: 1172, y2: 244, stroke: colors.border, 'stroke-width': 1.4 }, rulesCard);
  const formulaPillAnchor = svgEl('g', { transform: 'translate(1424, 212)' }, rulesCard);
  const formulaPill = svgEl('g', { opacity: 0 }, formulaPillAnchor);
  svgEl('rect', { x: -222, y: -28, width: 444, height: 56, rx: 14, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-opacity': 0.45, 'stroke-width': 1.5 }, formulaPill);
  svgText('Score(board) = Σ wᵢ · xᵢ', { x: 0, y: 7, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 20, 'font-weight': 700 }, formulaPill);

  // Connector from Board + Rules into Search Tree root
  const fanRoot = { x: 1170, y: 344 };
  const boardToTreePath = svgEl(
    'path',
    { d: `M ${gridLeft + cell * 4 + 14} ${bCy} C 610 ${bCy}, 610 ${fanRoot.y}, ${fanRoot.x} ${fanRoot.y}`, fill: 'none', stroke: colors.borderStrong, 'stroke-width': 2, 'stroke-dasharray': '5 5' },
    stage3
  );
  const rulesToTreePath = svgEl(
    'line',
    { x1: 1170, y1: 266, x2: 1170, y2: fanRoot.y, stroke: colors.cobalt, 'stroke-width': 2.6, 'stroke-linecap': 'round' },
    stage3
  );

  // Live speed counter badge beside search root (animates 0 → 200,000,000 / s on [[bestMove]])
  const speedBadge = svgEl('g', { transform: 'translate(1524, 344)', opacity: 0 }, stage3);
  svgEl('rect', { x: -156, y: -22, width: 312, height: 44, rx: 22, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.6 }, speedBadge);
  const speedText = svgText('0 / s', { x: 0, y: 7, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 700 }, speedBadge);
  const speedProxy = { val: 0 };

  // ── Bottom-Right: Animated Minimax Search Tree (x=680..1660, y=344..675)
  const fanGroup = svgEl('g', { class: 'symbolic-fan' }, stage3);
  const l1Data = [
    { x: 750, score: '−1.4', opt: false, pruned: true },
    { x: 1030, score: '+0.3', opt: false, pruned: false },
    { x: 1310, score: '+2.4', opt: true, pruned: false },
    { x: 1590, score: '−0.8', opt: false, pruned: true },
  ];
  const l1Y = 472;
  const l2Y = 612;
  const l1OptIdx = 2;
  const l2Offsets = [-80, 0, 80];
  const l2ScoreMap: Record<string, string> = {
    '1-0': '−0.4',
    '1-1': '+0.5',
    '1-2': '−1.1',
    '2-0': '+1.2',
    '2-1': '+2.9',
    '2-2': '+0.6',
  };

  const l1Paths: SVGPathElement[] = [];
  const l2Paths: SVGPathElement[] = [];
  const l3Stubs: SVGLineElement[] = [];
  const l1Nodes: SVGCircleElement[] = [];
  const l2Nodes: SVGCircleElement[] = [];
  const scoreEls: SVGTextElement[] = [];
  const nonOptScoreEls: SVGTextElement[] = [];
  const prunedBranches: SVGElement[] = [];
  const pruneMarks: SVGGElement[] = [];

  const vCurve = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const my = (a.y + b.y) / 2;
    return `M ${a.x} ${a.y} C ${a.x} ${my}, ${b.x} ${my}, ${b.x} ${b.y}`;
  };

  l1Data.forEach((b1, i) => {
    const lx = b1.x;
    const opt = b1.opt;
    const l1Path = svgEl(
      'path',
      {
        d: vCurve(fanRoot, { x: lx, y: l1Y }),
        fill: 'none',
        stroke: opt ? colors.cobalt : colors.borderStrong,
        'stroke-width': opt ? 3.4 : 1.85,
        'stroke-linecap': 'round',
      },
      fanGroup
    );
    l1Paths.push(l1Path);
    if (b1.pruned) prunedBranches.push(l1Path);

    if (b1.pruned) {
      const midPt = cubicBezierPoint(
        fanRoot,
        { x: fanRoot.x, y: (fanRoot.y + l1Y) / 2 },
        { x: lx, y: (fanRoot.y + l1Y) / 2 },
        { x: lx, y: l1Y },
        0.55
      );
      const pmAnchor = svgEl('g', { transform: `translate(${midPt.x}, ${midPt.y})` }, fanGroup);
      const pm = svgEl('g', { class: 'prune-mark' }, pmAnchor);
      svgEl('circle', { cx: 0, cy: 0, r: 12, fill: colors.stageBg, stroke: colors.rose, 'stroke-width': 1.6 }, pm);
      svgEl('path', { d: 'M -5 -5 L 5 5 M 5 -5 L -5 5', stroke: colors.rose, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, pm);
      pruneMarks.push(pm);
    }

    l2Offsets.forEach((dx, j) => {
      const leafOpt = opt && j === 1;
      const leafX = lx + dx;
      const l2Path = svgEl(
        'path',
        {
          d: vCurve({ x: lx, y: l1Y }, { x: leafX, y: l2Y }),
          fill: 'none',
          stroke: leafOpt ? colors.cobalt : colors.border,
          'stroke-width': leafOpt ? 3.2 : 1.5,
          'stroke-linecap': 'round',
        },
        fanGroup
      );
      l2Paths.push(l2Path);
      if (b1.pruned) prunedBranches.push(l2Path);

      for (const d3 of [-14, 0, 14]) {
        const stub = svgEl(
          'line',
          {
            x1: leafX,
            y1: l2Y + (leafOpt ? 10 : 5),
            x2: leafX + d3,
            y2: l2Y + 28,
            stroke: leafOpt ? colors.cobalt : colors.border,
            'stroke-width': leafOpt ? 1.4 : 1.05,
            'stroke-linecap': 'round',
            'stroke-opacity': leafOpt ? 0.35 : 0.65,
          },
          fanGroup
        );
        l3Stubs.push(stub);
        if (b1.pruned) prunedBranches.push(stub);
      }

      const l2Node = svgEl(
        'circle',
        {
          cx: leafX,
          cy: l2Y,
          r: leafOpt ? 9.5 : 4.8,
          fill: leafOpt ? colors.cobalt : colors.stageBg,
          stroke: leafOpt ? colors.cobalt : colors.borderStrong,
          'stroke-width': leafOpt ? 3 : 1.8,
        },
        fanGroup
      );
      l2Nodes.push(l2Node);
      if (b1.pruned) prunedBranches.push(l2Node);

      const scText = l2ScoreMap[`${i}-${j}`];
      if (scText) {
        const scEl = svgText(
          scText,
          {
            x: leafX,
            y: leafOpt ? l2Y - 17 : l2Y - 13,
            'text-anchor': 'middle',
            fill: leafOpt ? colors.cobalt : colors.textSubtle,
            'font-family': fonts.mono,
            'font-size': leafOpt ? 15 : 13,
            'font-weight': leafOpt ? 700 : 500,
          },
          fanGroup
        );
        scoreEls.push(scEl);
        if (!leafOpt) nonOptScoreEls.push(scEl);
      }
    });

    const l1Node = svgEl(
      'circle',
      {
        cx: lx,
        cy: l1Y,
        r: opt ? 8.5 : 5.8,
        fill: opt ? colors.cobalt : colors.stageBg,
        stroke: opt ? colors.cobalt : colors.axisLine,
        'stroke-width': 2.5,
      },
      fanGroup
    );
    l1Nodes.push(l1Node);
    if (b1.pruned) prunedBranches.push(l1Node);

    const l1Score = svgText(
      b1.score,
      {
        x: lx + (i < 2 ? -16 : 16),
        y: l1Y + 5,
        'text-anchor': i < 2 ? 'end' : 'start',
        fill: opt ? colors.cobalt : b1.pruned ? colors.rose : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': opt ? 700 : 500,
      },
      fanGroup
    );
    scoreEls.push(l1Score);
    if (!opt) nonOptScoreEls.push(l1Score);
  });

  const scanDot = svgEl('circle', { cx: fanRoot.x, cy: fanRoot.y, r: 6, fill: colors.cobalt, opacity: 0 }, fanGroup);
  const optLeafX = l1Data[l1OptIdx].x;
  const optHalo = svgEl('circle', { cx: optLeafX, cy: l2Y, r: 22, fill: colors.cobaltSoft, opacity: 0 }, fanGroup);
  const optLabel = svgText(
    ctx.t('b3.s1.bestMove', 'BEST MOVE'),
    {
      x: optLeafX,
      y: l2Y + 50,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    fanGroup
  );
  const fanRootDot = svgEl(
    'circle',
    { cx: fanRoot.x, cy: fanRoot.y, r: 8, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 3 },
    fanGroup
  );

  // ── Bottom Anchor (Stage 4)
  const anchor = buildBottomAnchor(
    root,
    ctx.t('b3.anchor.deepBlue', 'Deep Blue (1997) · Symbolic AI'),
    ctx.t('b3.anchor.deepBlueSub', 'Explicit rules + strategic search in a closed world'),
    846,
    true
  );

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
    gsap.killTweensOf(speedProxy);
    gsap.killTweensOf(root.querySelectorAll('*'));
  };

  const resetVisuals = (showMatchupBase: boolean) => {
    // Stage 1 reset
    gsap.set(stage1, { opacity: showMatchupBase ? 1 : 0, y: 0 });
    gsap.set(matchHeader, { opacity: showMatchupBase ? 1 : 0 });
    gsap.set(dbCard, { opacity: showMatchupBase ? 1 : 0, x: 0 });
    gsap.set(gkCard, { opacity: showMatchupBase ? 1 : 0, x: 0 });
    gsap.set(heroBoardG, { opacity: showMatchupBase ? 1 : 0, scale: 1, transformOrigin: '50% 50%' });
    gsap.set(heroKnightInner, { x: 0, y: 0 });
    gsap.set(capturedPawn, { opacity: 1 });
    if (heroTargetSq) gsap.set(heroTargetSq, { opacity: 0.25 });
    prepStrokeDraw(heroMoveArc);
    gsap.set(matchScoreG, { opacity: 0 });

    // Stage 2 reset
    gsap.set(stage2, { opacity: 0, y: 0 });
    prepStrokeDraw(sheetArrow);
    for (const p of [...expPly1Paths, ...expPly2Paths, ...expPly3Paths]) prepStrokeDraw(p);
    gsap.set([expCount1, expCount2, expCount3], { opacity: 0, y: 8 });
    gsap.set(scaleGroup, { opacity: 0 });
    gsap.set([atomBar, gamesBar], { scaleX: 0, transformOrigin: '0% 50%' });

    // Stage 3 reset
    gsap.set(stage3, { opacity: 0, y: 0 });
    gsap.set([closedWorldFrame, closedTag], { opacity: 0 });
    gsap.set(rulesCard, { opacity: 0, y: -12 });
    gsap.set(rulePills, { opacity: 0, y: 10 });
    gsap.set(formulaPill, { opacity: 0, y: 10 });
    prepStrokeDraw(boardToTreePath);
    prepStrokeDraw(rulesToTreePath);
    for (const p of [...l1Paths, ...l2Paths]) prepStrokeDraw(p);
    gsap.set(fanRootDot, { opacity: 0, scale: 0, transformOrigin: '50% 50%' });
    gsap.set(speedBadge, { opacity: 0 });
    speedProxy.val = 0;
    speedText.textContent = '0 / s';
    gsap.set(knightInner, { x: 0, y: 0 });
    gsap.set([...altMovePaths, bestMoveBoardPath], { opacity: 0 });
    gsap.set(boardTargetRing, { opacity: 0, scale: 0.7, transformOrigin: '50% 50%' });
    if (targetSquareRect) gsap.set(targetSquareRect, { opacity: 0.3 });
    gsap.set([...l1Nodes, ...l2Nodes], { opacity: 0 });
    gsap.set(l3Stubs, { opacity: 0 });
    gsap.set(scoreEls, { opacity: 0, y: 6 });
    gsap.set(pruneMarks, { opacity: 0, scale: 0.5, transformOrigin: '50% 50%' });
    gsap.set(prunedBranches, { opacity: 1 });
    gsap.set(scanDot, { opacity: 0, attr: { cx: fanRoot.x, cy: fanRoot.y } });
    gsap.set([optHalo, optLabel], { opacity: 0 });
    gsap.set(optHalo, { attr: { r: 22 } });

    // Stage 4 anchor reset
    gsap.set(anchor.group, { opacity: 0, y: 16 });
  };

  const buildScanPulse = (tl: gsap.core.Timeline, startAt: number) => {
    const pState = { t: 0 };
    const optL1 = { x: l1Data[l1OptIdx].x, y: l1Y };
    const optL2 = { x: optLeafX, y: l2Y };
    tl.set(pState, { t: 0 }, startAt)
      .to(scanDot, { opacity: 0.95, duration: 0.12 }, startAt)
      .to(
        pState,
        {
          t: 2,
          duration: 0.85,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt =
              pState.t < 1
                ? cubicBezierPoint(
                    fanRoot,
                    { x: fanRoot.x, y: (fanRoot.y + l1Y) / 2 },
                    { x: optL1.x, y: (fanRoot.y + l1Y) / 2 },
                    optL1,
                    pState.t
                  )
                : cubicBezierPoint(
                    optL1,
                    { x: optL1.x, y: (l1Y + l2Y) / 2 },
                    { x: optL2.x, y: (l1Y + l2Y) / 2 },
                    optL2,
                    pState.t - 1
                  );
            scanDot.setAttribute('cx', pt.x.toFixed(1));
            scanDot.setAttribute('cy', pt.y.toFixed(1));
          },
        },
        startAt
      )
      .to(scanDot, { opacity: 0, duration: 0.16 }, startAt + 0.78);
  };

  const startIdle = (delay = 0.5) => {
    idleTl?.kill();
    idleTl = gsap.timeline({ delay, repeat: -1, yoyo: true });
    idleTl.to(optHalo, { attr: { r: 28 }, opacity: 0.5, duration: 1.5, ease: 'sine.inOut' }, 0);
    ctx.trackAnim?.(idleTl);
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-1.3-deep-blue'));
    resetVisuals(false);

    mainTl = gsap.timeline();
    // Stage 1: Historic Matchup
    mainTl
      .set(stage1, { opacity: 1 }, 0)
      .to(matchHeader, { opacity: 1, duration: 0.35 }, 0.05)
      .fromTo(dbCard, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.1)
      .fromTo(heroBoardG, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.48, ease: 'power3.out' }, 0.18)
      .fromTo(gkCard, { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.24)
      .to(heroMoveArc, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 0.72)
      .to(heroKnightInner, { x: hkTo.x - hkFrom.x, y: hkTo.y - hkFrom.y, duration: 0.55, ease: 'power2.inOut' }, 0.85)
      .to(capturedPawn, { opacity: 0, duration: 0.2 }, 1.25)
      .to(matchScoreG, { opacity: 1, duration: 0.35 }, 1.2)
      // Stage 2: Combinatorial Explosion
      .to(stage1, { opacity: 0, y: -22, duration: 0.4, ease: 'power2.inOut' }, 2.15)
      .set(stage2, { opacity: 1 }, 2.48)
      .to(sheetArrow, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 2.55)
      .to(expPly1Paths, { strokeDashoffset: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out' }, 2.7)
      .to(expCount1, { opacity: 1, y: 0, duration: 0.25 }, 2.95)
      .to(expPly2Paths, { strokeDashoffset: 0, duration: 0.35, stagger: 0.012, ease: 'power2.out' }, 3.05)
      .to(expCount2, { opacity: 1, y: 0, duration: 0.25 }, 3.3)
      .to(expPly3Paths, { strokeDashoffset: 0, duration: 0.4, stagger: 0.005, ease: 'power2.out' }, 3.4)
      .to(expCount3, { opacity: 1, y: 0, duration: 0.25 }, 3.65)
      .to(scaleGroup, { opacity: 1, duration: 0.3 }, 3.7)
      .to([atomBar, gamesBar], { scaleX: 1, duration: 0.55, stagger: 0.14, ease: 'power3.out' }, 3.78)
      // Stage 3: Symbolic Engine
      .to(stage2, { opacity: 0, y: -20, duration: 0.38, ease: 'power2.inOut' }, 4.75)
      .set(stage3, { opacity: 1 }, 5.08)
      .to(rulesCard, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 5.1)
      .to(rulePills, { opacity: 1, y: 0, duration: 0.28, stagger: 0.06, ease: 'power2.out' }, 5.25)
      .to(formulaPill, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' }, 5.5)
      .to([boardToTreePath, rulesToTreePath], { strokeDashoffset: 0, duration: 0.32, ease: 'power2.out' }, 5.65)
      .to(fanRootDot, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2)' }, 5.8)
      .to([...altMovePaths, bestMoveBoardPath], { opacity: 0.85, duration: 0.3, stagger: 0.05 }, 5.85)
      .to(l1Paths, { strokeDashoffset: 0, duration: 0.45, stagger: 0.05, ease: 'power2.out' }, 5.9)
      .to(l1Nodes, { opacity: 1, duration: 0.22, stagger: 0.04 }, 6.22)
      .to(l2Paths, { strokeDashoffset: 0, duration: 0.42, stagger: 0.02, ease: 'power2.out' }, 6.32)
      .to(l2Nodes, { opacity: 1, duration: 0.2, stagger: 0.015 }, 6.62)
      .to(l3Stubs, { opacity: 1, duration: 0.25, stagger: 0.006 }, 6.72)
      .to(scoreEls, { opacity: 1, y: 0, duration: 0.25, stagger: 0.025 }, 6.68)
      .to(pruneMarks, { opacity: 1, scale: 1, duration: 0.24, stagger: 0.08, ease: 'back.out(2)' }, 6.95)
      .to(prunedBranches, { opacity: 0.24, duration: 0.35 }, 7.05)
      .to(speedBadge, { opacity: 1, duration: 0.25 }, 7.15)
      .to(
        speedProxy,
        {
          val: 200_000_000,
          duration: 0.9,
          ease: 'power2.out',
          onUpdate: () => {
            speedText.textContent = `${Math.round(speedProxy.val).toLocaleString('en-US')} / s`;
          },
        },
        7.2
      )
      .to(altMovePaths, { opacity: 0.18, duration: 0.28 }, 7.6)
      .to(nonOptScoreEls, { opacity: 0.34, duration: 0.3 }, 7.6)
      .to([optHalo, optLabel], { opacity: 1, duration: 0.38 }, 7.65)
      .to(knightInner, { x: kBestCx - kStartCx, y: kBestCy - kStartCy, duration: 0.55, ease: 'power2.inOut' }, 7.7)
      .to(boardTargetRing, { opacity: 0.9, scale: 1, duration: 0.35, ease: 'back.out(1.7)' }, 8.1)
      // Stage 4: Anchor
      .to([closedWorldFrame, closedTag], { opacity: 1, duration: 0.45 }, 8.35)
      .to(anchor.group, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 8.45);

    if (heroTargetSq) mainTl.to(heroTargetSq, { opacity: 1, duration: 0.3 }, 1.15);
    if (targetSquareRect) mainTl.to(targetSquareRect, { opacity: 1, duration: 0.35 }, 7.65);
    buildScanPulse(mainTl, 7.2);

    ctx.trackAnim?.(mainTl);
    startIdle(8.9);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'board') {
        const pTl = gsap.timeline();
        pTl
          .set(stage1, { opacity: 1 }, 0)
          .fromTo(matchHeader, { opacity: 0 }, { opacity: 1, duration: 0.35 }, 0)
          .fromTo(dbCard, { opacity: 0, x: -24 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.06)
          .fromTo(heroBoardG, { opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1, duration: 0.48, ease: 'power3.out' }, 0.14)
          .fromTo(gkCard, { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out' }, 0.22)
          .to(heroMoveArc, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 0.9)
          .to(heroKnightInner, { x: hkTo.x - hkFrom.x, y: hkTo.y - hkFrom.y, duration: 0.55, ease: 'power2.inOut' }, 1.05)
          .to(capturedPawn, { opacity: 0, duration: 0.2 }, 1.45)
          .to(matchScoreG, { opacity: 1, duration: 0.35 }, 1.4);
        if (heroTargetSq) pTl.to(heroTargetSq, { opacity: 1, duration: 0.3 }, 1.35);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'closedWorld') {
        const pTl = gsap.timeline();
        pTl
          .to(stage1, { opacity: 0, y: -22, duration: 0.4, ease: 'power2.inOut' }, 0)
          .set(stage2, { opacity: 1 }, 0.32)
          .fromTo(stage2, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out', immediateRender: false }, 0.32)
          .to(sheetArrow, { strokeDashoffset: 0, duration: 0.38, ease: 'power2.out' }, 0.48)
          .to(expPly1Paths, { strokeDashoffset: 0, duration: 0.42, stagger: 0.04, ease: 'power2.out' }, 0.72)
          .to(expCount1, { opacity: 1, y: 0, duration: 0.28 }, 1.05)
          .to(expPly2Paths, { strokeDashoffset: 0, duration: 0.42, stagger: 0.015, ease: 'power2.out' }, 1.18)
          .to(expCount2, { opacity: 1, y: 0, duration: 0.28 }, 1.52)
          .to(expPly3Paths, { strokeDashoffset: 0, duration: 0.45, stagger: 0.006, ease: 'power2.out' }, 1.65)
          .to(expCount3, { opacity: 1, y: 0, duration: 0.28 }, 1.98)
          .to(scaleGroup, { opacity: 1, duration: 0.32 }, 2.05)
          .to([atomBar, gamesBar], { scaleX: 1, duration: 0.6, stagger: 0.16, ease: 'power3.out' }, 2.15);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'searchTree') {
        const pTl = gsap.timeline();
        pTl
          .to(stage2, { opacity: 0, y: -20, duration: 0.38, ease: 'power2.inOut' }, 0)
          .set(stage3, { opacity: 1 }, 0.32)
          .fromTo(stage3, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power2.out', immediateRender: false }, 0.32)
          .to(rulesCard, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' }, 0.36)
          .to(rulePills, { opacity: 1, y: 0, duration: 0.3, stagger: 0.07, ease: 'power2.out' }, 0.5)
          .to(formulaPill, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0.8)
          .to([boardToTreePath, rulesToTreePath], { strokeDashoffset: 0, duration: 0.36, ease: 'power2.out' }, 0.96)
          .to(fanRootDot, { opacity: 1, scale: 1, duration: 0.26, ease: 'back.out(2)' }, 1.14)
          .to([...altMovePaths, bestMoveBoardPath], { opacity: 0.85, duration: 0.35, stagger: 0.06 }, 1.2)
          .to(l1Paths, { strokeDashoffset: 0, duration: 0.48, stagger: 0.05, ease: 'power2.out' }, 1.25)
          .to(l1Nodes, { opacity: 1, duration: 0.22, stagger: 0.04 }, 1.58)
          .to(l2Paths, { strokeDashoffset: 0, duration: 0.45, stagger: 0.022, ease: 'power2.out' }, 1.7)
          .to(l2Nodes, { opacity: 1, duration: 0.2, stagger: 0.015 }, 2.02)
          .to(l3Stubs, { opacity: 1, duration: 0.26, stagger: 0.007 }, 2.12)
          .to(scoreEls, { opacity: 1, y: 0, duration: 0.26, stagger: 0.03 }, 2.08)
          .to(pruneMarks, { opacity: 1, scale: 1, duration: 0.26, stagger: 0.09, ease: 'back.out(2)' }, 2.42)
          .to(prunedBranches, { opacity: 0.24, duration: 0.38 }, 2.52);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'bestMove') {
        const pTl = gsap.timeline();
        speedProxy.val = 0;
        pTl
          .to(speedBadge, { opacity: 1, duration: 0.25 }, 0)
          .to(
            speedProxy,
            {
              val: 200_000_000,
              duration: 1.05,
              ease: 'power2.out',
              onUpdate: () => {
                speedText.textContent = `${Math.round(speedProxy.val).toLocaleString('en-US')} / s`;
              },
            },
            0.05
          )
          .to(altMovePaths, { opacity: 0.16, duration: 0.3 }, 0.35)
          .to(nonOptScoreEls, { opacity: 0.34, duration: 0.35 }, 0.35)
          .to([optHalo, optLabel], { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.55)
          .to(knightInner, { x: kBestCx - kStartCx, y: kBestCy - kStartCy, duration: 0.58, ease: 'power2.inOut' }, 0.62)
          .to(boardTargetRing, { opacity: 0.9, scale: 1, duration: 0.35, ease: 'back.out(1.7)' }, 1.08);
        if (targetSquareRect) {
          pTl.to(targetSquareRect, { opacity: 1, duration: 0.35 }, 0.55);
        }
        buildScanPulse(pTl, 0.12);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        startIdle(1.25);
        return pTl;
      }
      if (phase === 'anchor') {
        const pTl = gsap.timeline();
        pTl
          .to([closedWorldFrame, closedTag], { opacity: 1, duration: 0.5, ease: 'power2.out' }, 0)
          .to(anchor.group, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 0.12);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy: () => {
      killAll();
      dbClip.remove();
      gkClip.remove();
      root.remove();
    },
  };
}

export const s1DeepBlue: SlicePrototype = {
  id: 'ch01-b3-s1-deep-blue',
  beatCode: '1.3',
  order: 1,
  title: '1997 Deep Blue · Symbolic AI',
  subtitle: 'Crisp rules + strategic search fanning through millions of futures in a closed world.',
  cueIds: ['ch01-1.3-deep-blue'],
  variants: [
    {
      id: 'a',
      label: 'A · Chessboard & Search Fan',
      summary: 'Minimalist 4×4 board + Knight fanning horizontally into a 3-tier minimax tree.',
    },
    {
      id: 'b',
      label: 'B · Closed Grid → Symbolic Branching',
      summary: 'Centered closed-world medallion cascading downward into a symmetrical search fan.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
