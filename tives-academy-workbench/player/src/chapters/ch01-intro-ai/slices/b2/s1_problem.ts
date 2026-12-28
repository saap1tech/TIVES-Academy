import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { cubicBezierPoint, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

interface MessagePreview {
  id: string;
  key: string;
  fallback: string;
  kind: 'legit' | 'spam';
  triggerWord?: string;
}

const STREAM_MESSAGES: readonly MessagePreview[] = [
  {
    id: 'l1',
    key: 'b2.email.l1',
    fallback: 'FREE coffee in the breakroom until 3pm!',
    kind: 'legit',
    triggerWord: 'FREE',
  },
  {
    id: 's1',
    key: 'b2.email.s1',
    fallback: 'FREE gift card! Claim at promo.biz/win',
    kind: 'spam',
    triggerWord: 'FREE',
  },
  {
    id: 'l3',
    key: 'b2.email.l3',
    fallback: "URGENT: Mom's flight lands at 6, can you grab her?",
    kind: 'legit',
    triggerWord: 'URGENT',
  },
  {
    id: 's2',
    key: 'b2.email.s2',
    fallback: 'URGENT: Bank locked! Verify at pay-check.co',
    kind: 'spam',
    triggerWord: 'URGENT',
  },
];

const ALL_SIX_MESSAGES: readonly MessagePreview[] = [
  {
    id: 'l1',
    key: 'b2.email.l1',
    fallback: 'FREE coffee in the breakroom until 3pm!',
    kind: 'legit',
    triggerWord: 'FREE',
  },
  {
    id: 's1',
    key: 'b2.email.s1',
    fallback: 'FREE gift card! Claim at promo.biz/win',
    kind: 'spam',
    triggerWord: 'FREE',
  },
  {
    id: 'l2',
    key: 'b2.email.l2',
    fallback: 'Dinner photos are up: photos.app/trip',
    kind: 'legit',
    triggerWord: 'link',
  },
  {
    id: 's2',
    key: 'b2.email.s2',
    fallback: 'URGENT: Bank locked! Verify at pay-check.co',
    kind: 'spam',
    triggerWord: 'URGENT',
  },
  {
    id: 'l3',
    key: 'b2.email.l3',
    fallback: "URGENT: Mom's flight lands at 6, can you grab her?",
    kind: 'legit',
    triggerWord: 'URGENT',
  },
  {
    id: 's3',
    key: 'b2.email.s3',
    fallback: "Hi, your parcel couldn't be delivered. Reply with your address.",
    kind: 'spam',
  },
];

const RULE_SPECS = [
  { id: 'free', key: 'b2.rule.free', fallback: 'Contains "FREE"' },
  { id: 'link', key: 'b2.rule.link', fallback: 'Has external link' },
  { id: 'urgent', key: 'b2.rule.urgent', fallback: 'Urgent / ALL CAPS' },
] as const;

function drawEnvelopeGlyph(
  parent: SVGGElement,
  cx: number,
  cy: number,
  stroke: string,
  fillSoft: string
): void {
  svgEl('circle', { cx, cy, r: 22, fill: fillSoft }, parent);
  svgEl(
    'rect',
    {
      x: cx - 12,
      y: cy - 8.5,
      width: 24,
      height: 17,
      rx: 3.5,
      fill: 'none',
      stroke,
      'stroke-width': 2.1,
    },
    parent
  );
  svgEl(
    'path',
    {
      d: `M ${cx - 11} ${cy - 7} L ${cx} ${cy + 1.5} L ${cx + 11} ${cy - 7}`,
      fill: 'none',
      stroke,
      'stroke-width': 2.1,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    parent
  );
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Envelope Stream & Rule Gates (Video-paced left-to-right flow)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s1-variant-a' }, ctx.root);

  // Layer order: curved connectors behind cards & gates
  const connectorsG = svgEl('g', { class: 'connectors' }, stageG);
  const messagesG = svgEl('g', { class: 'messages' }, stageG);
  const gatesG = svgEl('g', { class: 'gates' }, stageG);
  const destsG = svgEl('g', { class: 'destinations' }, stageG);

  // Geometry inside safe 1920x1080 bounds (x: 160..1760, y: 120..960)
  const msgX = 180;
  const msgW = 630;
  const msgH = 92;
  const msgStartY = 278;
  const msgGap = 128;

  const gateX = 975;
  const gateW = 330;
  const gateH = 88;
  const gateYs = [334, 496, 658];

  const destX = 1468;
  const destW = 272;
  const destH = 104;
  const inboxY = 368;
  const spamY = 608;

  // Curved bezier paths from messages into the rule gate column
  const inCurves: {
    path: SVGPathElement;
    p0: { x: number; y: number };
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    p3: { x: number; y: number };
    color: string;
  }[] = [];

  const msgGateMap = [0, 0, 2, 1];
  STREAM_MESSAGES.forEach((m, idx) => {
    const sy = msgStartY + idx * msgGap + msgH / 2;
    const ty = gateYs[msgGateMap[idx]] + gateH / 2;
    const p0 = { x: msgX + msgW + 4, y: sy };
    const p1 = { x: msgX + msgW + 96, y: sy };
    const p2 = { x: gateX - 92, y: ty };
    const p3 = { x: gateX - 4, y: ty };
    const color = m.kind === 'legit' ? colors.textSubtle : colors.orange;
    const path = svgEl(
      'path',
      {
        d: `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`,
        fill: 'none',
        stroke: color,
        'stroke-width': 2.2,
        'stroke-opacity': m.kind === 'legit' ? 0.45 : 0.65,
        'stroke-linecap': 'round',
      },
      connectorsG
    );
    inCurves.push({ path, p0, p1, p2, p3, color });
  });

  // Curved bezier paths from gates out to Inbox & Blocked
  const outPaths: SVGPathElement[] = [];
  const outSpecs = [
    { gy: gateYs[0] + gateH / 2, dy: inboxY + destH / 2, color: colors.green },
    { gy: gateYs[1] + gateH / 2, dy: spamY + destH / 2, color: colors.rose },
    { gy: gateYs[2] + gateH / 2, dy: spamY + destH / 2, color: colors.rose },
  ];
  for (const s of outSpecs) {
    const p = svgEl(
      'path',
      {
        d: `M ${gateX + gateW + 4} ${s.gy} C ${gateX + gateW + 84} ${s.gy}, ${destX - 84} ${s.dy}, ${destX - 6} ${s.dy}`,
        fill: 'none',
        stroke: s.color,
        'stroke-width': 2.2,
        'stroke-opacity': 0.52,
        'stroke-linecap': 'round',
      },
      connectorsG
    );
    outPaths.push(p);
  }

  // Ambient pulse dots traveling along incoming curves
  const pulses = inCurves.map((c) =>
    svgEl(
      'circle',
      { cx: c.p0.x, cy: c.p0.y, r: 4.5, fill: c.color, opacity: 0 },
      connectorsG
    )
  );

  // Message cards (static wrapper for position, inner group for GSAP animation)
  const msgInners: SVGGElement[] = [];
  STREAM_MESSAGES.forEach((m, idx) => {
    const y = msgStartY + idx * msgGap;
    const wrap = svgEl('g', { transform: `translate(${msgX}, ${y})` }, messagesG);
    const inner = svgEl('g', { class: `msg-${m.id}` }, wrap);
    msgInners.push(inner);

    const isSpam = m.kind === 'spam';
    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: msgW,
        height: msgH,
        rx: 16,
        fill: colors.stageBg,
        stroke: isSpam ? 'rgba(234, 88, 12, 0.34)' : colors.border,
        'stroke-width': 1.75,
      },
      inner
    );

    drawEnvelopeGlyph(
      inner,
      48,
      msgH / 2,
      isSpam ? colors.orange : colors.textPrimary,
      isSpam ? colors.orangeSoft : colors.surface
    );

    const subject = ctx.t(m.key, m.fallback);
    const trimmed = subject.length > 46 ? `${subject.slice(0, 44)}…` : subject;
    svgText(
      trimmed,
      {
        x: 88,
        y: msgH / 2 + 7,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 21,
        'font-weight': 500,
        'letter-spacing': '-0.015em',
      },
      inner
    );

    // Subtle right port dot
    svgEl(
      'circle',
      {
        cx: msgW,
        cy: msgH / 2,
        r: 4.8,
        fill: colors.stageBg,
        stroke: isSpam ? colors.orange : colors.textSubtle,
        'stroke-width': 2.2,
      },
      inner
    );
  });

  // 3 Rule Gate pills (Phase 2)
  const gateInners: SVGGElement[] = [];
  const gateKnobs: SVGCircleElement[] = [];
  const gateTracks: SVGRectElement[] = [];

  RULE_SPECS.forEach((rule, idx) => {
    const y = gateYs[idx];
    const wrap = svgEl('g', { transform: `translate(${gateX}, ${y})` }, gatesG);
    const inner = svgEl('g', { class: `gate-${rule.id}` }, wrap);
    gateInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: gateW,
        height: gateH,
        rx: 16,
        fill: colors.stageBg,
        stroke: colors.cobalt,
        'stroke-width': 2,
      },
      inner
    );

    svgText(
      `IF`,
      {
        x: 24,
        y: 35,
        fill: colors.cobalt,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 700,
        'letter-spacing': '0.08em',
      },
      inner
    );

    svgText(
      ctx.t(rule.key, rule.fallback),
      {
        x: 24,
        y: 63,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 21,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      inner
    );

    // Mini tactile switch on right of gate
    const track = svgEl(
      'rect',
      {
        x: gateW - 64,
        y: gateH / 2 - 13,
        width: 44,
        height: 26,
        rx: 13,
        fill: colors.border,
      },
      inner
    );
    gateTracks.push(track);

    const knob = svgEl(
      'circle',
      {
        cx: gateW - 51,
        cy: gateH / 2,
        r: 9.5,
        fill: colors.stageBg,
      },
      inner
    );
    gateKnobs.push(knob);

    // Input & output port dots
    svgEl(
      'circle',
      {
        cx: 0,
        cy: gateH / 2,
        r: 4.8,
        fill: colors.stageBg,
        stroke: colors.cobalt,
        'stroke-width': 2.2,
      },
      inner
    );
    svgEl(
      'circle',
      {
        cx: gateW,
        cy: gateH / 2,
        r: 4.8,
        fill: colors.stageBg,
        stroke: colors.cobalt,
        'stroke-width': 2.2,
      },
      inner
    );
  });

  // Destination nodes (Inbox Keep / Blocked Spam)
  const destInners: SVGGElement[] = [];
  const destSpecs = [
    {
      y: inboxY,
      label: ctx.t('b2.inbox.legit', 'Inbox (Keep)'),
      accent: colors.green,
      soft: colors.greenSoft,
    },
    {
      y: spamY,
      label: ctx.t('b2.inbox.spam', 'Blocked (Spam)'),
      accent: colors.rose,
      soft: colors.roseSoft,
    },
  ];

  for (const d of destSpecs) {
    const wrap = svgEl('g', { transform: `translate(${destX}, ${d.y})` }, destsG);
    const inner = svgEl('g', {}, wrap);
    destInners.push(inner);

    svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: destW,
        height: destH,
        rx: 18,
        fill: colors.stageBg,
        stroke: colors.border,
        'stroke-width': 1.75,
      },
      inner
    );

    svgEl('circle', { cx: 36, cy: destH / 2, r: 9, fill: d.soft }, inner);
    svgEl('circle', { cx: 36, cy: destH / 2, r: 4.5, fill: d.accent }, inner);

    svgText(
      d.label,
      {
        x: 60,
        y: destH / 2 + 8,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 24,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      inner
    );

    svgEl(
      'circle',
      {
        cx: 0,
        cy: destH / 2,
        r: 5,
        fill: colors.stageBg,
        stroke: d.accent,
        'stroke-width': 2.2,
      },
      inner
    );
  }

  let mainTl: gsap.core.Timeline | null = null;
  let idleTl: gsap.core.Timeline | null = null;

  const replay = () => {
    mainTl?.kill();
    idleTl?.kill();

    ctx.setCaption(ctx.getCueText('ch01-1.2-problem'));

    inCurves.forEach((c) => prepStrokeDraw(c.path));
    outPaths.forEach((p) => prepStrokeDraw(p));

    gsap.set(msgInners, { opacity: 0, x: -32 });
    gsap.set(gateInners, { opacity: 0, y: 26 });
    gsap.set(destInners, { opacity: 0, x: 24 });
    gsap.set(pulses, { opacity: 0 });
    gateTracks.forEach((tr) => tr.setAttribute('fill', colors.border));
    gateKnobs.forEach((kn) => kn.setAttribute('cx', String(gateW - 51)));

    mainTl = gsap.timeline();

    // Phase 1: Inbox stream arrives (real messages & scams mixed together)
    mainTl
      .to(
        msgInners,
        {
          opacity: 1,
          x: 0,
          duration: 0.55,
          stagger: 0.22,
          ease: 'power3.out',
        },
        0.15
      )
      .to(
        destInners,
        {
          opacity: 1,
          x: 0,
          duration: 0.5,
          stagger: 0.16,
          ease: 'power3.out',
        },
        1.1
      )
      // Phase 2: Engineer's first instinct — 3 rule gates drop into place
      .call(() => ctx.setCaption(ctx.getCueText('ch01-1.2-rules-instinct')), [], 2.55)
      .to(
        gateInners,
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          stagger: 0.24,
          ease: 'power3.out',
        },
        2.65
      )
      .to(
        inCurves.map((c) => c.path),
        {
          strokeDashoffset: 0,
          duration: 0.65,
          stagger: 0.1,
          ease: 'power2.inOut',
        },
        3.45
      )
      .to(
        outPaths,
        {
          strokeDashoffset: 0,
          duration: 0.5,
          stagger: 0.1,
          ease: 'power2.out',
        },
        3.95
      );

    // Flip each rule switch ON sequentially
    gateKnobs.forEach((kn, i) => {
      mainTl!.to(
        kn,
        {
          attr: { cx: gateW - 33 },
          duration: 0.26,
          ease: 'power2.out',
          onStart: () => {
            gateTracks[i].setAttribute('fill', colors.cobalt);
          },
        },
        3.35 + i * 0.24
      );
    });

    // Calm ambient traveling pulses along incoming curves
    const state = { t: 0 };
    idleTl = gsap.timeline({ delay: 4.8, repeat: -1, repeatDelay: 2.0 });
    idleTl
      .set(state, { t: 0 })
      .to(pulses, { opacity: 0.85, duration: 0.18 }, 0)
      .to(
        state,
        {
          t: 1,
          duration: 1.05,
          ease: 'power1.inOut',
          onUpdate: () => {
            inCurves.forEach((c, i) => {
              const pt = cubicBezierPoint(c.p0, c.p1, c.p2, c.p3, state.t);
              pulses[i].setAttribute('cx', pt.x.toFixed(1));
              pulses[i].setAttribute('cy', pt.y.toFixed(1));
            });
          },
        },
        0
      )
      .to(pulses, { opacity: 0, duration: 0.18 }, 0.92);
  };

  return {
    replay,
    destroy() {
      mainTl?.kill();
      idleTl?.kill();
      stageG.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Clean Inbox Split & Rule Switches (Centered open composition)
 * ──────────────────────────────────────────────────────────────────────────── */

function drawSenderAvatar(
  parent: SVGGElement,
  id: string,
  cx: number,
  cy: number,
  stroke: string,
  fillSoft: string
): SVGGElement {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy})` }, parent);
  const inner = svgEl('g', {}, g);
  svgEl('circle', { cx: 0, cy: 0, r: 19, fill: fillSoft }, inner);

  const s = {
    fill: 'none',
    stroke,
    'stroke-width': 1.9,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };

  if (id === 'l1') {
    // Coworker: coffee mug with gentle steam
    svgEl('path', { d: 'M -7 -2 L -7 6 C -7 8.5 -5 10 -2.5 10 L 2.5 10 C 5 10 7 8.5 7 6 L 7 -2 Z', ...s }, inner);
    svgEl('path', { d: 'M 7 0 L 10 0 C 11.5 0 12 1 12 2.5 C 12 4 11.5 5 10 5 L 7 5', ...s }, inner);
    svgEl('path', { d: 'M -3 -6 C -3 -8 -1.5 -8.5 -1.5 -10 M 2 -6 C 2 -8 3.5 -8.5 3.5 -10', ...s, 'stroke-width': 1.6 }, inner);
  } else if (id === 'l2') {
    // Friend: camera / dinner photos
    svgEl('rect', { x: -10, y: -5, width: 20, height: 14, rx: 3, ...s }, inner);
    svgEl('path', { d: 'M -4 -5 L -2.5 -8.5 L 2.5 -8.5 L 4 -5', ...s }, inner);
    svgEl('circle', { cx: 0, cy: 2, r: 3.6, ...s }, inner);
  } else if (id === 'l3') {
    // Family: paper plane / Mom's flight
    svgEl('path', { d: 'M -9 1 L 10 -8 L 4 9 L 0 3 Z', ...s }, inner);
    svgEl('path', { d: 'M 0 3 L 10 -8', ...s, 'stroke-width': 1.6 }, inner);
  } else if (id === 's1') {
    // Scam gift card: gift box with sketchy hook/alert dot
    svgEl('rect', { x: -8.5, y: -2, width: 17, height: 11, rx: 2, ...s }, inner);
    svgEl('line', { x1: -10, y1: -2, x2: 10, y2: -2, ...s }, inner);
    svgEl('line', { x1: 0, y1: -2, x2: 0, y2: 9, ...s }, inner);
    svgEl('path', { d: 'M 0 -2 C -2 -7 -7 -7 -6 -3.5 C -5 -1.5 -2 -2 0 -2 C 2 -7 7 -7 6 -3.5 C 5 -1.5 2 -2 0 -2', ...s, 'stroke-width': 1.6 }, inner);
  } else if (id === 's2') {
    // Scam bank: alert shield
    svgEl('path', { d: 'M 0 -10 L 8.5 -6.5 L 8.5 1 C 8.5 6 4.5 9.5 0 11 C -4.5 9.5 -8.5 6 -8.5 1 L -8.5 -6.5 Z', ...s }, inner);
    svgEl('line', { x1: 0, y1: -4.5, x2: 0, y2: 1.5, ...s, 'stroke-width': 2 }, inner);
    svgEl('circle', { cx: 0, cy: 5.2, r: 1.1, fill: stroke }, inner);
  } else {
    // Scam parcel: cube parcel box with ?
    svgEl('path', { d: 'M 0 -9.5 L 9 -5 L 9 5 L 0 9.5 L -9 5 L -9 -5 Z', ...s }, inner);
    svgEl('path', { d: 'M -9 -5 L 0 -0.5 L 9 -5 M 0 -0.5 L 0 9.5', ...s, 'stroke-width': 1.6 }, inner);
  }

  return inner;
}

function drawRuleIcon(
  parent: SVGGElement,
  ruleId: 'free' | 'link' | 'urgent',
  cx: number,
  cy: number,
  stroke: string,
  scale = 1
): SVGGElement {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy}) scale(${scale})` }, parent);
  const s = {
    fill: 'none',
    stroke,
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  if (ruleId === 'free') {
    // Price tag
    svgEl('path', { d: 'M -8 -2 L -2 -8 L 8 -8 L 8 2 L 2 8 L -8 -2 Z', ...s }, g);
    svgEl('circle', { cx: 3.5, cy: -3.5, r: 1.4, fill: stroke }, g);
  } else if (ruleId === 'link') {
    // Chain link
    svgEl('path', { d: 'M -2 2 L 2 -2', ...s }, g);
    svgEl('path', { d: 'M -7 3 L -4 6 C -2.2 7.8 0.5 7.8 2.2 6 L 4.5 3.7', ...s }, g);
    svgEl('path', { d: 'M 7 -3 L 4 -6 C 2.2 -7.8 -0.5 -7.8 -2.2 -6 L -4.5 -3.7', ...s }, g);
  } else {
    // Urgent triangle
    svgEl('path', { d: 'M 0 -8.5 L 9 7.5 L -9 7.5 Z', ...s }, g);
    svgEl('line', { x1: 0, y1: -2.5, x2: 0, y2: 2.2, ...s }, g);
    svgEl('circle', { cx: 0, cy: 5, r: 1.1, fill: stroke }, g);
  }
  return g;
}

function setIconStroke(iconG: SVGGElement, stroke: string): void {
  iconG.querySelectorAll('path, line, rect, polygon').forEach((el) => el.setAttribute('stroke', stroke));
  iconG.querySelectorAll('circle').forEach((el) => {
    if (el.getAttribute('fill') && el.getAttribute('fill') !== 'none') {
      el.setAttribute('fill', stroke);
    } else {
      el.setAttribute('stroke', stroke);
    }
  });
}

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s1-variant-b' }, ctx.root);

  const connectorsG = svgEl('g', { class: 'filter-connectors' }, stageG);
  const chromeG = svgEl('g', { class: 'inbox-chrome' }, stageG);
  const listG = svgEl('g', { class: 'inbox-list' }, stageG);
  const switchesG = svgEl('g', { class: 'rule-switches' }, stageG);

  const rowW = 1080;
  const rowH = 74;
  const rowX = (1920 - rowW) / 2; // 420
  const startY = 178;
  const rowStep = 86;

  // Minimal Gallery Inbox Chrome Header (y: 128..164)
  const chromeWrap = svgEl('g', { transform: `translate(${rowX}, 128)` }, chromeG);
  const chromeInner = svgEl('g', {}, chromeWrap);
  for (let d = 0; d < 3; d++) {
    svgEl(
      'circle',
      {
        cx: 16 + d * 16,
        cy: 14,
        r: 4,
        fill: colors.borderStrong,
      },
      chromeInner
    );
  }
  // Small crisp envelope glyph in header
  svgEl(
    'rect',
    {
      x: 72,
      y: 6,
      width: 22,
      height: 16,
      rx: 3,
      fill: 'none',
      stroke: colors.textMuted,
      'stroke-width': 1.7,
    },
    chromeInner
  );
  svgEl(
    'path',
    {
      d: 'M 73 7.5 L 83 14.5 L 93 7.5',
      fill: 'none',
      stroke: colors.textMuted,
      'stroke-width': 1.7,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    chromeInner
  );
  // Subtle right legend dots (real / scam mix indicator)
  svgEl('circle', { cx: rowW - 36, cy: 14, r: 4.5, fill: colors.green }, chromeInner);
  svgEl('circle', { cx: rowW - 18, cy: 14, r: 4.5, fill: colors.orange }, chromeInner);
  svgEl(
    'line',
    {
      x1: 0,
      y1: 34,
      x2: rowW,
      y2: 34,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    chromeInner
  );

  // Rule-trigger mapping per row for visual badges
  const rowRuleTriggers: ('free' | 'link' | 'urgent')[][] = [
    ['free'], // l1
    ['free', 'link'], // s1
    ['link'], // l2
    ['link', 'urgent'], // s2
    ['urgent'], // l3
    [], // s3
  ];

  const rowInners: SVGGElement[] = [];
  const rowHighlights: SVGRectElement[] = [];
  const rowAvatars: SVGGElement[] = [];
  const rowScanBars: SVGRectElement[] = [];
  const rowTriggerBadges: Record<number, Partial<Record<'free' | 'link' | 'urgent', SVGGElement>>> = {};
  const rowCautionBadges: (SVGGElement | null)[] = [];

  ALL_SIX_MESSAGES.forEach((m, idx) => {
    const y = startY + idx * rowStep;
    const wrap = svgEl('g', { transform: `translate(${rowX}, ${y})` }, listG);
    const inner = svgEl('g', {}, wrap);
    rowInners.push(inner);

    const isSpam = m.kind === 'spam';

    const bg = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: rowW,
        height: rowH,
        rx: 14,
        fill: colors.stageBg,
        stroke: colors.border,
        'stroke-width': 1.5,
      },
      inner
    );
    rowHighlights.push(bg);

    // Scanner sweep beam (sweeps across row when a rule matches)
    const scanBar = svgEl(
      'rect',
      {
        x: 0,
        y: 6,
        width: 8,
        height: rowH - 12,
        rx: 4,
        fill: colors.cobalt,
        opacity: 0,
      },
      inner
    );
    rowScanBars.push(scanBar);

    // Expressive sender avatar glyph
    const avatar = drawSenderAvatar(
      inner,
      m.id,
      38,
      rowH / 2,
      isSpam ? colors.orange : colors.green,
      isSpam ? colors.orangeSoft : colors.greenSoft
    );
    rowAvatars.push(avatar);

    svgText(
      ctx.t(m.key, m.fallback),
      {
        x: 74,
        y: rowH / 2 + 7,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 21.5,
        'font-weight': 500,
        'letter-spacing': '-0.015em',
      },
      inner
    );

    // Rule-match trigger micro-badges (appear when the corresponding rule clicks ON)
    const badgeW = 96;
    const triggers = rowRuleTriggers[idx];
    rowTriggerBadges[idx] = {};
    triggers.forEach((ruleId, tIdx) => {
      const bx = rowW - badgeW - 36 - (triggers.length - 1 - tIdx) * 34;
      const bWrap = svgEl('g', { transform: `translate(${bx}, ${rowH / 2})` }, inner);
      const bInner = svgEl('g', { opacity: 0 }, bWrap);
      svgEl(
        'rect',
        {
          x: -14,
          y: -14,
          width: 28,
          height: 28,
          rx: 8,
          fill: isSpam ? colors.cobaltSoft : colors.roseSoft,
          stroke: isSpam ? colors.cobalt : colors.rose,
          'stroke-width': 1.4,
        },
        bInner
      );
      drawRuleIcon(bInner, ruleId, 0, 0, isSpam ? colors.cobalt : colors.rose, 0.78);
      rowTriggerBadges[idx][ruleId] = bInner;
    });

    // Subtle right tag showing real vs scam mix
    svgEl(
      'rect',
      {
        x: rowW - badgeW - 20,
        y: rowH / 2 - 15,
        width: badgeW,
        height: 30,
        rx: 15,
        fill: isSpam ? colors.orangeSoft : colors.greenSoft,
      },
      inner
    );
    svgText(
      isSpam ? ctx.t('b2.tag.scam', 'Scam') : ctx.t('b2.tag.real', 'Real'),
      {
        x: rowW - badgeW / 2 - 20,
        y: rowH / 2 + 5,
        'text-anchor': 'middle',
        fill: isSpam ? colors.orange : colors.green,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 600,
      },
      inner
    );

    // Foreshadowed false-positive caution dot (!) on Real emails when caught by a rule
    if (!isSpam) {
      const cWrap = svgEl('g', { transform: `translate(${rowW - 18}, ${rowH / 2 - 14})` }, inner);
      const cInner = svgEl('g', { opacity: 0 }, cWrap);
      svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: colors.rose }, cInner);
      svgEl(
        'line',
        {
          x1: 0,
          y1: -4.2,
          x2: 0,
          y2: 0.8,
          stroke: '#FFFFFF',
          'stroke-width': 2,
          'stroke-linecap': 'round',
        },
        cInner
      );
      svgEl('circle', { cx: 0, cy: 4, r: 1.2, fill: '#FFFFFF' }, cInner);
      rowCautionBadges.push(cInner);
    } else {
      rowCautionBadges.push(null);
    }
  });

  // Bottom horizontal rule switches (Phase 2)
  const pillW = 340;
  const pillH = 74;
  const pillGap = 30;
  const totalPillW = pillW * 3 + pillGap * 2;
  const pillStartX = (1920 - totalPillW) / 2;
  const pillY = 786;

  // Filter bus + upward connector rays from switches to inbox stack
  const busY = 736;
  const filterBus = svgEl(
    'line',
    {
      x1: rowX + 60,
      y1: busY,
      x2: rowX + rowW - 60,
      y2: busY,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-dasharray': '5 5',
      opacity: 0,
    },
    connectorsG
  );

  const ruleRays: SVGPathElement[] = [];
  const pillInners: SVGGElement[] = [];
  const pillTracks: SVGRectElement[] = [];
  const pillKnobs: SVGCircleElement[] = [];
  const pillBorders: SVGRectElement[] = [];
  const pillIcons: SVGGElement[] = [];

  RULE_SPECS.forEach((rule, idx) => {
    const x = pillStartX + idx * (pillW + pillGap);
    const cx = x + pillW / 2;

    // Upward scan ray from switch top into inbox stack bottom
    const ray = svgEl(
      'path',
      {
        d: `M ${cx} ${pillY} L ${cx} ${busY} L ${cx} ${startY + 5 * rowStep + rowH + 6}`,
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2,
        'stroke-linecap': 'round',
      },
      connectorsG
    );
    ruleRays.push(ray);

    const wrap = svgEl('g', { transform: `translate(${x}, ${pillY})` }, switchesG);
    const inner = svgEl('g', {}, wrap);
    pillInners.push(inner);

    const border = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: pillW,
        height: pillH,
        rx: 37,
        fill: colors.stageBg,
        stroke: colors.borderStrong,
        'stroke-width': 1.75,
      },
      inner
    );
    pillBorders.push(border);

    const track = svgEl(
      'rect',
      {
        x: 20,
        y: pillH / 2 - 14,
        width: 48,
        height: 28,
        rx: 14,
        fill: colors.border,
      },
      inner
    );
    pillTracks.push(track);

    const knob = svgEl(
      'circle',
      {
        cx: 34,
        cy: pillH / 2,
        r: 10.5,
        fill: colors.stageBg,
      },
      inner
    );
    pillKnobs.push(knob);

    svgText(
      ctx.t(rule.key, rule.fallback),
      {
        x: 82,
        y: pillH / 2 + 7,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 20,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
      },
      inner
    );

    const icon = drawRuleIcon(inner, rule.id, pillW - 30, pillH / 2, colors.textSubtle, 0.9);
    pillIcons.push(icon);
  });

  let tl: gsap.core.Timeline | null = null;
  let phase2Tl: gsap.core.Timeline | null = null;
  const activePhases: gsap.core.Timeline[] = [];

  const killAll = () => {
    tl?.kill();
    phase2Tl?.kill();
    tl = null;
    phase2Tl = null;
    for (const p of activePhases) p.kill();
    activePhases.length = 0;
    gsap.killTweensOf(stageG.querySelectorAll('*'));
  };

  const matchRows = [
    [0, 1], // FREE -> l1, s1
    [1, 2, 3], // Link -> s1, l2, s2
    [3, 4], // URGENT -> s2, l3
  ];
  const ruleIds: ('free' | 'link' | 'urgent')[] = ['free', 'link', 'urgent'];

  const resetVisuals = (rowsVisible: boolean) => {
    gsap.set(chromeInner, { opacity: rowsVisible ? 1 : 0 });
    gsap.set(rowInners, { opacity: rowsVisible ? 1 : 0, y: rowsVisible ? 0 : 18 });
    gsap.set(rowAvatars, { scale: 1, transformOrigin: 'center center' });
    gsap.set(rowScanBars, { opacity: 0, x: 0 });
    gsap.set(pillInners, { opacity: 0, y: 26 });
    gsap.set(filterBus, { opacity: 0 });
    ruleRays.forEach((ray) => prepStrokeDraw(ray));

    rowHighlights.forEach((r) => {
      r.setAttribute('stroke', colors.border);
      r.setAttribute('stroke-width', '1.5');
      r.setAttribute('fill', colors.stageBg);
    });
    for (let idx = 0; idx < ALL_SIX_MESSAGES.length; idx++) {
      for (const b of Object.values(rowTriggerBadges[idx])) {
        if (b) gsap.set(b, { opacity: 0, scale: 0.7, transformOrigin: 'center center' });
      }
      const c = rowCautionBadges[idx];
      if (c) gsap.set(c, { opacity: 0, scale: 0.5, transformOrigin: 'center center' });
    }
    pillTracks.forEach((tr) => tr.setAttribute('fill', colors.border));
    pillKnobs.forEach((kn) => kn.setAttribute('cx', '34'));
    pillBorders.forEach((b) => {
      b.setAttribute('stroke', colors.borderStrong);
      b.setAttribute('fill', colors.stageBg);
    });
    pillIcons.forEach((ic) => setIconStroke(ic, colors.textSubtle));
  };

  const animateRuleActivation = (targetTl: gsap.core.Timeline, i: number, at: number) => {
    const rId = ruleIds[i];
    const rows = matchRows[i];

    targetTl
      .to(filterBus, { opacity: 0.65, duration: 0.25, ease: 'power2.out' }, at)
      .to(
        pillKnobs[i],
        {
          attr: { cx: 54 },
          duration: 0.24,
          ease: 'power2.out',
          onStart: () => {
            pillTracks[i].setAttribute('fill', colors.cobalt);
            pillBorders[i].setAttribute('stroke', colors.cobalt);
            pillBorders[i].setAttribute('fill', colors.cobaltSoft);
            setIconStroke(pillIcons[i], colors.cobalt);
          },
        },
        at
      )
      .to(ruleRays[i], { strokeDashoffset: 0, duration: 0.3, ease: 'power2.out' }, at + 0.04);

    rows.forEach((rIdx, k) => {
      const isReal = ALL_SIX_MESSAGES[rIdx].kind === 'legit';
      const scanAt = at + 0.14 + k * 0.08;
      targetTl
        .fromTo(
          rowScanBars[rIdx],
          { x: 16, opacity: 0.75 },
          {
            x: rowW - 24,
            opacity: 0,
            duration: 0.42,
            ease: 'power2.inOut',
            immediateRender: false,
            onStart: () => {
              rowHighlights[rIdx].setAttribute('stroke', isReal ? colors.rose : colors.cobalt);
              rowHighlights[rIdx].setAttribute('stroke-width', '2');
              rowHighlights[rIdx].setAttribute('fill', isReal ? colors.roseSoft : colors.cobaltSoft);
            },
          },
          scanAt
        );

      const trigBadge = rowTriggerBadges[rIdx][rId];
      if (trigBadge) {
        targetTl.to(
          trigBadge,
          { opacity: 1, scale: 1, duration: 0.28, ease: 'back.out(1.6)' },
          scanAt + 0.22
        );
      }

      const caution = rowCautionBadges[rIdx];
      if (isReal && caution) {
        targetTl.to(
          caution,
          { opacity: 1, scale: 1, duration: 0.3, ease: 'back.out(1.8)' },
          scanAt + 0.28
        );
      }
    });
  };

  const revealSingleRule = (i: number): gsap.core.Timeline => {
    const pTl = gsap.timeline();
    pTl.to(
      pillInners[i],
      {
        opacity: 1,
        y: 0,
        duration: 0.38,
        ease: 'power3.out',
      },
      0
    );
    animateRuleActivation(pTl, i, 0.2);
    activePhases.push(pTl);
    ctx.trackAnim?.(pTl);
    return pTl;
  };

  const playRulesPhase = (baseDelay = 0.25) => {
    phase2Tl?.kill();
    phase2Tl = gsap.timeline();
    phase2Tl.to(
      pillInners,
      {
        opacity: 1,
        y: 0,
        duration: 0.48,
        stagger: 0.2,
        ease: 'power3.out',
      },
      baseDelay
    );

    pillKnobs.forEach((_, i) => {
      animateRuleActivation(phase2Tl!, i, baseDelay + 0.85 + i * 0.72);
    });
    ctx.trackAnim?.(phase2Tl);
    return phase2Tl;
  };

  const snap = () => {
    killAll();
    resetVisuals(true);
  };

  const replay = () => {
    killAll();
    ctx.setCaption(ctx.getCueText('ch01-1.2-problem'));
    resetVisuals(false);

    tl = gsap.timeline();

    // Phase 1: Inbox header + six mixed emails glide cleanly into view
    tl.to(chromeInner, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.05).to(
      rowInners,
      {
        opacity: 1,
        y: 0,
        duration: 0.48,
        stagger: 0.16,
        ease: 'power3.out',
      },
      0.15
    );
    ctx.trackAnim?.(tl);

    if (!ctx.isLivePlayer) {
      tl.call(() => {
        ctx.setCaption(ctx.getCueText('ch01-1.2-rules-instinct'));
        playRulesPhase(0.1);
      }, [], 2.4);
    }
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'inbox') {
        const pTl = gsap.timeline();
        pTl
          .fromTo(chromeInner, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' }, 0)
          .fromTo(
            rowInners,
            { opacity: 0, y: 18 },
            { opacity: 1, y: 0, duration: 0.45, stagger: 0.1, ease: 'power3.out' },
            0.06
          );
        activePhases.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'real') {
        const realIdx = [0, 2, 4];
        const pTl = gsap.timeline();
        pTl
          .to(
            realIdx.map((i) => rowHighlights[i]),
            { attr: { stroke: colors.green, 'stroke-width': 2.4 }, duration: 0.3, stagger: 0.08, ease: 'power2.out' },
            0
          )
          .to(
            realIdx.map((i) => rowAvatars[i]),
            { scale: 1.15, duration: 0.24, stagger: 0.08, yoyo: true, repeat: 1, ease: 'power2.out' },
            0
          )
          .to(
            realIdx.map((i) => rowHighlights[i]),
            { attr: { stroke: colors.border, 'stroke-width': 1.5 }, duration: 0.45, ease: 'power2.inOut' },
            0.9
          );
        activePhases.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'scams') {
        const scamIdx = [1, 3, 5];
        const pTl = gsap.timeline();
        pTl
          .to(
            scamIdx.map((i) => rowHighlights[i]),
            { attr: { stroke: colors.orange, 'stroke-width': 2.4 }, duration: 0.3, stagger: 0.08, ease: 'power2.out' },
            0
          )
          .to(
            scamIdx.map((i) => rowAvatars[i]),
            { scale: 1.15, duration: 0.24, stagger: 0.08, yoyo: true, repeat: 1, ease: 'power2.out' },
            0
          )
          .to(
            scamIdx.map((i) => rowHighlights[i]),
            { attr: { stroke: colors.border, 'stroke-width': 1.5 }, duration: 0.45, ease: 'power2.inOut' },
            0.9
          );
        activePhases.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'ruleFree') return revealSingleRule(0);
      if (phase === 'ruleLink') return revealSingleRule(1);
      if (phase === 'ruleUrgent') return revealSingleRule(2);
      if (phase === 'rules') return playRulesPhase(0.2);
    },
    destroy() {
      killAll();
      stageG.remove();
    },
  };
}

export const s1Problem: SlicePrototype = {
  id: 'b2-s1-problem',
  beatCode: '1.2',
  order: 1,
  title: 'Inbox Mix & Rule Instinct',
  subtitle: 'Open inbox mixing real messages and scams → 3 crisp rule gates slide into place.',
  cueIds: ['ch01-1.2-problem', 'ch01-1.2-rules-instinct'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Envelope Stream & Rule Gates',
      summary: 'Left-to-right curved flow from mixed inbox messages through 3 IF rule gates.',
    },
    {
      id: 'b',
      label: 'B · Clean Inbox Split & Rule Switches',
      summary: 'Centered 6-email inbox stack with 3 tactile rule switches clicking ON below.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
