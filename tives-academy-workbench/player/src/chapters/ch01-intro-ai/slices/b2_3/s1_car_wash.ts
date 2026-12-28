import gsap from 'gsap';
import llmCaptures from '../../../../../../content/ch01-intro-ai/data/llm-captures.json';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;
const CUE_ID = 'ch01-2.3-car-wash';

const probe = llmCaptures.beat23_fluency_vs_understanding.probes.familiarPatternTrap;
const walkingStep = probe.steps.find((s) => s.token === ' walking') ?? probe.steps[14];

const TOP_CANDIDATES = walkingStep.top.map((item) => ({
  token: item.token,
  prob: item.prob,
  pct: `${(item.prob * 100).toFixed(1)}%`,
}));

// ── Minimalist Architectural Vignette (House + Stranded Car + 50m Road + Car Wash) ──

interface RoadVignetteRefs {
  root: SVGGElement;
  roadLine: SVGLineElement;
  dimGroup: SVGGElement;
  houseGroup: SVGGElement;
  carGroup: SVGGElement;
  carStrandedRing: SVGRectElement;
  washGroup: SVGGElement;
  emptyBayCar: SVGGElement;
  walkerAnchor: SVGGElement;
  walkerInner: SVGGElement;
  walkerBody: SVGGElement;
  walkTrailClipRect: SVGRectElement;
  strandedTetherGroup: SVGGElement;
  strandedTetherClipRect: SVGRectElement;
  tetherBadge: SVGGElement;
  questionMark: SVGGElement;
  droplets: SVGCircleElement[];
  sparkles: SVGPathElement[];
}

function drawRoadVignette(
  parent: Element,
  y: number,
  leftX = 340,
  rightX = 1540,
  labels: { home: string; dist: string; wash: string; stranded: string },
  uid = 'cw'
): RoadVignetteRefs {
  const root = svgEl('g', { class: 'car-wash-vignette' }, parent);

  // Scoped clipPaths for crisp dashed-path reveals (never mutates strokeDasharray)
  const localDefs = svgEl('defs', {}, root);
  const trailClipId = `${uid}-walk-trail-clip`;
  const trailClip = svgEl('clipPath', { id: trailClipId }, localDefs);
  const walkTrailClipRect = svgEl(
    'rect',
    { x: leftX + 20, y: y - 24, width: 0, height: 34 },
    trailClip
  );

  const tetherClipId = `${uid}-tether-clip`;
  const tetherClip = svgEl('clipPath', { id: tetherClipId }, localDefs);
  const strandedTetherClipRect = svgEl(
    'rect',
    { x: leftX + 90, y: y - 150, width: 0, height: 155 },
    tetherClip
  );

  // Subtle ground hairline
  const roadLine = svgEl(
    'line',
    {
      x1: leftX - 40,
      y1: y,
      x2: rightX + 40,
      y2: y,
      stroke: colors.borderStrong,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    root
  );

  // Dotted cobalt walking trail revealed behind the walker
  svgEl(
    'line',
    {
      x1: leftX + 28,
      y1: y - 7,
      x2: rightX - 58,
      y2: y - 7,
      stroke: colors.cobalt,
      'stroke-width': 2.4,
      'stroke-dasharray': '5 8',
      'stroke-linecap': 'round',
      opacity: 0.55,
      'clip-path': `url(#${trailClipId})`,
    },
    root
  );

  // 50m dimension indicator below the road
  const dimGroup = svgEl('g', { opacity: 0 }, root);
  const midX = (leftX + rightX) / 2;
  svgEl(
    'line',
    {
      x1: leftX + 75,
      y1: y + 34,
      x2: midX - 48,
      y2: y + 34,
      stroke: colors.textSubtle,
      'stroke-width': 1.4,
      'stroke-dasharray': '4 5',
    },
    dimGroup
  );
  svgEl(
    'line',
    {
      x1: midX + 48,
      y1: y + 34,
      x2: rightX - 75,
      y2: y + 34,
      stroke: colors.textSubtle,
      'stroke-width': 1.4,
      'stroke-dasharray': '4 5',
    },
    dimGroup
  );
  svgText(
    labels.dist,
    {
      x: midX,
      y: y + 40,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    dimGroup
  );

  // House (leftX - 18)
  const houseAnchor = svgEl('g', { transform: `translate(${leftX - 24}, ${y})` }, root);
  const houseGroup = svgEl('g', {}, houseAnchor);
  svgEl(
    'path',
    {
      d: 'M -34 0 L -34 -42 L 0 -68 L 34 -42 L 34 0',
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    houseGroup
  );
  svgEl(
    'rect',
    {
      x: -10,
      y: -26,
      width: 20,
      height: 26,
      rx: 2,
      fill: colors.surface,
      stroke: colors.borderStrong,
      'stroke-width': 1.6,
    },
    houseGroup
  );
  svgText(
    labels.home,
    {
      x: 0,
      y: 28,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    houseGroup
  );

  // Minimalist Car parked beside house (leftX + 76)
  const carAnchor = svgEl('g', { transform: `translate(${leftX + 78}, ${y})` }, root);
  const carGroup = svgEl('g', {}, carAnchor);
  // Subtle rose dashed highlight box around stranded car (revealed on punchline)
  const carStrandedRing = svgEl(
    'rect',
    {
      x: -48,
      y: -44,
      width: 98,
      height: 50,
      rx: 12,
      fill: colors.roseSoft,
      stroke: colors.rose,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 4',
      opacity: 0,
    },
    carGroup
  );
  svgEl(
    'path',
    {
      d: 'M -36 -8 L -32 -22 L -16 -34 L 14 -34 L 28 -22 L 38 -20 L 40 -8 Z',
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
      'stroke-linejoin': 'round',
    },
    carGroup
  );
  // Subtle cabin window
  svgEl(
    'path',
    {
      d: 'M -13 -30 L 11 -30 L 22 -21 L -24 -21 Z',
      fill: colors.surface,
      stroke: colors.borderStrong,
      'stroke-width': 1.2,
    },
    carGroup
  );
  // Tiny subtle dirt/dust specks on the car body so it visibly needs washing
  for (const [mx, my, mr] of [
    [-25, -14, 1.7],
    [-10, -13, 1.4],
    [7, -15, 1.7],
    [26, -13, 1.5],
  ]) {
    svgEl('circle', { cx: mx, cy: my, r: mr, fill: colors.textSubtle, opacity: 0.65 }, carGroup);
  }
  // Wheels
  svgEl('circle', { cx: -20, cy: -6, r: 7, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.4 }, carGroup);
  svgEl('circle', { cx: 20, cy: -6, r: 7, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.4 }, carGroup);

  // Quiet "?" + stranded label above the car
  const qAnchor = svgEl('g', { transform: `translate(2, -56)` }, carGroup);
  const questionMark = svgEl('g', { opacity: 0 }, qAnchor);
  svgEl(
    'rect',
    {
      x: -72,
      y: -26,
      width: 144,
      height: 30,
      rx: 15,
      fill: colors.roseSoft,
      stroke: colors.rose,
      'stroke-width': 1.4,
    },
    questionMark
  );
  svgText(
    labels.stranded,
    {
      x: 0,
      y: -6,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
    },
    questionMark
  );

  // Car Wash Arch (rightX)
  const washAnchor = svgEl('g', { transform: `translate(${rightX}, ${y})` }, root);
  const washGroup = svgEl('g', {}, washAnchor);
  svgEl(
    'path',
    {
      d: 'M -44 0 L -44 -58 Q -44 -72 -30 -72 L 30 -72 Q 44 -72 44 -58 L 44 0',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
    },
    washGroup
  );
  const droplets: SVGCircleElement[] = [];
  for (const [dx, dy] of [
    [-18, -50],
    [0, -44],
    [18, -50],
    [-9, -32],
    [10, -30],
  ]) {
    const d = svgEl('circle', { cx: dx, cy: dy, r: 3, fill: colors.cobalt, opacity: 0.45 }, washGroup);
    droplets.push(d);
  }
  // Crisp 4-point sparkles on the car wash arch
  const sparkles: SVGPathElement[] = [];
  for (const [sx, sy] of [
    [-34, -64],
    [35, -56],
  ]) {
    const spAnchor = svgEl('g', { transform: `translate(${sx}, ${sy})` }, washGroup);
    const sp = svgEl(
      'path',
      {
        d: 'M 0 -7 Q 0 0 7 0 Q 0 0 0 7 Q 0 0 -7 0 Q 0 0 0 -7 Z',
        fill: colors.cobalt,
        opacity: 0.45,
      },
      spAnchor
    );
    sparkles.push(sp);
  }
  // Empty dashed car silhouette inside the wash bay (shows no car arrived!)
  const emptyBayCar = svgEl('g', { opacity: 0 }, washGroup);
  svgEl(
    'path',
    {
      d: 'M -29 -7 L -26 -18 L -13 -28 L 11 -28 L 23 -18 L 31 -16 L 32 -7 Z',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.7,
      'stroke-dasharray': '4 4',
      'stroke-linejoin': 'round',
    },
    emptyBayCar
  );
  svgEl(
    'circle',
    { cx: -16, cy: -6, r: 5.5, fill: 'none', stroke: colors.rose, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' },
    emptyBayCar
  );
  svgEl(
    'circle',
    { cx: 16, cy: -6, r: 5.5, fill: 'none', stroke: colors.rose, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' },
    emptyBayCar
  );
  svgText(
    labels.wash,
    {
      x: 0,
      y: 28,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
    },
    washGroup
  );

  // Dashed rose tether arc linking the stranded car at home to the empty wash bay
  const strandedTetherGroup = svgEl('g', { opacity: 0 }, root);
  const arcMidX = (leftX + 78 + rightX) / 2;
  const arcCtrlY = y - 134;
  svgEl(
    'path',
    {
      d: `M ${leftX + 120} ${y - 34} Q ${arcMidX} ${arcCtrlY} ${rightX - 36} ${y - 32}`,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.8,
      'stroke-dasharray': '6 6',
      'stroke-linecap': 'round',
      opacity: 0.72,
      'clip-path': `url(#${tetherClipId})`,
    },
    strandedTetherGroup
  );
  // Crisp '?' badge at the apex of the dashed tether arc (quadratic bezier midpoint at t=0.5)
  const apexY = 0.25 * (y - 34) + 0.5 * arcCtrlY + 0.25 * (y - 32);
  const tetherBadgeAnchor = svgEl('g', { transform: `translate(${arcMidX}, ${apexY})` }, strandedTetherGroup);
  const tetherBadge = svgEl('g', { opacity: 0 }, tetherBadgeAnchor);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 14, fill: '#FFFFFF', stroke: colors.rose, 'stroke-width': 1.8 },
    tetherBadge
  );
  svgText(
    '?',
    {
      x: 0,
      y: 5.5,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 700,
    },
    tetherBadge
  );

  // Minimalist Walker (starts at leftX + 26, travels toward rightX - 68)
  const walkerAnchor = svgEl('g', { transform: `translate(${leftX + 26}, ${y})` }, root);
  const walkerInner = svgEl('g', { opacity: 0 }, walkerAnchor);
  const walkerBody = svgEl('g', {}, walkerInner);
  // Head
  svgEl('circle', { cx: 0, cy: -36, r: 6.5, fill: colors.cobalt }, walkerBody);
  // Torso & striding legs
  svgEl(
    'path',
    {
      d: 'M 0 -29 L 0 -14 M 0 -14 L -8 0 M 0 -14 L 9 0 M -7 -22 L 8 -20',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    walkerBody
  );

  return {
    root,
    roadLine,
    dimGroup,
    houseGroup,
    carGroup,
    carStrandedRing,
    washGroup,
    emptyBayCar,
    walkerAnchor,
    walkerInner,
    walkerBody,
    walkTrailClipRect,
    strandedTetherGroup,
    strandedTetherClipRect,
    tetherBadge,
    questionMark,
    droplets,
    sparkles,
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT A — Minimal Chat + 50m Road Vignette
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's1-car-wash-a' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;
  let dropTween: gsap.core.Tween | null = null;
  let sparkleTween: gsap.core.Tween | null = null;

  // Quiet top kicker & model badge
  const kickerAnchor = svgEl('g', { transform: 'translate(200, 152)' }, layer);
  const kickerG = svgEl('g', { opacity: 0 }, kickerAnchor);
  svgText(
    ctx.t('b3.probe1.title', 'Probe 1 · Familiar-Pattern Trap').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    kickerG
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
    kickerG
  );

  // Prompt block (open white space, calm editorial typography)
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

  // Prompt line 1 & 2 with subtle highlight on "wash my car" and "50 meters"
  const pLine1 = svgText(
    '',
    {
      x: 0,
      y: 44,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    promptG
  );
  const t1a = svgEl('tspan', {}, pLine1);
  t1a.textContent = '"I want to ';
  const t1b = svgEl('tspan', { fill: colors.rose }, pLine1);
  t1b.textContent = 'wash my car';
  const t1c = svgEl('tspan', {}, pLine1);
  t1c.textContent = '. The car wash is ';
  const t1d = svgEl('tspan', { fill: colors.cobalt }, pLine1);
  t1d.textContent = '50 meters away';
  const t1e = svgEl('tspan', {}, pLine1);
  t1e.textContent = ' from my house.';

  svgText(
    'Should I walk or drive?"',
    {
      x: 0,
      y: 86,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    promptG
  );

  // Subtle horizontal divider
  const divider = svgEl(
    'line',
    {
      x1: 200,
      y1: 344,
      x2: 1720,
      y2: 344,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    layer
  );

  // Streaming Response (Left-Center, x: 200..1180)
  const respAnchor = svgEl('g', { transform: 'translate(200, 404)' }, layer);
  const respG = svgEl('g', { opacity: 0 }, respAnchor);

  svgText(
    ctx.t('b3.carwash.responseLabel', 'GPT-4o-mini').toUpperCase(),
    {
      x: 0,
      y: 0,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    respG
  );

  // Line 1 of response: "If the car wash is only 50 meters away from your house,"
  const rLine1 = svgText(
    '',
    {
      x: 0,
      y: 48,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 400,
    },
    respG
  );

  // Line 2: "[walking] is likely the more practical option. It's a short"
  const walkPillBg = svgEl(
    'rect',
    {
      x: -6,
      y: 66,
      width: 112,
      height: 36,
      rx: 8,
      fill: colors.cobaltSoft,
      stroke: colors.cobalt,
      'stroke-width': 1.5,
      opacity: 0,
    },
    respG
  );

  const rLine2 = svgText(
    '',
    {
      x: 0,
      y: 94,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 400,
    },
    respG
  );
  const rLine2Walk = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, rLine2);
  const rLine2Rest = svgEl('tspan', { fill: colors.textPrimary }, rLine2);

  // Line 3: "distance, and walking can be a good way to get some fresh air..."
  const rLine3 = svgText(
    '',
    {
      x: 0,
      y: 140,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 25,
      'font-weight': 400,
    },
    respG
  );

  // Line 4 (Punchline): "Plus, you won't have to worry about parking."
  const punchHighlight = svgEl(
    'rect',
    {
      x: 118,
      y: 162,
      width: 486,
      height: 38,
      rx: 8,
      fill: colors.roseSoft,
      opacity: 0,
    },
    respG
  );
  const rLine4 = svgText(
    '',
    {
      x: 0,
      y: 190,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 27,
      'font-weight': 500,
    },
    respG
  );
  const rLine4Pre = svgEl('tspan', {}, rLine4);
  const rLine4Key = svgEl('tspan', { fill: colors.rose, 'font-weight': 700 }, rLine4);

  // Ranked Token Pop (Right side, x: 1240..1720, y: 392..630)
  const popAnchor = svgEl('g', { transform: 'translate(1240, 392)' }, layer);
  const popG = svgEl('g', { opacity: 0 }, popAnchor);

  svgText(
    ctx.t('b2.panel.nextToken', 'Next-token odds').toUpperCase(),
    {
      x: 0,
      y: 12,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    popG
  );

  const barMaxW = 240;
  const barRects: Array<{ rect: SVGRectElement; targetW: number }> = [];

  TOP_CANDIDATES.slice(0, 4).forEach((cand, i) => {
    const ry = 46 + i * 40;
    const isTop = i === 0;
    svgText(
      `'${cand.token}'`,
      {
        x: 0,
        y: ry + 16,
        fill: isTop ? colors.cobalt : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 17,
        'font-weight': isTop ? 700 : 500,
      },
      popG
    );
    svgEl(
      'rect',
      {
        x: 136,
        y: ry + 4,
        width: barMaxW,
        height: 14,
        rx: 7,
        fill: colors.surface,
      },
      popG
    );
    const bar = svgEl(
      'rect',
      {
        x: 136,
        y: ry + 4,
        width: 0,
        height: 14,
        rx: 7,
        fill: isTop ? colors.cobalt : colors.borderStrong,
      },
      popG
    );
    barRects.push({ rect: bar, targetW: Math.max(cand.prob > 0 ? 4 : 0, cand.prob * barMaxW) });

    svgText(
      cand.pct,
      {
        x: 460,
        y: ry + 16,
        'text-anchor': 'end',
        fill: isTop ? colors.cobalt : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': isTop ? 700 : 500,
      },
      popG
    );
  });

  // Missing 'driving' callout
  const missingRow = svgEl('g', { opacity: 0 }, popG);
  svgEl(
    'line',
    {
      x1: 0,
      y1: 206,
      x2: 460,
      y2: 206,
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    missingRow
  );
  svgText(
    ctx.t('b3.carwash.drivingMissing', "' driving' — not in top 5"),
    {
      x: 0,
      y: 234,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 15.5,
      'font-weight': 600,
    },
    missingRow
  );

  // Bottom Road Vignette (y = 840)
  const vignette = drawRoadVignette(
    layer,
    840,
    340,
    1540,
    {
      home: ctx.t('b3.carwash.home', 'HOME'),
      dist: ctx.t('b3.carwash.dist', '50 m'),
      wash: ctx.t('b3.carwash.wash', 'CAR WASH'),
      stranded: ctx.t('b3.carwash.stranded', 'CAR LEFT HERE?'),
    },
    `${ctx.uid}-a`
  );

  const roadLen = prepStrokeDraw(vignette.roadLine);
  const divLen = prepStrokeDraw(divider);

  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    dropTween?.kill();
    sparkleTween?.kill();
    tl = null;
    dropTween = null;
    sparkleTween = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(layer.querySelectorAll('*'));
  };

  const s1 = 'If the car wash is only 50 meters away from your house,';
  const s2Rest = " is likely the more practical option. It's a short";
  const s3 = 'distance, and walking can be a good way to get fresh air and exercise.';
  const s4Pre = 'Plus, you ';
  const s4Key = "won't have to worry about parking.";

  const resetVisuals = (showBase: boolean) => {
    gsap.set([kickerG, promptG, vignette.dimGroup], { opacity: showBase ? 1 : 0, y: showBase ? 0 : 12 });
    gsap.set(
      [
        respG,
        popG,
        missingRow,
        vignette.walkerInner,
        vignette.questionMark,
        vignette.carStrandedRing,
        vignette.emptyBayCar,
        vignette.strandedTetherGroup,
        vignette.tetherBadge,
      ],
      { opacity: 0 }
    );
    gsap.set([walkPillBg, punchHighlight], { opacity: 0 });
    gsap.set(popG, { y: 10 });
    gsap.set(vignette.walkerInner, { x: 0 });
    gsap.set(vignette.walkerBody, { y: 0, rotation: 0, transformOrigin: '0px -14px' });
    gsap.set(vignette.questionMark, { y: 8, scale: 0.9, transformOrigin: '50% 50%' });
    gsap.set(vignette.tetherBadge, { scale: 0.7, transformOrigin: '50% 50%' });
    gsap.set(vignette.droplets, { y: 0, opacity: 0.45 });
    gsap.set(vignette.sparkles, { scale: 1, opacity: 0.45, transformOrigin: '50% 50%' });
    vignette.walkTrailClipRect.setAttribute('width', '0');
    vignette.strandedTetherClipRect.setAttribute('width', '0');
    divider.style.strokeDashoffset = showBase ? '0' : `${divLen}`;
    vignette.roadLine.style.strokeDashoffset = showBase ? '0' : `${roadLen}`;
    for (const b of barRects) b.rect.setAttribute('width', '0');

    rLine1.textContent = '';
    rLine2Walk.textContent = '';
    rLine2Rest.textContent = '';
    rLine3.textContent = '';
    rLine4Pre.textContent = '';
    rLine4Key.textContent = '';
  };

  const startDroplets = () => {
    dropTween?.kill();
    sparkleTween?.kill();
    dropTween = gsap.to(vignette.droplets, {
      y: 6,
      opacity: 0.8,
      duration: 0.9,
      stagger: 0.14,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    sparkleTween = gsap.to(vignette.sparkles, {
      scale: 1.28,
      opacity: 0.9,
      duration: 0.85,
      stagger: 0.35,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut',
    });
    ctx.trackAnim?.(dropTween);
    ctx.trackAnim?.(sparkleTween);
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const play = () => {
    killAll();
    ctx.setCaption(ctx.getCueText(CUE_ID));
    resetVisuals(false);

    const prog = { p1: 0, p2: 0, p3: 0, p4a: 0, p4b: 0 };

    tl = gsap.timeline();

    // 1. Prompt & vignette road draw in
    tl.to(kickerG, { opacity: 1, duration: 0.35, ease: 'power2.out' })
      .to(promptG, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, '<0.08')
      .to(divider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '<0.12')
      .to(vignette.roadLine, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, '<0.1')
      .to(vignette.dimGroup, { opacity: 1, duration: 0.35 }, '<0.25');

    // 2. Response starts streaming
    tl.to(respG, { opacity: 1, duration: 0.25 }, '+=0.15')
      .to(prog, {
        p1: s1.length,
        duration: 0.9,
        ease: 'none',
        onUpdate: () => {
          rLine1.textContent = s1.slice(0, Math.round(prog.p1));
        },
      });

    // 3. Token probability pop appears right at the decision point!
    tl.to(popG, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, '+=0.1');
    barRects.forEach((b, idx) => {
      tl!.to(
        b.rect,
        {
          attr: { width: b.targetW },
          duration: 0.55,
          ease: 'power3.out',
        },
        idx === 0 ? '<0.08' : '<0.06'
      );
    });
    tl.to(missingRow, { opacity: 1, duration: 0.35 }, '+=0.1');

    // 4. Lock 'walking' and stream the rest while walker strolls cheerfully to car wash
    tl.to(walkPillBg, { opacity: 1, duration: 0.25 }, '+=0.15')
      .call(() => {
        rLine2Walk.textContent = 'walking';
      })
      .to(vignette.walkerInner, { opacity: 1, duration: 0.25 }, '<')
      .to(
        vignette.walkerInner,
        {
          x: 1120,
          duration: 2.3,
          ease: 'power1.inOut',
        },
        '<'
      )
      .to(
        vignette.walkTrailClipRect,
        {
          attr: { width: 1125 },
          duration: 2.3,
          ease: 'power1.inOut',
        },
        '<'
      )
      .to(
        vignette.walkerBody,
        {
          y: -4.5,
          rotation: 4,
          duration: 0.19,
          repeat: 11,
          yoyo: true,
          ease: 'sine.inOut',
          onComplete: () => {
            gsap.set(vignette.walkerBody, { y: 0, rotation: 0 });
          },
        },
        '<'
      )
      .to(vignette.emptyBayCar, { opacity: 0.45, duration: 0.4, ease: 'power2.out' }, '<1.85')
      .to(
        prog,
        {
          p2: s2Rest.length,
          duration: 0.85,
          ease: 'none',
          onUpdate: () => {
            rLine2Rest.textContent = s2Rest.slice(0, Math.round(prog.p2));
          },
        },
        '<0.15'
      )
      .to(prog, {
        p3: s3.length,
        duration: 0.9,
        ease: 'none',
        onUpdate: () => {
          rLine3.textContent = s3.slice(0, Math.round(prog.p3));
        },
      });

    // 5. Punchline lands + stranded car "?" + dashed tether to empty wash bay
    tl.to(prog, {
      p4a: s4Pre.length,
      duration: 0.22,
      ease: 'none',
      onUpdate: () => {
        rLine4Pre.textContent = s4Pre.slice(0, Math.round(prog.p4a));
      },
    })
      .to(prog, {
        p4b: s4Key.length,
        duration: 0.7,
        ease: 'none',
        onUpdate: () => {
          rLine4Key.textContent = s4Key.slice(0, Math.round(prog.p4b));
        },
      })
      .to(punchHighlight, { opacity: 1, duration: 0.35, ease: 'power2.out' }, '<0.25')
      .to(vignette.carStrandedRing, { opacity: 1, duration: 0.35, ease: 'power2.out' }, '<0.1')
      .to(vignette.emptyBayCar, { opacity: 0.95, duration: 0.35, ease: 'power2.out' }, '<')
      .to(
        vignette.questionMark,
        { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.7)' },
        '<'
      )
      .to(vignette.strandedTetherGroup, { opacity: 1, duration: 0.15 }, '<0.1')
      .to(
        vignette.strandedTetherClipRect,
        { attr: { width: 1180 }, duration: 0.65, ease: 'power2.out' },
        '<'
      )
      .to(
        vignette.tetherBadge,
        { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.7)' },
        '<0.28'
      );

    ctx.trackAnim?.(tl);
    startDroplets();
  };

  return {
    replay: play,
    snap,
    enterPhase(phase: string) {
      if (phase === 'prompt') {
        startDroplets();
        divider.style.strokeDashoffset = `${divLen}`;
        vignette.roadLine.style.strokeDashoffset = `${roadLen}`;
        const prog = { p1: 0 };
        const pTl = gsap.timeline();
        pTl
          .fromTo([kickerG, promptG], { opacity: 0.35, y: 8 }, { opacity: 1, y: 0, duration: 0.45, stagger: 0.06, ease: 'power2.out' }, 0)
          .to(divider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 0.15)
          .to(vignette.roadLine, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.2)
          .to(vignette.dimGroup, { opacity: 1, duration: 0.35 }, 0.45)
          .to(respG, { opacity: 1, duration: 0.25 }, 0.9)
          .to(
            prog,
            {
              p1: s1.length,
              duration: 1.0,
              ease: 'none',
              onUpdate: () => {
                rLine1.textContent = s1.slice(0, Math.round(prog.p1));
              },
            },
            1.05
          );
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'odds') {
        const pTl = gsap.timeline();
        pTl.to(popG, { opacity: 1, y: 0, duration: 0.38, ease: 'power2.out' }, 0);
        barRects.forEach((b, idx) => {
          pTl.to(
            b.rect,
            { attr: { width: b.targetW }, duration: 0.52, ease: 'power3.out' },
            0.08 + idx * 0.06
          );
        });
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'missing') {
        const pTl = gsap.timeline();
        pTl.to(missingRow, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'streamWalk') {
        const prog = { p2: 0, p3: 0 };
        const pTl = gsap.timeline();
        pTl
          .to(walkPillBg, { opacity: 1, duration: 0.25 }, 0)
          .call(() => {
            rLine2Walk.textContent = 'walking';
          })
          .to(vignette.walkerInner, { opacity: 1, duration: 0.22 }, 0)
          .to(vignette.walkerInner, { x: 1120, duration: 2.2, ease: 'power1.inOut' }, 0.08)
          .to(
            vignette.walkTrailClipRect,
            { attr: { width: 1125 }, duration: 2.2, ease: 'power1.inOut' },
            0.08
          )
          .to(
            vignette.walkerBody,
            {
              y: -4.5,
              rotation: 4,
              duration: 0.18,
              repeat: 11,
              yoyo: true,
              ease: 'sine.inOut',
              onComplete: () => {
                gsap.set(vignette.walkerBody, { y: 0, rotation: 0 });
              },
            },
            0.08
          )
          .to(vignette.emptyBayCar, { opacity: 0.45, duration: 0.4, ease: 'power2.out' }, 1.85)
          .to(
            prog,
            {
              p2: s2Rest.length,
              duration: 0.85,
              ease: 'none',
              onUpdate: () => {
                rLine2Rest.textContent = s2Rest.slice(0, Math.round(prog.p2));
              },
            },
            0.12
          )
          .to(prog, {
            p3: s3.length,
            duration: 0.9,
            ease: 'none',
            onUpdate: () => {
              rLine3.textContent = s3.slice(0, Math.round(prog.p3));
            },
          });
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'punchline') {
        const prog = { p4a: 0, p4b: 0 };
        const pTl = gsap.timeline();
        pTl
          .to(prog, {
            p4a: s4Pre.length,
            duration: 0.22,
            ease: 'none',
            onUpdate: () => {
              rLine4Pre.textContent = s4Pre.slice(0, Math.round(prog.p4a));
            },
          })
          .to(prog, {
            p4b: s4Key.length,
            duration: 0.65,
            ease: 'none',
            onUpdate: () => {
              rLine4Key.textContent = s4Key.slice(0, Math.round(prog.p4b));
            },
          })
          .to(punchHighlight, { opacity: 1, duration: 0.35, ease: 'power2.out' }, '<0.2');
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'stranded') {
        const pTl = gsap.timeline();
        pTl
          .to(vignette.carStrandedRing, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0)
          .to(vignette.emptyBayCar, { opacity: 0.95, duration: 0.35, ease: 'power2.out' }, 0)
          .to(
            vignette.questionMark,
            { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.7)' },
            0
          )
          .to(vignette.strandedTetherGroup, { opacity: 1, duration: 0.15 }, 0.12)
          .to(
            vignette.strandedTetherClipRect,
            { attr: { width: 1180 }, duration: 0.65, ease: 'power2.out' },
            0.12
          )
          .to(
            vignette.tetherBadge,
            { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.7)' },
            0.4
          );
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

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT B — Token Probability Spotlight + Car Punchline
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const layer = svgEl('g', { class: 's1-car-wash-b' }, ctx.root);
  let tl: gsap.core.Timeline | null = null;

  // Header strip
  const headAnchor = svgEl('g', { transform: 'translate(190, 152)' }, layer);
  const headG = svgEl('g', { opacity: 0 }, headAnchor);
  svgText(
    ctx.t('b3.probe1.title', 'Probe 1 · Familiar-Pattern Trap').toUpperCase(),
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

  // Left Column (x: 190..940): Prompt + Response
  const leftAnchor = svgEl('g', { transform: 'translate(190, 224)' }, layer);
  const leftG = svgEl('g', { opacity: 0 }, leftAnchor);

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
    leftG
  );

  const promptLines = [
    '"I want to wash my car.',
    'The car wash is 50 meters away.',
    'Should I walk or drive?"',
  ];
  promptLines.forEach((line, i) => {
    svgText(
      line,
      {
        x: 0,
        y: 44 + i * 40,
        fill: colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 30,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      leftG
    );
  });

  // Response below prompt
  const respG = svgEl('g', { opacity: 0 }, leftG);
  svgText(
    ctx.t('b3.carwash.responseLabel', 'GPT-4o-mini').toUpperCase(),
    {
      x: 0,
      y: 204,
      fill: colors.cobalt,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    respG
  );

  const l1 = svgText('', { x: 0, y: 248, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25 }, respG);
  const l2 = svgText('', { x: 0, y: 288, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 25 }, respG);
  const l2Walk = svgEl('tspan', { fill: colors.cobalt, 'font-weight': 700 }, l2);
  const l2Tail = svgEl('tspan', {}, l2);
  const l3 = svgText('', { x: 0, y: 328, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 24 }, respG);

  const l4Bg = svgEl(
    'rect',
    { x: -8, y: 350, width: 620, height: 40, rx: 8, fill: colors.roseSoft, opacity: 0 },
    respG
  );
  const l4 = svgText(
    '',
    { x: 0, y: 378, fill: colors.rose, 'font-family': fonts.ui, 'font-size': 26, 'font-weight': 700 },
    respG
  );

  // Vertical hairline separator
  const vDiv = svgEl(
    'line',
    {
      x1: 990,
      y1: 210,
      x2: 990,
      y2: 630,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    layer
  );
  const vDivLen = prepStrokeDraw(vDiv);

  // Right Column (x: 1050..1730): Large Token Probability Spotlight
  const rightAnchor = svgEl('g', { transform: 'translate(1050, 224)' }, layer);
  const rightG = svgEl('g', { opacity: 0 }, rightAnchor);

  svgText(
    ctx.t('b3.carwash.decisionPoint', 'DECISION TOKEN · "...FROM YOUR HOUSE, [ ? ]"'),
    {
      x: 0,
      y: 0,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 600,
      'letter-spacing': '0.07em',
    },
    rightG
  );

  const bigBars: Array<{ rect: SVGRectElement; targetW: number }> = [];
  const trackW = 360;

  TOP_CANDIDATES.forEach((cand, i) => {
    const ry = 46 + i * 56;
    const isTop = i === 0;
    svgText(
      `#${i + 1}`,
      {
        x: 0,
        y: ry + 20,
        fill: isTop ? colors.cobalt : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 600,
      },
      rightG
    );
    svgText(
      `'${cand.token}'`,
      {
        x: 44,
        y: ry + 20,
        fill: isTop ? colors.textPrimary : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 20,
        'font-weight': isTop ? 700 : 500,
      },
      rightG
    );
    svgEl(
      'rect',
      {
        x: 200,
        y: ry + 4,
        width: trackW,
        height: 20,
        rx: 10,
        fill: colors.surface,
      },
      rightG
    );
    const bar = svgEl(
      'rect',
      {
        x: 200,
        y: ry + 4,
        width: 0,
        height: 20,
        rx: 10,
        fill: isTop ? colors.cobalt : colors.borderStrong,
      },
      rightG
    );
    bigBars.push({ rect: bar, targetW: Math.max(cand.prob > 0 ? 6 : 0, cand.prob * trackW) });

    svgText(
      cand.pct,
      {
        x: 660,
        y: ry + 20,
        'text-anchor': 'end',
        fill: isTop ? colors.cobalt : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 18,
        'font-weight': isTop ? 700 : 500,
      },
      rightG
    );
  });

  // Zero-ranked 'driving' row
  const missG = svgEl('g', { opacity: 0 }, rightG);
  svgEl(
    'line',
    { x1: 0, y1: 334, x2: 660, y2: 334, stroke: colors.border, 'stroke-width': 1.2 },
    missG
  );
  svgText(
    "' driving'",
    {
      x: 44,
      y: 374,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 700,
    },
    missG
  );
  svgText(
    ctx.t('b3.carwash.notInTop5', '0.0% · not in top 5'),
    {
      x: 660,
      y: 374,
      'text-anchor': 'end',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    missG
  );

  // Bottom Vignette + Calm Takeaway
  const vignette = drawRoadVignette(
    layer,
    820,
    340,
    1540,
    {
      home: ctx.t('b3.carwash.home', 'HOME'),
      dist: ctx.t('b3.carwash.dist', '50 m'),
      wash: ctx.t('b3.carwash.wash', 'CAR WASH'),
      stranded: ctx.t('b3.carwash.stranded', 'CAR LEFT HERE?'),
    },
    `${ctx.uid}-b`
  );
  const roadLen = prepStrokeDraw(vignette.roadLine);

  const takeawayAnchor = svgEl('g', { transform: 'translate(960, 926)' }, layer);
  const takeawayG = svgEl('g', { opacity: 0 }, takeawayAnchor);
  svgText(
    ctx.t(
      'b3.carwash.takeaway',
      'Familiar phrasing ("50 meters away · walk or drive?") hijacked common sense.'
    ),
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 500,
    },
    takeawayG
  );

  const play = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText(CUE_ID));

    gsap.set([headG, leftG, respG, rightG, missG, l4Bg, takeawayG, vignette.dimGroup, vignette.walkerInner, vignette.questionMark], {
      opacity: 0,
    });
    gsap.set(vignette.walkerInner, { x: 0 });
    gsap.set(vignette.questionMark, { y: 8, scale: 0.9, transformOrigin: '50% 50%' });
    vDiv.style.strokeDashoffset = `${vDivLen}`;
    vignette.roadLine.style.strokeDashoffset = `${roadLen}`;
    for (const b of bigBars) b.rect.setAttribute('width', '0');

    l1.textContent = '';
    l2Walk.textContent = '';
    l2Tail.textContent = '';
    l3.textContent = '';
    l4.textContent = '';

    const t1 = 'If the car wash is only 50 meters away from your house,';
    const t2Tail = ' is likely the more practical option.';
    const t3 = 'Walking can be a good way to get fresh air and exercise.';
    const t4 = "Plus, you won't have to worry about parking.";
    const p = { a: 0, b: 0, c: 0, d: 0 };

    tl = gsap.timeline();
    tl.to(headG, { opacity: 1, duration: 0.3 })
      .to(leftG, { opacity: 1, duration: 0.4 }, '<0.08')
      .to(vDiv, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, '<0.1')
      .to(rightG, { opacity: 1, duration: 0.4 }, '<0.1');

    // Animate top-5 bars first as the spotlight
    bigBars.forEach((b, idx) => {
      tl!.to(
        b.rect,
        { attr: { width: b.targetW }, duration: 0.6, ease: 'power3.out' },
        idx === 0 ? '+=0.05' : '<0.07'
      );
    });
    tl.to(missG, { opacity: 1, duration: 0.35 }, '+=0.12');

    // Stream response + animate walker
    tl.to(respG, { opacity: 1, duration: 0.25 }, '+=0.1')
      .to(vignette.roadLine, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, '<')
      .to(vignette.dimGroup, { opacity: 1, duration: 0.3 }, '<0.2')
      .to(p, {
        a: t1.length,
        duration: 0.75,
        ease: 'none',
        onUpdate: () => {
          l1.textContent = t1.slice(0, Math.round(p.a));
        },
      })
      .call(() => {
        l2Walk.textContent = 'walking';
      })
      .to(vignette.walkerInner, { opacity: 1, duration: 0.2 }, '<')
      .to(vignette.walkerInner, { x: 1120, duration: 1.9, ease: 'power1.inOut' }, '<')
      .to(
        p,
        {
          b: t2Tail.length,
          duration: 0.55,
          ease: 'none',
          onUpdate: () => {
            l2Tail.textContent = t2Tail.slice(0, Math.round(p.b));
          },
        },
        '<0.1'
      )
      .to(p, {
        c: t3.length,
        duration: 0.65,
        ease: 'none',
        onUpdate: () => {
          l3.textContent = t3.slice(0, Math.round(p.c));
        },
      })
      .to(l4Bg, { opacity: 1, duration: 0.25 })
      .to(
        p,
        {
          d: t4.length,
          duration: 0.65,
          ease: 'none',
          onUpdate: () => {
            l4.textContent = t4.slice(0, Math.round(p.d));
          },
        },
        '<'
      )
      .to(
        vignette.questionMark,
        { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'back.out(1.7)' },
        '<0.2'
      )
      .to(takeawayG, { opacity: 1, duration: 0.45 }, '+=0.15');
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

export const s1CarWash: SlicePrototype = {
  id: 'ch01-b23-s1-car-wash',
  beatCode: '2.3',
  order: 1,
  title: 'Car Wash 50m Trap',
  subtitle: 'Real GPT-4o-mini capture: walking wins at 45.2% while the car stays stranded 50m away.',
  cueIds: [CUE_ID],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Chat + 50m Road',
      summary: 'Streaming GPT-4o-mini reply with inline ranked-token pop and minimalist 50m road vignette.',
    },
    {
      id: 'b',
      label: 'B · Token Spotlight',
      summary: 'Prominent top-5 probability bars ("driving" missing) paired with the stranded-car punchline.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
