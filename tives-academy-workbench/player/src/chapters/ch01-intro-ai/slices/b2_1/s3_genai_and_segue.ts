import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { cubicBezierPoint, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

/** Deterministic pseudo-random static dots inside a w x h square */
function addStaticDots(
  parent: Element,
  w: number,
  h: number,
  count: number,
  opacity: number
): SVGCircleElement[] {
  const dots: SVGCircleElement[] = [];
  for (let i = 0; i < count; i++) {
    const px = ((i * 73 + 19) % 97) / 97;
    const py = ((i * 41 + 31) % 89) / 89;
    const shade = (i * 29) % 3 === 0 ? '#111114' : (i * 29) % 3 === 1 ? '#71717A' : '#B4B4C2';
    const d = svgEl(
      'circle',
      {
        cx: (10 + px * (w - 20)).toFixed(1),
        cy: (10 + py * (h - 20)).toFixed(1),
        r: ((i % 3) + 1.8).toFixed(1),
        fill: shade,
        opacity,
      },
      parent
    );
    dots.push(d);
  }
  return dots;
}

/** Crisp minimalist mountain + sun illustration inside a w x h square */
function addCrispLandscape(parent: Element, w: number, h: number): SVGGElement {
  const scene = svgEl('g', {}, parent);
  svgEl(
    'rect',
    { x: 0, y: 0, width: w, height: h, rx: 14, fill: '#F0FDFA' },
    scene
  );
  svgEl(
    'circle',
    { cx: w * 0.72, cy: h * 0.28, r: w * 0.12, fill: colors.orange },
    scene
  );
  svgEl(
    'path',
    {
      d: `M 0 ${h * 0.8} L ${w * 0.34} ${h * 0.42} L ${w * 0.62} ${h * 0.72} L ${w * 0.78} ${h * 0.54} L ${w} ${h * 0.78} L ${w} ${h} L 0 ${h} Z`,
      fill: colors.teal,
      opacity: 0.88,
    },
    scene
  );
  svgEl(
    'path',
    {
      d: `M 0 ${h * 0.88} L ${w * 0.48} ${h * 0.62} L ${w} ${h * 0.86} L ${w} ${h} L 0 ${h} Z`,
      fill: '#0F766E',
      opacity: 0.82,
    },
    scene
  );
  return scene;
}

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, t, uid } = ctx;
  const g = svgEl('g', {}, root);

  // ── Left: Complete Nested Map (AI -> ML -> DL -> Generative AI) ───────────
  const mapWrap = svgEl('g', { transform: 'translate(450, 505)' }, g);
  const mapInner = svgEl('g', { opacity: 0 }, mapWrap);

  // Outer AI
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 280, fill: '#FAFAFC', stroke: colors.borderStrong, 'stroke-width': 2 },
    mapInner
  );
  svgText(
    t('b1.ring.ai', 'Artificial Intelligence'),
    { x: 0, y: -242, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 18, 'font-weight': 600 },
    mapInner
  );

  // ML
  svgEl(
    'circle',
    { cx: 18, cy: 36, r: 215, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 2 },
    mapInner
  );
  svgText(
    t('b1.ring.ml', 'Machine Learning'),
    { x: 18, y: -146, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.ui, 'font-size': 18, 'font-weight': 600 },
    mapInner
  );

  // DL
  svgEl(
    'circle',
    { cx: 30, cy: 68, r: 155, fill: colors.violetSoft, stroke: colors.violet, 'stroke-width': 2.2 },
    mapInner
  );
  svgText(
    t('b1.ring.dl', 'Deep Learning'),
    { x: 30, y: -56, 'text-anchor': 'middle', fill: colors.violet, 'font-family': fonts.ui, 'font-size': 18, 'font-weight': 700 },
    mapInner
  );

  // Innermost: Generative AI (teal)
  const genFill = svgEl(
    'circle',
    { cx: 40, cy: 96, r: 96, fill: colors.tealSoft, opacity: 0 },
    mapInner
  );
  const genRing = svgEl(
    'circle',
    { cx: 40, cy: 96, r: 96, fill: 'none', stroke: colors.teal, 'stroke-width': 3.2 },
    mapInner
  );
  prepStrokeDraw(genRing);
  const genLabel = svgText(
    t('b1.ring.genai', 'Generative AI'),
    {
      x: 40,
      y: 103,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.display,
      'font-size': 24,
      'font-weight': 700,
      opacity: 0,
    },
    mapInner
  );

  // Two clean curved branch lines from Generative AI core to right lanes
  const branchDiff = svgEl(
    'path',
    {
      d: 'M 586 601 C 720 601 730 285 880 285',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-dasharray': '6 5',
    },
    g
  );
  const branchAr = svgEl(
    'path',
    {
      d: 'M 586 601 C 720 601 730 540 880 540',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.6,
    },
    g
  );
  prepStrokeDraw(branchDiff);
  prepStrokeDraw(branchAr);

  // ── Upper Right Lane: Diffusion (images / video) ──────────────────────────
  const diffWrap = svgEl('g', { transform: 'translate(900, 195)' }, g);
  const diffInner = svgEl('g', { opacity: 0 }, diffWrap);

  svgText(
    t('b1.ring.diffusion', 'Diffusion (images / video)'),
    {
      x: 0,
      y: 0,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 26,
      'font-weight': 700,
    },
    diffInner
  );

  const sqSize = 118;
  const sqXs = [0, 210, 420];
  const diffFrames: SVGGElement[] = [];

  sqXs.forEach((sx, idx) => {
    const fw = svgEl('g', { transform: `translate(${sx}, 26)` }, diffInner);
    const fi = svgEl('g', { opacity: 0 }, fw);
    const clipId = `${uid}-dclip-${idx}`;
    const cp = svgEl('clipPath', { id: clipId }, ctx.defs);
    svgEl('rect', { x: 0, y: 0, width: sqSize, height: sqSize, rx: 14 }, cp);

    const clipped = svgEl('g', { 'clip-path': `url(#${clipId})` }, fi);
    svgEl('rect', { x: 0, y: 0, width: sqSize, height: sqSize, rx: 14, fill: '#F5F5F7' }, clipped);

    if (idx === 0) {
      addStaticDots(clipped, sqSize, sqSize, 52, 0.72);
    } else if (idx === 1) {
      const sc = addCrispLandscape(clipped, sqSize, sqSize);
      sc.setAttribute('opacity', '0.45');
      addStaticDots(clipped, sqSize, sqSize, 24, 0.42);
    } else {
      addCrispLandscape(clipped, sqSize, sqSize);
    }

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: sqSize,
        height: sqSize,
        rx: 14,
        fill: 'none',
        stroke: idx === 2 ? colors.teal : colors.borderStrong,
        'stroke-width': idx === 2 ? 2.4 : 1.5,
      },
      fi
    );

    if (idx < 2) {
      svgText(
        '→',
        {
          x: sqSize + 46,
          y: sqSize / 2 + 8,
          'text-anchor': 'middle',
          fill: colors.textMuted,
          'font-family': fonts.ui,
          'font-size': 26,
        },
        fi
      );
    }
    diffFrames.push(fi);
  });

  // ── Middle Right Lane: Autoregressive -> LLMs (text) ──────────────────────
  const arWrap = svgEl('g', { transform: 'translate(900, 465)' }, g);
  const arInner = svgEl('g', { opacity: 0 }, arWrap);

  svgText(
    t('b1.ring.autoregressive', 'Autoregressive → LLMs (text)'),
    {
      x: 0,
      y: 0,
      fill: colors.teal,
      'font-family': fonts.display,
      'font-size': 26,
      'font-weight': 700,
    },
    arInner
  );

  const tokens = [
    t('b1.s3.tok1', 'The'),
    t('b1.s3.tok2', 'sky'),
    t('b1.s3.tok3', 'turned'),
    t('b1.s3.tok4', 'gold'),
  ];
  const tokXs = [0, 128, 250, 412];
  const tokWs = [108, 102, 142, 118];
  const tokNodes: SVGGElement[] = [];

  tokens.forEach((word, idx) => {
    const tw = svgEl('g', { transform: `translate(${tokXs[idx]}, 28)` }, arInner);
    const ti = svgEl('g', { opacity: 0 }, tw);
    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: tokWs[idx],
        height: 54,
        rx: 12,
        fill: idx === 3 ? colors.tealSoft : '#F5F5F7',
        stroke: idx === 3 ? colors.teal : colors.borderStrong,
        'stroke-width': idx === 3 ? 2.4 : 1.5,
      },
      ti
    );
    svgText(
      word,
      {
        x: tokWs[idx] / 2,
        y: 35,
        'text-anchor': 'middle',
        fill: idx === 3 ? colors.teal : colors.textPrimary,
        'font-family': fonts.mono,
        'font-size': 22,
        'font-weight': 600,
      },
      ti
    );
    tokNodes.push(ti);
  });

  // Feedback loop arc showing "feed back in & repeat"
  const loopArc = svgEl(
    'path',
    {
      d: 'M 472 90 C 472 138 60 138 60 90',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-dasharray': '6 5',
    },
    arInner
  );
  prepStrokeDraw(loopArc);
  const loopLabel = svgText(
    t('b1.s3.feedBack', 'predict next word · feed back in · repeat (ChatGPT)'),
    {
      x: 266,
      y: 152,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 600,
      opacity: 0,
    },
    arInner
  );

  // ── Bottom Right Segue: Phone Keyboard Autocomplete vs. LLM ───────────────
  const segueWrap = svgEl('g', { transform: 'translate(900, 742)' }, g);
  const segueInner = svgEl('g', { opacity: 0 }, segueWrap);

  svgEl(
    'line',
    { x1: 0, y1: -28, x2: 740, y2: -28, stroke: colors.border, 'stroke-width': 1.5 },
    segueInner
  );
  svgText(
    t('b1.segue.phone', 'Phone keyboard autocomplete vs. LLM'),
    {
      x: 0,
      y: 6,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 25,
      'font-weight': 700,
    },
    segueInner
  );

  // Phone suggestion bar (3 clean pills)
  const sugWords = [
    t('b1.s3.phone1', 'good'),
    t('b1.s3.phone2', 'to'),
    t('b1.s3.phone3', 'see'),
  ];
  sugWords.forEach((w, idx) => {
    const pw = svgEl('g', { transform: `translate(${idx * 126}, 28)` }, segueInner);
    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: 112,
        height: 44,
        rx: 10,
        fill: '#F5F5F7',
        stroke: idx === 1 ? colors.textPrimary : colors.borderStrong,
        'stroke-width': idx === 1 ? 2 : 1.2,
      },
      pw
    );
    svgText(
      w,
      {
        x: 56,
        y: 29,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 19,
        'font-weight': 600,
      },
      pw
    );
  });

  svgText(
    t('b1.s3.phoneGibberish', 'Tap 5× → gibberish'),
    {
      x: 0,
      y: 106,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 500,
    },
    segueInner
  );

  // Scale segue arrow to Beat 2.2
  const scaleTag = svgEl('g', { transform: 'translate(430, 34)' }, segueInner);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 280,
      height: 56,
      rx: 28,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 2.2,
    },
    scaleTag
  );
  svgText(
    t('b1.s3.scaleTease', 'Same game · Scale ↑ →'),
    {
      x: 140,
      y: 35,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 700,
    },
    scaleTag
  );

  let tl: gsap.core.Timeline | null = null;

  const replay = () => {
    tl?.kill();
    ctx.setCaption(ctx.getCueText('ch01-2.1-genai-llms'));

    prepStrokeDraw(genRing);
    prepStrokeDraw(branchDiff);
    prepStrokeDraw(branchAr);
    prepStrokeDraw(loopArc);

    gsap.set([mapInner, genFill, genLabel, diffInner, arInner, loopLabel, segueInner], { opacity: 0 });
    gsap.set(diffFrames, { opacity: 0, x: -12 });
    gsap.set(tokNodes, { opacity: 0, y: 12 });

    tl = gsap.timeline();

    // 1. Nested map + Generative AI core
    tl.to(mapInner, { opacity: 1, duration: 0.45 }, 0.05)
      .to(genRing, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, 0.2)
      .to(genFill, { opacity: 1, duration: 0.4 }, 0.65)
      .to(genLabel, { opacity: 1, duration: 0.4 }, 0.75)
      // 2. Branch to Diffusion
      .to(branchDiff, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, 1.1)
      .to(diffInner, { opacity: 1, duration: 0.35 }, 1.35)
      .to(diffFrames, { opacity: 1, x: 0, duration: 0.42, stagger: 0.28, ease: 'power2.out' }, 1.55)
      // 3. Branch to Autoregressive LLMs
      .to(branchAr, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, 2.55)
      .to(arInner, { opacity: 1, duration: 0.35 }, 2.8)
      .to(tokNodes, { opacity: 1, y: 0, duration: 0.35, stagger: 0.24, ease: 'power2.out' }, 3.0)
      .to(loopArc, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, 3.95)
      .to(loopLabel, { opacity: 1, duration: 0.35 }, 4.25)
      // 4. Phone autocomplete segue
      .add(() => ctx.setCaption(ctx.getCueText('ch01-2.1-autocomplete-segue')), 4.85)
      .fromTo(segueInner, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, 4.9);
  };

  return {
    replay,
    destroy() {
      tl?.kill();
      tl = null;
      root.innerHTML = '';
      for (let idx = 0; idx < 3; idx++) {
        ctx.defs.querySelector(`#${uid}-dclip-${idx}`)?.remove();
      }
    },
  };
}

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, t, uid } = ctx;
  const g = svgEl('g', {}, root);

  // ── Top Breadcrumb: Earned Hierarchy (Generative AI highlighted in teal) ──
  const crumbWrap = svgEl('g', { transform: 'translate(960, 148)' }, g);
  const crumbInner = svgEl('g', { opacity: 0 }, crumbWrap);

  const crumbText = svgEl(
    'text',
    {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
    },
    crumbInner
  );
  const crumbPrefix = svgEl('tspan', { fill: colors.textMuted }, crumbText);
  crumbPrefix.textContent = `${t('b1.ring.ai', 'Artificial Intelligence')}   ⊃   ${t('b1.ring.ml', 'Machine Learning')}   ⊃   ${t('b1.ring.dl', 'Deep Learning')}   ⊃   `;
  const crumbActive = svgEl('tspan', { fill: colors.teal, 'font-weight': 700 }, crumbText);
  crumbActive.textContent = t('b1.ring.genai', 'Generative AI');

  svgEl(
    'line',
    { x1: -640, y1: 24, x2: 640, y2: 24, stroke: colors.border, 'stroke-width': 1.4 },
    crumbInner
  );

  // ── Middle Left: Single-Frame Live Denoising (Diffusion) ──────────────────
  const leftWrap = svgEl('g', { transform: 'translate(500, 412)' }, g);
  const leftInner = svgEl('g', { opacity: 0 }, leftWrap);

  svgText(
    t('b1.ring.diffusion', 'Diffusion (images / video)'),
    {
      x: 0,
      y: -152,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 28,
      'font-weight': 700,
    },
    leftInner
  );

  const frameSize = 220;
  const frameWrap = svgEl('g', { transform: `translate(${-frameSize / 2}, -122)` }, leftInner);
  const clipId = `${uid}-b-diffclip`;
  const cp = svgEl('clipPath', { id: clipId }, ctx.defs);
  svgEl('rect', { x: 0, y: 0, width: frameSize, height: frameSize, rx: 18 }, cp);

  const clipped = svgEl('g', { 'clip-path': `url(#${clipId})` }, frameWrap);
  svgEl('rect', { x: 0, y: 0, width: frameSize, height: frameSize, rx: 18, fill: '#F5F5F7' }, clipped);

  // Layer 1 (intermediate step): Emerging wireframe silhouette of landscape & sailboat
  const roughSilhouette = svgEl('g', { opacity: 0 }, clipped);
  svgEl(
    'circle',
    {
      cx: frameSize * 0.72,
      cy: frameSize * 0.27,
      r: frameSize * 0.11,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.2,
      'stroke-dasharray': '5 4',
    },
    roughSilhouette
  );
  svgEl(
    'path',
    {
      d: `M 0 ${frameSize * 0.74} L ${frameSize * 0.34} ${frameSize * 0.37} L ${frameSize * 0.6} ${frameSize * 0.65} L ${frameSize * 0.78} ${frameSize * 0.48} L ${frameSize} ${frameSize * 0.7}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-dasharray': '6 4',
      'stroke-linejoin': 'round',
    },
    roughSilhouette
  );
  svgEl(
    'path',
    {
      d: `M 0 ${frameSize * 0.78} L ${frameSize} ${frameSize * 0.78}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 1.6,
      'stroke-dasharray': '4 4',
    },
    roughSilhouette
  );

  // Layer 2 (final crisp editorial vector illustration)
  const crispScene = svgEl('g', { opacity: 0 }, clipped);
  svgEl('rect', { x: 0, y: 0, width: frameSize, height: frameSize, rx: 18, fill: '#F0FDFA' }, crispScene);
  // Warm sun + subtle halo ring
  svgEl(
    'circle',
    { cx: frameSize * 0.72, cy: frameSize * 0.27, r: frameSize * 0.16, fill: colors.orangeSoft },
    crispScene
  );
  svgEl(
    'circle',
    { cx: frameSize * 0.72, cy: frameSize * 0.27, r: frameSize * 0.105, fill: colors.orange },
    crispScene
  );
  // Back mountain ridge
  svgEl(
    'path',
    {
      d: `M 0 ${frameSize * 0.74} L ${frameSize * 0.34} ${frameSize * 0.37} L ${frameSize * 0.6} ${frameSize * 0.65} L ${frameSize * 0.78} ${frameSize * 0.48} L ${frameSize} ${frameSize * 0.7} L ${frameSize} ${frameSize * 0.78} L 0 ${frameSize * 0.78} Z`,
      fill: colors.teal,
      opacity: 0.85,
    },
    crispScene
  );
  // Crisp snow-cap highlight ridge on main peak
  svgEl(
    'path',
    {
      d: `M ${frameSize * 0.34} ${frameSize * 0.37} L ${frameSize * 0.415} ${frameSize * 0.46} L ${frameSize * 0.36} ${frameSize * 0.45} L ${frameSize * 0.315} ${frameSize * 0.48} L ${frameSize * 0.265} ${frameSize * 0.455} Z`,
      fill: '#FFFFFF',
      opacity: 0.9,
    },
    crispScene
  );
  // Foreground ridge
  svgEl(
    'path',
    {
      d: `M 0 ${frameSize * 0.78} L ${frameSize * 0.46} ${frameSize * 0.57} L ${frameSize * 0.84} ${frameSize * 0.78} Z`,
      fill: '#0F766E',
      opacity: 0.86,
    },
    crispScene
  );
  // Calm lake water + crisp horizontal reflection ripples
  svgEl(
    'rect',
    { x: 0, y: frameSize * 0.78, width: frameSize, height: frameSize * 0.22, fill: '#CCFBF1' },
    crispScene
  );
  svgEl(
    'line',
    { x1: frameSize * 0.56, y1: frameSize * 0.85, x2: frameSize * 0.86, y2: frameSize * 0.85, stroke: '#FFFFFF', 'stroke-width': 2.2, 'stroke-linecap': 'round' },
    crispScene
  );
  svgEl(
    'line',
    { x1: frameSize * 0.62, y1: frameSize * 0.91, x2: frameSize * 0.8, y2: frameSize * 0.91, stroke: '#FFFFFF', 'stroke-width': 1.8, 'stroke-linecap': 'round', opacity: 0.8 },
    crispScene
  );
  // Crisp minimal sailboat silhouette on the lake
  svgEl(
    'path',
    {
      d: `M ${frameSize * 0.22} ${frameSize * 0.86} L ${frameSize * 0.36} ${frameSize * 0.86} L ${frameSize * 0.33} ${frameSize * 0.9} L ${frameSize * 0.24} ${frameSize * 0.9} Z`,
      fill: colors.textPrimary,
    },
    crispScene
  );
  svgEl(
    'path',
    {
      d: `M ${frameSize * 0.29} ${frameSize * 0.85} L ${frameSize * 0.29} ${frameSize * 0.73} L ${frameSize * 0.35} ${frameSize * 0.84} Z`,
      fill: '#FFFFFF',
      stroke: colors.textPrimary,
      'stroke-width': 1.2,
      'stroke-linejoin': 'round',
    },
    crispScene
  );

  // Layer 3 & 4: Two-tier stippled noise grain layers (coarse + fine) for progressive denoising
  const fineNoiseLayer = svgEl('g', {}, clipped);
  addStaticDots(fineNoiseLayer, frameSize, frameSize, 70, 0.72);
  const coarseNoiseLayer = svgEl('g', {}, clipped);
  addStaticDots(coarseNoiseLayer, frameSize, frameSize, 65, 0.85);

  const frameBorder = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: frameSize,
      height: frameSize,
      rx: 18,
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.6,
    },
    frameWrap
  );

  // 3-step denoising progress track right below the frame
  const stepWrap = svgEl('g', { transform: 'translate(0, 118)' }, leftInner);
  svgEl('rect', { x: -72, y: -3, width: 144, height: 6, rx: 3, fill: '#EAEAEF' }, stepWrap);
  const diffStepFill = svgEl('rect', { x: -72, y: -3, width: 0, height: 6, rx: 3, fill: colors.teal }, stepWrap);
  const diffStepDots = [-72, 0, 72].map((sx, idx) =>
    svgEl(
      'circle',
      {
        cx: sx,
        cy: 0,
        r: 5.5,
        fill: idx === 0 ? colors.teal : '#FFFFFF',
        stroke: idx === 0 ? colors.teal : colors.borderStrong,
        'stroke-width': 2,
      },
      stepWrap
    )
  );

  svgText(
    t('b1.s3.diffCaption', 'Random noise → shaped into an image'),
    {
      x: 0,
      y: 156,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    leftInner
  );

  // ── Middle Right: Autoregressive Next-Word Loop + Mini Probability Picker ─
  const rightWrap = svgEl('g', { transform: 'translate(1335, 412)' }, g);
  const rightInner = svgEl('g', { opacity: 0 }, rightWrap);

  svgText(
    t('b1.ring.autoregressive', 'Autoregressive → LLMs (text)'),
    {
      x: 0,
      y: -152,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.display,
      'font-size': 28,
      'font-weight': 700,
    },
    rightInner
  );

  // Input arrow into LLM pill
  svgEl(
    'path',
    {
      d: 'M -108 -22 L -78 -22 M -84 -27 L -78 -22 L -84 -17',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightInner
  );
  // Output arrow from LLM pill to probability picker
  svgEl(
    'path',
    {
      d: 'M 78 -22 L 106 -22 M 100 -27 L 106 -22 L 100 -17',
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    rightInner
  );

  // LLM core pill
  svgEl(
    'rect',
    {
      x: -70,
      y: -56,
      width: 140,
      height: 68,
      rx: 34,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 2.8,
    },
    rightInner
  );
  svgText(
    t('b1.s3.llmBadge', 'LLM'),
    {
      x: 0,
      y: -13,
      'text-anchor': 'middle',
      fill: colors.teal,
      'font-family': fonts.display,
      'font-size': 27,
      'font-weight': 700,
    },
    rightInner
  );

  // Context words on left + subtle cursor caret
  const ctxText = svgText(
    t('b1.s3.contextWords', '"Once upon a"'),
    {
      x: -120,
      y: -15,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 23,
      'font-weight': 600,
      opacity: 0,
    },
    rightInner
  );
  const arCaret = svgEl(
    'rect',
    { x: -115, y: -34, width: 2.5, height: 24, rx: 1.2, fill: colors.teal, opacity: 0 },
    rightInner
  );

  // Miniature Next-Word Probability Picker card on right
  const pickerWrap = svgEl('g', { transform: 'translate(116, -68)' }, rightInner);
  const nextWord = svgEl('g', { opacity: 0 }, pickerWrap);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 210,
      height: 102,
      rx: 12,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    nextWord
  );
  // Top row highlight (chosen next word)
  svgEl(
    'rect',
    {
      x: 6,
      y: 6,
      width: 198,
      height: 32,
      rx: 8,
      fill: colors.tealSoft,
      stroke: colors.teal,
      'stroke-width': 1.3,
    },
    nextWord
  );
  svgText(
    t('b1.s3.nextWord', '"time"'),
    {
      x: 14,
      y: 27,
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 700,
    },
    nextWord
  );
  const probBar1 = svgEl('rect', { x: 112, y: 17, width: 0, height: 9, rx: 4.5, fill: colors.teal }, nextWord);
  svgText(
    '78%',
    {
      x: 198,
      y: 26,
      'text-anchor': 'end',
      fill: colors.teal,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 700,
    },
    nextWord
  );
  // Runner-up candidate rows (purely pictorial bars + percentages — zero untranslated words)
  svgEl('rect', { x: 16, y: 50, width: 58, height: 8, rx: 4, fill: '#EAEAEF' }, nextWord);
  const probBar2 = svgEl('rect', { x: 112, y: 50, width: 0, height: 8, rx: 4, fill: '#A1A1AA' }, nextWord);
  svgText(
    '11%',
    { x: 198, y: 58, 'text-anchor': 'end', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 },
    nextWord
  );
  svgEl('rect', { x: 16, y: 74, width: 44, height: 8, rx: 4, fill: '#F0F0F5' }, nextWord);
  const probBar3 = svgEl('rect', { x: 112, y: 74, width: 0, height: 8, rx: 4, fill: '#D4D4DC' }, nextWord);
  svgText(
    '5%',
    { x: 198, y: 82, 'text-anchor': 'end', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 },
    nextWord
  );

  // Feedback loop cubic bezier from probability picker back into context
  const fbP0 = { x: 210, y: 40 };
  const fbP1 = { x: 210, y: 118 };
  const fbP2 = { x: -206, y: 118 };
  const fbP3 = { x: -206, y: 8 };
  const feedbackPath = svgEl(
    'path',
    {
      d: `M ${fbP0.x} ${fbP0.y} C ${fbP1.x} ${fbP1.y} ${fbP2.x} ${fbP2.y} ${fbP3.x} ${fbP3.y}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.4,
      'stroke-dasharray': '6 5',
    },
    rightInner
  );
  prepStrokeDraw(feedbackPath);

  const feedbackArrow = svgEl(
    'path',
    {
      d: `M ${fbP3.x - 6} ${fbP3.y + 9} L ${fbP3.x} ${fbP3.y} L ${fbP3.x + 6} ${fbP3.y + 9}`,
      fill: 'none',
      stroke: colors.teal,
      'stroke-width': 2.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: 0,
    },
    rightInner
  );
  const loopPulse = svgEl(
    'circle',
    { cx: fbP0.x, cy: fbP0.y, r: 5.5, fill: colors.teal, opacity: 0 },
    rightInner
  );
  const pulseState = { t: 0 };

  svgText(
    t('b1.s3.arCaption', 'One word at a time · fed back in (ChatGPT)'),
    {
      x: 0,
      y: 156,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    rightInner
  );

  // ── Bottom Full-Width Segue: Minimal Phone Keyboard vs. LLM Scale ─────────
  const botWrap = svgEl('g', { transform: 'translate(960, 758)' }, g);
  const botInner = svgEl('g', { opacity: 0 }, botWrap);

  svgEl(
    'line',
    { x1: -720, y1: -116, x2: 720, y2: -116, stroke: colors.border, 'stroke-width': 1.5 },
    botInner
  );
  svgText(
    t('b1.segue.phone', 'Phone keyboard autocomplete vs. LLM'),
    {
      x: 0,
      y: -74,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 27,
      'font-weight': 700,
    },
    botInner
  );

  // Left: Minimalist smartphone message bubble + 3-pill suggestion bar + keycap strip
  const phoneCenterX = -378;
  svgEl(
    'rect',
    {
      x: -692,
      y: -44,
      width: 628,
      height: 44,
      rx: 16,
      fill: '#F5F5F7',
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    botInner
  );
  svgText(
    t('b1.s3.phoneChain', '"I am not sure if you have a good time to be a..."'),
    {
      x: phoneCenterX,
      y: -16,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 17.5,
      'font-weight': 500,
    },
    botInner
  );

  // 3 tactile keyboard suggestion pills (middle pill highlighted with tap ripple)
  const pillW = 112;
  const pillGap = 14;
  const pillStartX = phoneCenterX - (pillW * 3 + pillGap * 2) / 2;
  const midPillWrap = svgEl('g', { transform: `translate(${phoneCenterX}, 30)` }, botInner);
  const midPillInner = svgEl('g', {}, midPillWrap);

  for (let p = 0; p < 3; p++) {
    const px = pillStartX + p * (pillW + pillGap);
    if (p === 1) {
      // Middle pill animated for tap-press
      svgEl(
        'rect',
        {
          x: -pillW / 2,
          y: -16,
          width: pillW,
          height: 32,
          rx: 10,
          fill: '#FFFFFF',
          stroke: colors.textPrimary,
          'stroke-width': 2,
        },
        midPillInner
      );
      // 3 crisp dots inside middle pill (locale-neutral pictorial suggestion)
      for (const dx of [-16, 0, 16]) {
        svgEl('circle', { cx: dx, cy: 0, r: 3.2, fill: colors.textPrimary }, midPillInner);
      }
    } else {
      svgEl(
        'rect',
        {
          x: px,
          y: 14,
          width: pillW,
          height: 32,
          rx: 10,
          fill: '#F5F5F7',
          stroke: colors.borderStrong,
          'stroke-width': 1.2,
        },
        botInner
      );
      svgEl(
        'rect',
        { x: px + 26, y: 27, width: 60, height: 6, rx: 3, fill: '#D4D4DC' },
        botInner
      );
    }
  }
  // Expanding tap ripple on middle suggestion pill
  const tapRing = svgEl(
    'circle',
    { cx: phoneCenterX, cy: 30, r: 8, fill: 'none', stroke: colors.rose, 'stroke-width': 2, opacity: 0 },
    botInner
  );

  // Whisper-light 1-row smartphone keycap strip below suggestion pills
  for (let k = 0; k < 10; k++) {
    svgEl(
      'rect',
      {
        x: pillStartX + k * 37,
        y: 56,
        width: 31,
        height: 11,
        rx: 3.5,
        fill: '#EAEAEF',
      },
      botInner
    );
  }

  svgText(
    t('b1.s3.phoneShort', 'Phone keyboard · tiny scale → nonsense'),
    {
      x: phoneCenterX,
      y: 98,
      'text-anchor': 'middle',
      fill: colors.rose,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    botInner
  );

  // Center VS badge
  svgEl(
    'circle',
    { cx: 0, cy: 14, r: 22, fill: '#FAFAFC', stroke: colors.borderStrong, 'stroke-width': 1.4 },
    botInner
  );
  svgText(
    t('b1.s3.vs', 'vs.'),
    {
      x: 0,
      y: 21,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.display,
      'font-size': 19,
      'font-weight': 700,
    },
    botInner
  );

  // Right: Ascending 3-tier scale bars + LLM Segue copy
  const scaleBars: { el: SVGRectElement; targetY: number; targetH: number }[] = [];
  const scaleSpecs = [
    { x: 64, h: 20, fill: '#CCFBF1' },
    { x: 92, h: 44, fill: '#5EEAD4' },
    { x: 120, h: 78, fill: colors.teal },
  ];
  const scaleBaseY = 48;
  for (const s of scaleSpecs) {
    const bar = svgEl(
      'rect',
      {
        x: s.x,
        y: scaleBaseY,
        width: 20,
        height: 0,
        rx: 5,
        fill: s.fill,
      },
      botInner
    );
    scaleBars.push({ el: bar, targetY: scaleBaseY - s.h, targetH: s.h });
  }

  svgText(
    t('b1.s3.llmChain', 'Same next-word game · essays & conversation'),
    {
      x: 164,
      y: 4,
      'text-anchor': 'start',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 700,
    },
    botInner
  );
  svgText(
    t('b1.s3.dialUp', 'Watch fluency appear as we increase the size →'),
    {
      x: 164,
      y: 44,
      'text-anchor': 'start',
      fill: colors.teal,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 700,
    },
    botInner
  );

  let tl: gsap.core.Timeline | null = null;
  let segueTl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    segueTl?.kill();
    tl = null;
    segueTl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(g.querySelectorAll('*'));
    gsap.killTweensOf(pulseState);
  };

  const resetVisuals = (showBreadcrumbBase: boolean) => {
    prepStrokeDraw(feedbackPath);
    gsap.set(crumbInner, { opacity: showBreadcrumbBase ? 1 : 0 });
    gsap.set([leftInner, rightInner, ctxText, arCaret, nextWord, feedbackArrow, loopPulse, botInner, tapRing], {
      opacity: 0,
      y: 0,
      x: 0,
    });
    gsap.set([roughSilhouette, crispScene], { opacity: 0 });
    gsap.set([fineNoiseLayer, coarseNoiseLayer], { opacity: 1 });
    gsap.set(frameBorder, { attr: { stroke: colors.borderStrong } });
    gsap.set(diffStepFill, { attr: { width: 0 } });
    diffStepDots.forEach((d, idx) =>
      gsap.set(d, {
        attr: {
          fill: idx === 0 ? colors.teal : '#FFFFFF',
          stroke: idx === 0 ? colors.teal : colors.borderStrong,
        },
      })
    );
    gsap.set([probBar1, probBar2, probBar3], { attr: { width: 0 } });
    pulseState.t = 0;
    gsap.set(loopPulse, { attr: { cx: fbP0.x, cy: fbP0.y } });
    gsap.set(midPillInner, { scale: 1, transformOrigin: 'center center' });
    gsap.set(tapRing, { attr: { r: 8 }, opacity: 0 });
    for (const sb of scaleBars) {
      gsap.set(sb.el, { attr: { y: scaleBaseY, height: 0 } });
    }
  };

  const addLoopPulseAnim = (targetTl: gsap.core.Timeline, at: number) => {
    pulseState.t = 0;
    targetTl
      .to(feedbackPath, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut' }, at)
      .to(feedbackArrow, { opacity: 1, duration: 0.2 }, at + 0.65)
      .set(loopPulse, { opacity: 1 }, at + 0.15)
      .to(
        pulseState,
        {
          t: 1,
          duration: 0.85,
          ease: 'power1.inOut',
          onUpdate: () => {
            const pt = cubicBezierPoint(fbP0, fbP1, fbP2, fbP3, pulseState.t);
            loopPulse.setAttribute('cx', pt.x.toFixed(1));
            loopPulse.setAttribute('cy', pt.y.toFixed(1));
          },
        },
        at + 0.15
      )
      .to(loopPulse, { opacity: 0, duration: 0.2 }, at + 0.96);
  };

  const playSeguePhase = () => {
    segueTl?.kill();
    segueTl = gsap.timeline();
    segueTl
      .fromTo(botInner, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, 0)
      // Tactile tap-press on the middle phone suggestion pill
      .to(midPillInner, { scale: 0.91, duration: 0.14, ease: 'power2.in' }, 0.45)
      .to(midPillInner, { scale: 1, duration: 0.24, ease: 'back.out(2)' }, 0.59)
      .fromTo(
        tapRing,
        { opacity: 0.85, attr: { r: 8 } },
        { opacity: 0, attr: { r: 30 }, duration: 0.55, ease: 'power2.out', immediateRender: false },
        0.52
      );
    // Ascending LLM scale bars on the right
    scaleBars.forEach((sb, idx) => {
      segueTl!.to(
        sb.el,
        { attr: { y: sb.targetY, height: sb.targetH }, duration: 0.48, ease: 'power2.out' },
        0.38 + idx * 0.12
      );
    });
    ctx.trackAnim?.(segueTl);
    return segueTl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-2.1-genai-llms'));
    resetVisuals(false);

    tl = gsap.timeline();

    tl.to(crumbInner, { opacity: 1, duration: 0.45 }, 0.05)
      // 1. Diffusion denoising live (3 genuine visual stages)
      .fromTo(leftInner, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45 }, 0.6)
      // Step 2: coarse grain clears, wireframe silhouette emerges
      .to(coarseNoiseLayer, { opacity: 0.14, duration: 0.72, ease: 'power1.inOut' }, 1.6)
      .to(fineNoiseLayer, { opacity: 0.45, duration: 0.72, ease: 'power1.inOut' }, 1.6)
      .to(roughSilhouette, { opacity: 0.95, duration: 0.65, ease: 'power2.out' }, 1.65)
      .to(crispScene, { opacity: 0.42, duration: 0.72, ease: 'power1.inOut' }, 1.65)
      .to(diffStepFill, { attr: { width: 72 }, duration: 0.6, ease: 'power2.out' }, 1.65)
      .set(diffStepDots[1], { attr: { fill: colors.teal, stroke: colors.teal } }, 2.15)
      // Step 3: crisp finished illustration locks in
      .to([coarseNoiseLayer, fineNoiseLayer, roughSilhouette], { opacity: 0, duration: 0.7, ease: 'power2.out' }, 2.6)
      .to(crispScene, { opacity: 1, duration: 0.7, ease: 'power2.out' }, 2.6)
      .to(frameBorder, { attr: { stroke: colors.teal }, duration: 0.4 }, 2.75)
      .to(diffStepFill, { attr: { width: 144 }, duration: 0.6, ease: 'power2.out' }, 2.6)
      .set(diffStepDots[2], { attr: { fill: colors.teal, stroke: colors.teal } }, 3.1)
      // 2. Autoregressive LLM loop + probability bar picker
      .fromTo(rightInner, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45 }, 4.1)
      .to([ctxText, arCaret], { opacity: 1, duration: 0.35 }, 4.55)
      .fromTo(nextWord, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.45, ease: 'back.out(1.4)', immediateRender: false }, 4.95)
      .to(probBar1, { attr: { width: 52 }, duration: 0.45, ease: 'power2.out' }, 5.1)
      .to(probBar2, { attr: { width: 16 }, duration: 0.4, ease: 'power2.out' }, 5.18)
      .to(probBar3, { attr: { width: 9 }, duration: 0.38, ease: 'power2.out' }, 5.24);
    addLoopPulseAnim(tl, 5.55);
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.add(() => {
        ctx.setCaption(ctx.getCueText('ch01-2.1-autocomplete-segue'));
        playSeguePhase();
      }, 6.8);
    }
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'breadcrumb') {
        const pTl = gsap.timeline();
        pTl.fromTo(crumbInner, { opacity: 0.35 }, { opacity: 1, duration: 0.42 }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'diffStart') {
        const pTl = gsap.timeline();
        pTl.fromTo(leftInner, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'diffClear') {
        const pTl = gsap.timeline();
        pTl
          .to(coarseNoiseLayer, { opacity: 0.14, duration: 0.72, ease: 'power1.inOut' }, 0)
          .to(fineNoiseLayer, { opacity: 0.45, duration: 0.72, ease: 'power1.inOut' }, 0)
          .to(roughSilhouette, { opacity: 0.95, duration: 0.65, ease: 'power2.out' }, 0.05)
          .to(crispScene, { opacity: 0.42, duration: 0.72, ease: 'power1.inOut' }, 0.05)
          .to(diffStepFill, { attr: { width: 72 }, duration: 0.6, ease: 'power2.out' }, 0.05)
          .set(diffStepDots[1], { attr: { fill: colors.teal, stroke: colors.teal } }, 0.55);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'diffDone') {
        const pTl = gsap.timeline();
        pTl
          .to([coarseNoiseLayer, fineNoiseLayer, roughSilhouette], { opacity: 0, duration: 0.7, ease: 'power2.out' }, 0)
          .to(crispScene, { opacity: 1, duration: 0.7, ease: 'power2.out' }, 0)
          .to(frameBorder, { attr: { stroke: colors.teal }, duration: 0.4 }, 0.12)
          .to(diffStepFill, { attr: { width: 144 }, duration: 0.6, ease: 'power2.out' }, 0)
          .set(diffStepDots[2], { attr: { fill: colors.teal, stroke: colors.teal } }, 0.5);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'arStart') {
        const pTl = gsap.timeline();
        pTl.fromTo(rightInner, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'arNext') {
        const pTl = gsap.timeline();
        pTl
          .to([ctxText, arCaret], { opacity: 1, duration: 0.32 }, 0)
          .fromTo(nextWord, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.45, ease: 'back.out(1.4)', immediateRender: false }, 0.25)
          .to(probBar1, { attr: { width: 52 }, duration: 0.45, ease: 'power2.out' }, 0.38)
          .to(probBar2, { attr: { width: 16 }, duration: 0.4, ease: 'power2.out' }, 0.46)
          .to(probBar3, { attr: { width: 9 }, duration: 0.38, ease: 'power2.out' }, 0.52);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'arLoop') {
        const pTl = gsap.timeline();
        addLoopPulseAnim(pTl, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'segue') return playSeguePhase();
    },
    destroy() {
      killAll();
      root.innerHTML = '';
      ctx.defs.querySelector(`#${uid}-b-diffclip`)?.remove();
    },
  };
}

export const s3GenaiAndSegue: SlicePrototype = {
  id: 'ch01-b21-s3',
  beatCode: '2.1',
  order: 3,
  title: 'Generative AI (Diffusion + LLMs) & Autocomplete Segue',
  subtitle: 'Earn Generative AI inside DL, contrast Diffusion vs. Autoregressive LLMs, and segue to Beat 2.2.',
  cueIds: ['ch01-2.1-genai-llms', 'ch01-2.1-autocomplete-segue'],
  variants: [
    {
      id: 'a',
      label: 'A · Full Nested Map + Two Lanes',
      summary: 'Complete 4-ring map on the left branching into 3-step Diffusion, token loop LLMs, and phone segue.',
    },
    {
      id: 'b',
      label: 'B · Live Denoise + Autocomplete Showdown',
      summary: 'Breadcrumb hierarchy above live single-frame denoising, LLM feedback loop, and phone-vs-LLM segue.',
    },
  ],
  defaultVariant: 'a',
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
