import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { createSoftShadowDef, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';
import { drawZoneIcon } from './s1_setup_zones';

const { colors, fonts } = THEME;

// ── Variant A: Straddling Bridge Reveal -> Clean Chapter Close ───────────────

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, defs, uid, t } = ctx;
  const g = svgEl('g', {}, root);

  const shadowId = `s3a-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  // ── Act 1: GPS Bridge over the 5-zone rail ────────────────────────────────
  const act1Group = svgEl('g', {}, g);

  // Floating GPS pill centered at (960, 290)
  const gpsWrap = svgEl('g', { transform: 'translate(960, 290)' }, act1Group);
  const gpsInner = svgEl('g', { opacity: 0 }, gpsWrap);
  svgEl(
    'rect',
    {
      x: -260,
      y: -58,
      width: 520,
      height: 116,
      rx: 24,
      fill: '#FFFFFF',
      stroke: colors.orange,
      'stroke-width': 2.2,
      filter: `url(#${shadowId})`,
    },
    gpsInner
  );
  svgText(
    t('b1.zone.blurry', 'Blurry Boundary · Depends Under the Hood').toUpperCase(),
    {
      x: 0,
      y: -18,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
      'letter-spacing': '0.08em',
    },
    gpsInner
  );
  svgText(
    t('b1.card.gpsRouting', 'Live GPS traffic routing'),
    {
      x: 0,
      y: 26,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 32,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
    },
    gpsInner
  );

  // Two luminous bridge paths from GPS (960, 348) -> Not AI (360, 620) and ML (960, 620)
  const pathToNotAi = svgEl(
    'path',
    {
      d: 'M 830 348 C 680 460, 420 460, 360 612',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    act1Group
  );
  prepStrokeDraw(pathToNotAi);

  const pathToMl = svgEl(
    'path',
    {
      d: 'M 960 348 L 960 612',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    act1Group
  );
  prepStrokeDraw(pathToMl);

  // Mechanism labels on the two arches
  const leftArchWrap = svgEl('g', { transform: 'translate(535, 488)' }, act1Group);
  const leftArchInner = svgEl('g', { opacity: 0 }, leftArchWrap);
  svgEl(
    'rect',
    {
      x: -145,
      y: -22,
      width: 290,
      height: 44,
      rx: 22,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    leftArchInner
  );
  svgText(
    t('b1.payoff.shortestPath', 'Shortest-path math'),
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 16.5,
      'font-weight': 600,
    },
    leftArchInner
  );

  const rightArchWrap = svgEl('g', { transform: 'translate(1125, 488)' }, act1Group);
  const rightArchInner = svgEl('g', { opacity: 0 }, rightArchWrap);
  svgEl(
    'rect',
    {
      x: -145,
      y: -22,
      width: 290,
      height: 44,
      rx: 22,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.5,
    },
    rightArchInner
  );
  svgText(
    t('b1.payoff.trafficMl', 'ML traffic forecasting'),
    {
      x: 0,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.ui,
      'font-size': 16.5,
      'font-weight': 600,
    },
    rightArchInner
  );

  // Settled 5-zone horizontal rail at y = 665 (persists subtly into close)
  const railGroup = svgEl('g', {}, g);
  svgEl(
    'line',
    {
      x1: 300,
      y1: 665,
      x2: 1620,
      y2: 665,
      stroke: colors.border,
      'stroke-width': 2,
    },
    railGroup
  );

  const zoneNodes = [
    { x: 360, label: t('b1.zone.notAi', 'Not AI').split('·')[0].trim(), accent: colors.textPrimary, active: true },
    { x: 660, label: t('b1.zone.symbolic', 'Symbolic AI'), accent: colors.textMuted, active: false },
    { x: 960, label: t('b1.zone.ml', 'Machine Learning'), accent: colors.cobalt, active: true },
    { x: 1260, label: t('b1.zone.dl', 'Deep Learning'), accent: colors.violet, active: false },
    { x: 1560, label: t('b1.zone.genai', 'Generative AI'), accent: colors.teal, active: false },
  ];

  const railNodeInners: SVGGElement[] = [];
  zoneNodes.forEach((n) => {
    const w = svgEl('g', { transform: `translate(${n.x}, 665)` }, railGroup);
    const inner = svgEl('g', { opacity: n.active ? 1 : 0.45 }, w);
    railNodeInners.push(inner);

    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: n.active ? 16 : 10,
        fill: '#FFFFFF',
        stroke: n.accent,
        'stroke-width': n.active ? 3.5 : 2,
      },
      inner
    );
    svgText(
      n.label,
      {
        x: 0,
        y: 44,
        'text-anchor': 'middle',
        fill: n.active ? n.accent : colors.textSubtle,
        'font-family': fonts.display,
        'font-size': n.active ? 22 : 17,
        'font-weight': n.active ? 700 : 600,
      },
      inner
    );
  });

  // Act 1 summary line at y = 805
  const summaryWrap = svgEl('g', { transform: 'translate(960, 805)' }, act1Group);
  const summaryInner = svgEl('g', { opacity: 0 }, summaryWrap);
  svgText(
    t('b1.card.gpsRouting.summary', "Blurry boundary: usefulness alone doesn't make something AI—the mechanism under the hood decides."),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 500,
    },
    summaryInner
  );

  // ── Act 2: Quiet, Memorable Chapter 1 Closing Frame ───────────────────────
  const closeWrap = svgEl('g', { transform: 'translate(960, 445)' }, g);
  const closeInner = svgEl('g', { opacity: 0 }, closeWrap);

  svgText(
    t('b1.close.badge', 'CHAPTER 01 · COMPLETE'),
    {
      x: 0,
      y: -86,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 700,
      'letter-spacing': '0.16em',
    },
    closeInner
  );
  svgText(
    t('b1.close.headline', "Look past the label."),
    {
      x: 0,
      y: -12,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 62,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    closeInner
  );
  svgText(
    t('b1.close.subline', "Ask what's actually running under the hood."),
    {
      x: 0,
      y: 56,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 28,
      'font-weight': 500,
      'letter-spacing': '-0.01em',
    },
    closeInner
  );

  let tl: gsap.core.Timeline | null = null;

  const replay = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-3.1-curveball-landing'));

    gsap.set(act1Group, { opacity: 1 });
    gsap.set(gpsInner, { opacity: 0, y: 20 });
    gsap.set(pathToNotAi, { strokeDashoffset: pathToNotAi.getTotalLength() });
    gsap.set(pathToMl, { strokeDashoffset: pathToMl.getTotalLength() });
    gsap.set([leftArchInner, rightArchInner], { opacity: 0, scale: 0.94, transformOrigin: '0px 0px' });
    gsap.set(summaryInner, { opacity: 0, y: 12 });
    gsap.set(closeInner, { opacity: 0, y: 22 });
    gsap.set(railGroup, { opacity: 1, y: 0 });
    railNodeInners.forEach((el, idx) => {
      gsap.set(el, { opacity: idx === 0 || idx === 2 ? 1 : 0.42 });
    });

    tl = gsap.timeline();
    tl.to(gpsInner, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' })
      .to(pathToNotAi, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, '-=0.1')
      .to(pathToMl, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, '-=0.45')
      .to([leftArchInner, rightArchInner], { opacity: 1, scale: 1, duration: 0.42, stagger: 0.12, ease: 'back.out(1.4)' }, '-=0.2')
      .to(summaryInner, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, '-=0.1')
      // Hold for reading, then transition cleanly to Chapter 1 close
      .to(act1Group, { opacity: 0, duration: 0.7, ease: 'power2.inOut' }, '+=2.2')
      .add(() => ctx.setCaption(ctx.getCueText('ch01-3.1-chapter-close')))
      .to(railGroup, { y: 120, opacity: 0.85, duration: 0.75, ease: 'power3.inOut' }, '-=0.6')
      .to(railNodeInners, { opacity: 0.9, duration: 0.5 }, '-=0.5')
      .to(closeInner, { opacity: 1, y: 0, duration: 0.75, ease: 'power3.out' }, '-=0.35');
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      g.remove();
    },
  };
}

// ── Variant B: Dual Under-the-Hood Split -> Horizon Close ────────────────────

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, defs, uid, t } = ctx;
  const g = svgEl('g', {}, root);

  const shadowId = `s3b-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  const splitAct = svgEl('g', {}, g);

  // Top center Consumer GPS Map Screen HUD ("Same exterior")
  const topWrap = svgEl('g', { transform: 'translate(960, 198)' }, splitAct);
  const topInner = svgEl('g', { opacity: 0 }, topWrap);
  svgEl(
    'rect',
    {
      x: -365,
      y: -66,
      width: 730,
      height: 132,
      rx: 22,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
      filter: `url(#${shadowId})`,
    },
    topInner
  );

  // Miniature consumer GPS navigation viewport on the left of the HUD card
  const miniMapG = svgEl('g', { transform: 'translate(-234, 0)' }, topInner);
  svgEl(
    'rect',
    {
      x: -112,
      y: -48,
      width: 224,
      height: 96,
      rx: 13,
      fill: '#F8F9FB',
      stroke: colors.border,
      'stroke-width': 1.4,
    },
    miniMapG
  );
  // Subtle street grid lines inside mini GPS screen
  for (const gx of [-62, -8, 48]) {
    svgEl(
      'line',
      { x1: gx, y1: -46, x2: gx, y2: 46, stroke: '#EAEAEF', 'stroke-width': 1.2 },
      miniMapG
    );
  }
  for (const gy of [-16, 18]) {
    svgEl(
      'line',
      { x1: -110, y1: gy, x2: 110, y2: gy, stroke: '#EAEAEF', 'stroke-width': 1.2 },
      miniMapG
    );
  }
  // Consumer route polyline + warm traffic segment
  svgEl(
    'path',
    {
      d: 'M -82 24 L -32 24 L -8 -16 L 48 -16 L 78 -24',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    miniMapG
  );
  svgEl(
    'path',
    {
      d: 'M -8 -16 L 48 -16',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 4,
      'stroke-linecap': 'round',
    },
    miniMapG
  );
  // Origin dot + destination pin
  svgEl(
    'circle',
    { cx: -82, cy: 24, r: 5.2, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 2 },
    miniMapG
  );
  svgEl(
    'path',
    {
      d: 'M 78 -37 C 82 -37 85 -34 85 -30 C 85 -25.5 78 -20 78 -20 C 78 -20 71 -25.5 71 -30 C 71 -34 74 -37 78 -37 Z',
      fill: colors.orange,
    },
    miniMapG
  );
  svgEl('circle', { cx: 78, cy: -30, r: 2.2, fill: '#FFFFFF' }, miniMapG);
  // Crisp ETA chip inside mini GPS screen
  svgEl(
    'rect',
    { x: 46, y: 18, width: 56, height: 20, rx: 10, fill: '#FFFFFF', stroke: colors.border, 'stroke-width': 1 },
    miniMapG
  );
  svgText(
    '18 min',
    {
      x: 74,
      y: 31.5,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 10.5,
      'font-weight': 700,
    },
    miniMapG
  );

  // Right side of HUD card: kicker + title
  svgText(
    t('b1.payoff.sameExterior', 'SAME EXTERIOR'),
    {
      x: -96,
      y: -14,
      'text-anchor': 'start',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
      'letter-spacing': '0.14em',
    },
    topInner
  );
  svgText(
    t('b1.card.gpsRouting', 'Live GPS traffic routing'),
    {
      x: -96,
      y: 26,
      'text-anchor': 'start',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 33,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    topInner
  );

  // Split-open connector branches from consumer GPS HUD down to the two underlying engines
  const splitLeftPath = svgEl(
    'path',
    {
      d: 'M 860 264 C 860 314, 560 302, 560 354',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.7,
    },
    splitAct
  );
  prepStrokeDraw(splitLeftPath);

  const splitRightPath = svgEl(
    'path',
    {
      d: 'M 1060 264 C 1060 314, 1360 302, 1360 354',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      opacity: 0.8,
    },
    splitAct
  );
  prepStrokeDraw(splitRightPath);

  // Left Under-the-Hood Panel: Not AI (Weighted Road-Graph Shortest-Path Math) at (560, 548)
  const leftWrap = svgEl('g', { transform: 'translate(560, 548)' }, splitAct);
  const leftInner = svgEl('g', { opacity: 0 }, leftWrap);
  svgEl(
    'rect',
    {
      x: -310,
      y: -194,
      width: 620,
      height: 388,
      rx: 24,
      fill: '#FAFAFC',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      filter: `url(#${shadowId})`,
    },
    leftInner
  );
  const leftGlyphWrap = svgEl('g', { transform: 'translate(-250, -142)' }, leftInner);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 20, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.5 },
    leftGlyphWrap
  );
  const leftGlyphIcon = svgEl('g', { transform: 'scale(0.62)' }, leftGlyphWrap);
  drawZoneIcon(leftGlyphIcon, 'not-ai', colors.textMuted);

  svgText(
    t('b1.zone.notAi', 'Not AI · Ordinary Software'),
    {
      x: -216,
      y: -134,
      'text-anchor': 'start',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 24,
      'font-weight': 700,
    },
    leftInner
  );

  // Weighted road graph (Dijkstra / A* style shortest-path trace)
  const graphG = svgEl('g', { transform: 'translate(0, -6)' }, leftInner);
  const altEdges: [string, number, number, string][] = [
    ['M -205 18 L -38 72', -126, 62, '9m'],
    ['M -38 72 L 205 18', 92, 62, '7m'],
    ['M -62 -60 L -38 72', -68, 12, '6m'],
    ['M -38 72 L 72 -32', 32, 32, '5m'],
  ];
  for (const [d, wx, wy, wLbl] of altEdges) {
    svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: colors.borderStrong,
        'stroke-width': 2.2,
        'stroke-dasharray': '6 6',
      },
      graphG
    );
    svgText(
      wLbl,
      {
        x: wx,
        y: wy,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 12.5,
        'font-weight': 600,
      },
      graphG
    );
  }

  const bestRoad = svgEl(
    'path',
    {
      d: 'M -205 18 L -62 -60 L 72 -32 L 205 18',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 3.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    graphG
  );
  prepStrokeDraw(bestRoad);

  // Winning edge-weight pills (reveal along with shortest-path trace)
  const bestWeightsG = svgEl('g', { opacity: 0 }, graphG);
  for (const [wx, wy, wLbl] of [
    [-136, -34, '4m'],
    [6, -60, '5m'],
    [144, -20, '3m'],
  ] as const) {
    svgEl(
      'rect',
      {
        x: wx - 19,
        y: wy - 11,
        width: 38,
        height: 22,
        rx: 11,
        fill: '#111114',
      },
      bestWeightsG
    );
    svgText(
      wLbl,
      {
        x: wx,
        y: wy + 4,
        'text-anchor': 'middle',
        fill: '#FFFFFF',
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 700,
      },
      bestWeightsG
    );
  }

  // Graph nodes (A, B, E, C on shortest path; D alternate)
  for (const [cx, cy, lbl, isBest] of [
    [-205, 18, 'A', true],
    [-62, -60, 'B', true],
    [72, -32, 'E', true],
    [205, 18, 'C', true],
    [-38, 72, 'D', false],
  ] as const) {
    svgEl(
      'circle',
      {
        cx,
        cy,
        r: isBest ? 16.5 : 13.5,
        fill: '#FFFFFF',
        stroke: isBest ? colors.textPrimary : colors.borderStrong,
        'stroke-width': isBest ? 2.5 : 1.8,
      },
      graphG
    );
    svgText(
      lbl,
      {
        x: cx,
        y: cy + 5,
        'text-anchor': 'middle',
        fill: isBest ? colors.textPrimary : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': isBest ? 13.5 : 12,
        'font-weight': 700,
      },
      graphG
    );
  }

  // Subtle total-cost pill under C (4 + 5 + 3 = 12m)
  svgEl(
    'rect',
    {
      x: 162,
      y: 44,
      width: 86,
      height: 22,
      rx: 11,
      fill: '#EAEAEF',
    },
    bestWeightsG
  );
  svgText(
    'Σ = 12m',
    {
      x: 205,
      y: 59,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 700,
    },
    bestWeightsG
  );

  svgText(
    t('b1.payoff.notAiSub', 'Deterministic shortest-path math over live road speeds'),
    {
      x: 0,
      y: 142,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 500,
    },
    leftInner
  );

  // Right Under-the-Hood Panel: Machine Learning (Traffic-Density & Congestion Forecast) at (1360, 548)
  const rightWrap = svgEl('g', { transform: 'translate(1360, 548)' }, splitAct);
  const rightInner = svgEl('g', { opacity: 0 }, rightWrap);
  svgEl(
    'rect',
    {
      x: -310,
      y: -194,
      width: 620,
      height: 388,
      rx: 24,
      fill: '#FFFFFF',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      filter: `url(#${shadowId})`,
    },
    rightInner
  );
  const rightGlyphWrap = svgEl('g', { transform: 'translate(-250, -142)' }, rightInner);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 20, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.5 },
    rightGlyphWrap
  );
  const rightGlyphIcon = svgEl('g', { transform: 'scale(0.62)' }, rightGlyphWrap);
  drawZoneIcon(rightGlyphIcon, 'ml', colors.cobalt);

  svgText(
    t('b1.zone.ml', 'Machine Learning'),
    {
      x: -216,
      y: -134,
      'text-anchor': 'start',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 24,
      'font-weight': 700,
    },
    rightInner
  );

  // Traffic-density heat & forecasting chart
  const chartG = svgEl('g', { transform: 'translate(0, -4)' }, rightInner);
  // Subtle horizontal gridlines
  for (const gy of [-66, -24, 18, 60]) {
    svgEl(
      'line',
      {
        x1: -206,
        y1: gy,
        x2: 206,
        y2: gy,
        stroke: gy === 60 ? colors.borderStrong : colors.gridLine,
        'stroke-width': gy === 60 ? 1.5 : 1.1,
      },
      chartG
    );
  }
  // Time axis labels (universal 24h clock)
  for (const [tx, tLbl] of [
    [-190, '16:00'],
    [-20, '17:00'],
    [108, '18:00'],
    [194, '19:00'],
  ] as const) {
    svgText(
      tLbl,
      {
        x: tx,
        y: 80,
        'text-anchor': 'middle',
        fill: tx === -20 ? colors.textPrimary : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': tx === -20 ? 700 : 500,
      },
      chartG
    );
  }

  // Rush-hour congestion heat band (right of 17:00)
  const heatBand = svgEl(
    'rect',
    {
      x: 34,
      y: -76,
      width: 146,
      height: 66,
      rx: 10,
      fill: colors.orangeSoft,
      opacity: 0,
    },
    chartG
  );

  // Historical past-day scatter points (showing learned rush-hour pattern)
  const histDotsG = svgEl('g', { opacity: 0.45 }, chartG);
  for (const [dx, dy] of [
    [-182, 46],
    [-148, 38],
    [-112, 44],
    [-76, 30],
    [-44, 26],
    [14, 10],
    [52, -22],
    [84, -44],
    [104, -52],
    [122, -62],
    [146, -40],
    [172, -32],
    [194, -18],
  ]) {
    svgEl('circle', { cx: dx, cy: dy, r: 2.7, fill: colors.cobalt }, histDotsG);
  }

  // Vertical dashed live-now divider at x = -20 (17:00)
  svgEl(
    'line',
    {
      x1: -20,
      y1: -76,
      x2: -20,
      y2: 60,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-dasharray': '5 5',
    },
    chartG
  );

  // Forecast uncertainty band (fans out to the right of x = -20)
  const forecastBand = svgEl(
    'path',
    {
      d: 'M -20 20 C 30 6, 70 -72, 114 -74 C 156 -76, 178 -44, 204 -36 L 204 -2 C 176 -8, 152 -24, 114 -26 C 68 -28, 30 34, -20 24 Z',
      fill: colors.cobaltSoft,
      opacity: 0,
    },
    chartG
  );

  // Observed + predicted traffic density curve
  const forecastCurve = svgEl(
    'path',
    {
      d: 'M -198 46 C -140 42, -88 34, -20 22 C 32 14, 68 -52, 114 -52 C 154 -52, 178 -26, 204 -18',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
    },
    chartG
  );
  prepStrokeDraw(forecastCurve);

  // Live divider dot at (-20, 22) and predicted peak callout at (114, -52)
  const forecastCalloutsG = svgEl('g', { opacity: 0 }, chartG);
  svgEl(
    'circle',
    { cx: -20, cy: 22, r: 5.5, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.6 },
    forecastCalloutsG
  );
  svgEl(
    'circle',
    { cx: 114, cy: -52, r: 10, fill: '#FFF7ED', stroke: colors.orange, 'stroke-width': 1.8, opacity: 0.85 },
    forecastCalloutsG
  );
  svgEl('circle', { cx: 114, cy: -52, r: 4.2, fill: colors.orange }, forecastCalloutsG);
  svgEl(
    'rect',
    { x: 128, y: -65, width: 52, height: 22, rx: 11, fill: '#FFF7ED', stroke: colors.orange, 'stroke-width': 1.4 },
    forecastCalloutsG
  );
  svgText(
    '+14m',
    {
      x: 154,
      y: -50,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 12,
      'font-weight': 700,
    },
    forecastCalloutsG
  );

  svgText(
    t('b1.payoff.mlSub', 'Learns rush-hour patterns to forecast future delays'),
    {
      x: 0,
      y: 142,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 500,
    },
    rightInner
  );

  // Center connector pill ("↔") at (960, 548)
  const plusWrap = svgEl('g', { transform: 'translate(960, 548)' }, splitAct);
  const plusInner = svgEl('g', { opacity: 0 }, plusWrap);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 28, fill: '#FFF7ED', stroke: colors.orange, 'stroke-width': 2 },
    plusInner
  );
  svgText(
    '↔',
    {
      x: 0,
      y: 9,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 26,
      'font-weight': 700,
    },
    plusInner
  );

  // Bottom verdict line
  const verdictWrap = svgEl('g', { transform: 'translate(960, 818)' }, splitAct);
  const verdictInner = svgEl('g', { opacity: 0 }, verdictWrap);
  svgText(
    t('b1.card.gpsRouting.summary', "Blurry boundary: usefulness alone doesn't make something AI—the mechanism under the hood decides."),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    verdictInner
  );

  // ── Act 2: Clean Horizon Close + Chapter 2 Learning-in-Motion Preview ─────
  const horizonWrap = svgEl('g', { transform: 'translate(960, 420)' }, g);
  const horizonInner = svgEl('g', { opacity: 0 }, horizonWrap);

  svgText(
    t('b1.close.badge', 'CHAPTER 01 · COMPLETE'),
    {
      x: 0,
      y: -116,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 700,
      'letter-spacing': '0.16em',
    },
    horizonInner
  );
  svgText(
    t('b1.close.headline', 'Look past the label.'),
    {
      x: 0,
      y: -44,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 56,
      'font-weight': 700,
      'letter-spacing': '-0.03em',
    },
    horizonInner
  );
  svgText(
    t('b1.close.subline', "Ask what's actually running under the hood."),
    {
      x: 0,
      y: 20,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 26,
      'font-weight': 500,
    },
    horizonInner
  );

  const horizonLine = svgEl(
    'line',
    {
      x1: -360,
      y1: 70,
      x2: 360,
      y2: 70,
      stroke: colors.teal,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    horizonInner
  );
  prepStrokeDraw(horizonLine);

  // Purely pictorial preview of learning in motion (data points + adapting boundary settling into place)
  const learnWrap = svgEl('g', { transform: 'translate(0, 224)' }, horizonInner);
  const learnInner = svgEl('g', { opacity: 0 }, learnWrap);
  // Subtle whisper-light coordinate frame
  svgEl(
    'rect',
    {
      x: -240,
      y: -88,
      width: 480,
      height: 176,
      rx: 18,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.3,
    },
    learnInner
  );
  svgEl('line', { x1: -206, y1: 64, x2: 206, y2: 64, stroke: colors.border, 'stroke-width': 1.2 }, learnInner);
  svgEl('line', { x1: -206, y1: -64, x2: -206, y2: 64, stroke: colors.border, 'stroke-width': 1.2 }, learnInner);

  // Initial off-angle guess (faint dashed ghost line)
  const guessBoundary = svgEl(
    'line',
    {
      x1: -175,
      y1: -22,
      x2: 175,
      y2: 26,
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      'stroke-dasharray': '6 6',
      opacity: 0,
    },
    learnInner
  );

  // Adapting boundary wrapper (rotates smoothly from off-angle guess into clean separator)
  const boundaryPivot = svgEl('g', { transform: 'translate(0, 0)' }, learnInner);
  const boundaryAnimG = svgEl('g', {}, boundaryPivot);
  const marginBand = svgEl(
    'rect',
    {
      x: -165,
      y: -16,
      width: 330,
      height: 32,
      rx: 16,
      fill: colors.tealSoft,
      opacity: 0,
    },
    boundaryAnimG
  );
  const adaptedBoundary = svgEl(
    'line',
    {
      x1: -168,
      y1: 0,
      x2: 168,
      y2: 0,
      stroke: colors.teal,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    boundaryAnimG
  );
  prepStrokeDraw(adaptedBoundary);

  // Two semantic data clusters (cobalt upper-left, warm orange lower-right)
  const learnDots: SVGCircleElement[] = [];
  const clusterA: [number, number][] = [
    [-154, -44],
    [-118, -52],
    [-132, -16],
    [-82, -36],
    [-52, -56],
    [-34, -22],
    [16, -50],
  ];
  const clusterB: [number, number][] = [
    [-18, 46],
    [28, 22],
    [58, 48],
    [94, 18],
    [122, 42],
    [152, 8],
    [164, 38],
  ];
  for (const [cx, cy] of clusterA) {
    learnDots.push(
      svgEl(
        'circle',
        { cx, cy, r: 6.2, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0 },
        learnInner
      )
    );
  }
  for (const [cx, cy] of clusterB) {
    learnDots.push(
      svgEl(
        'circle',
        { cx, cy, r: 6.2, fill: colors.orange, stroke: '#FFFFFF', 'stroke-width': 1.8, opacity: 0 },
        learnInner
      )
    );
  }

  let tl: gsap.core.Timeline | null = null;
  let closeTl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    closeTl?.kill();
    tl = null;
    closeTl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(g.querySelectorAll('*'));
  };

  const resetVisuals = (showHeaderBase: boolean) => {
    gsap.set(splitAct, { opacity: 1 });
    gsap.set(topInner, { opacity: showHeaderBase ? 1 : 0, y: showHeaderBase ? 0 : 16 });
    gsap.set(splitLeftPath, { strokeDashoffset: splitLeftPath.getTotalLength() });
    gsap.set(splitRightPath, { strokeDashoffset: splitRightPath.getTotalLength() });
    gsap.set(leftInner, { opacity: 0, x: -24 });
    gsap.set(rightInner, { opacity: 0, x: 24 });
    gsap.set(bestRoad, { strokeDashoffset: bestRoad.getTotalLength() });
    gsap.set(bestWeightsG, { opacity: 0 });
    gsap.set(heatBand, { opacity: 0 });
    gsap.set(forecastBand, { opacity: 0 });
    gsap.set(forecastCurve, { strokeDashoffset: forecastCurve.getTotalLength() });
    gsap.set(forecastCalloutsG, { opacity: 0 });
    gsap.set(plusInner, { opacity: 0, scale: 0.7, transformOrigin: '0px 0px' });
    gsap.set(verdictInner, { opacity: 0, y: 12 });
    gsap.set(horizonInner, { opacity: 0, y: 16 });
    gsap.set(horizonLine, { strokeDashoffset: horizonLine.getTotalLength() });
    gsap.set(learnInner, { opacity: 0, y: 14 });
    gsap.set(learnDots, { opacity: 0, scale: 0.5, transformOrigin: 'center center' });
    gsap.set(guessBoundary, { opacity: 0 });
    gsap.set(boundaryAnimG, { rotation: 8, transformOrigin: '0px 0px' });
    gsap.set(adaptedBoundary, { strokeDashoffset: adaptedBoundary.getTotalLength() });
    gsap.set(marginBand, { opacity: 0 });
  };

  const animateHorizonLearning = (targetTl: gsap.core.Timeline, startAt: number) => {
    targetTl
      .to(horizonLine, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, startAt)
      .to(learnInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, startAt + 0.2)
      .to(
        learnDots,
        { opacity: 1, scale: 1, duration: 0.35, stagger: 0.025, ease: 'back.out(1.6)' },
        startAt + 0.32
      )
      .to(guessBoundary, { opacity: 0.75, duration: 0.3, ease: 'power2.out' }, startAt + 0.45)
      .to(adaptedBoundary, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut' }, startAt + 0.55)
      .to(boundaryAnimG, { rotation: -21, duration: 0.85, ease: 'power3.inOut' }, startAt + 0.85)
      .to(marginBand, { opacity: 1, duration: 0.45, ease: 'power2.out' }, startAt + 1.15)
      .to(guessBoundary, { opacity: 0.28, duration: 0.45, ease: 'power2.out' }, startAt + 1.15);
  };

  const playClosePhase = () => {
    closeTl?.kill();
    closeTl = gsap.timeline();
    closeTl
      .to(splitAct, { opacity: 0, duration: 0.65, ease: 'power2.inOut' }, 0)
      .to(horizonInner, { opacity: 1, y: 0, duration: 0.65, ease: 'power3.out' }, 0.35);
    animateHorizonLearning(closeTl, 0.55);
    ctx.trackAnim?.(closeTl);
    return closeTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-3.1-curveball-landing'));
    resetVisuals(false);

    tl = gsap.timeline();
    tl.to(topInner, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' })
      .to([splitLeftPath, splitRightPath], { strokeDashoffset: 0, duration: 0.45, stagger: 0.1, ease: 'power2.inOut' }, '-=0.15')
      .to([leftInner, rightInner], { opacity: 1, x: 0, duration: 0.55, stagger: 0.14, ease: 'power3.out' }, '-=0.25')
      .to(bestRoad, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, '-=0.25')
      .to(bestWeightsG, { opacity: 1, duration: 0.35, ease: 'power2.out' }, '-=0.25')
      .to(forecastCurve, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, '-=0.55')
      .to([forecastBand, heatBand, forecastCalloutsG], { opacity: 1, duration: 0.4, ease: 'power2.out' }, '-=0.3')
      .to(plusInner, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.6)' }, '-=0.2')
      .to(verdictInner, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, '-=0.1');
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.add(() => {
        ctx.setCaption(ctx.getCueText('ch01-3.1-chapter-close'));
        playClosePhase();
      }, '+=2.2');
    }
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'header') {
        const pTl = gsap.timeline();
        pTl.fromTo(topInner, { opacity: 0.35, y: 12 }, { opacity: 1, y: 0, duration: 0.48, ease: 'power3.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'notAiPanel') {
        const pTl = gsap.timeline();
        pTl
          .to(splitLeftPath, { strokeDashoffset: 0, duration: 0.38, ease: 'power2.inOut' }, 0)
          .to(leftInner, { opacity: 1, x: 0, duration: 0.52, ease: 'power3.out' }, 0.14)
          .to(bestRoad, { strokeDashoffset: 0, duration: 0.62, ease: 'power2.inOut' }, 0.36)
          .to(bestWeightsG, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.68);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'mlPanel') {
        const pTl = gsap.timeline();
        pTl
          .to(splitRightPath, { strokeDashoffset: 0, duration: 0.38, ease: 'power2.inOut' }, 0)
          .to(rightInner, { opacity: 1, x: 0, duration: 0.52, ease: 'power3.out' }, 0.14)
          .to(forecastCurve, { strokeDashoffset: 0, duration: 0.62, ease: 'power2.inOut' }, 0.36)
          .to([forecastBand, heatBand, forecastCalloutsG], { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.62);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'bridge') {
        const pTl = gsap.timeline();
        pTl.to(plusInner, { opacity: 1, scale: 1, duration: 0.38, ease: 'back.out(1.6)' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'verdict') {
        const pTl = gsap.timeline();
        pTl.to(verdictInner, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'close') {
        const pTl = gsap.timeline();
        pTl
          .to(splitAct, { opacity: 0, duration: 0.55, ease: 'power2.inOut' }, 0)
          .to(horizonInner, { opacity: 1, y: 0, duration: 0.62, ease: 'power3.out' }, 0.32);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'horizon') {
        const pTl = gsap.timeline();
        animateHorizonLearning(pTl, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      killAll();
      defs.querySelector(`#${shadowId}`)?.remove();
      g.remove();
    },
  };
}

export const s3GpsPayoffClose: SlicePrototype = {
  id: 'ch01-b31-s3-gps-payoff-close',
  beatCode: '3.1',
  order: 3,
  title: 'GPS Payoff & Chapter 1 Close',
  subtitle: 'Live GPS straddling Not AI <-> ML ("look under the hood") leading into the Chapter 1 close.',
  cueIds: ['ch01-3.1-curveball-landing', 'ch01-3.1-chapter-close'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Straddling Bridge -> Close',
      summary: 'GPS pill bridges Not AI and ML on the 5-zone rail, then settles into a clean close.',
    },
    {
      id: 'b',
      label: 'B · Under-the-Hood Split -> Horizon',
      summary: 'Side-by-side X-ray of shortest-path math vs. ML forecast dissolving into a horizon close.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
