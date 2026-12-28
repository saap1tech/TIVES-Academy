import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** Minimalist geometric chess knight silhouette in 0..100 local space. */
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

/** Build a clean 4×4 chessboard + knight centered at (cx, cy) with total board size `size`. */
function buildChessMotif(parent: SVGGElement, cx: number, cy: number, size: number): SVGGElement {
  const g = svgEl('g', { class: 'moravec-chess' }, parent);
  const cell = size / 4;
  const x0 = cx - size / 2;
  const y0 = cy - size / 2;

  svgEl(
    'rect',
    {
      x: x0 - 8,
      y: y0 - 8,
      width: size + 16,
      height: size + 16,
      rx: 16,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    g
  );

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const dark = (r + c) % 2 === 1;
      const hi = r === 1 && c === 2;
      svgEl(
        'rect',
        {
          x: x0 + c * cell,
          y: y0 + r * cell,
          width: cell,
          height: cell,
          rx: 4,
          fill: hi ? colors.greenSoft : dark ? colors.surface : colors.stageBg,
        },
        g
      );
    }
  }

  // Crisp legal-move L line
  svgEl(
    'path',
    {
      d: `M ${x0 + 1.5 * cell} ${y0 + 2.5 * cell} L ${x0 + 2.5 * cell} ${y0 + 2.5 * cell} L ${x0 + 2.5 * cell} ${y0 + 1.5 * cell}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': '5 5',
    },
    g
  );

  const scale = (size / 220) * 0.68;
  const kWrap = svgEl(
    'g',
    { transform: `translate(${x0 + 1.5 * cell - 50 * scale}, ${y0 + 2.5 * cell - 52 * scale}) scale(${scale.toFixed(3)})` },
    g
  );
  svgEl('path', { d: knightPathD(), fill: colors.textPrimary }, kWrap);

  return g;
}

/** Build the 3 everyday perception motifs (handwriting "5"s, face in shifting light, speech wave). */
function buildPerceptionTrio(
  parent: SVGGElement,
  defs: SVGDefsElement,
  uid: string,
  originX: number,
  originY: number
): {
  group: SVGGElement;
  handwritingPaths: SVGPathElement[];
  brokenBox: SVGRectElement;
  faceGroup: SVGGElement;
  lightSweep: SVGRectElement;
  wavePaths: SVGPathElement[];
} {
  const group = svgEl('g', { class: 'perception-trio' }, parent);

  // ── 1. Messy Handwritten "5"s (top-left of perception cluster)
  const hwX = originX - 185;
  const hwY = originY - 95;
  const hwGroup = svgEl('g', { class: 'motif-handwriting' }, group);

  // Rigid dashed rule box failing to fit the messy digits
  const brokenBox = svgEl(
    'rect',
    {
      x: hwX - 24,
      y: hwY - 34,
      width: 248,
      height: 118,
      rx: 12,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.75,
      'stroke-dasharray': '7 7',
      'stroke-opacity': 0.55,
    },
    hwGroup
  );

  // Three wildly different handwritten "5" strokes
  const d1 = `M ${hwX + 36} ${hwY - 8} L ${hwX + 6} ${hwY - 4} L ${hwX + 2} ${hwY + 22} C ${hwX + 26} ${hwY + 14} ${hwX + 42} ${hwY + 34} ${hwX + 32} ${hwY + 52} C ${hwX + 22} ${hwY + 66} ${hwX - 2} ${hwY + 62} ${hwX - 6} ${hwY + 50}`;
  const d2 = `M ${hwX + 116} ${hwY - 12} C ${hwX + 96} ${hwY - 14} ${hwX + 86} ${hwY - 6} ${hwX + 82} ${hwY + 20} C ${hwX + 104} ${hwY + 16} ${hwX + 118} ${hwY + 26} ${hwX + 108} ${hwY + 54} C ${hwX + 98} ${hwY + 72} ${hwX + 76} ${hwY + 58} ${hwX + 74} ${hwY + 46}`;
  const d3 = `M ${hwX + 196} ${hwY - 2} L ${hwX + 164} ${hwY + 4} L ${hwX + 168} ${hwY + 26} C ${hwX + 188} ${hwY + 24} ${hwX + 204} ${hwY + 42} ${hwX + 188} ${hwY + 58} C ${hwX + 174} ${hwY + 70} ${hwX + 156} ${hwY + 60} ${hwX + 158} ${hwY + 48}`;

  const handwritingPaths = [d1, d2, d3].map((d, i) =>
    svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: colors.orange,
        'stroke-width': i === 1 ? 3.8 : 3.2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': i === 1 ? 0.95 : 0.78,
      },
      hwGroup
    )
  );

  // ── 2. Minimalist Face Contour in Shifting Light (top-right of cluster)
  const fx = originX + 190;
  const fy = originY - 70;
  const faceGroup = svgEl('g', { class: 'motif-face' }, group);

  const faceClipId = `${uid}-face-clip`;
  const faceClip = svgEl('clipPath', { id: faceClipId }, defs);
  svgEl('ellipse', { cx: fx, cy: fy, rx: 56, ry: 72 }, faceClip);

  // Soft base face silhouette
  svgEl(
    'ellipse',
    {
      cx: fx,
      cy: fy,
      rx: 56,
      ry: 72,
      fill: colors.surface,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    faceGroup
  );

  // Animated shadow/light sweep clipped inside face
  const lightSweep = svgEl(
    'rect',
    {
      x: fx - 95,
      y: fy - 80,
      width: 82,
      height: 160,
      fill: '#111114',
      opacity: 0.14,
      'clip-path': `url(#${faceClipId})`,
    },
    faceGroup
  );

  // Minimalist continuous facial features (eyes, nose bridge, gentle smile)
  svgEl('circle', { cx: fx - 18, cy: fy - 12, r: 4, fill: colors.textPrimary }, faceGroup);
  svgEl('circle', { cx: fx + 18, cy: fy - 12, r: 4, fill: colors.textPrimary }, faceGroup);
  svgEl(
    'path',
    {
      d: `M ${fx} ${fy - 16} C ${fx - 2} ${fy} ${fx - 5} ${fy + 10} ${fx + 4} ${fy + 14}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    faceGroup
  );
  svgEl(
    'path',
    {
      d: `M ${fx - 16} ${fy + 30} Q ${fx} ${fy + 42} ${fx + 16} ${fy + 30}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
    },
    faceGroup
  );

  // ── 3. Everyday Language / Fluid Speech Wave (bottom center of cluster)
  const wx = originX - 155;
  const wy = originY + 110;
  const waveGroup = svgEl('g', { class: 'motif-language' }, group);

  const wave1 = svgEl(
    'path',
    {
      d: `M ${wx} ${wy} C ${wx + 40} ${wy - 44}, ${wx + 80} ${wy + 44}, ${wx + 125} ${wy - 14} C ${wx + 165} ${wy - 58}, ${wx + 205} ${wy + 52}, ${wx + 255} ${wy + 4} C ${wx + 295} ${wy - 34}, ${wx + 335} ${wy + 24}, ${wx + 375} ${wy - 6}`,
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.88,
    },
    waveGroup
  );
  const wave2 = svgEl(
    'path',
    {
      d: `M ${wx + 18} ${wy + 12} C ${wx + 66} ${wy + 38}, ${wx + 108} ${wy - 28}, ${wx + 154} ${wy + 16} C ${wx + 198} ${wy + 48}, ${wx + 245} ${wy - 32}, ${wx + 296} ${wy + 10} C ${wx + 328} ${wy + 34}, ${wx + 356} ${wy - 10}, ${wx + 388} ${wy + 6}`,
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.36,
    },
    waveGroup
  );

  return {
    group,
    handwritingPaths,
    brokenBox,
    faceGroup,
    lightSweep,
    wavePaths: [wave1, wave2],
  };
}

function buildAnchor(parent: SVGGElement, title: string, subtitle: string): SVGGElement {
  const g = svgEl('g', { class: 'b3-s2-anchor' }, parent);
  svgText(
    title,
    {
      x: 960,
      y: 845,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    g
  );
  svgText(
    subtitle,
    {
      x: 960,
      y: 885,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 400,
      'letter-spacing': '-0.01em',
    },
    g
  );
  return g;
}

/** Rich geometric chess motif for Variant A: 4×4 board, coordinates, exact legal vectors + Δx/Δy rule tag. */
function buildRichChessMotif(
  parent: SVGGElement,
  cx: number,
  cy: number,
  size: number
): {
  group: SVGGElement;
  ruleVectors: SVGPathElement[];
  ruleTag: SVGGElement;
} {
  const g = svgEl('g', { class: 'moravec-chess-rich' }, parent);
  const cell = size / 4;
  const x0 = cx - size / 2;
  const y0 = cy - size / 2;

  svgEl(
    'rect',
    {
      x: x0 - 10,
      y: y0 - 10,
      width: size + 20,
      height: size + 20,
      rx: 16,
      fill: colors.stageBg,
      stroke: colors.border,
      'stroke-width': 1.75,
    },
    g
  );

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const dark = (r + c) % 2 === 1;
      const hi = r === 1 && c === 3;
      svgEl(
        'rect',
        {
          x: x0 + c * cell,
          y: y0 + r * cell,
          width: cell,
          height: cell,
          rx: 4,
          fill: hi ? colors.greenSoft : dark ? colors.surface : colors.stageBg,
          stroke: hi ? colors.green : 'none',
          'stroke-width': hi ? 1.5 : 0,
          'stroke-opacity': hi ? 0.55 : 0,
        },
        g
      );
    }
  }

  // Crisp coordinate labels (a..d, 4..1)
  const files = ['a', 'b', 'c', 'd'];
  const ranks = ['4', '3', '2', '1'];
  for (let i = 0; i < 4; i++) {
    svgText(
      files[i],
      {
        x: x0 + (i + 0.5) * cell,
        y: y0 + size + 28,
        'text-anchor': 'middle',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 500,
      },
      g
    );
    svgText(
      ranks[i],
      {
        x: x0 - 20,
        y: y0 + (i + 0.5) * cell + 4.5,
        'text-anchor': 'end',
        fill: colors.textSubtle,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 500,
      },
      g
    );
  }

  // Secondary exact orthogonal rook-ray across top rank (row 0) with grid-snap dots
  const rookRay = svgEl(
    'path',
    {
      d: `M ${x0 + 0.5 * cell} ${y0 + 0.5 * cell} L ${x0 + 3.5 * cell} ${y0 + 0.5 * cell}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-dasharray': '4 5',
      'stroke-opacity': 0.45,
    },
    g
  );
  for (let c = 0; c < 4; c++) {
    svgEl(
      'circle',
      {
        cx: x0 + (c + 0.5) * cell,
        cy: y0 + 0.5 * cell,
        r: c === 0 ? 4.5 : 3,
        fill: colors.green,
        'fill-opacity': c === 0 ? 0.65 : 0.4,
      },
      g
    );
  }

  // Primary exact L-shaped knight legal vector: (col 1, row 2) -> (col 3, row 1)
  const kx1 = x0 + 1.5 * cell;
  const ky1 = y0 + 2.5 * cell;
  const kx2 = x0 + 3.5 * cell;
  const ky2 = y0 + 1.5 * cell;

  const knightVec = svgEl(
    'path',
    {
      d: `M ${kx1} ${ky1} L ${kx2} ${ky1} L ${kx2} ${ky2}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );

  // Right-angle 90° geometric corner mark
  svgEl(
    'path',
    {
      d: `M ${kx2 - 11} ${ky1} L ${kx2 - 11} ${ky1 - 11} L ${kx2} ${ky1 - 11}`,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 1.5,
      'stroke-opacity': 0.7,
    },
    g
  );
  svgEl('circle', { cx: kx2, cy: ky2, r: 6.5, fill: colors.green }, g);

  // Geometric knight silhouette
  const scale = (size / 220) * 0.64;
  const kWrap = svgEl(
    'g',
    { transform: `translate(${kx1 - 50 * scale}, ${ky1 - 52 * scale}) scale(${scale.toFixed(3)})` },
    g
  );
  svgEl('path', { d: knightPathD(), fill: colors.textPrimary }, kWrap);

  // Quiet mathematical rule tag above board: Δx = 2, Δy = 1
  const ruleTag = svgEl('g', { class: 'chess-rule-tag' }, g);
  svgText(
    'Δx = 2, Δy = 1',
    {
      x: cx,
      y: y0 - 24,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
      'letter-spacing': '0.04em',
    },
    ruleTag
  );

  return { group: g, ruleVectors: [knightVec, rookRay], ruleTag };
}

/** Rich perception trio for Variant A: wildly varied "4"s vs stencil, face with orbiting light + pixel grid, noisy overlapping waves. */
function buildRichPerceptionTrio(
  parent: SVGGElement,
  defs: SVGDefsElement,
  uid: string,
  originX: number,
  originY: number
): {
  group: SVGGElement;
  handwritingPaths: SVGPathElement[];
  brokenBox: SVGRectElement;
  mismatchMarks: SVGGElement[];
  faceGroup: SVGGElement;
  sunGroup: SVGGElement;
  lightSweep: SVGRectElement;
  pixelCells: SVGRectElement[];
  wavePaths: SVGPathElement[];
  noiseWave: SVGPathElement;
  ruleThreshLine: SVGLineElement;
  breachDots: SVGCircleElement[];
} {
  const group = svgEl('g', { class: 'perception-trio-rich' }, parent);

  // ── 1. Three Wildly Varied Handwritten "4"s breaking a rigid geometric stencil
  const hwX = originX - 205;
  const hwY = originY - 102;
  const hwGroup = svgEl('g', { class: 'motif-handwriting' }, group);

  // Outer dashed rule box
  const brokenBox = svgEl(
    'rect',
    {
      x: hwX - 24,
      y: hwY - 34,
      width: 268,
      height: 122,
      rx: 12,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 1.75,
      'stroke-dasharray': '7 7',
      'stroke-opacity': 0.55,
    },
    hwGroup
  );

  // Faint rigid stencil guides behind each digit slot
  const slotXs = [hwX + 22, hwX + 108, hwX + 194];
  for (const sx of slotXs) {
    svgEl(
      'rect',
      {
        x: sx - 24,
        y: hwY - 16,
        width: 48,
        height: 76,
        rx: 4,
        fill: 'none',
        stroke: colors.border,
        'stroke-width': 1.25,
        'stroke-dasharray': '3 4',
      },
      hwGroup
    );
  }

  // Three dramatically different handwritten "4"s:
  // (a) Crisp closed-top angular 4
  const four1 = `M ${hwX + 30} ${hwY + 58} L ${hwX + 30} ${hwY - 12} L ${hwX + 2} ${hwY + 34} L ${hwX + 42} ${hwY + 34}`;
  // (b) Wide slanted open-top cursive 4 (escapes right guide)
  const four2 = `M ${hwX + 96} ${hwY - 14} C ${hwX + 90} ${hwY + 6} ${hwX + 84} ${hwY + 24} ${hwX + 86} ${hwY + 32} C ${hwX + 102} ${hwY + 30} ${hwX + 124} ${hwY + 26} ${hwX + 140} ${hwY + 24} M ${hwX + 126} ${hwY - 8} C ${hwX + 120} ${hwY + 18} ${hwX + 114} ${hwY + 42} ${hwX + 108} ${hwY + 66}`;
  // (c) Hurried loopy scrawled 4 (breaks top/bottom guides)
  const four3 = `M ${hwX + 190} ${hwY - 22} C ${hwX + 174} ${hwY + 4} ${hwX + 162} ${hwY + 32} ${hwX + 176} ${hwY + 38} C ${hwX + 192} ${hwY + 44} ${hwX + 216} ${hwY + 28} ${hwX + 228} ${hwY + 22} M ${hwX + 210} ${hwY + 2} C ${hwX + 206} ${hwY + 28} ${hwX + 202} ${hwY + 54} ${hwX + 214} ${hwY + 66}`;

  const handwritingPaths = [four1, four2, four3].map((d, i) =>
    svgEl(
      'path',
      {
        d,
        fill: 'none',
        stroke: colors.orange,
        'stroke-width': i === 1 ? 3.8 : 3.3,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-opacity': i === 1 ? 0.96 : 0.84,
      },
      hwGroup
    )
  );

  // Small rose mismatch × ticks where messy strokes break out of the rigid stencil
  const mismatchCoords = [
    { x: hwX + 138, y: hwY + 18 },
    { x: hwX + 224, y: hwY + 14 },
  ];
  const mismatchMarks = mismatchCoords.map(({ x, y }) => {
    const m = svgEl('g', { class: 'mismatch-x' }, hwGroup);
    svgEl(
      'path',
      {
        d: `M ${x - 5} ${y - 5} L ${x + 5} ${y + 5} M ${x + 5} ${y - 5} L ${x - 5} ${y + 5}`,
        stroke: colors.rose,
        'stroke-width': 2.1,
        'stroke-linecap': 'round',
      },
      m
    );
    return m;
  });

  // ── 2. Minimalist Face Contour under Orbiting Directional Light + Live Pixel Luminance Grid
  const fx = originX + 195;
  const fy = originY - 78;
  const faceGroup = svgEl('g', { class: 'motif-face' }, group);

  const faceClipId = `${uid}-face-clip`;
  const faceClip = svgEl('clipPath', { id: faceClipId }, defs);
  svgEl('ellipse', { cx: fx, cy: fy, rx: 52, ry: 66 }, faceClip);

  // Orbiting directional light source arc above face
  svgEl(
    'path',
    {
      d: `M ${fx - 56} ${fy - 76} Q ${fx} ${fy - 102} ${fx + 56} ${fy - 76}`,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 1.4,
      'stroke-dasharray': '3 4',
    },
    faceGroup
  );

  // Outer anchor at left of arc; inner animated group sweeps across
  const sunAnchor = svgEl('g', { transform: `translate(${fx - 48}, ${fy - 84})` }, faceGroup);
  const sunGroup = svgEl('g', { class: 'light-source' }, sunAnchor);
  svgEl('circle', { cx: 0, cy: 0, r: 6.5, fill: colors.orange }, sunGroup);
  for (let a = 0; a < 6; a++) {
    const rad = (a * Math.PI) / 3;
    svgEl(
      'line',
      {
        x1: (Math.cos(rad) * 9.5).toFixed(1),
        y1: (Math.sin(rad) * 9.5).toFixed(1),
        x2: (Math.cos(rad) * 13).toFixed(1),
        y2: (Math.sin(rad) * 13).toFixed(1),
        stroke: colors.orange,
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
      },
      sunGroup
    );
  }

  // Soft base face silhouette
  svgEl(
    'ellipse',
    {
      cx: fx,
      cy: fy,
      rx: 52,
      ry: 66,
      fill: colors.surface,
      stroke: colors.textPrimary,
      'stroke-width': 2.4,
    },
    faceGroup
  );

  // Animated directional shadow sweep clipped inside face
  const lightSweep = svgEl(
    'rect',
    {
      x: fx - 2,
      y: fy - 76,
      width: 78,
      height: 152,
      fill: '#111114',
      opacity: 0.19,
      'clip-path': `url(#${faceClipId})`,
    },
    faceGroup
  );

  // Minimalist facial features
  svgEl('circle', { cx: fx - 17, cy: fy - 11, r: 3.8, fill: colors.textPrimary }, faceGroup);
  svgEl('circle', { cx: fx + 17, cy: fy - 11, r: 3.8, fill: colors.textPrimary }, faceGroup);
  svgEl(
    'path',
    {
      d: `M ${fx} ${fy - 15} C ${fx - 2} ${fy} ${fx - 5} ${fy + 9} ${fx + 4} ${fy + 13}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
    },
    faceGroup
  );
  svgEl(
    'path',
    {
      d: `M ${fx - 15} ${fy + 27} Q ${fx} ${fy + 38} ${fx + 15} ${fy + 27}`,
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.3,
      'stroke-linecap': 'round',
    },
    faceGroup
  );

  // Mini 4×2 pixel brightness grid beneath the face (visually proves pixel values invert as light shifts)
  const pixelCells: SVGRectElement[] = [];
  const pxStartX = fx - 31;
  const pxStartY = fy + 78;
  const pxCell = 14;
  const pxGap = 2.5;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const cellRect = svgEl(
        'rect',
        {
          x: pxStartX + c * (pxCell + pxGap),
          y: pxStartY + r * (pxCell + pxGap),
          width: pxCell,
          height: pxCell,
          rx: 2.5,
          fill: c < 2 ? '#EAEAEF' : '#71717A',
          stroke: colors.border,
          'stroke-width': 0.9,
        },
        faceGroup
      );
      pixelCells.push(cellRect);
    }
  }

  // ── 3. Noisy Overlapping Everyday Speech / Language Contours breaking a fixed threshold
  const wx = originX - 195;
  const wy = originY + 104;
  const waveGroup = svgEl('g', { class: 'motif-language' }, group);

  // Rigid horizontal threshold rule line that irregular peaks keep breaking
  const ruleThreshLine = svgEl(
    'line',
    {
      x1: wx - 8,
      y1: wy - 20,
      x2: wx + 412,
      y2: wy - 20,
      stroke: colors.rose,
      'stroke-width': 1.5,
      'stroke-dasharray': '6 6',
      'stroke-opacity': 0.55,
    },
    waveGroup
  );

  const wave1 = svgEl(
    'path',
    {
      d: `M ${wx} ${wy} C ${wx + 38} ${wy - 48}, ${wx + 82} ${wy + 42}, ${wx + 128} ${wy - 14} C ${wx + 168} ${wy - 56}, ${wx + 210} ${wy + 48}, ${wx + 260} ${wy + 4} C ${wx + 302} ${wy - 42}, ${wx + 345} ${wy + 24}, ${wx + 395} ${wy - 8}`,
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.9,
    },
    waveGroup
  );
  const wave2 = svgEl(
    'path',
    {
      d: `M ${wx + 16} ${wy + 12} C ${wx + 68} ${wy + 38}, ${wx + 112} ${wy - 30}, ${wx + 158} ${wy + 16} C ${wx + 202} ${wy + 46}, ${wx + 250} ${wy - 34}, ${wx + 304} ${wy + 10} C ${wx + 340} ${wy + 32}, ${wx + 372} ${wy - 12}, ${wx + 404} ${wy + 6}`,
      fill: 'none',
      stroke: colors.violet,
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.38,
    },
    waveGroup
  );
  // Subtle jagged background noise / cadence interference
  const noiseWave = svgEl(
    'path',
    {
      d: `M ${wx + 8} ${wy + 4} L ${wx + 28} ${wy - 12} L ${wx + 46} ${wy + 14} L ${wx + 70} ${wy - 18} L ${wx + 94} ${wy + 9} L ${wx + 120} ${wy - 22} L ${wx + 148} ${wy + 12} L ${wx + 178} ${wy - 26} L ${wx + 206} ${wy + 16} L ${wx + 236} ${wy - 14} L ${wx + 268} ${wy + 11} L ${wx + 298} ${wy - 28} L ${wx + 332} ${wy + 10} L ${wx + 362} ${wy - 16} L ${wx + 392} ${wy + 8}`,
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 1.25,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.35,
    },
    waveGroup
  );

  // Small rose breach dots where speech peaks cross the rigid threshold
  const breachDots = [
    { x: wx + 36, y: wy - 20 },
    { x: wx + 170, y: wy - 20 },
    { x: wx + 305, y: wy - 20 },
  ].map(({ x, y }) => svgEl('circle', { cx: x, cy: y, r: 4, fill: colors.rose }, waveGroup));

  return {
    group,
    handwritingPaths,
    brokenBox,
    mismatchMarks,
    faceGroup,
    sunGroup,
    lightSweep,
    pixelCells,
    wavePaths: [wave1, wave2],
    noiseWave,
    ruleThreshLine,
    breachDots,
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Calm Scale / Contrast Split (Open two-zone whitespace)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s2-variant-a' }, ctx.root);

  // Subtle vertical hairline divider at x=960
  const divider = svgEl(
    'line',
    {
      x1: 960,
      y1: 200,
      x2: 960,
      y2: 710,
      stroke: colors.border,
      'stroke-width': 1.75,
      'stroke-linecap': 'round',
    },
    root
  );

  // ── Left Zone (cx=540): Crisp Geometric Chess Rules
  const leftZone = svgEl('g', { class: 'zone-chess' }, root);
  const chess = buildRichChessMotif(leftZone, 540, 408, 248);

  const leftTag = svgEl('g', { class: 'tag-chess' }, leftZone);
  svgText(
    ctx.t('b3.s2.hardForHumans', 'Hard for humans'),
    {
      x: 540,
      y: 604,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 500,
    },
    leftTag
  );
  svgEl('circle', { cx: 458, cy: 642, r: 5.5, fill: colors.green }, leftTag);
  svgText(
    ctx.t('b3.s2.neatForRules', 'NEAT FOR RULES'),
    {
      x: 472,
      y: 648,
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    leftTag
  );

  // ── Right Zone (cx=1380): Messy Everyday Perception
  const rightZone = svgEl('g', { class: 'zone-perception' }, root);
  const trio = buildRichPerceptionTrio(rightZone, ctx.defs, ctx.uid, 1365, 412);

  const rightTag = svgEl('g', { class: 'tag-perception' }, rightZone);
  svgText(
    ctx.t('b3.s2.effortlessAge4', 'Effortless at age 4'),
    {
      x: 1380,
      y: 604,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 500,
    },
    rightTag
  );
  svgEl('circle', { cx: 1272, cy: 642, r: 5.5, fill: colors.rose }, rightTag);
  svgText(
    ctx.t('b3.s2.breaksRules', 'BREAKS CRISP RULES'),
    {
      x: 1286,
      y: 648,
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 16,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    rightTag
  );

  const anchor = buildAnchor(
    root,
    ctx.t('b3.anchor.perception', "Everyday Perception (Moravec's Paradox)"),
    ctx.t('b3.anchor.perceptionSub', 'Handwriting, faces, everyday language break crisp rules')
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
    gsap.killTweensOf(root.querySelectorAll('*'));
  };

  const leftPixels = trio.pixelCells.filter((_, idx) => idx % 4 < 2);
  const rightPixels = trio.pixelCells.filter((_, idx) => idx % 4 >= 2);

  const resetVisuals = (showChessBase: boolean) => {
    prepStrokeDraw(divider);
    for (const p of chess.ruleVectors) prepStrokeDraw(p);
    for (const p of trio.handwritingPaths) prepStrokeDraw(p);
    for (const p of trio.wavePaths) prepStrokeDraw(p);
    prepStrokeDraw(trio.noiseWave);

    gsap.set(chess.group, { opacity: showChessBase ? 1 : 0, y: showChessBase ? 0 : 18 });
    if (showChessBase) {
      gsap.set(chess.ruleVectors, { strokeDashoffset: 0 });
    }
    gsap.set(chess.ruleTag, { opacity: showChessBase ? 1 : 0, y: 0 });
    gsap.set(leftTag, { opacity: 0, y: 10 });
    gsap.set(trio.brokenBox, { opacity: 0 });
    gsap.set(trio.mismatchMarks, { opacity: 0, scale: 0.5, transformOrigin: 'center center' });
    gsap.set(trio.faceGroup, { opacity: 0, scale: 0.9, svgOrigin: '1560 334' });
    gsap.set(trio.sunGroup, { x: 0, y: 0 });
    gsap.set(trio.lightSweep, { x: 0 });
    gsap.set(leftPixels, { fill: '#EAEAEF' });
    gsap.set(rightPixels, { fill: '#71717A' });
    gsap.set(trio.ruleThreshLine, { opacity: 0 });
    gsap.set(trio.breachDots, { opacity: 0, scale: 0.4, transformOrigin: 'center center' });
    gsap.set(rightTag, { opacity: 0, y: 10 });
    gsap.set(anchor, { opacity: 0, y: 16 });
  };

  const startFaceIdle = (delay = 0.5) => {
    idleTl?.kill();
    idleTl = gsap.timeline({ delay, repeat: -1, yoyo: true });
    idleTl
      .to(trio.sunGroup, { x: 96, duration: 2.6, ease: 'sine.inOut' }, 0)
      .to(trio.lightSweep, { x: -72, duration: 2.6, ease: 'sine.inOut' }, 0)
      .to(leftPixels, { fill: '#71717A', duration: 2.6, ease: 'sine.inOut' }, 0)
      .to(rightPixels, { fill: '#EAEAEF', duration: 2.6, ease: 'sine.inOut' }, 0);
    ctx.trackAnim?.(idleTl);
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-1.3-moravec'));
    resetVisuals(false);

    mainTl = gsap.timeline();
    mainTl
      .to(chess.group, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 0.08)
      .to(chess.ruleVectors, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out', stagger: 0.12 }, 0.25)
      .to(chess.ruleTag, { opacity: 1, duration: 0.35 }, 0.42)
      .to(leftTag, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 0.52)
      .to(divider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 0.72)
      .to(
        trio.handwritingPaths,
        { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out', stagger: 0.14 },
        0.95
      )
      .to(trio.brokenBox, { opacity: 1, duration: 0.35 }, 1.48)
      .to(trio.mismatchMarks, { opacity: 1, scale: 1, duration: 0.28, stagger: 0.08, ease: 'back.out(2)' }, 1.56)
      .to(trio.faceGroup, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.4)' }, 1.35)
      .to(trio.ruleThreshLine, { opacity: 1, duration: 0.3 }, 1.6)
      .to(
        trio.wavePaths,
        { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut', stagger: 0.12 },
        1.65
      )
      .to(trio.noiseWave, { strokeDashoffset: 0, duration: 0.65, ease: 'power1.inOut' }, 1.78)
      .to(trio.breachDots, { opacity: 1, scale: 1, duration: 0.26, stagger: 0.07, ease: 'back.out(2)' }, 2.05)
      .to(rightTag, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' }, 2.2)
      .to(anchor, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 2.5);

    ctx.trackAnim?.(mainTl);
    startFaceIdle(2.2);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'chess') {
        for (const p of chess.ruleVectors) prepStrokeDraw(p);
        gsap.set(chess.ruleTag, { opacity: 0 });
        const pTl = gsap.timeline();
        pTl
          .fromTo(chess.group, { opacity: 0.35, y: 12 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0)
          .to(chess.ruleVectors, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out', stagger: 0.1 }, 0.12)
          .to(chess.ruleTag, { opacity: 1, duration: 0.32 }, 0.28)
          .to(divider, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 0.3);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'handwriting') {
        const pTl = gsap.timeline();
        pTl
          .to(trio.handwritingPaths, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out', stagger: 0.12 }, 0)
          .to(trio.brokenBox, { opacity: 1, duration: 0.32 }, 0.42)
          .to(trio.mismatchMarks, { opacity: 1, scale: 1, duration: 0.26, stagger: 0.08, ease: 'back.out(2)' }, 0.5);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'face') {
        const pTl = gsap.timeline();
        pTl.to(trio.faceGroup, { opacity: 1, scale: 1, duration: 0.48, ease: 'back.out(1.4)' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        startFaceIdle(0.45);
        return pTl;
      }
      if (phase === 'speech') {
        const pTl = gsap.timeline();
        pTl
          .to(trio.ruleThreshLine, { opacity: 1, duration: 0.28 }, 0)
          .to(trio.wavePaths, { strokeDashoffset: 0, duration: 0.68, ease: 'power2.inOut', stagger: 0.1 }, 0.06)
          .to(trio.noiseWave, { strokeDashoffset: 0, duration: 0.58, ease: 'power1.inOut' }, 0.18)
          .to(trio.breachDots, { opacity: 1, scale: 1, duration: 0.25, stagger: 0.06, ease: 'back.out(2)' }, 0.48);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'paradox') {
        const pTl = gsap.timeline();
        pTl.to(anchor, { opacity: 1, y: 0, duration: 0.52, ease: 'power3.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'chessTag') {
        const pTl = gsap.timeline();
        pTl.to(leftTag, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'perceptionTag') {
        const pTl = gsap.timeline();
        pTl.to(rightTag, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy: () => {
      killAll();
      ctx.defs.querySelector(`#${ctx.uid}-face-clip`)?.remove();
      root.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Sequential Flip — Hard vs. Effortless
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const root = svgEl('g', { class: 'b3-s2-variant-b' }, ctx.root);

  // Chess motif starts centered at x=960, then glides smoothly left to x=470
  const chessStage = svgEl('g', { class: 'chess-stage' }, root);
  buildChessMotif(chessStage, 960, 415, 224);

  // Small crisp green checkmark badge beside chess
  const chessBadge = svgEl('g', { class: 'chess-check' }, chessStage);
  svgEl('circle', { cx: 1082, cy: 315, r: 20, fill: colors.green }, chessBadge);
  svgEl(
    'path',
    {
      d: 'M 1073 315 L 1079 321 L 1092 308',
      fill: 'none',
      stroke: '#FFFFFF',
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    chessBadge
  );

  // Center Paradox Crossover Arrows (between x=700 and x=1060)
  const crossGroup = svgEl('g', { class: 'paradox-crossover' }, root);
  const topArc = svgEl(
    'path',
    {
      d: 'M 710 370 C 820 310, 940 310, 1050 370',
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
    },
    crossGroup
  );
  const topHead = svgEl(
    'path',
    {
      d: 'M 1038 358 L 1052 371 L 1035 375',
      fill: 'none',
      stroke: colors.axisLine,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    crossGroup
  );
  const botArc = svgEl(
    'path',
    {
      d: 'M 1050 475 C 940 535, 820 535, 710 475',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    crossGroup
  );
  const botHead = svgEl(
    'path',
    {
      d: 'M 722 487 L 708 474 L 725 470',
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.75,
    },
    crossGroup
  );

  const crossLabels = svgEl('g', { class: 'cross-labels' }, crossGroup);
  svgText(
    'HUMAN: HARD → EASY',
    {
      x: 880,
      y: 306,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    crossLabels
  );
  svgText(
    'RULES: EASY → BROKEN',
    {
      x: 880,
      y: 552,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 600,
      'letter-spacing': '0.06em',
    },
    crossLabels
  );

  // Right Perception Trio (cx=1410, cy=420)
  const rightZone = svgEl('g', { class: 'right-perception' }, root);
  const trio = buildPerceptionTrio(rightZone, ctx.defs, ctx.uid, 1390, 420);

  // Fracture / X indicator over the broken rule box
  const crackCross = svgEl('g', { class: 'crack-x' }, rightZone);
  svgEl('circle', { cx: 1445, cy: 295, r: 19, fill: colors.rose }, crackCross);
  svgEl(
    'path',
    {
      d: 'M 1438 288 L 1452 302 M 1452 288 L 1438 302',
      stroke: '#FFFFFF',
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    crackCross
  );

  const anchor = buildAnchor(
    root,
    ctx.t('b3.anchor.perception', "Everyday Perception (Moravec's Paradox)"),
    ctx.t('b3.anchor.perceptionSub', 'Handwriting, faces, everyday language break crisp rules')
  );

  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;

  const replay = () => {
    mainTl?.kill();
    idleTl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-1.3-moravec'));

    prepStrokeDraw(topArc);
    prepStrokeDraw(botArc);
    for (const p of trio.handwritingPaths) prepStrokeDraw(p);
    for (const p of trio.wavePaths) prepStrokeDraw(p);

    gsap.set(chessStage, { opacity: 0, x: 0, scale: 0.94, svgOrigin: '960 415' });
    gsap.set(chessBadge, { scale: 0, opacity: 0, svgOrigin: '1082 315' });
    gsap.set([topHead, botHead, crossLabels], { opacity: 0 });
    gsap.set(trio.brokenBox, { opacity: 0, scale: 1.06, svgOrigin: '1305 350' });
    gsap.set(trio.faceGroup, { opacity: 0, scale: 0.88, svgOrigin: '1580 350' });
    gsap.set(crackCross, { scale: 0, opacity: 0, svgOrigin: '1445 295' });
    gsap.set(anchor, { opacity: 0, y: 16 });
    gsap.set(trio.lightSweep, { x: 0 });

    mainTl = gsap.timeline();
    mainTl
      // Phase 1: Chess arrives center stage, crisp & solved
      .to(chessStage, { opacity: 1, scale: 1, duration: 0.55, ease: 'power3.out' }, 0.06)
      .to(chessBadge, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(2)' }, 0.48)

      // Phase 2: Glide chess left, bloom messy perception right
      .to(chessStage, { x: -490, duration: 0.72, ease: 'power3.inOut' }, 1.05)
      .to(
        trio.handwritingPaths,
        { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out', stagger: 0.12 },
        1.55
      )
      .to(trio.brokenBox, { opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out' }, 1.95)
      .to(crackCross, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(2)' }, 2.1)
      .to(trio.faceGroup, { opacity: 1, scale: 1, duration: 0.48, ease: 'back.out(1.4)' }, 1.85)
      .to(
        trio.wavePaths,
        { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut', stagger: 0.1 },
        2.05
      )

      // Phase 3: Crossover inversion arrows + anchor
      .to([topArc, botArc], { strokeDashoffset: 0, duration: 0.55, ease: 'power2.inOut', stagger: 0.12 }, 2.45)
      .to([topHead, botHead, crossLabels], { opacity: 1, duration: 0.32 }, 2.88)
      .to(anchor, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 3.05);

    idleTl = gsap.timeline({ delay: 3.1, repeat: -1, yoyo: true });
    idleTl.to(trio.lightSweep, { x: 105, duration: 2.8, ease: 'sine.inOut' });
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

export const s2Moravec: SlicePrototype = {
  id: 'ch01-b3-s2-moravec',
  beatCode: '1.3',
  order: 2,
  title: "Moravec's Paradox · Chess vs. Perception",
  subtitle: 'What feels hard to humans fits neat rules; effortless toddler perception shatters them.',
  cueIds: ['ch01-1.3-moravec'],
  variants: [
    {
      id: 'a',
      label: 'A · Calm Contrast Split',
      summary: 'Open two-zone whitespace contrasting crisp chess rules with handwriting, faces, and speech.',
    },
    {
      id: 'b',
      label: 'B · Sequential Flip',
      summary: 'Starts on solved chess, glides left, blooms everyday perception with paradoxical crossover arrows.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
