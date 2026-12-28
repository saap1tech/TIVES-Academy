import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { createSvgPillButton, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

type RuleKey = 'free' | 'link' | 'urgent';

interface EmailSpec {
  id: 'l1' | 'l2' | 'l3' | 's1' | 's2' | 's3';
  key: string;
  fallback: string;
  isSpam: boolean;
  triggers: Record<RuleKey, boolean>;
}

const EMAILS: readonly EmailSpec[] = [
  {
    id: 'l1',
    key: 'b2.email.l1',
    fallback: 'FREE coffee in the breakroom until 3pm!',
    isSpam: false,
    triggers: { free: true, link: false, urgent: false },
  },
  {
    id: 's1',
    key: 'b2.email.s1',
    fallback: 'FREE gift card! Claim at promo.biz/win',
    isSpam: true,
    triggers: { free: true, link: true, urgent: false },
  },
  {
    id: 'l2',
    key: 'b2.email.l2',
    fallback: 'Dinner photos are up: photos.app/trip',
    isSpam: false,
    triggers: { free: false, link: true, urgent: false },
  },
  {
    id: 's2',
    key: 'b2.email.s2',
    fallback: 'URGENT: Bank locked! Verify at pay-check.co',
    isSpam: true,
    triggers: { free: false, link: true, urgent: true },
  },
  {
    id: 'l3',
    key: 'b2.email.l3',
    fallback: "URGENT: Mom's flight lands at 6, can you grab her?",
    isSpam: false,
    triggers: { free: false, link: false, urgent: true },
  },
  {
    id: 's3',
    key: 'b2.email.s3',
    fallback: "Hi, your parcel couldn't be delivered. Reply with your address.",
    isSpam: true,
    triggers: { free: false, link: false, urgent: false },
  },
];

const RULES: readonly { id: RuleKey; key: string; fallback: string }[] = [
  { id: 'free', key: 'b2.rule.free', fallback: 'Contains "FREE"' },
  { id: 'link', key: 'b2.rule.link', fallback: 'Has external link' },
  { id: 'urgent', key: 'b2.rule.urgent', fallback: 'Urgent / ALL CAPS' },
];

interface EvalResult {
  blockedById: Record<string, boolean>;
  correct: number;
  falsePositives: number;
  missedSpam: number;
  blockedCount: number;
  keptCount: number;
}

function evaluateFilter(active: Record<RuleKey, boolean>): EvalResult {
  const blockedById: Record<string, boolean> = {};
  let correct = 0;
  let falsePositives = 0;
  let missedSpam = 0;
  let blockedCount = 0;

  for (const em of EMAILS) {
    const blocked =
      (active.free && em.triggers.free) ||
      (active.link && em.triggers.link) ||
      (active.urgent && em.triggers.urgent);
    blockedById[em.id] = blocked;
    if (blocked) blockedCount++;
    if (blocked && em.isSpam) {
      correct++;
    } else if (!blocked && !em.isSpam) {
      correct++;
    } else if (blocked && !em.isSpam) {
      falsePositives++;
    } else {
      missedSpam++;
    }
  }

  return {
    blockedById,
    correct,
    falsePositives,
    missedSpam,
    blockedCount,
    keptCount: EMAILS.length - blockedCount,
  };
}

function splitTwoLines(text: string, maxFirstLine: number): [string, string] | [string] {
  if (text.length <= maxFirstLine) return [text];
  const cut = text.lastIndexOf(' ', maxFirstLine);
  if (cut <= 0) return [text];
  return [text.slice(0, cut), text.slice(cut + 1)];
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT A — Top Switch Strip + Two Open Columns
 * ──────────────────────────────────────────────────────────────────────────── */

function drawRuleIcon(
  parent: SVGGElement,
  ruleId: RuleKey,
  cx: number,
  cy: number,
  stroke: string,
  scale = 1
): SVGGElement {
  const g = svgEl('g', { transform: `translate(${cx}, ${cy}) scale(${scale})`, 'pointer-events': 'none' }, parent);
  const s = {
    fill: 'none',
    stroke,
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  if (ruleId === 'free') {
    svgEl('path', { d: 'M -8 -2 L -2 -8 L 8 -8 L 8 2 L 2 8 L -8 -2 Z', ...s }, g);
    svgEl('circle', { cx: 3.5, cy: -3.5, r: 1.4, fill: stroke }, g);
  } else if (ruleId === 'link') {
    svgEl('path', { d: 'M -2 2 L 2 -2', ...s }, g);
    svgEl('path', { d: 'M -7 3 L -4 6 C -2.2 7.8 0.5 7.8 2.2 6 L 4.5 3.7', ...s }, g);
    svgEl('path', { d: 'M 7 -3 L 4 -6 C 2.2 -7.8 -0.5 -7.8 -2.2 -6 L -4.5 -3.7', ...s }, g);
  } else {
    svgEl('path', { d: 'M 0 -8.5 L 9 7.5 L -9 7.5 Z', ...s }, g);
    svgEl('line', { x1: 0, y1: -2.5, x2: 0, y2: 2.2, ...s }, g);
    svgEl('circle', { cx: 0, cy: 5, r: 1.1, fill: stroke }, g);
  }
  return g;
}

function setIconColor(iconG: SVGGElement, stroke: string): void {
  iconG.querySelectorAll('path, line, rect, polygon').forEach((el) => el.setAttribute('stroke', stroke));
  iconG.querySelectorAll('circle').forEach((el) => {
    if (el.getAttribute('fill') && el.getAttribute('fill') !== 'none') {
      el.setAttribute('fill', stroke);
    } else {
      el.setAttribute('stroke', stroke);
    }
  });
}

function drawCardAvatar(
  parent: SVGGElement,
  id: EmailSpec['id'],
  cx: number,
  cy: number
): { bg: SVGCircleElement; glyph: SVGGElement } {
  const wrap = svgEl('g', { transform: `translate(${cx}, ${cy})` }, parent);
  const bg = svgEl('circle', { cx: 0, cy: 0, r: 14.5, fill: colors.greenSoft }, wrap);
  const glyph = svgEl('g', { transform: 'scale(0.74)' }, wrap);
  const s = {
    fill: 'none',
    stroke: colors.green,
    'stroke-width': 2.2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };

  if (id === 'l1') {
    svgEl('path', { d: 'M -7 -2 L -7 6 C -7 8.5 -5 10 -2.5 10 L 2.5 10 C 5 10 7 8.5 7 6 L 7 -2 Z', ...s }, glyph);
    svgEl('path', { d: 'M 7 0 L 10 0 C 11.5 0 12 1 12 2.5 C 12 4 11.5 5 10 5 L 7 5', ...s }, glyph);
    svgEl('path', { d: 'M -3 -6 C -3 -8 -1.5 -8.5 -1.5 -10 M 2 -6 C 2 -8 3.5 -8.5 3.5 -10', ...s, 'stroke-width': 1.8 }, glyph);
  } else if (id === 'l2') {
    svgEl('rect', { x: -10, y: -5, width: 20, height: 14, rx: 3, ...s }, glyph);
    svgEl('path', { d: 'M -4 -5 L -2.5 -8.5 L 2.5 -8.5 L 4 -5', ...s }, glyph);
    svgEl('circle', { cx: 0, cy: 2, r: 3.6, ...s }, glyph);
  } else if (id === 'l3') {
    svgEl('path', { d: 'M -9 1 L 10 -8 L 4 9 L 0 3 Z', ...s }, glyph);
    svgEl('path', { d: 'M 0 3 L 10 -8', ...s, 'stroke-width': 1.8 }, glyph);
  } else if (id === 's1') {
    svgEl('rect', { x: -8.5, y: -2, width: 17, height: 11, rx: 2, ...s }, glyph);
    svgEl('line', { x1: -10, y1: -2, x2: 10, y2: -2, ...s }, glyph);
    svgEl('line', { x1: 0, y1: -2, x2: 0, y2: 9, ...s }, glyph);
    svgEl('path', { d: 'M 0 -2 C -2 -7 -7 -7 -6 -3.5 C -5 -1.5 -2 -2 0 -2 C 2 -7 7 -7 6 -3.5 C 5 -1.5 2 -2 0 -2', ...s, 'stroke-width': 1.8 }, glyph);
  } else if (id === 's2') {
    svgEl('path', { d: 'M 0 -10 L 8.5 -6.5 L 8.5 1 C 8.5 6 4.5 9.5 0 11 C -4.5 9.5 -8.5 6 -8.5 1 L -8.5 -6.5 Z', ...s }, glyph);
    svgEl('line', { x1: 0, y1: -4.5, x2: 0, y2: 1.5, ...s, 'stroke-width': 2.2 }, glyph);
    svgEl('circle', { cx: 0, cy: 5.2, r: 1.2, fill: colors.green }, glyph);
  } else {
    svgEl('path', { d: 'M 0 -9.5 L 9 -5 L 9 5 L 0 9.5 L -9 5 L -9 -5 Z', ...s }, glyph);
    svgEl('path', { d: 'M -9 -5 L 0 -0.5 L 9 -5 M 0 -0.5 L 0 9.5', ...s, 'stroke-width': 1.8 }, glyph);
  }

  return { bg, glyph };
}

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s2-variant-a' }, ctx.root);

  const active: Record<RuleKey, boolean> = {
    free: false,
    link: false,
    urgent: false,
  };

  // ── Top Rule Switch Strip (y: 132..204)
  const topBarG = svgEl('g', { class: 'rule-strip' }, stageG);
  const pillW = 342;
  const pillH = 66;
  const pillGap = 24;
  const stripStartX = 180;
  const stripY = 132;

  const switchControls: Record<
    RuleKey,
    {
      border: SVGRectElement;
      track: SVGRectElement;
      knob: SVGCircleElement;
      label: SVGTextElement;
      icon: SVGGElement;
    }
  > = {} as Record<
    RuleKey,
    {
      border: SVGRectElement;
      track: SVGRectElement;
      knob: SVGCircleElement;
      label: SVGTextElement;
      icon: SVGGElement;
    }
  >;

  RULES.forEach((rule, idx) => {
    const x = stripStartX + idx * (pillW + pillGap);
    const wrap = svgEl(
      'g',
      {
        transform: `translate(${x}, ${stripY})`,
        cursor: 'pointer',
        role: 'switch',
        tabindex: '0',
        'aria-checked': 'false',
      },
      topBarG
    );

    const border = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: pillW,
        height: pillH,
        rx: 33,
        fill: colors.stageBg,
        stroke: colors.borderStrong,
        'stroke-width': 1.75,
      },
      wrap
    );

    const track = svgEl(
      'rect',
      {
        x: 18,
        y: pillH / 2 - 13,
        width: 46,
        height: 26,
        rx: 13,
        fill: colors.border,
      },
      wrap
    );

    const knob = svgEl(
      'circle',
      {
        cx: 31,
        cy: pillH / 2,
        r: 9.5,
        fill: colors.stageBg,
      },
      wrap
    );

    const label = svgText(
      ctx.t(rule.key, rule.fallback),
      {
        x: 76,
        y: pillH / 2 + 7,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 19.5,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
        'pointer-events': 'none',
      },
      wrap
    );

    const icon = drawRuleIcon(wrap, rule.id, pillW - 28, pillH / 2, colors.textSubtle, 0.85);

    switchControls[rule.id] = { border, track, knob, label, icon };

    const toggle = () => {
      active[rule.id] = !active[rule.id];
      wrap.setAttribute('aria-checked', String(active[rule.id]));
      sync(true);
    };

    wrap.addEventListener('click', toggle);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });

  // Live Score Pill on top right (x: 1528..1740)
  const scoreWrap = svgEl('g', { transform: `translate(1524, ${stripY})` }, topBarG);
  const scoreRect = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 216,
      height: pillH,
      rx: 33,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    scoreWrap
  );
  svgText(
    ctx.t('b2.lab.score', 'SCORE'),
    {
      x: 26,
      y: pillH / 2 + 5,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    scoreWrap
  );
  const scoreValue = svgText(
    '3 / 6',
    {
      x: 190,
      y: pillH / 2 + 8,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 24,
      'font-weight': 700,
      style: 'font-variant-numeric: tabular-nums;',
    },
    scoreWrap
  );

  // ── Two Open Columns (Inbox Left | Blocked Right)
  const columnsG = svgEl('g', { class: 'columns' }, stageG);
  const leftColX = 180;
  const rightColX = 1010;
  const colW = 730;

  // Hairline center divider
  svgEl(
    'line',
    {
      x1: 960,
      y1: 242,
      x2: 960,
      y2: 814,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    columnsG
  );

  // Left Column Header
  svgEl('circle', { cx: leftColX + 10, cy: 258, r: 6, fill: colors.green }, columnsG);
  svgText(
    ctx.t('b2.inbox.legit', 'Inbox (Keep)'),
    {
      x: leftColX + 28,
      y: 265,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    columnsG
  );
  const leftCountText = svgText(
    '6',
    {
      x: leftColX + colW - 8,
      y: 265,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
    },
    columnsG
  );

  // Right Column Header
  svgEl('circle', { cx: rightColX + 10, cy: 258, r: 6, fill: colors.rose }, columnsG);
  svgText(
    ctx.t('b2.inbox.spam', 'Blocked (Spam)'),
    {
      x: rightColX + 28,
      y: 265,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    columnsG
  );
  const rightCountText = svgText(
    '0',
    {
      x: rightColX + colW - 8,
      y: 265,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 600,
    },
    columnsG
  );

  // Minimal empty-state shield illustration + hint when no rules are active
  const emptyRightG = svgEl('g', { class: 'empty-blocked-hint' }, columnsG);
  const emptyShieldCx = rightColX + colW / 2;
  svgEl(
    'circle',
    {
      cx: emptyShieldCx,
      cy: 468,
      r: 34,
      fill: colors.surface,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
      'stroke-dasharray': '4 4',
    },
    emptyRightG
  );
  svgEl(
    'path',
    {
      d: `M ${emptyShieldCx} 452 L ${emptyShieldCx + 13} 457.5 L ${emptyShieldCx + 13} 468.5 C ${emptyShieldCx + 13} 476.5 ${emptyShieldCx + 7} 482 ${emptyShieldCx} 484.5 C ${emptyShieldCx - 7} 482 ${emptyShieldCx - 13} 476.5 ${emptyShieldCx - 13} 468.5 L ${emptyShieldCx - 13} 457.5 Z`,
      fill: 'none',
      stroke: colors.textSubtle,
      'stroke-width': 2,
      'stroke-linejoin': 'round',
    },
    emptyRightG
  );
  svgText(
    ctx.t('b2.lab.noneBlocked', 'No rules active — everything lands in Inbox'),
    {
      x: emptyShieldCx,
      y: 530,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 18.5,
      'font-weight': 500,
    },
    emptyRightG
  );

  // ── 6 Email Cards (positioned EXCLUSIVELY via GSAP x/y — never SVG transform attr!)
  const cardsG = svgEl('g', { class: 'email-cards' }, stageG);
  const cardW = colW;
  const cardH = 74;
  const cardStartY = 296;
  const cardStep = 86;
  const badgeW = 114;

  interface TriggerChip {
    ruleId: RuleKey;
    g: SVGGElement;
    bg: SVGRectElement;
    icon: SVGGElement;
  }

  interface CardVisual {
    spec: EmailSpec;
    g: SVGGElement;
    bg: SVGRectElement;
    avatarBg: SVGCircleElement;
    avatarGlyph: SVGGElement;
    badgeBg: SVGRectElement;
    badgeText: SVGTextElement;
    triggerChips: TriggerChip[];
  }

  const cards: CardVisual[] = EMAILS.map((spec) => {
    const g = svgEl('g', { class: `card-${spec.id}` }, cardsG);

    const bg = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: cardW,
        height: cardH,
        rx: 14,
        fill: colors.stageBg,
        stroke: colors.border,
        'stroke-width': 1.6,
      },
      g
    );

    const avatar = drawCardAvatar(g, spec.id, 28, cardH / 2);

    svgText(
      ctx.t(spec.key, spec.fallback),
      {
        x: 52,
        y: cardH / 2 + 5.5,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 15.5,
        'font-weight': 500,
        'letter-spacing': '-0.012em',
      },
      g
    );

    // Inline rule-trigger micro-chips (light up when an active rule catches this email)
    const triggerChips: TriggerChip[] = [];
    for (const r of RULES) {
      if (!spec.triggers[r.id]) continue;
      const chipG = svgEl('g', { opacity: 0 }, g);
      const chipBg = svgEl(
        'rect',
        {
          x: -12,
          y: -12,
          width: 24,
          height: 24,
          rx: 7,
          fill: colors.cobaltSoft,
          stroke: colors.cobalt,
          'stroke-width': 1.3,
        },
        chipG
      );
      const chipIcon = drawRuleIcon(chipG, r.id, 0, 0, colors.cobalt, 0.66);
      triggerChips.push({ ruleId: r.id, g: chipG, bg: chipBg, icon: chipIcon });
    }

    const badgeBg = svgEl(
      'rect',
      {
        x: cardW - badgeW - 12,
        y: cardH / 2 - 15,
        width: badgeW,
        height: 30,
        rx: 15,
        fill: colors.greenSoft,
      },
      g
    );

    const badgeText = svgText(
      '✓',
      {
        x: cardW - badgeW / 2 - 12,
        y: cardH / 2 + 4.5,
        'text-anchor': 'middle',
        fill: colors.green,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 600,
      },
      g
    );

    return {
      spec,
      g,
      bg,
      avatarBg: avatar.bg,
      avatarGlyph: avatar.glyph,
      badgeBg,
      badgeText,
      triggerChips,
    };
  });

  // ── Bottom Action Bar (Continue + Live Note)
  const footerG = svgEl('g', { class: 'footer-actions' }, stageG);

  const feedbackText = svgText(
    '',
    {
      x: 960,
      y: 856,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 500,
    },
    footerG
  );

  const pulseMismatches = (res: EvalResult) => {
    for (const c of cards) {
      const blocked = res.blockedById[c.spec.id];
      const wrong = (blocked && !c.spec.isSpam) || (!blocked && c.spec.isSpam);
      if (wrong) {
        gsap.fromTo(
          c.bg,
          { attr: { 'stroke-width': 3.2 } },
          { attr: { 'stroke-width': 1.75 }, duration: 0.7, ease: 'power2.out' }
        );
      }
    }
  };

  createSvgPillButton(footerG, {
    x: 845,
    y: 882,
    width: 230,
    height: 52,
    label: ctx.t('b1.cta.continue', 'Continue'),
    tone: 'primary',
    fontSize: 18,
    onClick: () => {
      const res = evaluateFilter(active);
      pulseMismatches(res);
      if (res.falsePositives > 0) {
        feedbackText.setAttribute('fill', colors.rose);
        feedbackText.textContent = ctx.t(
          'b2.lab.fbFp',
          `${res.correct} / 6 — ${res.falsePositives} real message${res.falsePositives > 1 ? 's' : ''} wrongly blocked, and ${res.missedSpam} scam${res.missedSpam > 1 ? 's' : ''} still slipped through.`
        );
        ctx.setCaption(ctx.getCueText('ch01-1.2-react-fp'));
      } else {
        feedbackText.setAttribute('fill', colors.orange);
        feedbackText.textContent = ctx.t(
          'b2.lab.fbFn',
          `${res.correct} / 6 — Real messages are safe, but ${res.missedSpam} scam${res.missedSpam > 1 ? 's' : ''} walked straight into your inbox.`
        );
        ctx.setCaption(ctx.getCueText('ch01-1.2-react-fn'));
      }
      ctx.root.dispatchEvent(
        new CustomEvent('ta-spam-lab-continue', { detail: res, bubbles: true })
      );
    },
  });

  const sync = (animate: boolean) => {
    const res = evaluateFilter(active);

    // Update switch visuals
    for (const rule of RULES) {
      const on = active[rule.id];
      const ctrl = switchControls[rule.id];
      ctrl.border.setAttribute('stroke', on ? colors.cobalt : colors.borderStrong);
      ctrl.border.setAttribute('fill', on ? colors.cobaltSoft : colors.stageBg);
      ctrl.track.setAttribute('fill', on ? colors.cobalt : colors.border);
      setIconColor(ctrl.icon, on ? colors.cobalt : colors.textSubtle);
      if (animate) {
        gsap.to(ctrl.knob, { attr: { cx: on ? 51 : 31 }, duration: 0.2, ease: 'power2.out' });
      } else {
        ctrl.knob.setAttribute('cx', String(on ? 51 : 31));
      }
    }

    // Update score & counts
    scoreValue.textContent = `${res.correct} / 6`;
    scoreValue.setAttribute(
      'fill',
      res.correct >= 4 ? colors.cobalt : res.falsePositives > 0 ? colors.rose : colors.textPrimary
    );
    scoreRect.setAttribute(
      'stroke',
      res.correct >= 4 ? colors.cobalt : colors.border
    );
    leftCountText.textContent = String(res.keptCount);
    rightCountText.textContent = String(res.blockedCount);
    emptyRightG.setAttribute('opacity', res.blockedCount === 0 ? '1' : '0');

    // Position cards smoothly into Inbox or Blocked columns
    let leftIdx = 0;
    let rightIdx = 0;

    for (const c of cards) {
      const blocked = res.blockedById[c.spec.id];
      const targetX = blocked ? rightColX : leftColX;
      const slot = blocked ? rightIdx++ : leftIdx++;
      const targetY = cardStartY + slot * cardStep;

      if (animate) {
        gsap.to(c.g, {
          x: targetX,
          y: targetY,
          duration: 0.42,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      } else {
        gsap.set(c.g, { x: targetX, y: targetY });
      }

      // Show which active rule(s) triggered this card right next to its status badge
      const isFp = blocked && !c.spec.isSpam;
      const activeChips = c.triggerChips.filter((ch) => active[ch.ruleId]);
      c.triggerChips.forEach((ch) => {
        const activeIdx = activeChips.indexOf(ch);
        if (activeIdx === -1) {
          ch.g.setAttribute('opacity', '0');
        } else {
          const cx = cardW - badgeW - 32 - (activeChips.length - 1 - activeIdx) * 28;
          ch.g.setAttribute('transform', `translate(${cx}, ${cardH / 2})`);
          ch.g.setAttribute('opacity', '1');
          const accent = isFp ? colors.rose : colors.cobalt;
          const fill = isFp ? 'rgba(225, 29, 72, 0.12)' : colors.cobaltSoft;
          ch.bg.setAttribute('stroke', accent);
          ch.bg.setAttribute('fill', fill);
          setIconColor(ch.icon, accent);
        }
      });

      // Status styling: FP (rose), FN (orange), Correct (green)
      if (isFp) {
        c.bg.setAttribute('stroke', colors.rose);
        c.bg.setAttribute('fill', colors.roseSoft);
        c.avatarBg.setAttribute('fill', 'rgba(225, 29, 72, 0.14)');
        setIconColor(c.avatarGlyph, colors.rose);
        c.badgeBg.setAttribute('fill', 'rgba(225, 29, 72, 0.14)');
        c.badgeText.setAttribute('fill', colors.rose);
        c.badgeText.textContent = ctx.t('b2.badge.fp', 'FP · Real');
      } else if (!blocked && c.spec.isSpam) {
        c.bg.setAttribute('stroke', 'rgba(234, 88, 12, 0.55)');
        c.bg.setAttribute('fill', colors.orangeSoft);
        c.avatarBg.setAttribute('fill', 'rgba(234, 88, 12, 0.15)');
        setIconColor(c.avatarGlyph, colors.orange);
        c.badgeBg.setAttribute('fill', 'rgba(234, 88, 12, 0.15)');
        c.badgeText.setAttribute('fill', colors.orange);
        c.badgeText.textContent = ctx.t('b2.badge.fn', 'FN · Scam');
      } else if (blocked && c.spec.isSpam) {
        c.bg.setAttribute('stroke', colors.border);
        c.bg.setAttribute('fill', colors.stageBg);
        c.avatarBg.setAttribute('fill', colors.greenSoft);
        setIconColor(c.avatarGlyph, colors.green);
        c.badgeBg.setAttribute('fill', colors.greenSoft);
        c.badgeText.setAttribute('fill', colors.green);
        c.badgeText.textContent = ctx.t('b2.badge.caught', '✓ Caught');
      } else {
        c.bg.setAttribute('stroke', colors.border);
        c.bg.setAttribute('fill', colors.stageBg);
        c.avatarBg.setAttribute('fill', colors.greenSoft);
        setIconColor(c.avatarGlyph, colors.green);
        c.badgeBg.setAttribute('fill', colors.greenSoft);
        c.badgeText.setAttribute('fill', colors.green);
        c.badgeText.textContent = ctx.t('b2.badge.safe', '✓ Kept');
      }
    }
  };

  let introTl: gsap.core.Timeline | null = null;
  const phaseTls: gsap.core.Timeline[] = [];

  const resetLabState = () => {
    introTl?.kill();
    introTl = null;
    for (const p of phaseTls) p.kill();
    phaseTls.length = 0;
    gsap.killTweensOf(cards.map((c) => c.g));
    gsap.killTweensOf(cards.map((c) => c.bg));
    active.free = false;
    active.link = false;
    active.urgent = false;
    feedbackText.textContent = '';
    sync(false);
  };

  const snap = () => {
    resetLabState();
    gsap.set([topBarG, columnsG, footerG], { opacity: 1 });
    gsap.set(cards.map((c) => c.g), { opacity: 1 });
  };

  const replay = () => {
    resetLabState();
    ctx.setCaption(ctx.getCueText('ch01-1.2-lab-prompt'));

    gsap.set([topBarG, columnsG, footerG], { opacity: 0 });
    gsap.set(
      cards.map((c) => c.g),
      { opacity: 0 }
    );

    introTl = gsap.timeline();
    introTl
      .to(topBarG, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.05)
      .to(columnsG, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.15)
      .to(
        cards.map((c) => c.g),
        { opacity: 1, duration: 0.36, stagger: 0.06, ease: 'power2.out' },
        0.22
      )
      .to(footerG, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.52);
    ctx.trackAnim?.(introTl);
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'switches') {
        const pTl = gsap.timeline();
        pTl.fromTo(topBarG, { opacity: 0.45 }, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'emails') {
        const pTl = gsap.timeline();
        pTl.fromTo(
          cards.map((c) => c.bg),
          { attr: { 'stroke-width': 2.6 } },
          { attr: { 'stroke-width': 1.6 }, duration: 0.45, stagger: 0.05, ease: 'power2.out' },
          0
        );
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
      if (phase === 'continue') {
        const pTl = gsap.timeline();
        pTl.to(footerG, { opacity: 0.6, duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0);
        phaseTls.push(pTl);
        ctx.trackAnim?.(pTl);
        return pTl;
      }
    },
    destroy() {
      resetLabState();
      stageG.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT B — Left Rule Gates + Flowing Email Rows (Fixed tracks sliding L/R)
 * ──────────────────────────────────────────────────────────────────────────── */

function mountVariantB(ctx: SliceMountContext): SliceInstance {
  const stageG = svgEl('g', { class: 'b2-s2-variant-b' }, ctx.root);

  const active: Record<RuleKey, boolean> = {
    free: false,
    link: false,
    urgent: false,
  };

  // ── Left Control Rail (x: 176..524, y: 152..920)
  const railG = svgEl('g', { class: 'control-rail' }, stageG);
  const railX = 176;
  const railW = 348;

  // Big Score Readout at top of rail
  const scoreCard = svgEl('g', { transform: `translate(${railX}, 152)` }, railG);
  const scoreBox = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: railW,
      height: 112,
      rx: 18,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.5,
    },
    scoreCard
  );
  svgText(
    ctx.t('b2.lab.accuracy', 'FILTER SCORE'),
    {
      x: 24,
      y: 38,
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    scoreCard
  );
  const scoreBig = svgText(
    '3 / 6',
    {
      x: 24,
      y: 88,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 40,
      'font-weight': 700,
      style: 'font-variant-numeric: tabular-nums;',
    },
    scoreCard
  );
  const scoreSub = svgText(
    '0 FP · 3 FN',
    {
      x: railW - 24,
      y: 84,
      'text-anchor': 'end',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      style: 'font-variant-numeric: tabular-nums;',
    },
    scoreCard
  );

  // 3 Stacked Rule Gate Toggles
  const switchControls: Record<
    RuleKey,
    { border: SVGRectElement; track: SVGRectElement; knob: SVGCircleElement }
  > = {} as Record<
    RuleKey,
    { border: SVGRectElement; track: SVGRectElement; knob: SVGCircleElement }
  >;

  const ruleStartY = 296;
  const ruleH = 92;
  const ruleStep = 108;

  RULES.forEach((rule, idx) => {
    const y = ruleStartY + idx * ruleStep;
    const matchCount = EMAILS.filter((e) => e.triggers[rule.id]).length;

    const wrap = svgEl(
      'g',
      {
        transform: `translate(${railX}, ${y})`,
        cursor: 'pointer',
        role: 'switch',
        tabindex: '0',
        'aria-checked': 'false',
      },
      railG
    );

    const border = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: railW,
        height: ruleH,
        rx: 16,
        fill: colors.stageBg,
        stroke: colors.borderStrong,
        'stroke-width': 1.75,
      },
      wrap
    );

    svgText(
      ctx.t(rule.key, rule.fallback),
      {
        x: 22,
        y: 42,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 20,
        'font-weight': 600,
        'letter-spacing': '-0.015em',
        'pointer-events': 'none',
      },
      wrap
    );

    svgText(
      `${matchCount} ${ctx.t('b2.lab.matches', 'emails match')}`,
      {
        x: 22,
        y: 68,
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 500,
        'pointer-events': 'none',
      },
      wrap
    );

    const track = svgEl(
      'rect',
      {
        x: railW - 68,
        y: ruleH / 2 - 14,
        width: 48,
        height: 28,
        rx: 14,
        fill: colors.border,
      },
      wrap
    );

    const knob = svgEl(
      'circle',
      {
        cx: railW - 54,
        cy: ruleH / 2,
        r: 10,
        fill: colors.stageBg,
      },
      wrap
    );

    switchControls[rule.id] = { border, track, knob };

    const toggle = () => {
      active[rule.id] = !active[rule.id];
      wrap.setAttribute('aria-checked', String(active[rule.id]));
      sync(true);
    };

    wrap.addEventListener('click', toggle);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  });

  // Feedback line + Stacked CTAs at bottom of left rail
  const railNote = svgText(
    '',
    {
      x: railX + 4,
      y: 656,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 15.5,
      'font-weight': 500,
    },
    railG
  );
  const railNote2 = svgText(
    '',
    {
      x: railX + 4,
      y: 678,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 15.5,
      'font-weight': 500,
    },
    railG
  );

  const setRailNote = (line1: string, line2: string, fill: string) => {
    railNote.setAttribute('fill', fill);
    railNote2.setAttribute('fill', fill);
    railNote.textContent = line1;
    railNote2.textContent = line2;
  };

  createSvgPillButton(railG, {
    x: railX,
    y: 716,
    width: railW,
    height: 54,
    label: ctx.t('b2.cta.submit', 'Test My Filter'),
    tone: 'primary',
    fontSize: 18,
    onClick: () => {
      const res = evaluateFilter(active);
      if (res.falsePositives > 0) {
        setRailNote(
          `${res.falsePositives} real message${res.falsePositives > 1 ? 's' : ''} wrongly blocked`,
          `and ${res.missedSpam} scam${res.missedSpam > 1 ? 's' : ''} still slipped in.`,
          colors.rose
        );
        ctx.setCaption(ctx.getCueText('ch01-1.2-react-fp'));
      } else {
        setRailNote(
          'Real messages are safe, but',
          `${res.missedSpam} scam${res.missedSpam > 1 ? 's' : ''} still sit in Inbox.`,
          colors.orange
        );
        ctx.setCaption(ctx.getCueText('ch01-1.2-react-fn'));
      }
    },
  });

  createSvgPillButton(railG, {
    x: railX,
    y: 786,
    width: railW,
    height: 52,
    label: ctx.t('b2.cta.giveUp', "Can't Win? See Why"),
    tone: 'outline',
    fontSize: 17.5,
    onClick: () => {
      active.free = false;
      active.link = true;
      active.urgent = false;
      sync(true);
      setRailNote(
        'Ceiling is 4 / 6 — the polite',
        'parcel scam matches zero rules.',
        colors.cobalt
      );
      ctx.setCaption(ctx.getCueText('ch01-1.2-explicit-spec'));
    },
  });

  // ── Right Stage: Flowing Horizontal Tracks across Center Gate Line
  const tracksG = svgEl('g', { class: 'email-tracks' }, stageG);
  const inboxX = 594;
  const gateLineX = 1170;
  const blockedX = 1204;
  const cardW = 540;
  const cardH = 88;
  const trackStartY = 216;
  const trackStep = 108;

  // Column headers
  svgEl('circle', { cx: inboxX + 10, cy: 176, r: 6, fill: colors.green }, tracksG);
  svgText(
    ctx.t('b2.inbox.legit', 'Inbox (Keep)'),
    {
      x: inboxX + 26,
      y: 183,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
    },
    tracksG
  );

  svgEl('circle', { cx: blockedX + 10, cy: 176, r: 6, fill: colors.rose }, tracksG);
  svgText(
    ctx.t('b2.inbox.spam', 'Blocked (Spam)'),
    {
      x: blockedX + 26,
      y: 183,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 22,
      'font-weight': 600,
    },
    tracksG
  );

  // Dashed vertical filter gate line
  svgEl(
    'line',
    {
      x1: gateLineX,
      y1: 158,
      x2: gateLineX,
      y2: 866,
      stroke: colors.borderStrong,
      'stroke-width': 1.75,
      'stroke-dasharray': '5 7',
    },
    tracksG
  );

  // Subtle horizontal track guide lines
  EMAILS.forEach((_, idx) => {
    const cy = trackStartY + idx * trackStep + cardH / 2;
    svgEl(
      'line',
      {
        x1: inboxX + 20,
        y1: cy,
        x2: blockedX + cardW - 20,
        y2: cy,
        stroke: colors.gridLine,
        'stroke-width': 1.5,
      },
      tracksG
    );
  });

  // 6 Email Cards sliding smoothly along their own horizontal track
  const cardsG = svgEl('g', { class: 'sliding-cards' }, stageG);

  interface TrackCard {
    spec: EmailSpec;
    g: SVGGElement;
    bg: SVGRectElement;
    dot: SVGCircleElement;
    badgeBg: SVGRectElement;
    badgeText: SVGTextElement;
    y: number;
  }

  const cards: TrackCard[] = EMAILS.map((spec, idx) => {
    const y = trackStartY + idx * trackStep;
    const g = svgEl('g', { class: `track-card-${spec.id}` }, cardsG);

    const bg = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: cardW,
        height: cardH,
        rx: 14,
        fill: colors.stageBg,
        stroke: colors.border,
        'stroke-width': 1.6,
      },
      g
    );

    const dot = svgEl('circle', { cx: 24, cy: cardH / 2, r: 5.5, fill: colors.green }, g);

    const lines = splitTwoLines(ctx.t(spec.key, spec.fallback), 39);
    if (lines.length === 1) {
      svgText(
        lines[0],
        {
          x: 44,
          y: cardH / 2 + 6,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': 17,
          'font-weight': 500,
        },
        g
      );
    } else {
      svgText(
        lines[0],
        {
          x: 44,
          y: cardH / 2 - 5,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': 16.5,
          'font-weight': 500,
        },
        g
      );
      svgText(
        lines[1],
        {
          x: 44,
          y: cardH / 2 + 18,
          fill: colors.textPrimary,
          'font-family': fonts.ui,
          'font-size': 16.5,
          'font-weight': 500,
        },
        g
      );
    }

    const badgeW = 104;
    const badgeBg = svgEl(
      'rect',
      {
        x: cardW - badgeW - 14,
        y: cardH / 2 - 14,
        width: badgeW,
        height: 28,
        rx: 14,
        fill: colors.greenSoft,
      },
      g
    );

    const badgeText = svgText(
      '✓',
      {
        x: cardW - badgeW / 2 - 14,
        y: cardH / 2 + 4.5,
        'text-anchor': 'middle',
        fill: colors.green,
        'font-family': fonts.mono,
        'font-size': 12,
        'font-weight': 600,
      },
      g
    );

    return { spec, g, bg, dot, badgeBg, badgeText, y };
  });

  const sync = (animate: boolean) => {
    const res = evaluateFilter(active);

    for (const rule of RULES) {
      const on = active[rule.id];
      const ctrl = switchControls[rule.id];
      ctrl.border.setAttribute('stroke', on ? colors.cobalt : colors.borderStrong);
      ctrl.border.setAttribute('fill', on ? colors.cobaltSoft : colors.stageBg);
      ctrl.track.setAttribute('fill', on ? colors.cobalt : colors.border);
      if (animate) {
        gsap.to(ctrl.knob, {
          attr: { cx: on ? railW - 34 : railW - 54 },
          duration: 0.2,
          ease: 'power2.out',
        });
      } else {
        ctrl.knob.setAttribute('cx', String(on ? railW - 34 : railW - 54));
      }
    }

    scoreBig.textContent = `${res.correct} / 6`;
    scoreBig.setAttribute(
      'fill',
      res.correct >= 4 ? colors.cobalt : res.falsePositives > 0 ? colors.rose : colors.textPrimary
    );
    scoreBox.setAttribute('stroke', res.correct >= 4 ? colors.cobalt : colors.border);
    scoreSub.textContent = `${res.falsePositives} FP · ${res.missedSpam} FN`;

    for (const c of cards) {
      const blocked = res.blockedById[c.spec.id];
      const targetX = blocked ? blockedX : inboxX;
      if (animate) {
        gsap.to(c.g, {
          x: targetX,
          y: c.y,
          duration: 0.4,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      } else {
        gsap.set(c.g, { x: targetX, y: c.y });
      }

      if (blocked && !c.spec.isSpam) {
        c.bg.setAttribute('stroke', colors.rose);
        c.bg.setAttribute('fill', colors.roseSoft);
        c.dot.setAttribute('fill', colors.rose);
        c.badgeBg.setAttribute('fill', 'rgba(225, 29, 72, 0.14)');
        c.badgeText.setAttribute('fill', colors.rose);
        c.badgeText.textContent = ctx.t('b2.badge.fp', 'FP · Real');
      } else if (!blocked && c.spec.isSpam) {
        c.bg.setAttribute('stroke', 'rgba(234, 88, 12, 0.55)');
        c.bg.setAttribute('fill', colors.orangeSoft);
        c.dot.setAttribute('fill', colors.orange);
        c.badgeBg.setAttribute('fill', 'rgba(234, 88, 12, 0.15)');
        c.badgeText.setAttribute('fill', colors.orange);
        c.badgeText.textContent = ctx.t('b2.badge.fn', 'FN · Scam');
      } else if (blocked && c.spec.isSpam) {
        c.bg.setAttribute('stroke', colors.border);
        c.bg.setAttribute('fill', colors.stageBg);
        c.dot.setAttribute('fill', colors.green);
        c.badgeBg.setAttribute('fill', colors.greenSoft);
        c.badgeText.setAttribute('fill', colors.green);
        c.badgeText.textContent = ctx.t('b2.badge.caught', '✓ Caught');
      } else {
        c.bg.setAttribute('stroke', colors.border);
        c.bg.setAttribute('fill', colors.stageBg);
        c.dot.setAttribute('fill', colors.green);
        c.badgeBg.setAttribute('fill', colors.greenSoft);
        c.badgeText.setAttribute('fill', colors.green);
        c.badgeText.textContent = ctx.t('b2.badge.safe', '✓ Kept');
      }
    }
  };

  let introTl: gsap.core.Timeline | null = null;

  const replay = () => {
    introTl?.kill();
    active.free = false;
    active.link = false;
    active.urgent = false;
    setRailNote('', '', colors.textMuted);
    ctx.setCaption(ctx.getCueText('ch01-1.2-lab-prompt'));

    sync(false);

    gsap.set([railG, tracksG], { opacity: 0 });
    gsap.set(
      cards.map((c) => c.g),
      { opacity: 0 }
    );

    introTl = gsap.timeline();
    introTl
      .to(railG, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.05)
      .to(tracksG, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.14)
      .to(
        cards.map((c) => c.g),
        { opacity: 1, duration: 0.36, stagger: 0.06, ease: 'power2.out' },
        0.2
      );
  };

  return {
    replay,
    destroy() {
      introTl?.kill();
      gsap.killTweensOf(cards.map((c) => c.g));
      stageG.remove();
    },
  };
}

export const s2SpamLab: SlicePrototype = {
  id: 'b2-s2-spam-lab',
  beatCode: '1.2',
  order: 2,
  title: 'Interactive 6-Email × 3-Rule Spam Lab',
  subtitle: 'Full interactive spam filter lab — 3 deterministic rules, 6 emails, max score 4/6.',
  cueIds: ['ch01-1.2-lab-prompt'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Top Switch Strip + Two Open Columns',
      summary: 'Horizontal rule toggles over two open Inbox / Blocked columns with gliding cards.',
    },
    {
      id: 'b',
      label: 'B · Left Rule Gates + Flowing Email Rows',
      summary: 'Left rule control rail + 6 fixed tracks where each email slides left/right across the gate.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? mountVariantB(ctx) : mountVariantA(ctx);
  },
};
