import gsap from 'gsap';
import { prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

// ── Clean Sculptural Vector Emblems (centered at 0, 0) ───────────────────────

function drawChatEmblem(parent: Element, stroke: string, accent: string): SVGGElement {
  const g = svgEl('g', {}, parent);
  svgEl(
    'path',
    {
      d: 'M -28 -20 H 22 A 9 9 0 0 1 31 -11 V 12 A 9 9 0 0 1 22 21 H -8 L -24 31 V 21 H -28 A 9 9 0 0 1 -37 12 V -11 A 9 9 0 0 1 -28 -20 Z',
      fill: 'none',
      stroke,
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
    },
    g
  );
  svgEl('circle', { cx: -15, cy: 1, r: 3.4, fill: accent }, g);
  svgEl('circle', { cx: -3, cy: 1, r: 3.4, fill: accent }, g);
  svgEl('circle', { cx: 9, cy: 1, r: 3.4, fill: accent }, g);
  return g;
}

function drawToothbrushEmblem(parent: Element, stroke: string, accent: string): SVGGElement {
  const g = svgEl('g', { transform: 'rotate(-34)' }, parent);
  svgEl(
    'rect',
    {
      x: -36,
      y: -5,
      width: 50,
      height: 10,
      rx: 5,
      fill: 'none',
      stroke,
      'stroke-width': 3.2,
    },
    g
  );
  svgEl(
    'line',
    {
      x1: 14,
      y1: 0,
      x2: 36,
      y2: 0,
      stroke,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
    },
    g
  );
  for (const bx of [20, 26, 32]) {
    svgEl(
      'line',
      {
        x1: bx,
        y1: -2,
        x2: bx,
        y2: -14,
        stroke: accent,
        'stroke-width': 3,
        'stroke-linecap': 'round',
      },
      g
    );
  }
  svgEl('circle', { cx: -14, cy: 0, r: 2.6, fill: accent }, g);
  return g;
}

function drawTranslateEmblem(
  parent: Element,
  stroke: string,
  accent: string
): { group: SVGGElement; accentParts: SVGElement[] } {
  const g = svgEl('g', {}, parent);
  const accentParts: SVGElement[] = [];

  // Back tile ("A")
  svgEl(
    'rect',
    {
      x: -30,
      y: -26,
      width: 34,
      height: 34,
      rx: 7,
      fill: '#FFFFFF',
      stroke,
      'stroke-width': 2.8,
    },
    g
  );
  svgText(
    'A',
    {
      x: -13,
      y: -2,
      'text-anchor': 'middle',
      fill: stroke,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 700,
    },
    g
  );

  // Front tile ("文")
  const frontRect = svgEl(
    'rect',
    {
      x: -4,
      y: -6,
      width: 34,
      height: 34,
      rx: 7,
      fill: '#FFFFFF',
      stroke: accent,
      'stroke-width': 2.8,
    },
    g
  );
  const frontGlyph = svgText(
    '文',
    {
      x: 13,
      y: 18,
      'text-anchor': 'middle',
      fill: accent,
      'font-family': fonts.ui,
      'font-size': 19,
      'font-weight': 600,
    },
    g
  );
  accentParts.push(frontRect, frontGlyph);
  return { group: g, accentParts };
}

function drawSpamEmblem(
  parent: Element,
  stroke: string,
  accent: string
): { group: SVGGElement; accentParts: SVGElement[] } {
  const g = svgEl('g', {}, parent);
  const accentParts: SVGElement[] = [];

  svgEl(
    'rect',
    {
      x: -32,
      y: -20,
      width: 52,
      height: 36,
      rx: 6,
      fill: 'none',
      stroke,
      'stroke-width': 3,
    },
    g
  );
  svgEl(
    'path',
    {
      d: 'M -30 -17 L -6 2 L 18 -17',
      fill: 'none',
      stroke,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );

  const shieldCircle = svgEl(
    'circle',
    {
      cx: 20,
      cy: 14,
      r: 13,
      fill: '#FFFFFF',
      stroke: accent,
      'stroke-width': 2.8,
    },
    g
  );
  const shieldCheck = svgEl(
    'path',
    {
      d: 'M 14.5 14 L 18.5 18 L 25.5 10.5',
      fill: 'none',
      stroke: accent,
      'stroke-width': 2.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    g
  );
  accentParts.push(shieldCircle, shieldCheck);
  return { group: g, accentParts };
}

function buildAiStamp(
  parent: Element,
  label: string,
  tiltDeg: number
): { wrap: SVGGElement; ripple: SVGCircleElement; badge: SVGGElement } {
  const wrap = svgEl('g', {}, parent);
  const ripple = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 26,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.6,
      opacity: 0,
    },
    wrap
  );
  const badge = svgEl('g', { opacity: 0 }, wrap);
  svgEl(
    'rect',
    {
      x: -44,
      y: -24,
      width: 88,
      height: 48,
      rx: 12,
      fill: colors.cobalt,
      transform: `rotate(${tiltDeg})`,
    },
    badge
  );
  svgText(
    label,
    {
      x: 0,
      y: 8,
      'text-anchor': 'middle',
      fill: '#FFFFFF',
      'font-family': fonts.mono,
      'font-size': 22,
      'font-weight': 700,
      'letter-spacing': '0.08em',
      transform: `rotate(${tiltDeg})`,
    },
    badge
  );
  return { wrap, ripple, badge };
}

// ── Variant A: Refined Sticker Paradox (Video-First Sequence) ────────────────

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const rootG = svgEl('g', { class: 's1-hook-variant-a' }, ctx.root);

  // ── Act 1: Everyday objects + playful cobalt "AI" sticker stamps ───────────
  const act1G = svgEl('g', { class: 's1a-act1' }, rootG);

  const act1Items = [
    {
      cx: 660,
      cy: 490,
      label: ctx.t('b1.s1.chatgpt', 'ChatGPT'),
      tilt: -9,
      haloFill: 'rgba(0, 102, 255, 0.065)',
      drawIcon: (p: Element) => drawChatEmblem(p, colors.textPrimary, colors.cobalt),
    },
    {
      cx: 1260,
      cy: 490,
      label: ctx.t('b1.s1.toothbrush', 'Smart toothbrush'),
      tilt: 8,
      haloFill: 'rgba(234, 88, 12, 0.065)',
      drawIcon: (p: Element) => drawToothbrushEmblem(p, colors.textPrimary, colors.orange),
    },
  ];

  const act1Nodes: SVGGElement[] = [];
  const act1Stamps: Array<{ badge: SVGGElement; ripple: SVGCircleElement }> = [];

  for (const item of act1Items) {
    const node = svgEl('g', { opacity: 0 }, act1G);
    act1Nodes.push(node);

    // Open halo (no card border)
    svgEl('circle', { cx: item.cx, cy: item.cy, r: 82, fill: item.haloFill }, node);
    const iconAnchor = svgEl('g', { transform: `translate(${item.cx}, ${item.cy})` }, node);
    item.drawIcon(iconAnchor);

    // Open confident label underneath
    svgText(
      item.label,
      {
        x: item.cx,
        y: item.cy + 136,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 34,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      node
    );

    // Cobalt "AI" sticker stamped at top-right of emblem
    const stampAnchor = svgEl(
      'g',
      { transform: `translate(${item.cx + 76}, ${item.cy - 68})` },
      node
    );
    const stamp = buildAiStamp(stampAnchor, ctx.t('b1.s1.aiBadge', 'AI'), item.tilt);
    act1Stamps.push({ badge: stamp.badge, ripple: stamp.ripple });
  }

  // ── Act 2: Everyday AI glowing softly, then fading into plain monochrome ──
  const act2G = svgEl('g', { class: 's1a-act2', opacity: 0 }, rootG);

  interface InvisibleItemRefs {
    node: SVGGElement;
    colorHalo: SVGCircleElement;
    monoHalo: SVGCircleElement;
    aiPill: SVGGElement;
    accentParts: SVGElement[];
    labelEl: SVGTextElement;
  }

  const act2Specs = [
    {
      cx: 660,
      cy: 490,
      label: ctx.t('b1.item.googleTranslate', 'Google Translate'),
      draw: (p: Element) => drawTranslateEmblem(p, colors.textPrimary, colors.teal),
    },
    {
      cx: 1260,
      cy: 490,
      label: ctx.t('b1.item.spamFilter', 'Email spam filter'),
      draw: (p: Element) => drawSpamEmblem(p, colors.textPrimary, colors.teal),
    },
  ];

  const act2Refs: InvisibleItemRefs[] = act2Specs.map((spec) => {
    const node = svgEl('g', { opacity: 0 }, act2G);

    const monoHalo = svgEl(
      'circle',
      {
        cx: spec.cx,
        cy: spec.cy,
        r: 82,
        fill: colors.surface,
        opacity: 0,
      },
      node
    );
    const colorHalo = svgEl(
      'circle',
      {
        cx: spec.cx,
        cy: spec.cy,
        r: 82,
        fill: colors.tealSoft,
      },
      node
    );

    const iconAnchor = svgEl('g', { transform: `translate(${spec.cx}, ${spec.cy})` }, node);
    const { accentParts } = spec.draw(iconAnchor);

    // Small quiet "AI" pill above the emblem that dissolves away
    const aiPillAnchor = svgEl('g', { transform: `translate(${spec.cx}, ${spec.cy - 118})` }, node);
    const aiPill = svgEl('g', {}, aiPillAnchor);
    svgEl(
      'rect',
      {
        x: -34,
        y: -17,
        width: 68,
        height: 34,
        rx: 17,
        fill: colors.tealSoft,
        stroke: colors.teal,
        'stroke-width': 1.6,
      },
      aiPill
    );
    svgText(
      ctx.t('b1.s1.aiBadge', 'AI'),
      {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        fill: colors.teal,
        'font-family': fonts.mono,
        'font-size': 15,
        'font-weight': 700,
      },
      aiPill
    );

    const labelEl = svgText(
      spec.label,
      {
        x: spec.cx,
        y: spec.cy + 136,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.display,
        'font-size': 34,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      node
    );

    return { node, colorHalo, monoHalo, aiPill, accentParts, labelEl };
  });

  // ── Act 3: Central question lands cleanly on open white space ─────────────
  const titleWrap = svgEl('g', { transform: 'translate(960, 540)' }, rootG);
  const titleGroup = svgEl('g', { opacity: 0 }, titleWrap);
  svgText(
    ctx.t('b1.title', 'What Does "AI" Actually Mean?'),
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
    titleGroup
  );
  const titleLine = svgEl(
    'line',
    {
      x1: -120,
      y1: 30,
      x2: 120,
      y2: 30,
      stroke: colors.cobalt,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
    },
    titleGroup
  );
  prepStrokeDraw(titleLine);

  // ── Video Choreography Timeline ───────────────────────────────────────────
  const tl = gsap.timeline({ paused: true });

  // Act 1: Objects appear -> AI stickers stamp playfully
  tl.fromTo(
    act1Nodes,
    { opacity: 0, y: 20 },
    { opacity: 1, y: 0, duration: 0.55, stagger: 0.22, ease: 'power3.out' },
    0.15
  );

  act1Stamps.forEach((s, i) => {
    const t = 1.0 + i * 0.42;
    tl.fromTo(
      s.badge,
      { opacity: 0, scale: 1.95 },
      { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(2.1)' },
      t
    ).fromTo(
      s.ripple,
      { opacity: 0.6, attr: { r: 24 } },
      { opacity: 0, attr: { r: 66 }, duration: 0.55, ease: 'power2.out' },
      t + 0.08
    );
  });

  // Hold briefly, then breathe and clear Act 1
  tl.to(act1G, { opacity: 0, y: -22, duration: 0.5, ease: 'power2.inOut' }, 2.75);

  // Act 2: Everyday AI appears glowing in teal, then washes into quiet monochrome
  tl.set(act2G, { opacity: 1 }, 3.2)
    .fromTo(
      act2Refs.map((r) => r.node),
      { opacity: 0, y: 20 },
      { opacity: 1, y: 0, duration: 0.55, stagger: 0.2, ease: 'power3.out' },
      3.25
    )
    // Dissolve the "AI" pill & teal glow into quiet monochrome
    .to(
      act2Refs.map((r) => r.aiPill),
      { opacity: 0, y: -12, duration: 0.65, stagger: 0.14, ease: 'power2.inOut' },
      4.35
    )
    .to(
      act2Refs.map((r) => r.colorHalo),
      { opacity: 0, duration: 0.85, stagger: 0.14, ease: 'power2.inOut' },
      4.4
    )
    .to(
      act2Refs.map((r) => r.monoHalo),
      { opacity: 1, duration: 0.85, stagger: 0.14, ease: 'power2.inOut' },
      4.4
    )
    .to(
      act2Refs.flatMap((r) => r.accentParts),
      {
        attr: { stroke: colors.textMuted },
        duration: 0.8,
        ease: 'power2.inOut',
      },
      4.45
    )
    .to(
      act2Refs.map((r) => r.labelEl),
      { fill: colors.textMuted, duration: 0.8, ease: 'power2.inOut' },
      4.5
    );

  // Clear Act 2 and land the central question
  tl.to(act2G, { opacity: 0, y: -18, duration: 0.5, ease: 'power2.inOut' }, 5.95)
    .fromTo(
      titleGroup,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' },
      6.45
    )
    .to(titleLine, { strokeDashoffset: 0, duration: 0.6, ease: 'power2.out' }, 6.7);

  const resetVisuals = () => {
    gsap.set(act1G, { opacity: 1, y: 0 });
    gsap.set(act2G, { opacity: 0, y: 0 });
    for (const r of act2Refs) {
      gsap.set(r.aiPill, { opacity: 1, y: 0 });
      gsap.set(r.colorHalo, { opacity: 1 });
      gsap.set(r.monoHalo, { opacity: 0 });
      gsap.set(r.labelEl, { fill: colors.textPrimary });
    }
    // Restore teal stroke/fill on accent parts
    act2Refs[0].accentParts[0].setAttribute('stroke', colors.teal);
    act2Refs[0].accentParts[1].setAttribute('fill', colors.teal);
    act2Refs[1].accentParts[0].setAttribute('stroke', colors.teal);
    act2Refs[1].accentParts[1].setAttribute('stroke', colors.teal);
    prepStrokeDraw(titleLine);
  };

  const replay = () => {
    ctx.setCaption(ctx.getCueText('ch01-1.1-hook'));
    resetVisuals();
    tl.restart();
  };

  replay();

  return {
    replay,
    destroy() {
      tl.kill();
      rootG.remove();
    },
  };
}

// ── Variant B: Ultra-Minimal Sequence (Single Focal Center) ──────────────────

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const rootG = svgEl('g', { class: 's1-hook-variant-b' }, ctx.root);

  // Beat 1a: ChatGPT centered
  const beatChat = svgEl('g', { opacity: 0 }, rootG);
  svgEl('circle', { cx: 960, cy: 470, r: 88, fill: 'rgba(0, 102, 255, 0.06)' }, beatChat);
  drawChatEmblem(svgEl('g', { transform: 'translate(960, 470) scale(1.12)' }, beatChat), colors.textPrimary, colors.cobalt);
  svgText(
    ctx.t('b1.s1.chatgpt', 'ChatGPT'),
    {
      x: 960,
      y: 620,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 42,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    beatChat
  );
  const chatStamp = buildAiStamp(
    svgEl('g', { transform: 'translate(1046, 398)' }, beatChat),
    ctx.t('b1.s1.aiBadge', 'AI'),
    -8
  );

  // Beat 1b: Toothbrush centered
  const beatBrush = svgEl('g', { opacity: 0 }, rootG);
  svgEl('circle', { cx: 960, cy: 470, r: 88, fill: 'rgba(234, 88, 12, 0.06)' }, beatBrush);
  drawToothbrushEmblem(svgEl('g', { transform: 'translate(960, 470) scale(1.12)' }, beatBrush), colors.textPrimary, colors.orange);
  svgText(
    ctx.t('b1.s1.toothbrush', 'Smart toothbrush'),
    {
      x: 960,
      y: 620,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 42,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    beatBrush
  );
  const brushStamp = buildAiStamp(
    svgEl('g', { transform: 'translate(1046, 398)' }, beatBrush),
    ctx.t('b1.s1.aiBadge', 'AI'),
    8
  );

  // Beat 2: Google Translate fading into monochrome
  const beatTranslate = svgEl('g', { opacity: 0 }, rootG);
  const trMonoHalo = svgEl('circle', { cx: 960, cy: 470, r: 88, fill: colors.surface, opacity: 0 }, beatTranslate);
  const trColorHalo = svgEl('circle', { cx: 960, cy: 470, r: 88, fill: colors.tealSoft }, beatTranslate);
  const trIcon = drawTranslateEmblem(
    svgEl('g', { transform: 'translate(960, 470) scale(1.15)' }, beatTranslate),
    colors.textPrimary,
    colors.teal
  );
  const trPillAnchor = svgEl('g', { transform: 'translate(960, 344)' }, beatTranslate);
  const trPill = svgEl('g', {}, trPillAnchor);
  svgEl(
    'rect',
    { x: -34, y: -17, width: 68, height: 34, rx: 17, fill: colors.tealSoft, stroke: colors.teal, 'stroke-width': 1.6 },
    trPill
  );
  svgText(
    ctx.t('b1.s1.aiBadge', 'AI'),
    { x: 0, y: 6, 'text-anchor': 'middle', fill: colors.teal, 'font-family': fonts.mono, 'font-size': 15, 'font-weight': 700 },
    trPill
  );
  const trLabel = svgText(
    ctx.t('b1.item.googleTranslate', 'Google Translate'),
    {
      x: 960,
      y: 620,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 42,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    beatTranslate
  );

  // Beat 3: Central question
  const titleAnchor = svgEl('g', { transform: 'translate(960, 540)' }, rootG);
  const titleG = svgEl('g', { opacity: 0 }, titleAnchor);
  svgText(
    ctx.t('b1.title', 'What Does "AI" Actually Mean?'),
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
    titleG
  );
  const titleLine = svgEl(
    'line',
    { x1: -120, y1: 30, x2: 120, y2: 30, stroke: colors.cobalt, 'stroke-width': 3.5, 'stroke-linecap': 'round' },
    titleG
  );
  prepStrokeDraw(titleLine);

  const tl = gsap.timeline({ paused: true });

  tl.fromTo(beatChat, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.15)
    .fromTo(chatStamp.badge, { opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, duration: 0.34, ease: 'back.out(2.1)' }, 0.65)
    .fromTo(chatStamp.ripple, { opacity: 0.55, attr: { r: 24 } }, { opacity: 0, attr: { r: 62 }, duration: 0.48, ease: 'power2.out' }, 0.72)
    .to(beatChat, { opacity: 0, y: -16, duration: 0.38, ease: 'power2.in' }, 1.55)

    .fromTo(beatBrush, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 1.95)
    .fromTo(brushStamp.badge, { opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, duration: 0.34, ease: 'back.out(2.1)' }, 2.45)
    .fromTo(brushStamp.ripple, { opacity: 0.55, attr: { r: 24 } }, { opacity: 0, attr: { r: 62 }, duration: 0.48, ease: 'power2.out' }, 2.52)
    .to(beatBrush, { opacity: 0, y: -16, duration: 0.38, ease: 'power2.in' }, 3.4)

    .fromTo(beatTranslate, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 3.85)
    .to(trPill, { opacity: 0, y: -10, duration: 0.6, ease: 'power2.inOut' }, 4.7)
    .to(trColorHalo, { opacity: 0, duration: 0.75, ease: 'power2.inOut' }, 4.75)
    .to(trMonoHalo, { opacity: 1, duration: 0.75, ease: 'power2.inOut' }, 4.75)
    .to(trIcon.accentParts[0], { attr: { stroke: colors.textMuted }, duration: 0.75 }, 4.75)
    .to(trIcon.accentParts[1], { attr: { fill: colors.textMuted }, duration: 0.75 }, 4.75)
    .to(trLabel, { fill: colors.textMuted, duration: 0.75 }, 4.8)
    .to(beatTranslate, { opacity: 0, y: -16, duration: 0.45, ease: 'power2.in' }, 6.0)

    .fromTo(titleG, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, 6.45)
    .to(titleLine, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 6.65);

  const replay = () => {
    ctx.setCaption(ctx.getCueText('ch01-1.1-hook'));
    gsap.set([beatChat, beatBrush, beatTranslate, titleG], { opacity: 0, y: 0 });
    gsap.set(trPill, { opacity: 1, y: 0 });
    gsap.set(trColorHalo, { opacity: 1 });
    gsap.set(trMonoHalo, { opacity: 0 });
    gsap.set(trLabel, { fill: colors.textPrimary });
    trIcon.accentParts[0].setAttribute('stroke', colors.teal);
    trIcon.accentParts[1].setAttribute('fill', colors.teal);
    prepStrokeDraw(titleLine);
    tl.restart();
  };

  replay();

  return {
    replay,
    destroy() {
      tl.kill();
      rootG.remove();
    },
  };
}

// ── Exported Slice Prototype ────────────────────────────────────────────────

export const s1Hook: SlicePrototype = {
  id: 'b1-s1-hook',
  beatCode: '1.1',
  order: 1,
  title: 'The AI Label Paradox',
  subtitle: 'Hype stickers vs. invisible everyday AI',
  cueIds: ['ch01-1.1-hook'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Sticker Paradox',
      summary:
        'Video-first sequence on open white space: cobalt "AI" stickers stamp onto ChatGPT and a toothbrush, then everyday AI fades into monochrome before landing on the question.',
    },
    {
      id: 'b',
      label: 'B · Ultra-Minimal Sequence',
      summary:
        'Single centered focal beat at a time: ChatGPT → toothbrush → Google Translate fading to monochrome → central question.',
    },
  ],
  mount(ctx: SliceMountContext): SliceInstance {
    if (ctx.variant === 'b') return mountVariantB(ctx);
    return mountVariantA(ctx);
  },
};
