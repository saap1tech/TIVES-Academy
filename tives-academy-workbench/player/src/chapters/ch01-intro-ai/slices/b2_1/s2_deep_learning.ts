import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** 6x6 brightness grid forming a crisp handwritten "7" (0 = white, 1 = ink) */
const PIXEL_SEVEN: readonly (readonly number[])[] = [
  [0.0, 0.9, 0.95, 0.9, 0.85, 0.0],
  [0.0, 0.15, 0.05, 0.1, 0.9, 0.0],
  [0.0, 0.0, 0.0, 0.8, 0.35, 0.0],
  [0.0, 0.0, 0.75, 0.45, 0.0, 0.0],
  [0.0, 0.3, 0.85, 0.05, 0.0, 0.0],
  [0.0, 0.85, 0.25, 0.0, 0.0, 0.0],
];

function drawPixelGrid(
  parent: Element,
  cellSize: number,
  showNumbers: boolean
): SVGRectElement[] {
  const rects: SVGRectElement[] = [];
  for (let r = 0; r < PIXEL_SEVEN.length; r++) {
    for (let c = 0; c < PIXEL_SEVEN[r].length; c++) {
      const v = PIXEL_SEVEN[r][c];
      const shade = Math.round(255 - v * 228);
      const fill = `rgb(${shade}, ${shade}, ${Math.min(255, shade + 6)})`;
      const rect = svgEl(
        'rect',
        {
          x: c * cellSize,
          y: r * cellSize,
          width: cellSize - 2,
          height: cellSize - 2,
          rx: 4,
          fill,
          stroke: '#EAEAEF',
          'stroke-width': 1,
        },
        parent
      );
      rects.push(rect);
      if (showNumbers && v >= 0.3) {
        svgText(
          v.toFixed(1).replace('0.', '.'),
          {
            x: c * cellSize + (cellSize - 2) / 2,
            y: r * cellSize + (cellSize - 2) / 2 + 4,
            'text-anchor': 'middle',
            fill: v > 0.55 ? '#FFFFFF' : colors.textMuted,
            'font-family': fonts.mono,
            'font-size': 11,
            'font-weight': 600,
          },
          parent
        );
      }
    }
  }
  return rects;
}

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // ── Top-left compact nested map anchor: AI -> ML -> Deep Learning ─────────
  const miniMapWrap = svgEl('g', { transform: 'translate(320, 235)' }, g);
  const miniMapInner = svgEl('g', { opacity: 0 }, miniMapWrap);

  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 96, fill: '#FAFAFC', stroke: colors.borderStrong, 'stroke-width': 1.8 },
    miniMapInner
  );
  svgEl(
    'circle',
    { cx: 14, cy: 14, r: 66, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.8 },
    miniMapInner
  );
  const dlMiniRing = svgEl(
    'circle',
    { cx: 24, cy: 24, r: 38, fill: colors.violetSoft, stroke: colors.violet, 'stroke-width': 2.8 },
    miniMapInner
  );
  prepStrokeDraw(dlMiniRing);

  // Clean horizontal map legend beside mini-rings
  svgText(
    `${t('b1.ring.ai', 'Artificial Intelligence')}  ⊃  ${t('b1.ring.ml', 'Machine Learning')}  ⊃`,
    {
      x: 126,
      y: -10,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    miniMapInner
  );
  const dlTitle = svgText(
    t('b1.ring.dl', 'Deep Learning'),
    {
      x: 126,
      y: 34,
      fill: colors.violet,
      'font-family': fonts.display,
      'font-size': 38,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    miniMapInner
  );

  // ── Main 4-Stage Horizontal Pipeline (y = 590) ────────────────────────────
  const stageY = 590;
  const stageXs = [310, 740, 1170, 1580];

  // Connectors between stages
  const arrows: SVGPathElement[] = [];
  for (let i = 0; i < 3; i++) {
    const x1 = stageXs[i] + 132;
    const x2 = stageXs[i + 1] - 132;
    const path = svgEl(
      'path',
      {
        d: `M ${x1} ${stageY} L ${x2} ${stageY} M ${x2 - 12} ${stageY - 10} L ${x2} ${stageY} L ${x2 - 12} ${stageY + 10}`,
        fill: 'none',
        stroke: colors.violet,
        'stroke-width': 2.5,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      g
    );
    prepStrokeDraw(path);
    arrows.push(path);
  }

  // Stage 1: Raw pixels
  const s1Wrap = svgEl('g', { transform: `translate(${stageXs[0]}, ${stageY})` }, g);
  const s1Inner = svgEl('g', { opacity: 0 }, s1Wrap);
  const gridWrap = svgEl('g', { transform: 'translate(-108, -108)' }, s1Inner);
  drawPixelGrid(gridWrap, 36, true);
  svgText(
    t('b1.dl.stage.pixels', 'Raw pixels'),
    {
      x: 0,
      y: 158,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    s1Inner
  );

  // Stage 2: Lines & edges
  const s2Wrap = svgEl('g', { transform: `translate(${stageXs[1]}, ${stageY})` }, g);
  const s2Inner = svgEl('g', { opacity: 0 }, s2Wrap);
  const edgePaths: SVGLineElement[] = [];
  const edgeCoords: [number, number, number, number][] = [
    [-76, -86, -18, -86],
    [-6, -86, 56, -86],
    [54, -76, 26, -24],
    [18, -10, -10, 40],
    [-18, 52, -46, 98],
  ];
  for (const [x1, y1, x2, y2] of edgeCoords) {
    const ln = svgEl(
      'line',
      {
        x1,
        y1,
        x2,
        y2,
        stroke: colors.violet,
        'stroke-width': 6,
        'stroke-linecap': 'round',
      },
      s2Inner
    );
    prepStrokeDraw(ln);
    edgePaths.push(ln);
  }
  svgText(
    t('b1.dl.stage.edges', 'Lines & edges'),
    {
      x: 0,
      y: 158,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    s2Inner
  );

  // Stage 3: Curves & shapes
  const s3Wrap = svgEl('g', { transform: `translate(${stageXs[2]}, ${stageY})` }, g);
  const s3Inner = svgEl('g', { opacity: 0 }, s3Wrap);
  const shapeCorner = svgEl(
    'path',
    {
      d: 'M -76 -84 L 58 -84 L 22 -16',
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    s3Inner
  );
  const shapeStem = svgEl(
    'path',
    {
      d: 'M 22 -16 Q -12 42 -48 100',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 7,
      'stroke-linecap': 'round',
    },
    s3Inner
  );
  prepStrokeDraw(shapeCorner);
  prepStrokeDraw(shapeStem);
  svgEl('circle', { cx: 58, cy: -84, r: 9, fill: '#FFFFFF', stroke: colors.violet, 'stroke-width': 3 }, s3Inner);
  svgEl('circle', { cx: 22, cy: -16, r: 7, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 3 }, s3Inner);
  svgText(
    t('b1.dl.stage.shapes', 'Curves & shapes'),
    {
      x: 0,
      y: 158,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    s3Inner
  );

  // Stage 4: Final label ("7" or "dog")
  const s4Wrap = svgEl('g', { transform: `translate(${stageXs[3]}, ${stageY})` }, g);
  const s4Inner = svgEl('g', { opacity: 0 }, s4Wrap);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 102, fill: colors.violetSoft, stroke: colors.violet, 'stroke-width': 3 },
    s4Inner
  );
  svgText(
    t('b1.s2.digitSeven', '7'),
    {
      x: 0,
      y: 36,
      'text-anchor': 'middle',
      fill: colors.violet,
      'font-family': fonts.display,
      'font-size': 116,
      'font-weight': 700,
    },
    s4Inner
  );
  svgText(
    t('b1.dl.stage.object', '"7" or "dog"'),
    {
      x: 0,
      y: 158,
      'text-anchor': 'middle',
      fill: colors.violet,
      'font-family': fonts.ui,
      'font-size': 24,
      'font-weight': 700,
    },
    s4Inner
  );

  // Subtle bottom spectrum bar showing shift further toward Machine infers
  const axisWrap = svgEl('g', { transform: 'translate(220, 895)' }, g);
  const axisInner = svgEl('g', { opacity: 0 }, axisWrap);
  svgEl(
    'line',
    { x1: 0, y1: 0, x2: 1480, y2: 0, stroke: colors.borderStrong, 'stroke-width': 2.2 },
    axisInner
  );
  svgText(
    t('b1.axis.human', 'Human specifies'),
    { x: 0, y: 34, fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600 },
    axisInner
  );
  svgText(
    t('b1.axis.machine', 'Machine infers'),
    {
      x: 1480,
      y: 34,
      'text-anchor': 'end',
      fill: colors.violet,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 700,
    },
    axisInner
  );
  const markerWrap = svgEl('g', { transform: 'translate(0, 0)' }, axisInner);
  const markerDot = svgEl('g', {}, markerWrap);
  svgEl('circle', { cx: 0, cy: 0, r: 15, fill: colors.violetSoft }, markerDot);
  svgEl('circle', { cx: 0, cy: 0, r: 8, fill: '#FFFFFF', stroke: colors.violet, 'stroke-width': 3 }, markerDot);

  let tl: gsap.core.Timeline | null = null;

  const replay = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-2.1-deep-learning'));

    prepStrokeDraw(dlMiniRing);
    arrows.forEach(prepStrokeDraw);
    edgePaths.forEach(prepStrokeDraw);
    prepStrokeDraw(shapeCorner);
    prepStrokeDraw(shapeStem);

    gsap.set([miniMapInner, dlTitle, s1Inner, s2Inner, s3Inner, s4Inner, axisInner], { opacity: 0 });
    gsap.set(markerDot, { x: 560 });

    tl = gsap.timeline();

    tl.to(miniMapInner, { opacity: 1, duration: 0.4 }, 0.05)
      .to(dlMiniRing, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, 0.15)
      .to(dlTitle, { opacity: 1, duration: 0.4 }, 0.5)
      .to(axisInner, { opacity: 1, duration: 0.35 }, 0.35)
      .to(markerDot, { x: 1080, duration: 0.9, ease: 'power2.inOut' }, 0.5)
      // Stage 1: Pixels
      .fromTo(s1Inner, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }, 0.75)
      // Arrow 1 -> Stage 2: Edges
      .to(arrows[0], { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 1.45)
      .to(s2Inner, { opacity: 1, duration: 0.25 }, 1.75)
      .to(edgePaths, { strokeDashoffset: 0, duration: 0.45, stagger: 0.09, ease: 'power2.out' }, 1.8)
      // Arrow 2 -> Stage 3: Shapes
      .to(arrows[1], { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 2.55)
      .to(s3Inner, { opacity: 1, duration: 0.25 }, 2.85)
      .to([shapeCorner, shapeStem], { strokeDashoffset: 0, duration: 0.55, stagger: 0.15, ease: 'power2.out' }, 2.9)
      // Arrow 3 -> Stage 4: Output Label
      .to(arrows[2], { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 3.65)
      .fromTo(
        s4Inner,
        { opacity: 0, scale: 0.88, transformOrigin: 'center center' },
        { opacity: 1, scale: 1, duration: 0.55, ease: 'back.out(1.4)' },
        3.95
      );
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

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, t } = ctx;
  const g = svgEl('g', {}, root);

  // ── Left: Raw Pixel Grid with Brightness Numbers ──────────────────────────
  const inputWrap = svgEl('g', { transform: 'translate(275, 520)' }, g);
  const inputInner = svgEl('g', { opacity: 0 }, inputWrap);
  const gridWrap = svgEl('g', { transform: 'translate(-108, -108)' }, inputInner);
  drawPixelGrid(gridWrap, 36, true);

  // Receptive-field 2x2 scanner frame gliding across the pixel grid when L1 fires
  const scanBox = svgEl(
    'rect',
    {
      x: 36,
      y: 0,
      width: 70,
      height: 70,
      rx: 6,
      fill: colors.violetSoft,
      stroke: colors.violet,
      'stroke-width': 2.4,
      opacity: 0,
    },
    gridWrap
  );

  svgText(
    t('b1.dl.stage.pixels', 'Raw pixels'),
    {
      x: 0,
      y: 222,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 700,
    },
    inputInner
  );

  // ── Center: Slanted Stacked Layer Panes (the "Deep" stack) ────────────────
  const layerXs = [625, 835, 1045, 1255];
  const layerPanes: SVGGElement[] = [];
  const layerBeams: SVGLineElement[] = [];
  const beamMeta: { x1: number; y1: number; x2: number; y2: number; pulse: SVGCircleElement }[] = [];

  // Connecting signal beams + traveling data-flow pulses behind panes
  for (let i = 0; i < layerXs.length; i++) {
    const x1 = i === 0 ? 395 : layerXs[i - 1] + 28;
    const x2 = layerXs[i] - 34;
    for (const dy of [-54, 0, 54]) {
      const y1 = 520 + dy;
      const y2 = 520 + dy * 0.72;
      const beam = svgEl(
        'line',
        {
          x1,
          y1,
          x2,
          y2,
          stroke: colors.violet,
          'stroke-width': 1.8,
          opacity: 0,
        },
        g
      );
      layerBeams.push(beam);
      const pulse = svgEl(
        'circle',
        {
          cx: x1,
          cy: y1,
          r: 4.2,
          fill: colors.violet,
          opacity: 0,
        },
        g
      );
      beamMeta.push({ x1, y1, x2, y2, pulse });
    }
  }

  // Output fan-out beam + pulse from L4 to Output badge
  const outBeam = svgEl(
    'line',
    {
      x1: 1317,
      y1: 520,
      x2: 1510,
      y2: 470,
      stroke: colors.violet,
      'stroke-width': 2.4,
      opacity: 0,
    },
    g
  );
  const outPulse = svgEl(
    'circle',
    { cx: 1317, cy: 520, r: 4.8, fill: colors.violet, opacity: 0 },
    g
  );

  // Store stroke-draw paths inside panes for crisp reveal
  const l1EdgeStrokes: SVGLineElement[] = [];
  let l2Path: SVGPathElement | null = null;
  let l3CornerPath: SVGPathElement | null = null;
  let l3StemPath: SVGPathElement | null = null;

  // 4 slanted parallelogram panes representing progressive learned representations
  layerXs.forEach((lx, idx) => {
    const pw = svgEl('g', { transform: `translate(${lx}, 520)` }, g);
    const pi = svgEl('g', { opacity: 0 }, pw);

    // Translucent slanted pane
    svgEl(
      'polygon',
      {
        points: '-62,-176 62,-132 62,176 -62,132',
        fill: idx === 3 ? colors.violetSoft : '#FAFAFC',
        stroke: colors.violet,
        'stroke-width': idx === 3 ? 2.6 : 1.8,
        'stroke-opacity': 0.55 + idx * 0.14,
      },
      pi
    );

    // Rich progressive feature-map visual glyph inside each layer
    if (idx === 0) {
      // Layer 1: oriented edge-detector mini-patches (horizontal & diagonal edge strokes)
      const patches: [number, number][] = [
        [-36, -96],
        [6, -78],
        [-36, -8],
        [6, 10],
      ];
      for (const [px, py] of patches) {
        svgEl(
          'polygon',
          {
            points: `${px},${py} ${px + 30},${py + 10} ${px + 30},${py + 62} ${px},${py + 52}`,
            fill: '#FFFFFF',
            stroke: colors.borderStrong,
            'stroke-width': 1,
          },
          pi
        );
      }
      const edgeTicks: [number, number, number, number][] = [
        [-28, -68, -12, -62],
        [13, -52, 29, -46],
        [24, -40, 16, -24],
        [-16, 12, -26, 32],
        [24, 28, 12, 50],
        [-22, 68, -32, 92],
      ];
      for (const [x1, y1, x2, y2] of edgeTicks) {
        const ln = svgEl(
          'line',
          { x1, y1, x2, y2, stroke: colors.violet, 'stroke-width': 4.2, 'stroke-linecap': 'round' },
          pi
        );
        prepStrokeDraw(ln);
        l1EdgeStrokes.push(ln);
      }
    } else if (idx === 1) {
      // Layer 2: joined edge segments + corner junction
      l2Path = svgEl(
        'path',
        {
          d: 'M -34 -74 L 26 -54 M 26 -54 L -24 72',
          fill: 'none',
          stroke: colors.violet,
          'stroke-width': 5.2,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        pi
      );
      prepStrokeDraw(l2Path);
      svgEl('circle', { cx: 26, cy: -54, r: 5.5, fill: '#FFFFFF', stroke: colors.violet, 'stroke-width': 2.4 }, pi);
      svgEl('circle', { cx: -34, cy: -74, r: 4, fill: colors.violet, opacity: 0.7 }, pi);
      svgEl('circle', { cx: -24, cy: 72, r: 4, fill: colors.violet, opacity: 0.7 }, pi);
    } else if (idx === 2) {
      // Layer 3: composite corner + curved stem shape with structural anchors
      l3CornerPath = svgEl(
        'path',
        {
          d: 'M -34 -76 L 30 -54 L 12 -4',
          fill: 'none',
          stroke: colors.violet,
          'stroke-width': 6.2,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        pi
      );
      l3StemPath = svgEl(
        'path',
        {
          d: 'M 12 -4 Q -4 38 -28 84',
          fill: 'none',
          stroke: colors.cobalt,
          'stroke-width': 6.2,
          'stroke-linecap': 'round',
        },
        pi
      );
      prepStrokeDraw(l3CornerPath);
      prepStrokeDraw(l3StemPath);
      svgEl('circle', { cx: 30, cy: -54, r: 7, fill: '#FFFFFF', stroke: colors.violet, 'stroke-width': 2.6 }, pi);
      svgEl('circle', { cx: 12, cy: -4, r: 6, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2.6 }, pi);
    } else {
      // Layer 4: high-level neural classifier nodes with converging activation weights
      const nodeYs = [-84, -42, 0, 42, 84];
      const activations = [0.15, 0.25, 1.0, 0.18, 0.1];
      for (let n = 0; n < nodeYs.length; n++) {
        const cy = nodeYs[n];
        // Subtle converging input synapse lines inside pane
        svgEl(
          'line',
          {
            x1: -44,
            y1: cy * 0.65 - 12,
            x2: 0,
            y2: cy,
            stroke: colors.violet,
            'stroke-width': n === 2 ? 2.2 : 1.1,
            opacity: n === 2 ? 0.75 : 0.28,
          },
          pi
        );
        svgEl(
          'circle',
          {
            cx: 0,
            cy,
            r: n === 2 ? 10 : 7,
            fill: n === 2 ? colors.violet : '#FFFFFF',
            stroke: colors.violet,
            'stroke-width': n === 2 ? 2.8 : 2,
            opacity: 0.45 + activations[n] * 0.55,
          },
          pi
        );
      }
    }

    svgText(
      `L${idx + 1}`,
      {
        x: 0,
        y: -164,
        'text-anchor': 'middle',
        fill: colors.violet,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 600,
      },
      pi
    );

    layerPanes.push(pi);
  });

  // Clean stage labels beneath the stack (aligned on y = 742)
  const edgesLabel = svgText(
    t('b1.dl.stage.edges', 'Lines & edges'),
    {
      x: 730,
      y: 742,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      opacity: 0,
    },
    g
  );
  const shapesLabel = svgText(
    t('b1.dl.stage.shapes', 'Curves & shapes'),
    {
      x: 1150,
      y: 742,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
      opacity: 0,
    },
    g
  );

  // Depth bracket + "Deep Learning" title above the stack
  const stackTitle = svgText(
    t('b1.ring.dl', 'Deep Learning'),
    {
      x: 940,
      y: 222,
      'text-anchor': 'middle',
      fill: colors.violet,
      'font-family': fonts.display,
      'font-size': 38,
      'font-weight': 700,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    g
  );
  const stackSub = svgText(
    t('b1.s2.autoFeatures', 'Machine learns its own features layer by layer'),
    {
      x: 940,
      y: 266,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 500,
      opacity: 0,
    },
    g
  );
  const depthBracket = svgEl(
    'path',
    {
      d: 'M 563 324 L 563 308 L 1317 308 L 1317 324 M 940 308 L 940 288',
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0.65,
    },
    g
  );
  prepStrokeDraw(depthBracket);

  // ── Right: Output Label + Classification Confidence Bars ──────────────────
  const outWrap = svgEl('g', { transform: 'translate(1590, 470)' }, g);
  const outInner = svgEl('g', { opacity: 0 }, outWrap);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 74, fill: colors.violetSoft, stroke: colors.violet, 'stroke-width': 3 },
    outInner
  );
  svgText(
    t('b1.s2.digitSeven', '7'),
    {
      x: 0,
      y: 28,
      'text-anchor': 'middle',
      fill: colors.violet,
      'font-family': fonts.display,
      'font-size': 86,
      'font-weight': 700,
    },
    outInner
  );

  // Crisp 3-row output classification confidence bars (purely numeric/symbolic, locale-agnostic)
  const confRows: { label: string; pct: string; targetW: number; fill: string }[] = [
    { label: '7', pct: '96%', targetW: 112, fill: colors.violet },
    { label: '1', pct: '3%', targetW: 8, fill: '#B4B4C2' },
    { label: '2', pct: '1%', targetW: 4, fill: '#D8D8E0' },
  ];
  const confBars: SVGRectElement[] = [];
  confRows.forEach((row, rIdx) => {
    const ry = 104 + rIdx * 28;
    svgText(
      row.label,
      {
        x: -88,
        y: ry + 11,
        fill: rIdx === 0 ? colors.violet : colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': rIdx === 0 ? 700 : 500,
      },
      outInner
    );
    svgEl('rect', { x: -66, y: ry, width: 118, height: 11, rx: 5.5, fill: '#F0F0F5' }, outInner);
    const bar = svgEl(
      'rect',
      { x: -66, y: ry, width: 0, height: 11, rx: 5.5, fill: row.fill },
      outInner
    );
    confBars.push(bar);
    svgText(
      row.pct,
      {
        x: 92,
        y: ry + 11,
        'text-anchor': 'end',
        fill: rIdx === 0 ? colors.violet : colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 14,
        'font-weight': rIdx === 0 ? 700 : 500,
      },
      outInner
    );
  });

  svgText(
    t('b1.dl.stage.object', '"7" or "dog"'),
    {
      x: 0,
      y: 272,
      'text-anchor': 'middle',
      fill: colors.violet,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 700,
    },
    outInner
  );

  // Helper to fire light data-flow pulses across a range of beam indices
  const addPulseWave = (targetTl: gsap.core.Timeline, startIdx: number, endIdx: number, at: number) => {
    for (let i = startIdx; i < endIdx; i++) {
      const m = beamMeta[i];
      if (!m) continue;
      const offset = (i - startIdx) * 0.04;
      targetTl
        .fromTo(
          m.pulse,
          { opacity: 0, attr: { cx: m.x1, cy: m.y1 } },
          { opacity: 0.95, attr: { cx: m.x2, cy: m.y2 }, duration: 0.42, ease: 'power1.inOut', immediateRender: false },
          at + offset
        )
        .to(m.pulse, { opacity: 0, duration: 0.14 }, at + offset + 0.36);
    }
  };

  let tl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    tl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(g.querySelectorAll('*'));
  };

  const resetVisuals = (showPixelsBase: boolean) => {
    l1EdgeStrokes.forEach(prepStrokeDraw);
    if (l2Path) prepStrokeDraw(l2Path);
    if (l3CornerPath) prepStrokeDraw(l3CornerPath);
    if (l3StemPath) prepStrokeDraw(l3StemPath);
    prepStrokeDraw(depthBracket);

    gsap.set(inputInner, { opacity: showPixelsBase ? 1 : 0, y: 0 });
    gsap.set(scanBox, { opacity: 0, attr: { x: 36, y: 0 } });
    gsap.set([stackTitle, stackSub, edgesLabel, shapesLabel, outInner, outBeam, outPulse], {
      opacity: 0,
      scale: 1,
    });
    gsap.set(outPulse, { attr: { cx: 1317, cy: 520 } });
    gsap.set(layerPanes, { opacity: 0, x: -24 });
    gsap.set(layerBeams, { opacity: 0 });
    beamMeta.forEach((m) => gsap.set(m.pulse, { opacity: 0, attr: { cx: m.x1, cy: m.y1 } }));
    confBars.forEach((b) => gsap.set(b, { attr: { width: 0 } }));
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-2.1-deep-learning'));
    resetVisuals(false);

    tl = gsap.timeline();

    tl.fromTo(inputInner, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5 }, 0.1)
      .to(stackTitle, { opacity: 1, duration: 0.45 }, 0.45)
      // Scanner sweeps pixel grid -> L1 & L2 edges
      .to(scanBox, { opacity: 0.85, duration: 0.2 }, 0.75)
      .to(scanBox, { attr: { x: 108, y: 0 }, duration: 0.35, ease: 'power1.inOut' }, 0.92)
      .to(scanBox, { attr: { x: 72, y: 108 }, duration: 0.38, ease: 'power1.inOut' }, 1.28)
      .to(scanBox, { opacity: 0, duration: 0.25 }, 1.66)
      .to(layerBeams.slice(0, 6), { opacity: 0.42, duration: 0.35, stagger: 0.04 }, 0.95)
      .to([layerPanes[0], layerPanes[1]], { opacity: 1, x: 0, duration: 0.45, stagger: 0.25, ease: 'power2.out' }, 0.95)
      .to(l1EdgeStrokes, { strokeDashoffset: 0, duration: 0.38, stagger: 0.05, ease: 'power2.out' }, 1.15);
    if (l2Path) tl.to(l2Path, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 1.38);
    addPulseWave(tl, 0, 6, 1.0);
    tl.to(edgesLabel, { opacity: 1, duration: 0.4 }, 1.55)
      // L3 shapes
      .to(layerBeams.slice(6, 9), { opacity: 0.42, duration: 0.35, stagger: 0.04 }, 1.85)
      .to(layerPanes[2], { opacity: 1, x: 0, duration: 0.45, ease: 'power2.out' }, 1.9);
    if (l3CornerPath && l3StemPath) {
      tl.to([l3CornerPath, l3StemPath], { strokeDashoffset: 0, duration: 0.48, stagger: 0.12, ease: 'power2.out' }, 2.05);
    }
    addPulseWave(tl, 6, 9, 1.88);
    tl.to(shapesLabel, { opacity: 1, duration: 0.4 }, 2.2)
      // L4 decision + output confidence bars
      .to(layerBeams.slice(9, 12), { opacity: 0.42, duration: 0.32, stagger: 0.04 }, 2.45)
      .to(layerPanes[3], { opacity: 1, x: 0, duration: 0.42, ease: 'power2.out' }, 2.5)
      .to(outBeam, { opacity: 0.65, duration: 0.3 }, 2.7)
      .fromTo(
        outPulse,
        { opacity: 0, attr: { cx: 1317, cy: 520 } },
        { opacity: 1, attr: { cx: 1510, cy: 470 }, duration: 0.38, ease: 'power1.inOut', immediateRender: false },
        2.72
      )
      .to(outPulse, { opacity: 0, duration: 0.14 }, 3.08)
      .fromTo(
        outInner,
        { opacity: 0, scale: 0.88, transformOrigin: 'center center' },
        { opacity: 1, scale: 1, duration: 0.52, ease: 'back.out(1.4)', immediateRender: false },
        2.85
      );
    addPulseWave(tl, 9, 12, 2.48);
    confBars.forEach((bar, rIdx) => {
      tl!.to(bar, { attr: { width: confRows[rIdx].targetW }, duration: 0.55, ease: 'power2.out' }, 3.05 + rIdx * 0.08);
    });
    tl.to(depthBracket, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 3.45)
      .to(stackSub, { opacity: 1, duration: 0.45 }, 3.6);
    ctx.trackAnim?.(tl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'pixels') {
        const pTl = gsap.timeline();
        pTl.fromTo(inputInner, { opacity: 0.35, y: 12 }, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'stackTitle') {
        const pTl = gsap.timeline();
        pTl.to(stackTitle, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'edges') {
        const pTl = gsap.timeline();
        pTl
          .to(scanBox, { opacity: 0.85, duration: 0.18 }, 0)
          .to(scanBox, { attr: { x: 108, y: 0 }, duration: 0.36, ease: 'power1.inOut' }, 0.18)
          .to(scanBox, { attr: { x: 72, y: 108 }, duration: 0.38, ease: 'power1.inOut' }, 0.54)
          .to(scanBox, { opacity: 0, duration: 0.22 }, 0.94)
          .to(layerBeams.slice(0, 6), { opacity: 0.42, duration: 0.35, stagger: 0.04 }, 0.05)
          .to([layerPanes[0], layerPanes[1]], { opacity: 1, x: 0, duration: 0.45, stagger: 0.22, ease: 'power2.out' }, 0.08)
          .to(l1EdgeStrokes, { strokeDashoffset: 0, duration: 0.38, stagger: 0.05, ease: 'power2.out' }, 0.25);
        if (l2Path) pTl.to(l2Path, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.out' }, 0.46);
        addPulseWave(pTl, 0, 6, 0.1);
        pTl.to(edgesLabel, { opacity: 1, duration: 0.38 }, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'shapes') {
        const pTl = gsap.timeline();
        pTl
          .to(layerBeams.slice(6, 9), { opacity: 0.42, duration: 0.35, stagger: 0.04 }, 0)
          .to(layerPanes[2], { opacity: 1, x: 0, duration: 0.45, ease: 'power2.out' }, 0.06);
        if (l3CornerPath && l3StemPath) {
          pTl.to([l3CornerPath, l3StemPath], { strokeDashoffset: 0, duration: 0.48, stagger: 0.12, ease: 'power2.out' }, 0.22);
        }
        addPulseWave(pTl, 6, 9, 0.04);
        pTl.to(shapesLabel, { opacity: 1, duration: 0.38 }, 0.35);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'decision') {
        const pTl = gsap.timeline();
        pTl
          .to(layerBeams.slice(9, 12), { opacity: 0.42, duration: 0.32, stagger: 0.04 }, 0)
          .to(layerPanes[3], { opacity: 1, x: 0, duration: 0.42, ease: 'power2.out' }, 0.05)
          .to(outBeam, { opacity: 0.65, duration: 0.3 }, 0.22)
          .fromTo(
            outPulse,
            { opacity: 0, attr: { cx: 1317, cy: 520 } },
            { opacity: 1, attr: { cx: 1510, cy: 470 }, duration: 0.36, ease: 'power1.inOut', immediateRender: false },
            0.24
          )
          .to(outPulse, { opacity: 0, duration: 0.14 }, 0.58)
          .fromTo(
            outInner,
            { opacity: 0, scale: 0.88, transformOrigin: 'center center' },
            { opacity: 1, scale: 1, duration: 0.52, ease: 'back.out(1.4)', immediateRender: false },
            0.35
          );
        addPulseWave(pTl, 9, 12, 0.04);
        confBars.forEach((bar, rIdx) => {
          pTl.to(bar, { attr: { width: confRows[rIdx].targetW }, duration: 0.55, ease: 'power2.out' }, 0.55 + rIdx * 0.08);
        });
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'deep') {
        const pTl = gsap.timeline();
        pTl
          .to(depthBracket, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0)
          .to(stackSub, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.18);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      killAll();
      root.innerHTML = '';
    },
  };
}

export const s2DeepLearning: SlicePrototype = {
  id: 'ch01-b21-s2',
  beatCode: '2.1',
  order: 2,
  title: 'Deep Learning: Chained Layer Pipeline',
  subtitle: 'Earn Deep Learning inside ML via raw pixels → edges → shapes → label.',
  cueIds: ['ch01-2.1-deep-learning'],
  variants: [
    {
      id: 'a',
      label: 'A · Ring Anchor + 4-Stage Pipeline',
      summary: 'Nested AI ⊃ ML ⊃ DL rings above a clean 4-stage horizontal transformation of a handwritten 7.',
    },
    {
      id: 'b',
      label: 'B · Stacked Depth Layers',
      summary: 'Slanted 3Blue1Brown-style layer stack pulsing from raw pixel grid to final decision.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
