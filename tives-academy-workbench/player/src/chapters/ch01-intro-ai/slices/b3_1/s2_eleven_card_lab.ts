import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import { createSoftShadowDef, createSvgPillButton, prepStrokeDraw, svgEl, svgText } from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';
import { drawZoneIcon } from './s1_setup_zones';

const { colors, fonts } = THEME;

type ZoneId = 'not-ai' | 'symbolic' | 'ml' | 'dl' | 'genai';

interface ZoneMeta {
  id: ZoneId;
  num: string;
  key: string;
  fallback: string;
  shortFallback: string;
  accent: string;
  soft: string;
}

const ZONES: readonly ZoneMeta[] = [
  {
    id: 'not-ai',
    num: '1',
    key: 'b1.zone.notAi',
    fallback: 'Not AI · Ordinary Software',
    shortFallback: 'Not AI',
    accent: colors.textMuted,
    soft: '#F5F5F7',
  },
  {
    id: 'symbolic',
    num: '2',
    key: 'b1.zone.symbolic',
    fallback: 'Symbolic AI',
    shortFallback: 'Symbolic AI',
    accent: colors.textPrimary,
    soft: '#F4F4F6',
  },
  {
    id: 'ml',
    num: '3',
    key: 'b1.zone.ml',
    fallback: 'Machine Learning',
    shortFallback: 'Machine Learning',
    accent: colors.cobalt,
    soft: colors.cobaltSoft,
  },
  {
    id: 'dl',
    num: '4',
    key: 'b1.zone.dl',
    fallback: 'Deep Learning',
    shortFallback: 'Deep Learning',
    accent: colors.violet,
    soft: colors.violetSoft,
  },
  {
    id: 'genai',
    num: '5',
    key: 'b1.zone.genai',
    fallback: 'Generative AI',
    shortFallback: 'Generative AI',
    accent: colors.teal,
    soft: colors.tealSoft,
  },
];

interface CardItem {
  id: string;
  zone: ZoneId | 'curveball';
  titleKey: string;
  titleFallback: string;
  shortLabel: string;
  whyKey: string;
  whyFallback: string;
}

// Interleaved order so no two consecutive cards belong to the same zone; #11 is always the GPS curveball.
const CARDS: readonly CardItem[] = [
  {
    id: 'slidingDoor',
    zone: 'not-ai',
    titleKey: 'b1.card.slidingDoor',
    titleFallback: 'Automatic sliding door',
    shortLabel: 'Sliding door',
    whyKey: 'b1.card.slidingDoor.why',
    whyFallback: 'Fixed deterministic motion trigger—no search, perception, or learning.',
  },
  {
    id: 'spamFilter',
    zone: 'ml',
    titleKey: 'b1.card.spamFilter',
    titleFallback: 'Email spam filter',
    shortLabel: 'Spam filter',
    whyKey: 'b1.card.spamFilter.why',
    whyFallback: 'Humans pick measurable clues (sender, links, words); ML learns statistical odds from past mail.',
  },
  {
    id: 'deepBlue',
    zone: 'symbolic',
    titleKey: 'b1.card.deepBlue',
    titleFallback: '1997 Deep Blue chess computer',
    shortLabel: 'Deep Blue',
    whyKey: 'b1.card.deepBlue.why',
    whyFallback: 'Explicit human rules + massive strategic search—inside AI, outside Machine Learning.',
  },
  {
    id: 'photoSearch',
    zone: 'dl',
    titleKey: 'b1.card.photoSearch',
    titleFallback: 'Phone photo search / face unlock',
    shortLabel: 'Photo search',
    whyKey: 'b1.card.photoSearch.why',
    whyFallback: 'Deep Learning: stacked neural layers turning raw pixels into edges, shapes, and faces.',
  },
  {
    id: 'chatgpt',
    zone: 'genai',
    titleKey: 'b1.card.chatgpt',
    titleFallback: 'ChatGPT / LLM assistant',
    shortLabel: 'ChatGPT / LLM',
    whyKey: 'b1.card.chatgpt.why',
    whyFallback: 'Generative AI (Autoregressive LLM): scaled next-token prediction—fluent, still Narrow AI.',
  },
  {
    id: 'spreadsheetSum',
    zone: 'not-ai',
    titleKey: 'b1.card.spreadsheetSum',
    titleFallback: 'Spreadsheet SUM formula',
    shortLabel: 'SUM formula',
    whyKey: 'b1.card.spreadsheetSum.why',
    whyFallback: 'Explicit deterministic calculation: same numbers, exact same formula every time.',
  },
  {
    id: 'fraudScorer',
    zone: 'ml',
    titleKey: 'b1.card.fraudScorer',
    titleFallback: 'Credit-card fraud scorer',
    shortLabel: 'Fraud scorer',
    whyKey: 'b1.card.fraudScorer.why',
    whyFallback: 'Classical ML weighing chosen transaction clues (location, amount, merchant history) from past cases.',
  },
  {
    id: 'expertSystem',
    zone: 'symbolic',
    titleKey: 'b1.card.expertSystem',
    titleFallback: 'Rule-based medical expert system',
    shortLabel: 'Expert system',
    whyKey: 'b1.card.expertSystem.why',
    whyFallback: 'Uses human-written if-then logic rules and decision trees to reason through symptoms—no learning from data.',
  },
  {
    id: 'digitReader',
    zone: 'dl',
    titleKey: 'b1.card.digitReader',
    titleFallback: 'Check-deposit handwritten digit reader (0–9)',
    shortLabel: 'Digit reader',
    whyKey: 'b1.card.digitReader.why',
    whyFallback: 'Deep Learning learning visual building blocks directly from raw handwritten pixels.',
  },
  {
    id: 'imageGen',
    zone: 'genai',
    titleKey: 'b1.card.imageGen',
    titleFallback: 'AI image generator (e.g., Midjourney)',
    shortLabel: 'Image gen',
    whyKey: 'b1.card.imageGen.why',
    whyFallback: 'Generative AI (Diffusion): Deep Learning sculpting random static into new images.',
  },
  {
    id: 'gpsRouting',
    zone: 'curveball',
    titleKey: 'b1.card.gpsRouting',
    titleFallback: 'Live GPS traffic routing',
    shortLabel: 'Live GPS',
    whyKey: 'b1.card.gpsRouting.summary',
    whyFallback: 'Blurry boundary: usefulness alone doesn\'t make something AI—the mechanism under the hood decides.',
  },
];

function zoneById(id: ZoneId): ZoneMeta {
  return ZONES.find((z) => z.id === id) ?? ZONES[0];
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length > maxChars && current) {
      lines.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function setWrappedText(
  textEl: SVGTextElement,
  content: string,
  maxChars: number,
  lineHeight: number,
  x = 0
): void {
  textEl.textContent = '';
  const lines = wrapLines(content, maxChars);
  lines.forEach((line, idx) => {
    const tspan = svgEl('tspan', { x, dy: idx === 0 ? 0 : lineHeight }, textEl);
    tspan.textContent = line;
  });
}

function drawCardIcon(parent: Element, cardId: string, stroke: string): void {
  parent.innerHTML = '';
  const common = {
    fill: 'none',
    stroke,
    'stroke-width': 2.3,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };

  switch (cardId) {
    case 'slidingDoor':
      // Two sliding panels + outward arrows + motion sensor arc above (matches Beat 1.1)
      svgEl('rect', { x: -22, y: -15, width: 19, height: 34, rx: 3, ...common }, parent);
      svgEl('rect', { x: 3, y: -15, width: 19, height: 34, rx: 3, ...common }, parent);
      svgEl('path', { d: 'M -8 2 L -16 2 M -13 -1.5 L -16 2 L -13 5.5', ...common, 'stroke-width': 2 }, parent);
      svgEl('path', { d: 'M 8 2 L 16 2 M 13 -1.5 L 16 2 L 13 5.5', ...common, 'stroke-width': 2 }, parent);
      svgEl('path', { d: 'M -6 -20 Q 0 -24 6 -20', ...common, 'stroke-width': 1.8, opacity: 0.7 }, parent);
      break;
    case 'spreadsheetSum':
      // Spreadsheet frame with faint cell lines + bold Sigma
      svgEl('rect', { x: -22, y: -18, width: 44, height: 36, rx: 4, ...common }, parent);
      svgEl('line', { x1: -22, y1: -8, x2: 22, y2: -8, stroke, 'stroke-width': 1.2, opacity: 0.25 }, parent);
      svgEl('line', { x1: -11, y1: -18, x2: -11, y2: 18, stroke, 'stroke-width': 1.2, opacity: 0.25 }, parent);
      svgEl('path', { d: 'M -6 -9 L 10 -9 L 1 0 L 10 9 L -6 9', ...common }, parent);
      break;
    case 'deepBlue':
      // Chess knight + eye dot + subtle board base
      svgEl(
        'path',
        {
          d: 'M -13 15 L 15 15 L 15 10.5 L 10.5 7 C 10.5 -1 13.5 -9.5 7.5 -16 C 3.5 -20 -1 -20.5 -5.5 -18.5 L -9.5 -21.5 L -8.5 -15.5 C -13.5 -11.5 -16 -6 -16 -2 C -16 1 -13 3 -10 2 L -4.5 0 C -7.5 4.5 -9.5 8.5 -9.5 11 L -13 13 Z',
          ...common,
        },
        parent
      );
      svgEl('circle', { cx: -4, cy: -11, r: 1.8, fill: stroke }, parent);
      svgEl('line', { x1: -18, y1: 19.5, x2: 19, y2: 19.5, ...common, 'stroke-width': 2, opacity: 0.45 }, parent);
      break;
    case 'expertSystem':
      // Medical cross root + deterministic if-then rule branches
      svgEl('rect', { x: -8, y: -21, width: 16, height: 16, rx: 4, ...common }, parent);
      svgEl('path', { d: 'M 0 -17 L 0 -9 M -4 -13 L 4 -13', ...common, 'stroke-width': 2 }, parent);
      svgEl('path', { d: 'M -4 -5 L -14 5 M 4 -5 L 14 5', ...common }, parent);
      svgEl('circle', { cx: -14, cy: 9, r: 4, ...common }, parent);
      svgEl('circle', { cx: 14, cy: 9, r: 4, ...common }, parent);
      svgEl('path', { d: 'M -14 13 L -14 19 M 14 13 L 14 19', ...common }, parent);
      break;
    case 'spamFilter':
      // Envelope + filter block badge (matches Beat 1.1)
      svgEl('rect', { x: -22, y: -15, width: 42, height: 28, rx: 4, ...common }, parent);
      svgEl('path', { d: 'M -21 -12 L -1 2 L 19 -12', ...common }, parent);
      svgEl('circle', { cx: 16, cy: 11, r: 8.5, fill: '#FFFFFF', stroke, 'stroke-width': 2.2 }, parent);
      svgEl('line', { x1: 12, y1: 11, x2: 20, y2: 11, ...common, 'stroke-width': 2.2 }, parent);
      break;
    case 'fraudScorer':
      // Credit card + alert/shield check badge
      svgEl('rect', { x: -23, y: -15, width: 44, height: 28, rx: 5, ...common }, parent);
      svgEl('line', { x1: -23, y1: -6, x2: 21, y2: -6, ...common }, parent);
      svgEl('line', { x1: -15, y1: 4, x2: -3, y2: 4, ...common }, parent);
      svgEl('circle', { cx: 15, cy: 10, r: 8.5, fill: '#FFFFFF', stroke, 'stroke-width': 2.2 }, parent);
      svgEl('line', { x1: 15, y1: 6.2, x2: 15, y2: 10.6, ...common, 'stroke-width': 2.2 }, parent);
      svgEl('circle', { cx: 15, cy: 13.8, r: 1.3, fill: stroke }, parent);
      break;
    case 'photoSearch':
      // Photo frame + magnifying glass lens in corner
      svgEl('rect', { x: -22, y: -17, width: 38, height: 32, rx: 5, ...common }, parent);
      svgEl('circle', { cx: -10, cy: -7, r: 3.6, ...common }, parent);
      svgEl('path', { d: 'M -19 11 L -8 1 L 0 7 L 7 1 L 13 9', ...common }, parent);
      svgEl('circle', { cx: 13, cy: 10, r: 7.5, fill: '#FFFFFF', stroke, 'stroke-width': 2.2 }, parent);
      svgEl('line', { x1: 18.5, y1: 15.5, x2: 23, y2: 20, ...common, 'stroke-width': 2.5 }, parent);
      break;
    case 'digitReader':
      // Pixel grid box + handwritten digit "2"
      svgEl('rect', { x: -20, y: -20, width: 40, height: 40, rx: 6, ...common }, parent);
      svgEl('line', { x1: -7, y1: -20, x2: -7, y2: 20, stroke, 'stroke-width': 1, opacity: 0.18 }, parent);
      svgEl('line', { x1: 7, y1: -20, x2: 7, y2: 20, stroke, 'stroke-width': 1, opacity: 0.18 }, parent);
      svgEl('line', { x1: -20, y1: -7, x2: 20, y2: -7, stroke, 'stroke-width': 1, opacity: 0.18 }, parent);
      svgEl('line', { x1: -20, y1: 7, x2: 20, y2: 7, stroke, 'stroke-width': 1, opacity: 0.18 }, parent);
      svgEl(
        'path',
        {
          d: 'M -7 -10 C 6 -13 10 -5 4 1 C -2 7 -8 11 -8 12 L 9 12',
          ...common,
          'stroke-width': 2.6,
        },
        parent
      );
      break;
    case 'imageGen':
      // Canvas frame + generative sparkle emerging
      svgEl('rect', { x: -21, y: -15, width: 34, height: 32, rx: 5, ...common }, parent);
      svgEl('path', { d: 'M -18 12 L -8 2 L -1 8 L 5 3 L 10 10', ...common, 'stroke-width': 1.9, opacity: 0.5 }, parent);
      svgEl(
        'path',
        {
          d: 'M 11 -22 Q 13 -11 24 -9 Q 13 -7 11 4 Q 9 -7 -2 -9 Q 9 -11 11 -22 Z',
          fill: '#FFFFFF',
          stroke,
          'stroke-width': 2.1,
          'stroke-linejoin': 'round',
        },
        parent
      );
      break;
    case 'chatgpt':
      // Speech bubble with tail + 3 dots (matches Beat 1.1)
      svgEl(
        'path',
        {
          d: 'M -17 -16 H 17 A 6 6 0 0 1 23 -10 V 8 A 6 6 0 0 1 17 14 H -5 L -16 21 V 14 H -17 A 6 6 0 0 1 -23 8 V -10 A 6 6 0 0 1 -17 -16 Z',
          ...common,
        },
        parent
      );
      svgEl('circle', { cx: -9, cy: -1, r: 2.4, fill: stroke }, parent);
      svgEl('circle', { cx: 0, cy: -1, r: 2.4, fill: stroke }, parent);
      svgEl('circle', { cx: 9, cy: -1, r: 2.4, fill: stroke }, parent);
      break;
    case 'gpsRouting':
    default:
      // Crisp route path from origin dot (bottom-left) to location pin (top-right)
      svgEl(
        'path',
        {
          d: 'M -16 15 C -16 2, 10 10, 10 -2',
          ...common,
        },
        parent
      );
      svgEl('circle', { cx: -16, cy: 15, r: 4, fill: stroke }, parent);
      svgEl(
        'path',
        {
          d: 'M 10 -22 C 15.5 -22 19.5 -18 19.5 -12.5 C 19.5 -6.5 10 1 10 1 C 10 1 0.5 -6.5 0.5 -12.5 C 0.5 -18 4.5 -22 10 -22 Z',
          ...common,
        },
        parent
      );
      svgEl('circle', { cx: 10, cy: -12.5, r: 2.8, fill: stroke }, parent);
      break;
  }
}

// ── Variant A: Open Center Focus Card + 5 Clean Zone Docks Below ─────────────

function buildVariantA(ctx: SliceMountContext): SliceInstance {
  const { root, defs, uid, t } = ctx;
  const g = svgEl('g', {}, root);

  const shadowId = `s2a-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  // Top progress rail (y = 148)
  const topWrap = svgEl('g', { transform: 'translate(0, 148)' }, g);
  const progressText = svgText(
    'CARD 01 / 11',
    {
      x: 200,
      y: 6,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    topWrap
  );

  const stepDots: SVGCircleElement[] = [];
  for (let i = 0; i < CARDS.length; i++) {
    const dot = svgEl(
      'circle',
      {
        cx: 760 + i * 38,
        cy: 0,
        r: i === 10 ? 6 : 5,
        fill: '#EAEAEF',
        stroke: i === 10 ? colors.borderStrong : 'none',
        'stroke-width': i === 10 ? 1.5 : 0,
      },
      topWrap
    );
    stepDots.push(dot);
  }

  // Quiet escape hatch for quick testing: Skip to Curveball
  const skipBtn = createSvgPillButton(topWrap, {
    x: 1520,
    y: -18,
    width: 200,
    height: 36,
    label: t('b1.cta.skipToCurveball', 'Skip to Curveball →'),
    tone: 'ghost',
    fontSize: 13.5,
    onClick: () => jumpToCurveball(),
  });

  // Center Focus Card (center at 960, 415)
  const cardWrap = svgEl('g', { transform: 'translate(960, 415)' }, g);
  const cardInner = svgEl('g', {}, cardWrap);

  const cardBg = svgEl(
    'rect',
    {
      x: -440,
      y: -155,
      width: 880,
      height: 310,
      rx: 26,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      filter: `url(#${shadowId})`,
    },
    cardInner
  );

  // Subtle top pill inside card (shows card badge or Blurry Boundary on curveball reveal)
  const badgeWrap = svgEl('g', { transform: 'translate(0, -106)' }, cardInner);
  const badgeInner = svgEl('g', {}, badgeWrap);
  const badgeRect = svgEl(
    'rect',
    {
      x: -110,
      y: -15,
      width: 220,
      height: 30,
      rx: 15,
      fill: '#F5F5F7',
    },
    badgeInner
  );
  const badgeText = svgText(
    'SYSTEM #01',
    {
      x: 0,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    badgeInner
  );

  const iconWrap = svgEl('g', { transform: 'translate(0, -34)' }, cardInner);
  const iconCircle = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 38, fill: '#F8F8FA', stroke: colors.border, 'stroke-width': 1.5 },
    iconWrap
  );
  const iconSlot = svgEl('g', {}, iconWrap);

  const cardTitle = svgText(
    '',
    {
      x: 0,
      y: 44,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 36,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    cardInner
  );

  // Feedback line inside lower card area
  const feedbackWrap = svgEl('g', { transform: 'translate(0, 84)' }, cardInner);
  const feedbackInner = svgEl('g', { opacity: 0 }, feedbackWrap);
  const feedbackStatus = svgText(
    '',
    {
      x: 0,
      y: -2,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 700,
      'letter-spacing': '0.04em',
    },
    feedbackInner
  );
  const feedbackWhy = svgText(
    '',
    {
      x: 0,
      y: 26,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 17,
      'font-weight': 500,
    },
    feedbackInner
  );

  // Action button right below card (y = 618)
  const actionWrap = svgEl('g', { transform: 'translate(960, 618)' }, g);
  const nextBtn = createSvgPillButton(actionWrap, {
    x: -115,
    y: -24,
    width: 230,
    height: 48,
    label: t('b1.cta.nextCard', 'Next Card'),
    tone: 'primary',
    fontSize: 16,
    onClick: () => handleAdvance(),
  });
  nextBtn.setVisible(false);

  // Prompt hint when awaiting pick (y = 626)
  const hintText = svgText(
    t('b1.lab.pickHint', 'Choose a zone below  ·  or press keys 1 – 5'),
    {
      x: 960,
      y: 626,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 500,
    },
    g
  );

  // Curveball Straddling Bridge (connects Dock 0 at x=340 and Dock 2 at x=960)
  const bridgeWrap = svgEl('g', { opacity: 0 }, g);
  const bridgePath = svgEl(
    'path',
    {
      d: 'M 340 726 C 340 640, 960 640, 960 726',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3.5,
      'stroke-linecap': 'round',
      'stroke-dasharray': '10 7',
    },
    bridgeWrap
  );
  const bridgePill = svgEl(
    'rect',
    {
      x: 470,
      y: 650,
      width: 360,
      height: 34,
      rx: 17,
      fill: '#FFF7ED',
      stroke: colors.orange,
      'stroke-width': 1.8,
    },
    bridgeWrap
  );
  const bridgePillText = svgText(
    t('b1.lab.straddleLabel', 'Not AI  ↔  Machine Learning'),
    {
      x: 650,
      y: 672,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 700,
    },
    bridgeWrap
  );
  void bridgePill;
  void bridgePillText;

  // 5 Zone Docks along y = 805 (x = 340, 650, 960, 1270, 1580; width = 280 each)
  const dockXs = [340, 650, 960, 1270, 1580];
  const dockW = 280;
  const dockH = 148;

  interface DockHandle {
    zone: ZoneMeta;
    inner: SVGGElement;
    rect: SVGRectElement;
    topBar: SVGRectElement;
    pips: SVGCircleElement[];
    placedCount: number;
  }

  const docks: DockHandle[] = [];

  ZONES.forEach((z, idx) => {
    const wrap = svgEl('g', { transform: `translate(${dockXs[idx]}, 805)` }, g);
    const inner = svgEl(
      'g',
      { cursor: 'pointer', role: 'button', tabindex: '0', 'aria-label': t(z.key, z.fallback) },
      wrap
    );

    const rect = svgEl(
      'rect',
      {
        x: -dockW / 2,
        y: -dockH / 2,
        width: dockW,
        height: dockH,
        rx: 18,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 1.6,
      },
      inner
    );

    const topBar = svgEl(
      'rect',
      {
        x: -dockW / 2 + 18,
        y: -dockH / 2,
        width: dockW - 36,
        height: 4,
        rx: 2,
        fill: z.accent,
        opacity: 0.75,
      },
      inner
    );

    // Keycap badge
    svgEl(
      'rect',
      {
        x: -dockW / 2 + 16,
        y: -dockH / 2 + 18,
        width: 26,
        height: 24,
        rx: 6,
        fill: '#F5F5F7',
        stroke: colors.border,
        'stroke-width': 1,
      },
      inner
    );
    svgText(
      z.num,
      {
        x: -dockW / 2 + 29,
        y: -dockH / 2 + 35,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 700,
      },
      inner
    );

    // Zone mechanism glyph medallion (echoes Act 1 seamlessly)
    const glyphWrap = svgEl('g', { transform: 'translate(0, -34)', 'pointer-events': 'none' }, inner);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 20,
        fill: z.soft,
        stroke: z.accent,
        'stroke-width': 1.4,
        'stroke-opacity': 0.45,
      },
      glyphWrap
    );
    const glyphIcon = svgEl('g', { transform: 'scale(0.62)' }, glyphWrap);
    drawZoneIcon(glyphIcon, z.id, z.accent);

    const displayLabel =
      idx === 0 ? t(z.key, z.fallback).split('·')[0].trim() : t(z.key, z.fallback);
    svgText(
      displayLabel,
      {
        x: 0,
        y: 14,
        'text-anchor': 'middle',
        fill: idx === 0 ? colors.textPrimary : z.accent,
        'font-family': fonts.display,
        'font-size': 21,
        'font-weight': 700,
        'letter-spacing': '-0.02em',
        'pointer-events': 'none',
      },
      inner
    );

    if (idx === 0) {
      svgText(
        t('b1.setup.ordinarySub', 'Ordinary Software'),
        {
          x: 0,
          y: 34,
          'text-anchor': 'middle',
          fill: colors.textMuted,
          'font-family': fonts.ui,
          'font-size': 13.5,
          'font-weight': 500,
          'pointer-events': 'none',
        },
        inner
      );
    }

    // 2 small placed-card pips at bottom of each dock
    const pips: SVGCircleElement[] = [];
    for (let p = 0; p < 2; p++) {
      pips.push(
        svgEl(
          'circle',
          {
            cx: p === 0 ? -12 : 12,
            cy: 56,
            r: 5,
            fill: '#EAEAEF',
            stroke: z.accent,
            'stroke-width': 1.2,
            'stroke-opacity': 0.35,
          },
          inner
        )
      );
    }

    const handle: DockHandle = { zone: z, inner, rect, topBar, pips, placedCount: 0 };
    docks.push(handle);

    inner.addEventListener('pointerenter', () => {
      if (state !== 'awaiting') return;
      rect.setAttribute('fill', z.soft);
      rect.setAttribute('stroke', z.accent);
      gsap.to(inner, { y: -4, duration: 0.16, overwrite: 'auto' });
    });
    inner.addEventListener('pointerleave', () => {
      if (state !== 'awaiting') return;
      rect.setAttribute('fill', '#FFFFFF');
      rect.setAttribute('stroke', colors.borderStrong);
      gsap.to(inner, { y: 0, duration: 0.18, overwrite: 'auto' });
    });
    inner.addEventListener('click', () => handlePick(z.id));
    inner.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handlePick(z.id);
      }
    });
  });

  // State
  let cardIdx = 0;
  let state: 'awaiting' | 'feedback' | 'curveball-revealed' | 'done' = 'awaiting';
  let correctCount = 0;
  let gpsChoice: ZoneId | null = null;
  let activeTl: gsap.core.Timeline | null = null;

  const resetDockStyles = () => {
    for (const d of docks) {
      d.rect.setAttribute('fill', '#FFFFFF');
      d.rect.setAttribute('stroke', colors.borderStrong);
      d.rect.setAttribute('stroke-width', '1.6');
      d.inner.setAttribute('opacity', '1');
      d.inner.setAttribute('cursor', state === 'awaiting' ? 'pointer' : 'default');
      gsap.set(d.inner, { y: 0, scale: 1 });
    }
  };

  const renderCard = (animateIn = true) => {
    const card = CARDS[cardIdx];
    const isCurveball = card.zone === 'curveball';
    state = 'awaiting';

    progressText.textContent = `CARD ${String(cardIdx + 1).padStart(2, '0')} / ${CARDS.length}`;
    stepDots.forEach((dot, idx) => {
      if (idx < cardIdx) {
        dot.setAttribute('fill', colors.textPrimary);
      } else if (idx === cardIdx) {
        dot.setAttribute('fill', isCurveball ? colors.orange : colors.cobalt);
      } else {
        dot.setAttribute('fill', '#EAEAEF');
      }
    });

    skipBtn.setVisible(!ctx.isLivePlayer && !isCurveball);
    nextBtn.setVisible(false);
    hintText.setAttribute('opacity', '1');
    gsap.set(bridgeWrap, { opacity: 0 });
    gsap.set(feedbackInner, { opacity: 0 });

    cardBg.setAttribute('stroke', colors.borderStrong);
    cardBg.setAttribute('fill', '#FFFFFF');
    badgeRect.setAttribute('x', '-110');
    badgeRect.setAttribute('width', '220');
    badgeRect.setAttribute('fill', '#F5F5F7');
    badgeText.setAttribute('fill', colors.textMuted);
    badgeText.textContent = isCurveball
      ? t('b1.lab.finalSystem', 'FINAL SYSTEM · #11')
      : `${t('b1.lab.systemPrefix', 'SYSTEM')} #${String(cardIdx + 1).padStart(2, '0')}`;

    iconCircle.setAttribute('fill', '#F8F8FA');
    iconCircle.setAttribute('stroke', colors.border);
    drawCardIcon(iconSlot, card.id, colors.textPrimary);

    cardTitle.textContent = t(card.titleKey, card.titleFallback);
    feedbackStatus.textContent = '';
    feedbackWhy.textContent = '';

    resetDockStyles();
    ctx.setCaption(
      isCurveball
        ? `${t(card.titleKey, card.titleFallback)} — pick one of the 5 zones based on what runs under the hood.`
        : `${cardIdx + 1}/${CARDS.length}: ${t(card.titleKey, card.titleFallback)}`
    );

    if (animateIn) {
      gsap.fromTo(
        cardInner,
        { opacity: 0, y: 22, scale: 0.97, transformOrigin: '0px 0px' },
        { opacity: 1, y: 0, scale: 1, duration: 0.36, ease: 'power3.out', overwrite: 'auto' }
      );
    } else {
      gsap.set(cardInner, { opacity: 1, y: 0, scale: 1 });
    }
  };

  const handlePick = (picked: ZoneId) => {
    if (state !== 'awaiting') return;
    const card = CARDS[cardIdx];

    if (card.zone === 'curveball') {
      state = 'curveball-revealed';
      gpsChoice = picked;
      hintText.setAttribute('opacity', '0');
      skipBtn.setVisible(false);

      const dynamicWhy =
        picked === 'not-ai'
          ? t(
              'b1.card.gpsRouting.whyNotAi',
              "Half right! Classical shortest-path math over live road speeds isn't AI at all—and many modern maps also layer ML traffic forecasting on top."
            )
          : t(
              'b1.card.gpsRouting.whyAi',
              'Half right! Many modern maps layer ML to forecast traffic—yet pure non-AI shortest-path math over live speeds can do live routing too.'
            );

      // Update card to Blurry Boundary reveal
      cardBg.setAttribute('stroke', colors.orange);
      cardBg.setAttribute('fill', '#FFFDF9');
      badgeRect.setAttribute('x', '-215');
      badgeRect.setAttribute('width', '430');
      badgeRect.setAttribute('fill', '#FFF7ED');
      badgeText.setAttribute('fill', colors.orange);
      badgeText.textContent = t('b1.zone.blurry', 'Blurry Boundary · Depends Under the Hood').toUpperCase();

      iconCircle.setAttribute('fill', '#FFF7ED');
      iconCircle.setAttribute('stroke', colors.orange);
      drawCardIcon(iconSlot, card.id, colors.orange);

      feedbackStatus.setAttribute('fill', colors.orange);
      feedbackStatus.textContent = `${t('b1.lab.youPicked', 'YOU PICKED:')} ${t(zoneById(picked).key, zoneById(picked).fallback).split('·')[0].trim().toUpperCase()}  ·  ${t('b1.lab.straddlesBoth', 'IT STRADDLES BOTH')}`;
      setWrappedText(feedbackWhy, dynamicWhy, 78, 22, 0);

      // Highlight Dock 0 (Not AI) and Dock 2 (ML), dim others slightly
      docks.forEach((d, idx) => {
        d.inner.setAttribute('cursor', 'default');
        if (idx === 0 || idx === 2) {
          d.rect.setAttribute('fill', idx === 0 ? '#F5F5F7' : colors.cobaltSoft);
          d.rect.setAttribute('stroke', idx === 0 ? colors.textPrimary : colors.cobalt);
          d.rect.setAttribute('stroke-width', '2.6');
          gsap.to(d.inner, { y: -6, duration: 0.35, ease: 'power2.out' });
        } else {
          d.inner.setAttribute('opacity', '0.35');
        }
      });

      // Animate bridge arc
      prepStrokeDraw(bridgePath);
      activeTl?.kill();
      activeTl = gsap.timeline();
      activeTl
        .to(feedbackInner, { opacity: 1, duration: 0.35, ease: 'power2.out' })
        .to(bridgeWrap, { opacity: 1, duration: 0.25 }, '-=0.15')
        .to(bridgePath, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, '-=0.1');
      ctx.trackAnim?.(activeTl);

      nextBtn.setLabel(t('b1.cta.finish', 'Continue'));
      nextBtn.setTone('success');
      nextBtn.setVisible(true);

      ctx.setCaption(t('b1.card.gpsRouting.summary', card.whyFallback));
      return;
    }

    // Standard cards 1..10
    state = 'feedback';
    const isCorrect = picked === card.zone;
    if (isCorrect) correctCount += 1;

    const trueZone = zoneById(card.zone);
    hintText.setAttribute('opacity', '0');

    // Fill pip on true zone dock
    const trueDock = docks.find((d) => d.zone.id === card.zone);
    if (trueDock && trueDock.placedCount < trueDock.pips.length) {
      trueDock.pips[trueDock.placedCount].setAttribute('fill', trueZone.accent);
      trueDock.placedCount += 1;
    }

    docks.forEach((d) => {
      d.inner.setAttribute('cursor', 'default');
      if (d.zone.id === card.zone) {
        d.rect.setAttribute('fill', trueZone.soft);
        d.rect.setAttribute('stroke', isCorrect ? colors.green : trueZone.accent);
        d.rect.setAttribute('stroke-width', '2.6');
        gsap.to(d.inner, { y: -6, duration: 0.24, ease: 'power2.out' });
      } else if (d.zone.id === picked && !isCorrect) {
        d.rect.setAttribute('fill', colors.roseSoft);
        d.rect.setAttribute('stroke', colors.rose);
        d.rect.setAttribute('stroke-width', '2');
      } else {
        d.inner.setAttribute('opacity', '0.45');
      }
    });

    cardBg.setAttribute('stroke', isCorrect ? colors.green : trueZone.accent);
    feedbackStatus.setAttribute('fill', isCorrect ? colors.green : trueZone.accent);
    const trueLabel = t(trueZone.key, trueZone.fallback);
    feedbackStatus.textContent = isCorrect ? `✓  ${trueLabel}` : `→  ${trueLabel}`;
    setWrappedText(feedbackWhy, t(card.whyKey, card.whyFallback), 74, 24, 0);

    gsap.to(feedbackInner, { opacity: 1, duration: 0.28, ease: 'power2.out' });

    nextBtn.setLabel(t('b1.cta.nextCard', 'Next Card'));
    nextBtn.setTone('primary');
    nextBtn.setVisible(true);
    ctx.setCaption(t(card.whyKey, card.whyFallback));
  };

  const handleAdvance = () => {
    if (state === 'feedback') {
      cardIdx += 1;
      renderCard(true);
    } else if (state === 'curveball-revealed') {
      state = 'done';
      nextBtn.setVisible(false);
      ctx.root.dispatchEvent(
        new CustomEvent('ta-ch01-b31-complete', {
          detail: { correctCount, gpsChoice },
          bubbles: true,
        })
      );
      feedbackStatus.setAttribute('fill', colors.teal);
      feedbackStatus.textContent = `LAB COMPLETE  ·  ${correctCount}/10 + CURVEBALL RESOLVED`;
      setWrappedText(
        feedbackWhy,
        t(
          'b1.card.gpsRouting.summary',
          "Blurry boundary: usefulness alone doesn't make something AI—the mechanism under the hood decides."
        ),
        74,
        24,
        0
      );
      ctx.setCaption(ctx.getCueText('ch01-3.1-curveball-landing'));
    }
  };

  const jumpToCurveball = () => {
    cardIdx = CARDS.length - 1;
    renderCard(true);
  };

  let activeForInput = !ctx.isLivePlayer;

  const onKeyDown = (e: KeyboardEvent) => {
    if (!activeForInput || !root.isConnected) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (state === 'awaiting' && e.key >= '1' && e.key <= '5') {
      const idx = Number(e.key) - 1;
      const z = ZONES[idx];
      if (z) {
        e.preventDefault();
        e.stopImmediatePropagation();
        handlePick(z.id);
      }
    } else if ((state === 'feedback' || state === 'curveball-revealed') && e.key === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      handleAdvance();
    }
  };

  window.addEventListener('keydown', onKeyDown, true);

  const resetLab = () => {
    activeTl?.kill();
    activeTl = null;
    gsap.killTweensOf([cardInner, feedbackInner, bridgeWrap, bridgePath]);
    for (const d of docks) gsap.killTweensOf(d.inner);
    cardIdx = 0;
    correctCount = 0;
    gpsChoice = null;
    for (const d of docks) {
      d.placedCount = 0;
      for (const pip of d.pips) pip.setAttribute('fill', '#EAEAEF');
    }
    renderCard(false);
  };

  const snap = () => {
    activeForInput = false;
    resetLab();
  };

  const replay = () => {
    activeForInput = !ctx.isLivePlayer;
    resetLab();
  };

  return {
    replay,
    snap,
    enterPhase(phase: string) {
      if (phase === 'activate') {
        activeForInput = true;
      } else if (phase === 'deactivate') {
        activeForInput = false;
      }
    },
    destroy() {
      activeForInput = false;
      activeTl?.kill();
      gsap.killTweensOf(cardInner);
      for (const d of docks) gsap.killTweensOf(d.inner);
      window.removeEventListener('keydown', onKeyDown, true);
      g.remove();
    },
  };
}

// ── Variant B: Top 5-Zone Column Strip + Rapid Triage Deck ───────────────────

function buildVariantB(ctx: SliceMountContext): SliceInstance {
  const { root, defs, uid, t } = ctx;
  const g = svgEl('g', {}, root);

  const shadowId = `s2b-shadow-${uid}`;
  createSoftShadowDef(defs, shadowId);

  // Top header row (y = 142)
  const headerWrap = svgEl('g', { transform: 'translate(0, 142)' }, g);
  const progressText = svgText(
    'TRIAGE 01 / 11',
    {
      x: 200,
      y: 6,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 600,
      'letter-spacing': '0.1em',
    },
    headerWrap
  );
  const scoreText = svgText(
    '',
    {
      x: 960,
      y: 6,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 14,
      'font-weight': 600,
    },
    headerWrap
  );
  const skipBtn = createSvgPillButton(headerWrap, {
    x: 1520,
    y: -18,
    width: 200,
    height: 36,
    label: t('b1.cta.skipToCurveball', 'Skip to Curveball →'),
    tone: 'ghost',
    fontSize: 13.5,
    onClick: () => jumpToCurveball(),
  });

  // Top 5-Zone Column Strip (y = 200..445, x = 200..1720)
  const colW = 284;
  const colGap = 25;
  const startX = 200;

  interface ColHandle {
    zone: ZoneMeta;
    inner: SVGGElement;
    box: SVGRectElement;
    chipsG: SVGGElement;
    chipCount: number;
  }

  const cols: ColHandle[] = [];

  ZONES.forEach((z, idx) => {
    const cx = startX + idx * (colW + colGap) + colW / 2;
    const wrap = svgEl('g', { transform: `translate(${cx}, 322)` }, g);
    const inner = svgEl('g', { cursor: 'pointer', role: 'button', tabindex: '0' }, wrap);

    const box = svgEl(
      'rect',
      {
        x: -colW / 2,
        y: -120,
        width: colW,
        height: 240,
        rx: 18,
        fill: '#FAFAFC',
        stroke: colors.border,
        'stroke-width': 1.6,
      },
      inner
    );

    // Header band inside column
    svgEl(
      'rect',
      {
        x: -colW / 2 + 14,
        y: -104,
        width: 26,
        height: 24,
        rx: 6,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 1,
      },
      inner
    );
    svgText(
      z.num,
      {
        x: -colW / 2 + 27,
        y: -87,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13,
        'font-weight': 700,
      },
      inner
    );

    const label = idx === 0 ? t(z.key, z.fallback).split('·')[0].trim() : t(z.key, z.fallback);
    svgText(
      label,
      {
        x: -colW / 2 + 50,
        y: -86,
        fill: idx === 0 ? colors.textPrimary : z.accent,
        'font-family': fonts.display,
        'font-size': 19,
        'font-weight': 700,
        'letter-spacing': '-0.02em',
      },
      inner
    );

    svgEl(
      'line',
      {
        x1: -colW / 2 + 14,
        y1: -66,
        x2: colW / 2 - 14,
        y2: -66,
        stroke: colors.border,
        'stroke-width': 1,
      },
      inner
    );

    const chipsG = svgEl('g', {}, inner);
    const col: ColHandle = { zone: z, inner, box, chipsG, chipCount: 0 };
    cols.push(col);

    inner.addEventListener('pointerenter', () => {
      if (state !== 'awaiting') return;
      box.setAttribute('fill', z.soft);
      box.setAttribute('stroke', z.accent);
    });
    inner.addEventListener('pointerleave', () => {
      if (state !== 'awaiting') return;
      box.setAttribute('fill', '#FAFAFC');
      box.setAttribute('stroke', colors.border);
    });
    inner.addEventListener('click', () => handlePick(z.id));
  });

  // Curveball dual-anchor bracket spanning Column 0 (cx=342) and Column 2 (cx=960)
  const bracketWrap = svgEl('g', { opacity: 0 }, g);
  const bracketPath = svgEl(
    'path',
    {
      d: 'M 342 446 L 342 490 L 960 490 L 960 446',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    bracketWrap
  );
  svgEl(
    'rect',
    {
      x: 476,
      y: 472,
      width: 350,
      height: 34,
      rx: 17,
      fill: '#FFF7ED',
      stroke: colors.orange,
      'stroke-width': 1.8,
    },
    bracketWrap
  );
  svgText(
    'STRADDLES: Not AI ↔ Machine Learning',
    {
      x: 651,
      y: 494,
      'text-anchor': 'middle',
      fill: colors.orange,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 700,
    },
    bracketWrap
  );

  // Lower Rapid Triage Deck (center at 960, 680)
  const deckWrap = svgEl('g', { transform: 'translate(960, 680)' }, g);
  const deckInner = svgEl('g', {}, deckWrap);

  const deckBg = svgEl(
    'rect',
    {
      x: -540,
      y: -118,
      width: 1080,
      height: 236,
      rx: 24,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.8,
      filter: `url(#${shadowId})`,
    },
    deckInner
  );

  // Left icon medallion inside deck card
  const deckIconWrap = svgEl('g', { transform: 'translate(-450, -18)' }, deckInner);
  const deckIconCircle = svgEl(
    'circle',
    { cx: 0, cy: 0, r: 42, fill: '#F8F8FA', stroke: colors.border, 'stroke-width': 1.5 },
    deckIconWrap
  );
  const deckIconSlot = svgEl('g', {}, deckIconWrap);

  const deckBadge = svgText(
    'SYSTEM #01',
    {
      x: -380,
      y: -52,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.09em',
    },
    deckInner
  );

  const deckTitle = svgText(
    '',
    {
      x: -380,
      y: -8,
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 34,
      'font-weight': 700,
      'letter-spacing': '-0.025em',
    },
    deckInner
  );

  const deckFeedback = svgText(
    '',
    {
      x: -380,
      y: 34,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 17,
      'font-weight': 500,
    },
    deckInner
  );

  // Quick-select 1–5 pills along bottom of stage (y = 875)
  const pillRowWrap = svgEl('g', { transform: 'translate(0, 875)' }, g);
  const pillHandles: { zone: ZoneMeta; group: SVGGElement; rect: SVGRectElement }[] = [];

  ZONES.forEach((z, idx) => {
    const px = 340 + idx * 310;
    const pw = 276;
    const pWrap = svgEl('g', { transform: `translate(${px}, 0)` }, pillRowWrap);
    const pInner = svgEl('g', { cursor: 'pointer', role: 'button', tabindex: '0' }, pWrap);
    const rect = svgEl(
      'rect',
      {
        x: -pw / 2,
        y: -26,
        width: pw,
        height: 52,
        rx: 26,
        fill: '#FFFFFF',
        stroke: colors.borderStrong,
        'stroke-width': 1.6,
      },
      pInner
    );
    const shortName = idx === 0 ? t(z.key, z.fallback).split('·')[0].trim() : t(z.key, z.fallback);
    svgText(
      `${z.num} · ${shortName}`,
      {
        x: 0,
        y: 6,
        'text-anchor': 'middle',
        fill: idx === 0 ? colors.textPrimary : z.accent,
        'font-family': fonts.ui,
        'font-size': 16.5,
        'font-weight': 700,
        'pointer-events': 'none',
      },
      pInner
    );

    pillHandles.push({ zone: z, group: pInner, rect });
    pInner.addEventListener('pointerenter', () => {
      if (state !== 'awaiting') return;
      rect.setAttribute('fill', z.soft);
      rect.setAttribute('stroke', z.accent);
    });
    pInner.addEventListener('pointerleave', () => {
      if (state !== 'awaiting') return;
      rect.setAttribute('fill', '#FFFFFF');
      rect.setAttribute('stroke', colors.borderStrong);
    });
    pInner.addEventListener('click', () => handlePick(z.id));
  });

  // Continue / Next button centered at y = 875 (replaces pills during feedback)
  const nextWrap = svgEl('g', { transform: 'translate(960, 875)' }, g);
  const nextBtn = createSvgPillButton(nextWrap, {
    x: -120,
    y: -26,
    width: 240,
    height: 52,
    label: t('b1.cta.nextCard', 'Next Card'),
    tone: 'primary',
    fontSize: 16,
    onClick: () => handleAdvance(),
  });
  nextBtn.setVisible(false);

  // State
  let cardIdx = 0;
  let state: 'awaiting' | 'feedback' | 'curveball-revealed' | 'done' = 'awaiting';
  let correctCount = 0;
  let gpsChoice: ZoneId | null = null;
  let activeTl: gsap.core.Timeline | null = null;

  const addChipToCol = (zoneId: ZoneId, label: string, matched: boolean) => {
    const col = cols.find((c) => c.zone.id === zoneId);
    if (!col) return;
    const rowY = -44 + col.chipCount * 54;
    col.chipCount += 1;

    const chipWrap = svgEl('g', { transform: `translate(0, ${rowY})` }, col.chipsG);
    const chipInner = svgEl('g', { opacity: 0 }, chipWrap);
    svgEl(
      'rect',
      {
        x: -colW / 2 + 14,
        y: 0,
        width: colW - 28,
        height: 42,
        rx: 10,
        fill: '#FFFFFF',
        stroke: matched ? colors.green : col.zone.accent,
        'stroke-width': 1.4,
      },
      chipInner
    );
    svgText(
      `${matched ? '✓ ' : ''}${label}`,
      {
        x: 0,
        y: 26,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 15,
        'font-weight': 600,
      },
      chipInner
    );
    gsap.fromTo(
      chipInner,
      { opacity: 0, y: -10 },
      { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }
    );
  };

  const resetVisualChrome = () => {
    for (const c of cols) {
      c.box.setAttribute('fill', '#FAFAFC');
      c.box.setAttribute('stroke', colors.border);
      c.box.setAttribute('stroke-width', '1.6');
      c.inner.setAttribute('opacity', '1');
    }
    for (const p of pillHandles) {
      p.rect.setAttribute('fill', '#FFFFFF');
      p.rect.setAttribute('stroke', colors.borderStrong);
    }
  };

  const renderCard = (animateIn = true) => {
    const card = CARDS[cardIdx];
    const isCurveball = card.zone === 'curveball';
    state = 'awaiting';

    progressText.textContent = `TRIAGE ${String(cardIdx + 1).padStart(2, '0')} / ${CARDS.length}`;
    scoreText.textContent = cardIdx > 0 ? `${correctCount} matched` : '';
    skipBtn.setVisible(!isCurveball);
    pillRowWrap.style.display = '';
    nextBtn.setVisible(false);
    gsap.set(bracketWrap, { opacity: 0 });

    deckBg.setAttribute('stroke', colors.borderStrong);
    deckBg.setAttribute('fill', '#FFFFFF');
    deckIconCircle.setAttribute('fill', '#F8F8FA');
    deckIconCircle.setAttribute('stroke', colors.border);
    drawCardIcon(deckIconSlot, card.id, colors.textPrimary);

    deckBadge.setAttribute('fill', colors.textSubtle);
    deckBadge.textContent = isCurveball ? 'FINAL CARD · #11' : `CARD #${String(cardIdx + 1).padStart(2, '0')}`;
    deckTitle.textContent = t(card.titleKey, card.titleFallback);
    deckFeedback.setAttribute('fill', colors.textSubtle);
    deckFeedback.textContent = t('b1.lab.pickHint', 'Click a column above, choose a pill below, or press 1 – 5.');

    resetVisualChrome();
    ctx.setCaption(`${cardIdx + 1}/${CARDS.length}: ${t(card.titleKey, card.titleFallback)}`);

    if (animateIn) {
      gsap.fromTo(
        deckInner,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.32, ease: 'power3.out', overwrite: 'auto' }
      );
    } else {
      gsap.set(deckInner, { opacity: 1, y: 0 });
    }
  };

  const handlePick = (picked: ZoneId) => {
    if (state !== 'awaiting') return;
    const card = CARDS[cardIdx];

    if (card.zone === 'curveball') {
      state = 'curveball-revealed';
      gpsChoice = picked;
      skipBtn.setVisible(false);
      pillRowWrap.style.display = 'none';

      const dynamicWhy =
        picked === 'not-ai'
          ? t(
              'b1.card.gpsRouting.whyNotAi',
              "Half right! Classical shortest-path math over live road speeds isn't AI at all—and many modern maps also layer ML traffic forecasting on top."
            )
          : t(
              'b1.card.gpsRouting.whyAi',
              'Half right! Many modern maps layer ML to forecast traffic—yet pure non-AI shortest-path math over live speeds can do live routing too.'
            );

      deckBg.setAttribute('stroke', colors.orange);
      deckBg.setAttribute('fill', '#FFFDF9');
      deckIconCircle.setAttribute('fill', '#FFF7ED');
      deckIconCircle.setAttribute('stroke', colors.orange);
      drawCardIcon(deckIconSlot, card.id, colors.orange);

      deckBadge.setAttribute('fill', colors.orange);
      deckBadge.textContent = t('b1.zone.blurry', 'Blurry Boundary · Depends Under the Hood').toUpperCase();
      setWrappedText(deckFeedback, dynamicWhy, 74, 24, -380);
      deckFeedback.setAttribute('fill', colors.textPrimary);

      cols.forEach((c, idx) => {
        if (idx === 0 || idx === 2) {
          c.box.setAttribute('fill', idx === 0 ? '#F5F5F7' : colors.cobaltSoft);
          c.box.setAttribute('stroke', idx === 0 ? colors.textPrimary : colors.cobalt);
          c.box.setAttribute('stroke-width', '2.4');
        } else {
          c.inner.setAttribute('opacity', '0.32');
        }
      });

      prepStrokeDraw(bracketPath);
      activeTl?.kill();
      activeTl = gsap.timeline();
      activeTl
        .to(bracketWrap, { opacity: 1, duration: 0.25 })
        .to(bracketPath, { strokeDashoffset: 0, duration: 0.65, ease: 'power2.inOut' }, '-=0.1');

      nextBtn.setLabel(t('b1.cta.finish', 'Continue'));
      nextBtn.setTone('success');
      nextBtn.setVisible(true);
      ctx.setCaption(t('b1.card.gpsRouting.summary', card.whyFallback));
      return;
    }

    state = 'feedback';
    const isCorrect = picked === card.zone;
    if (isCorrect) correctCount += 1;
    scoreText.textContent = `${correctCount} matched`;

    const trueZone = zoneById(card.zone);
    addChipToCol(card.zone, card.shortLabel, isCorrect);

    pillRowWrap.style.display = 'none';
    deckBg.setAttribute('stroke', isCorrect ? colors.green : trueZone.accent);
    deckBadge.setAttribute('fill', isCorrect ? colors.green : trueZone.accent);
    deckBadge.textContent = isCorrect
      ? `✓  MATCHED · ${t(trueZone.key, trueZone.fallback).toUpperCase()}`
      : `→  TRUE ZONE · ${t(trueZone.key, trueZone.fallback).toUpperCase()}`;

    deckFeedback.setAttribute('fill', colors.textPrimary);
    setWrappedText(deckFeedback, t(card.whyKey, card.whyFallback), 74, 24, -380);

    cols.forEach((c) => {
      if (c.zone.id === card.zone) {
        c.box.setAttribute('fill', trueZone.soft);
        c.box.setAttribute('stroke', isCorrect ? colors.green : trueZone.accent);
        c.box.setAttribute('stroke-width', '2.4');
      } else if (c.zone.id === picked && !isCorrect) {
        c.box.setAttribute('fill', colors.roseSoft);
        c.box.setAttribute('stroke', colors.rose);
      } else {
        c.inner.setAttribute('opacity', '0.48');
      }
    });

    nextBtn.setLabel(t('b1.cta.nextCard', 'Next Card'));
    nextBtn.setTone('primary');
    nextBtn.setVisible(true);
    ctx.setCaption(t(card.whyKey, card.whyFallback));
  };

  const handleAdvance = () => {
    if (state === 'feedback') {
      cardIdx += 1;
      renderCard(true);
    } else if (state === 'curveball-revealed') {
      state = 'done';
      nextBtn.setVisible(false);
      ctx.root.dispatchEvent(
        new CustomEvent('ta-ch01-b31-complete', {
          detail: { correctCount, gpsChoice },
          bubbles: true,
        })
      );
      deckBadge.setAttribute('fill', colors.teal);
      deckBadge.textContent = `LAB COMPLETE  ·  ${correctCount}/10 + CURVEBALL RESOLVED`;
      setWrappedText(
        deckFeedback,
        t(
          'b1.card.gpsRouting.summary',
          "Blurry boundary: usefulness alone doesn't make something AI—the mechanism under the hood decides."
        ),
        74,
        24,
        -380
      );
      ctx.setCaption(ctx.getCueText('ch01-3.1-curveball-landing'));
    }
  };

  const jumpToCurveball = () => {
    cardIdx = CARDS.length - 1;
    renderCard(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!root.isConnected) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (state === 'awaiting' && e.key >= '1' && e.key <= '5') {
      const z = ZONES[Number(e.key) - 1];
      if (z) {
        e.preventDefault();
        handlePick(z.id);
      }
    } else if ((state === 'feedback' || state === 'curveball-revealed') && e.key === 'Enter') {
      e.preventDefault();
      handleAdvance();
    }
  };

  window.addEventListener('keydown', onKeyDown);

  const replay = () => {
    activeTl?.kill();
    cardIdx = 0;
    correctCount = 0;
    gpsChoice = null;
    for (const c of cols) {
      c.chipsG.innerHTML = '';
      c.chipCount = 0;
    }
    renderCard(false);
  };

  return {
    replay,
    destroy() {
      activeTl?.kill();
      gsap.killTweensOf(deckInner);
      window.removeEventListener('keydown', onKeyDown);
      g.remove();
    },
  };
}

export const s2ElevenCardLab: SlicePrototype = {
  id: 'ch01-b31-s2-eleven-card-lab',
  beatCode: '3.1',
  order: 2,
  title: '11-Card Categorization Lab (+ GPS Curveball)',
  subtitle: 'Interactive 5-zone sort for 10 systems (2 per zone) + dynamic Card #11 Live GPS curveball.',
  cueIds: ['ch01-3.1-setup', 'ch01-3.1-curveball-landing'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Center Card + Zone Docks',
      summary: 'Open editorial focus card with 5 horizontal docks below and luminous GPS bridge.',
    },
    {
      id: 'b',
      label: 'B · Top Columns + Triage Deck',
      summary: '5 architectural columns filling with sorted chips above a rapid triage deck.',
    },
  ],
  mount(ctx) {
    return ctx.variant === 'b' ? buildVariantB(ctx) : buildVariantA(ctx);
  },
};
