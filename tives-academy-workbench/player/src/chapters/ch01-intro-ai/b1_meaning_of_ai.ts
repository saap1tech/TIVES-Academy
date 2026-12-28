import gsap from 'gsap';
import {
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  cubicBezierPoint,
  prepStrokeDraw,
  setTransform,
  svgEl,
  svgText,
  type Point2D,
} from '../../engine/svg';
import { THEME } from '../../engine/theme';
import type { BeatDefinition } from '../../engine/types';

const { colors, fonts } = THEME;

type BucketId = 'notAi' | 'ai';

interface SortItemDef {
  id: string;
  key: string;
  fallback: string;
  truth: BucketId;
  icon:
    | 'slidingDoor'
    | 'spamFilter'
    | 'googleTranslate'
    | 'spreadsheetSum'
    | 'photoSearch'
    | 'microwaveTimer'
    | 'voiceDictation'
    | 'spellcheck';
}

const SORT_ITEMS: readonly SortItemDef[] = [
  { id: 'slidingDoor', key: 'b1.item.slidingDoor', fallback: 'Supermarket sliding door', truth: 'notAi', icon: 'slidingDoor' },
  { id: 'spamFilter', key: 'b1.item.spamFilter', fallback: 'Email spam filter', truth: 'ai', icon: 'spamFilter' },
  { id: 'googleTranslate', key: 'b1.item.googleTranslate', fallback: 'Google Translate', truth: 'ai', icon: 'googleTranslate' },
  { id: 'spreadsheetSum', key: 'b1.item.spreadsheetSum', fallback: 'Spreadsheet SUM formula', truth: 'notAi', icon: 'spreadsheetSum' },
  { id: 'photoSearch', key: 'b1.item.photoSearch', fallback: 'Phone photo search ("dog")', truth: 'ai', icon: 'photoSearch' },
  { id: 'microwaveTimer', key: 'b1.item.microwaveTimer', fallback: 'Microwave countdown timer', truth: 'notAi', icon: 'microwaveTimer' },
  { id: 'voiceDictation', key: 'b1.item.voiceDictation', fallback: 'Voice-to-text dictation', truth: 'ai', icon: 'voiceDictation' },
  { id: 'spellcheck', key: 'b1.item.spellcheck', fallback: 'Dictionary spell-check lookup', truth: 'notAi', icon: 'spellcheck' },
] as const;

const TOTAL_ITEMS = SORT_ITEMS.length;

function getTrueSlotIndex(item: SortItemDef): number {
  return SORT_ITEMS.filter((it) => it.truth === item.truth).findIndex((it) => it.id === item.id);
}

// ── Minimal Vector Icons & Editorial Micro-Diagrams ──────────────────────────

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
  svgEl('rect', { x: -36, y: -5, width: 50, height: 10, rx: 5, fill: 'none', stroke, 'stroke-width': 3.2 }, g);
  svgEl('line', { x1: 14, y1: 0, x2: 36, y2: 0, stroke, 'stroke-width': 3.4, 'stroke-linecap': 'round' }, g);
  for (const bx of [20, 26, 32]) {
    svgEl('line', { x1: bx, y1: -2, x2: bx, y2: -14, stroke: accent, 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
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
  svgEl('rect', { x: -30, y: -26, width: 34, height: 34, rx: 7, fill: '#FFFFFF', stroke, 'stroke-width': 2.8 }, g);
  svgText('A', { x: -13, y: -2, 'text-anchor': 'middle', fill: stroke, 'font-family': fonts.ui, 'font-size': 20, 'font-weight': 700 }, g);
  const frontRect = svgEl('rect', { x: -4, y: -6, width: 34, height: 34, rx: 7, fill: '#FFFFFF', stroke: accent, 'stroke-width': 2.8 }, g);
  const frontGlyph = svgText('文', { x: 13, y: 18, 'text-anchor': 'middle', fill: accent, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600 }, g);
  return { group: g, accentParts: [frontRect, frontGlyph] };
}

function drawSpamEmblem(
  parent: Element,
  stroke: string,
  accent: string
): { group: SVGGElement; accentParts: SVGElement[] } {
  const g = svgEl('g', {}, parent);
  svgEl('rect', { x: -32, y: -20, width: 52, height: 36, rx: 6, fill: 'none', stroke, 'stroke-width': 3 }, g);
  svgEl('path', { d: 'M -30 -17 L -6 2 L 18 -17', fill: 'none', stroke, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  const shieldCircle = svgEl('circle', { cx: 20, cy: 14, r: 13, fill: '#FFFFFF', stroke: accent, 'stroke-width': 2.8 }, g);
  const shieldCheck = svgEl('path', { d: 'M 14.5 14 L 18.5 18 L 25.5 10.5', fill: 'none', stroke: accent, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  return { group: g, accentParts: [shieldCircle, shieldCheck] };
}

/** Pillar 1 icon: stylized eye + viewfinder focus brackets (Perception). */
function drawPerceptionPillarIcon(parent: Element, accent: string): SVGGElement {
  const g = svgEl('g', { fill: 'none', stroke: accent, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
  // Subtle viewfinder corner brackets
  svgEl('path', { d: 'M -34 -20 V -28 H -24 M 24 -28 H 34 V -20 M -34 20 V 28 H -24 M 24 28 H 34 V 20', 'stroke-width': 2.2, 'stroke-opacity': 0.45 }, g);
  // Crisp eye almond contour
  svgEl('path', { d: 'M -28 0 Q 0 -22 28 0 Q 0 22 -28 0 Z', fill: '#FFFFFF', 'stroke-width': 2.8 }, g);
  // Iris & pupil
  svgEl('circle', { cx: 0, cy: 0, r: 9.5, fill: colors.cobaltSoft, 'stroke-width': 2.5 }, g);
  svgEl('circle', { cx: 0, cy: 0, r: 4, fill: accent, stroke: 'none' }, g);
  svgEl('circle', { cx: -2.6, cy: -2.6, r: 1.5, fill: '#FFFFFF', stroke: 'none' }, g);
  return g;
}

/** Pillar 2 icon: branching lookahead decision tree with one optimal path (Strategy). */
function drawStrategyPillarIcon(parent: Element, accent: string): SVGGElement {
  const g = svgEl('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
  // Muted alternate branches
  svgEl('path', { d: 'M -28 0 C -14 0, -14 -20, 0 -20 M -28 0 C -14 0, -14 20, 0 20', stroke: colors.borderStrong, 'stroke-width': 2.2 }, g);
  svgEl('path', { d: 'M 0 -20 L 24 -28 M 0 20 L 24 26 M 0 20 L 24 10', stroke: colors.borderStrong, 'stroke-width': 1.8, 'stroke-dasharray': '3 3' }, g);
  // Highlighted optimal strategic path
  svgEl('path', { d: 'M -28 0 C -14 0, -14 -20, 0 -20 L 26 -8', stroke: accent, 'stroke-width': 3 }, g);
  // Nodes
  svgEl('circle', { cx: -28, cy: 0, r: 4.5, fill: '#FFFFFF', stroke: accent, 'stroke-width': 2.4 }, g);
  svgEl('circle', { cx: 0, cy: -20, r: 4.5, fill: '#FFFFFF', stroke: accent, 'stroke-width': 2.4 }, g);
  svgEl('circle', { cx: 0, cy: 20, r: 3.5, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2 }, g);
  svgEl('circle', { cx: 26, cy: -8, r: 5.5, fill: accent, stroke: '#FFFFFF', 'stroke-width': 2 }, g);
  svgEl('circle', { cx: 24, cy: -28, r: 3, fill: colors.borderStrong }, g);
  svgEl('circle', { cx: 24, cy: 10, r: 3, fill: colors.borderStrong }, g);
  svgEl('circle', { cx: 24, cy: 26, r: 3, fill: colors.borderStrong }, g);
  return g;
}

/** Pillar 3 icon: minimal balanced weighing scale (Judgment). */
function drawJudgmentPillarIcon(parent: Element, accent: string): SVGGElement {
  const g = svgEl('g', { fill: 'none', stroke: accent, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
  // Base & mast
  svgEl('line', { x1: -16, y1: 26, x2: 16, y2: 26, 'stroke-width': 2.6 }, g);
  svgEl('line', { x1: 0, y1: -18, x2: 0, y2: 26, 'stroke-width': 2.6 }, g);
  // Gently tilted beam showing nuanced weighing
  svgEl('line', { x1: -28, y1: -12, x2: 28, y2: -20, 'stroke-width': 2.8 }, g);
  svgEl('circle', { cx: 0, cy: -16, r: 4, fill: '#FFFFFF', 'stroke-width': 2.4 }, g);
  // Left pan (slightly lower)
  svgEl('path', { d: 'M -28 -12 L -36 6 H -20 Z', 'stroke-width': 2, 'stroke-opacity': 0.7 }, g);
  svgEl('path', { d: 'M -37 6 A 9 6 0 0 0 -19 6 Z', fill: colors.violetSoft, 'stroke-width': 2.2 }, g);
  // Right pan (slightly higher)
  svgEl('path', { d: 'M 28 -20 L 20 -2 H 36 Z', 'stroke-width': 2, 'stroke-opacity': 0.7 }, g);
  svgEl('path', { d: 'M 19 -2 A 9 6 0 0 0 37 -2 Z', fill: '#FFFFFF', 'stroke-width': 2.2 }, g);
  return g;
}

function renderItemIcon(
  parent: Element,
  icon: SortItemDef['icon'],
  cx: number,
  cy: number,
  scale: number,
  strokeColor: string
): SVGGElement {
  const g = svgEl(
    'g',
    {
      transform: `translate(${(cx - 12 * scale).toFixed(2)}, ${(cy - 12 * scale).toFixed(2)}) scale(${scale.toFixed(3)})`,
      fill: 'none',
      stroke: strokeColor,
      'stroke-width': 1.85,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'pointer-events': 'none',
    },
    parent
  );
  switch (icon) {
    case 'slidingDoor':
      svgEl('rect', { x: 2.5, y: 3.5, width: 19, height: 17, rx: 2 }, g);
      svgEl('line', { x1: 12, y1: 3.5, x2: 12, y2: 20.5 }, g);
      svgEl('path', { d: 'M9 12H5.5M5.5 12L7.3 10.2M5.5 12L7.3 13.8' }, g);
      svgEl('path', { d: 'M15 12H18.5M18.5 12L16.7 10.2M18.5 12L16.7 13.8' }, g);
      break;
    case 'spreadsheetSum':
      svgEl('rect', { x: 3, y: 3, width: 18, height: 18, rx: 2.5 }, g);
      svgEl('path', { d: 'M16 7.5H8.5L13 12L8.5 16.5H16' }, g);
      break;
    case 'microwaveTimer':
      svgEl('rect', { x: 2.5, y: 5, width: 19, height: 14, rx: 2.5 }, g);
      svgEl('rect', { x: 5, y: 7.8, width: 10, height: 8.4, rx: 1.2 }, g);
      svgEl('circle', { cx: 18.2, cy: 9.8, r: 1 }, g);
      svgEl('circle', { cx: 18.2, cy: 14.2, r: 1 }, g);
      break;
    case 'spellcheck':
      svgEl('path', { d: 'M4 17.5L8.2 6.5L12.4 17.5' }, g);
      svgEl('line', { x1: 5.5, y1: 14, x2: 10.9, y2: 14 }, g);
      svgEl('path', { d: 'M13.8 15.2L16.3 17.7L20.8 12.2' }, g);
      break;
    case 'spamFilter':
      svgEl('rect', { x: 2.5, y: 5, width: 19, height: 14, rx: 2.2 }, g);
      svgEl('path', { d: 'M3.5 6.5L12 12.8L20.5 6.5' }, g);
      svgEl('circle', { cx: 18.5, cy: 17.5, r: 3.4, fill: '#FFFFFF' }, g);
      svgEl('path', { d: 'M17.3 17.5L19.7 17.5' }, g);
      break;
    case 'photoSearch':
      svgEl('rect', { x: 3, y: 4, width: 15, height: 13.5, rx: 2 }, g);
      svgEl('path', { d: 'M3.5 14.5L7.8 10.5L11.2 13.5L13.5 11.4L17.5 15' }, g);
      svgEl('circle', { cx: 16.5, cy: 16.5, r: 3.4, fill: '#FFFFFF' }, g);
      svgEl('line', { x1: 19, y1: 19, x2: 21.5, y2: 21.5 }, g);
      break;
    case 'googleTranslate':
      svgEl('path', { d: 'M3.5 6.5H13.5M8.5 4.5V6.5' }, g);
      svgEl('path', { d: 'M11.5 6.5C10.8 10.2 8.2 13 4.5 14.5' }, g);
      svgEl('path', { d: 'M6 9.5C7.4 11.6 9.6 13.2 12 14.2' }, g);
      svgEl('path', { d: 'M13 19.5L16.2 11.5L19.5 19.5' }, g);
      svgEl('line', { x1: 14.2, y1: 16.8, x2: 18.3, y2: 16.8 }, g);
      break;
    case 'voiceDictation':
      svgEl('rect', { x: 9, y: 3.5, width: 6, height: 10.5, rx: 3 }, g);
      svgEl('path', { d: 'M6 11.5C6 14.8 8.7 17.5 12 17.5C15.3 17.5 18 14.8 18 11.5' }, g);
      svgEl('line', { x1: 12, y1: 17.5, x2: 12, y2: 20.5 }, g);
      svgEl('line', { x1: 9, y1: 20.5, x2: 15, y2: 20.5 }, g);
      break;
  }
  return g;
}

/**
 * Beat 1.1 (`b1-meaning-of-ai`) — Ratified Variant A across all 4 acts:
 * 1. Sticker Paradox (Hook) — enriched with under-the-hood contrast & live silent AI pipelines
 * 2. Open Triage Deck (Optional 8-Item Sort + Skip & Reveal)
 * 3. Score-Aware Columns & Umbrella Definition — enriched with deterministic rail vs. messy human inputs & iconic pillars
 * 4. Fade & Fork (AI Effect + Live GPS Under-the-Hood Tease) — enriched with multi-example AI Effect & real Dijkstra vs. Traffic Forecast split
 */
export const b1MeaningOfAi: BeatDefinition = {
  id: 'b1-meaning-of-ai',
  code: '1.1',
  title: 'What Does "AI" Actually Mean?',
  type: 'interactive',
  mount(ctx) {
    const rootG = svgEl('g', { class: 'ch01-b1' }, ctx.root);
    const shadowId = `ch01-b1-shadow-${ctx.uid}`;
    createSoftShadowDef(ctx.defs, shadowId);
    const shadowDef = ctx.defs.querySelector(`#${shadowId}`);

    const cleanups: Array<() => void> = [];
    let awaitingResolve: (() => void) | null = null;
    let pulseTween: gsap.core.Tween | null = null;

    // ═════════════════════════════════════════════════════════════════════════
    // ACT 1: STICKER PARADOX (S1-A)
    // ═════════════════════════════════════════════════════════════════════════
    const s1Layer = svgEl('g', { class: 'b1-s1', opacity: 0 }, rootG);
    const s1Act1 = svgEl('g', {}, s1Layer);

    const buildStamp = (parent: Element, tiltDeg: number) => {
      const wrap = svgEl('g', {}, parent);
      const ripple = svgEl('circle', { cx: 0, cy: 0, r: 26, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.6, opacity: 0 }, wrap);
      const badge = svgEl('g', { opacity: 0 }, wrap);
      svgEl('rect', { x: -44, y: -24, width: 88, height: 48, rx: 12, fill: colors.cobalt, transform: `rotate(${tiltDeg})` }, badge);
      svgText(
        ctx.t('b1.s1.aiBadge', 'AI'),
        { x: 0, y: 8, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.mono, 'font-size': 22, 'font-weight': 700, 'letter-spacing': '0.08em', transform: `rotate(${tiltDeg})` },
        badge
      );
      const strike = svgEl('line', { x1: -42, y1: -24, x2: 42, y2: 24, stroke: colors.rose, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, badge);
      return { badge, ripple, strike };
    };

    const s1Items = [
      { cx: 660, cy: 455, label: ctx.t('b1.s1.chatgpt', 'ChatGPT'), tilt: -9, halo: 'rgba(0, 102, 255, 0.065)', draw: (p: Element) => drawChatEmblem(p, colors.textPrimary, colors.cobalt) },
      { cx: 1260, cy: 455, label: ctx.t('b1.s1.toothbrush', 'Smart toothbrush'), tilt: 8, halo: 'rgba(234, 88, 12, 0.065)', draw: (p: Element) => drawToothbrushEmblem(p, colors.textPrimary, colors.orange) },
    ];
    const s1Nodes: SVGGElement[] = [];
    const s1Stamps: Array<{ badge: SVGGElement; ripple: SVGCircleElement; strike: SVGLineElement }> = [];

    for (const item of s1Items) {
      const node = svgEl('g', { opacity: 0 }, s1Act1);
      s1Nodes.push(node);
      svgEl('circle', { cx: item.cx, cy: item.cy, r: 82, fill: item.halo }, node);
      item.draw(svgEl('g', { transform: `translate(${item.cx}, ${item.cy})` }, node));
      svgText(item.label, { x: item.cx, y: item.cy + 132, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 34, 'font-weight': 600, 'letter-spacing': '-0.02em' }, node);
      s1Stamps.push(buildStamp(svgEl('g', { transform: `translate(${item.cx + 76}, ${item.cy - 68})` }, node), item.tilt));
    }

    // Act 1a Under-the-hood micro-visuals: Language/Context Web (ChatGPT) vs. 2:00 Mechanical Timer + Switch (Toothbrush)
    const s1ChatUnderAnchor = svgEl('g', { transform: 'translate(660, 695)' }, s1Nodes[0]);
    const s1ChatUnderG = svgEl('g', { opacity: 0 }, s1ChatUnderAnchor);
    svgEl('line', { x1: 0, y1: -66, x2: 0, y2: -46, stroke: colors.borderStrong, 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }, s1ChatUnderG);
    svgEl('rect', { x: -168, y: -42, width: 336, height: 84, rx: 16, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.3 }, s1ChatUnderG);
    // Left prompt bars
    svgEl('rect', { x: -144, y: -17, width: 46, height: 6, rx: 3, fill: colors.borderStrong }, s1ChatUnderG);
    svgEl('rect', { x: -144, y: -3, width: 34, height: 6, rx: 3, fill: colors.borderStrong }, s1ChatUnderG);
    svgEl('rect', { x: -144, y: 11, width: 40, height: 6, rx: 3, fill: colors.borderStrong }, s1ChatUnderG);
    // Center mini semantic/context network
    const chatNetPts = [
      { x: -58, y: -18 }, { x: -58, y: 0 }, { x: -58, y: 18 },
      { x: -8, y: -12 }, { x: -8, y: 12 },
      { x: 40, y: 0 },
    ];
    for (const [a, b] of [[0, 3], [0, 4], [1, 3], [1, 4], [2, 3], [2, 4], [3, 5], [4, 5]] as const) {
      svgEl('line', { x1: chatNetPts[a].x, y1: chatNetPts[a].y, x2: chatNetPts[b].x, y2: chatNetPts[b].y, stroke: colors.cobalt, 'stroke-opacity': 0.4, 'stroke-width': 1.6 }, s1ChatUnderG);
    }
    for (const p of chatNetPts) {
      svgEl('circle', { cx: p.x, cy: p.y, r: 4.5, fill: '#FFFFFF', stroke: colors.cobalt, 'stroke-width': 2 }, s1ChatUnderG);
    }
    // Right contextual response bars
    const s1ChatRespBars = [
      svgEl('rect', { x: 74, y: -17, width: 68, height: 6, rx: 3, fill: colors.cobalt, opacity: 0.85 }, s1ChatUnderG),
      svgEl('rect', { x: 74, y: -3, width: 52, height: 6, rx: 3, fill: colors.cobalt, opacity: 0.65 }, s1ChatUnderG),
      svgEl('rect', { x: 74, y: 11, width: 60, height: 6, rx: 3, fill: colors.cobalt, opacity: 0.45 }, s1ChatUnderG),
    ];

    const s1BrushUnderAnchor = svgEl('g', { transform: 'translate(1260, 695)' }, s1Nodes[1]);
    const s1BrushUnderG = svgEl('g', { opacity: 0 }, s1BrushUnderAnchor);
    svgEl('line', { x1: 0, y1: -66, x2: 0, y2: -46, stroke: colors.borderStrong, 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }, s1BrushUnderG);
    const s1BrushBox = svgEl('rect', { x: -168, y: -42, width: 336, height: 84, rx: 16, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.3 }, s1BrushUnderG);
    // Left: simple 2:00 mechanical countdown dial
    svgEl('circle', { cx: -112, cy: 0, r: 22, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 2 }, s1BrushUnderG);
    const s1TimerArc = svgEl('path', { d: 'M -112 -22 A 22 22 0 1 1 -134 0', fill: 'none', stroke: colors.orange, 'stroke-width': 3, 'stroke-linecap': 'round' }, s1BrushUnderG);
    svgEl('line', { x1: -112, y1: 0, x2: -112, y2: -13, stroke: colors.textPrimary, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, s1BrushUnderG);
    svgEl('circle', { cx: -112, cy: 0, r: 2.5, fill: colors.textPrimary }, s1BrushUnderG);
    svgText('2:00', { x: -46, y: 7, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 19, 'font-weight': 600 }, s1BrushUnderG);
    // Divider
    svgEl('line', { x1: 12, y1: -22, x2: 12, y2: 22, stroke: colors.border, 'stroke-width': 1.3 }, s1BrushUnderG);
    // Right: simple binary pressure switch + fixed buzz pulse
    svgEl('rect', { x: 34, y: -10, width: 36, height: 20, rx: 10, fill: colors.orangeSoft, stroke: colors.orange, 'stroke-width': 1.8 }, s1BrushUnderG);
    svgEl('circle', { cx: 60, cy: 0, r: 6.2, fill: colors.orange }, s1BrushUnderG);
    svgEl('path', { d: 'M 86 6 H 96 V -8 H 110 V 6 H 124 V -8 H 138 V 6 H 146', fill: 'none', stroke: colors.textMuted, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s1BrushUnderG);

    // Act 1b: Everyday invisible AI tools with live micro-pipelines beneath
    const s1Act2 = svgEl('g', { opacity: 0 }, s1Layer);
    const s1InvisibleSpecs = [
      { cx: 660, cy: 455, label: ctx.t('b1.item.googleTranslate', 'Google Translate'), draw: (p: Element) => drawTranslateEmblem(p, colors.textPrimary, colors.teal) },
      { cx: 1260, cy: 455, label: ctx.t('b1.item.spamFilter', 'Email spam filter'), draw: (p: Element) => drawSpamEmblem(p, colors.textPrimary, colors.teal) },
    ];
    const s1InvRefs = s1InvisibleSpecs.map((spec) => {
      const node = svgEl('g', { opacity: 0 }, s1Act2);
      const monoHalo = svgEl('circle', { cx: spec.cx, cy: spec.cy, r: 82, fill: colors.surface, opacity: 0 }, node);
      const colorHalo = svgEl('circle', { cx: spec.cx, cy: spec.cy, r: 82, fill: colors.tealSoft }, node);
      const { accentParts } = spec.draw(svgEl('g', { transform: `translate(${spec.cx}, ${spec.cy})` }, node));
      const pillAnchor = svgEl('g', { transform: `translate(${spec.cx}, ${spec.cy - 118})` }, node);
      const aiPill = svgEl('g', {}, pillAnchor);
      svgEl('rect', { x: -34, y: -17, width: 68, height: 34, rx: 17, fill: colors.tealSoft, stroke: colors.teal, 'stroke-width': 1.6 }, aiPill);
      svgText(ctx.t('b1.s1.aiBadge', 'AI'), { x: 0, y: 6, 'text-anchor': 'middle', fill: colors.teal, 'font-family': fonts.mono, 'font-size': 15, 'font-weight': 700 }, aiPill);
      const labelEl = svgText(spec.label, { x: spec.cx, y: spec.cy + 132, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 34, 'font-weight': 600, 'letter-spacing': '-0.02em' }, node);
      return { node, monoHalo, colorHalo, aiPill, accentParts, labelEl };
    });

    // Live translation script pipeline under Google Translate
    const s1TransPipe = svgEl('g', { transform: 'translate(660, 695)' }, s1InvRefs[0].node);
    svgEl('rect', { x: -162, y: -34, width: 324, height: 68, rx: 16, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.2 }, s1TransPipe);
    svgEl('rect', { x: -136, y: -18, width: 46, height: 36, rx: 9, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.6 }, s1TransPipe);
    svgText('A', { x: -113, y: 7, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 18, 'font-weight': 700 }, s1TransPipe);
    const s1TransArrow1 = svgEl('path', { d: 'M -80 0 H -34 M -41 -6 L -33 0 L -41 6', fill: 'none', stroke: colors.teal, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s1TransPipe);
    const s1TransMidBox = svgEl('rect', { x: -23, y: -18, width: 46, height: 36, rx: 9, fill: colors.tealSoft, stroke: colors.teal, 'stroke-width': 1.8 }, s1TransPipe);
    const s1TransMidGlyph = svgText('あ', { x: 0, y: 7, 'text-anchor': 'middle', fill: colors.teal, 'font-family': fonts.ui, 'font-size': 18, 'font-weight': 600 }, s1TransPipe);
    const s1TransArrow2 = svgEl('path', { d: 'M 33 0 H 79 M 72 -6 L 80 0 L 72 6', fill: 'none', stroke: colors.teal, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s1TransPipe);
    const s1TransEndBox = svgEl('rect', { x: 90, y: -18, width: 46, height: 36, rx: 9, fill: '#FFFFFF', stroke: colors.teal, 'stroke-width': 1.8 }, s1TransPipe);
    const s1TransEndGlyph = svgText('ع', { x: 113, y: 7, 'text-anchor': 'middle', fill: colors.teal, 'font-family': fonts.ui, 'font-size': 19, 'font-weight': 600 }, s1TransPipe);

    // Live spam triage gate under Email spam filter
    const s1SpamPipe = svgEl('g', { transform: 'translate(1260, 695)' }, s1InvRefs[1].node);
    svgEl('rect', { x: -162, y: -34, width: 324, height: 68, rx: 16, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.2 }, s1SpamPipe);
    const drawMiniEnv = (parent: Element, x: number, y: number, stroke: string, fill = '#FFFFFF') => {
      const eg = svgEl('g', { transform: `translate(${x}, ${y})` }, parent);
      const r = svgEl('rect', { x: -11, y: -7.5, width: 22, height: 15, rx: 3, fill, stroke, 'stroke-width': 1.6 }, eg);
      const p = svgEl('path', { d: 'M -10 -6 L 0 1 L 10 -6', fill: 'none', stroke, 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, eg);
      return { eg, r, p };
    };
    drawMiniEnv(s1SpamPipe, -118, -14, colors.textMuted);
    drawMiniEnv(s1SpamPipe, -118, 0, colors.rose, colors.roseSoft);
    drawMiniEnv(s1SpamPipe, -118, 14, colors.textMuted);
    const s1SpamGate = svgEl('line', { x1: -20, y1: -24, x2: -20, y2: 24, stroke: colors.teal, 'stroke-width': 2.4, 'stroke-dasharray': '4 4', 'stroke-linecap': 'round' }, s1SpamPipe);
    const s1SpamPassPath = svgEl('path', { d: 'M -98 -10 C -58 -10, -52 -12, 46 -12', fill: 'none', stroke: colors.teal, 'stroke-width': 2, 'stroke-linecap': 'round' }, s1SpamPipe);
    const s1SpamBlockPath = svgEl('path', { d: 'M -98 2 C -54 2, -46 16, 46 16', fill: 'none', stroke: colors.rose, 'stroke-width': 2, 'stroke-linecap': 'round' }, s1SpamPipe);
    drawMiniEnv(s1SpamPipe, 74, -12, colors.textPrimary);
    const s1SpamOkCheck = svgEl('path', { d: 'M 98 -12 L 103 -7 L 113 -17', fill: 'none', stroke: colors.teal, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s1SpamPipe);
    drawMiniEnv(s1SpamPipe, 74, 15, colors.rose, colors.roseSoft);
    const s1SpamCross = svgEl('path', { d: 'M 100 10 L 110 20 M 110 10 L 100 20', fill: 'none', stroke: colors.rose, 'stroke-width': 2.2, 'stroke-linecap': 'round' }, s1SpamPipe);

    const s1TitleAnchor = svgEl('g', { transform: 'translate(960, 540)' }, s1Layer);
    const s1TitleG = svgEl('g', { opacity: 0 }, s1TitleAnchor);
    svgText(ctx.t('b1.title', 'What Does "AI" Actually Mean?'), { x: 0, y: 0, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 62, 'font-weight': 700, 'letter-spacing': '-0.03em' }, s1TitleG);
    const s1TitleLine = svgEl('line', { x1: -120, y1: 30, x2: 120, y2: 30, stroke: colors.cobalt, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, s1TitleG);

    // ═════════════════════════════════════════════════════════════════════════
    // ACT 2: OPEN TRIAGE DECK (S2-A)
    // ═════════════════════════════════════════════════════════════════════════
    const s2Layer = svgEl('g', { class: 'b1-s2', opacity: 0, 'pointer-events': 'none' }, rootG);
    let interactiveOpen = false;
    let sortSkipped = false;
    const assignments = new Map<string, BucketId>();
    let history: string[] = [];
    let queue: SortItemDef[] = [...SORT_ITEMS];

    const ZONE_Y = 120;
    const ZONE_H = 776;
    const ZONE_W = 470;
    const CARD_CX = 960;
    const CARD_CY = 435;
    const CARD_W = 540;
    const CARD_H = 336;
    const DROP_THRESHOLD_X = 115;

    let cardAnimTween: gsap.core.Tween | null = null;
    const cardPose = { x: CARD_CX, y: CARD_CY, rot: 0, scale: 1 };
    const applyCardPose = () => {
      activeCard.setAttribute(
        'transform',
        `translate(${cardPose.x.toFixed(1)}, ${cardPose.y.toFixed(1)}) rotate(${cardPose.rot.toFixed(2)}) scale(${cardPose.scale.toFixed(3)})`
      );
    };

    const buildZone = (id: BucketId, x: number) => {
      const isAi = id === 'ai';
      const accent = isAi ? colors.cobalt : colors.textPrimary;
      const baseFill = isAi ? 'rgba(0, 102, 255, 0.024)' : '#FAFAFC';
      const hoverFill = isAi ? 'rgba(0, 102, 255, 0.075)' : 'rgba(17, 17, 20, 0.045)';
      const baseStroke = isAi ? 'rgba(0, 102, 255, 0.24)' : colors.borderStrong;
      const group = svgEl(
        'g',
        {
          transform: `translate(${x}, ${ZONE_Y})`,
          cursor: 'pointer',
          role: 'button',
          tabindex: '0',
          'data-interactive': 'true',
          'data-target': isAi ? 'bucket-ai' : 'bucket-ordinary',
        },
        s2Layer
      );
      const tintBg = svgEl(
        'rect',
        {
          x: 0,
          y: 0,
          width: ZONE_W,
          height: ZONE_H,
          rx: 28,
          fill: baseFill,
          stroke: baseStroke,
          'stroke-width': 1.5,
          'stroke-dasharray': '7 6',
        },
        group
      );
      svgText(
        isAi ? ctx.t('b1.bucket.ai', 'Artificial Intelligence') : ctx.t('b1.bucket.notAi', 'Ordinary Software'),
        {
          x: ZONE_W / 2,
          y: 58,
          'text-anchor': 'middle',
          fill: accent,
          'font-family': fonts.display,
          'font-size': 27,
          'font-weight': 600,
          'letter-spacing': '-0.02em',
          'pointer-events': 'none',
        },
        group
      );
      const arrowGlyph = svgText(
        isAi ? '→' : '←',
        {
          x: ZONE_W / 2,
          y: 90,
          'text-anchor': 'middle',
          fill: isAi ? colors.cobalt : colors.textSubtle,
          'fill-opacity': 0.65,
          'font-family': fonts.mono,
          'font-size': 16,
          'font-weight': 600,
          'pointer-events': 'none',
        },
        group
      );
      const underline = svgEl(
        'line',
        {
          x1: 88,
          y1: 108,
          x2: ZONE_W - 88,
          y2: 108,
          stroke: isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border,
          'stroke-width': 1.5,
          'stroke-linecap': 'round',
          'pointer-events': 'none',
        },
        group
      );
      const pillsLayer = svgEl('g', { transform: 'translate(35, 134)' }, group);

      const setHighlight = (active: boolean) => {
        tintBg.setAttribute('fill', active ? hoverFill : baseFill);
        tintBg.setAttribute('stroke', active ? accent : baseStroke);
        tintBg.setAttribute('stroke-width', active ? '2.4' : '1.5');
        tintBg.setAttribute('stroke-dasharray', active ? 'none' : '7 6');
        underline.setAttribute('stroke', active ? accent : isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border);
        underline.setAttribute('stroke-width', active ? '2.4' : '1.5');
        arrowGlyph.setAttribute('fill-opacity', active ? '1' : '0.65');
      };

      const onEnter = () => { if (interactiveOpen && queue.length > 0 && !dragging) setHighlight(true); };
      const onLeave = () => { if (!dragging) setHighlight(false); };
      const onClick = (e: MouseEvent) => {
        e.stopPropagation();
        if (interactiveOpen && queue.length > 0) assignCurrent(id, true);
      };
      const onKey = (e: KeyboardEvent) => {
        if ((e.key === 'Enter' || e.key === ' ') && interactiveOpen && queue.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          assignCurrent(id, true);
        }
      };
      group.addEventListener('pointerenter', onEnter);
      group.addEventListener('pointerleave', onLeave);
      group.addEventListener('click', onClick);
      group.addEventListener('keydown', onKey);
      cleanups.push(() => {
        group.removeEventListener('pointerenter', onEnter);
        group.removeEventListener('pointerleave', onLeave);
        group.removeEventListener('click', onClick);
        group.removeEventListener('keydown', onKey);
      });
      return { id, pillsLayer, setHighlight };
    };

    const leftZone = buildZone('notAi', 100);
    const rightZone = buildZone('ai', 1350);

    const dotsGroup = svgEl('g', { transform: 'translate(960, 178)' }, s2Layer);
    const progressDots: SVGCircleElement[] = [];
    for (let i = 0; i < TOTAL_ITEMS; i++) {
      progressDots.push(svgEl('circle', { cx: (i - (TOTAL_ITEMS - 1) / 2) * 22, cy: 0, r: 4.5, fill: colors.borderStrong }, dotsGroup));
    }
    const deckCounter = svgText(`1 / ${TOTAL_ITEMS}`, { x: 960, y: 214, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 15, 'font-weight': 500 }, s2Layer);
    const backCard2 = svgEl('rect', { x: 716, y: 292, width: 488, height: 326, rx: 26, fill: '#F5F5F7', stroke: colors.border, 'stroke-width': 1, opacity: 0.72 }, s2Layer);
    const backCard = svgEl('rect', { x: 702, y: 279, width: 516, height: 332, rx: 26, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.2 }, s2Layer);

    const activeCard = svgEl(
      'g',
      {
        transform: `translate(${CARD_CX}, ${CARD_CY})`,
        cursor: 'grab',
        filter: `url(#${shadowId})`,
        'data-interactive': 'true',
        'data-target': 'sort-cards',
        style: 'touch-action: none;',
      },
      s2Layer
    );
    const activeCardBg = svgEl('rect', { x: -CARD_W / 2, y: -CARD_H / 2, width: CARD_W, height: CARD_H, rx: 26, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.4 }, activeCard);
    const activeCardContent = svgEl('g', { 'pointer-events': 'none' }, activeCard);
    svgEl('circle', { cx: 0, cy: -44, r: 56, fill: colors.surface }, activeCardContent);
    const cardIconSlot = svgEl('g', {}, activeCardContent);
    const cardTitle = svgText('', { x: 0, y: 68, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 30, 'font-weight': 600, 'letter-spacing': '-0.02em' }, activeCardContent);

    const finishSortInteraction = (skipped: boolean) => {
      if (!interactiveOpen) return;
      ctx.resumeIfPaused();
      interactiveOpen = false;
      sortSkipped = skipped;
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn();
      }
    };

    const sortLeftBtn = createSvgPillButton(s2Layer, {
      x: 674,
      y: 646,
      width: 276,
      height: 52,
      label: `← ${ctx.t('b1.bucket.notAi', 'Ordinary Software')}`,
      tone: 'ghost',
      fontSize: 15.5,
      onClick: () => assignCurrent('notAi', true),
    });
    sortLeftBtn.group.setAttribute('data-interactive', 'true');

    const sortRightBtn = createSvgPillButton(s2Layer, {
      x: 970,
      y: 646,
      width: 276,
      height: 52,
      label: `${ctx.t('b1.bucket.ai', 'Artificial Intelligence')} →`,
      tone: 'primary',
      fontSize: 15.5,
      onClick: () => assignCurrent('ai', true),
    });
    sortRightBtn.group.setAttribute('data-interactive', 'true');

    const skipBtn = createSvgPillButton(s2Layer, {
      x: 853,
      y: 734,
      width: 214,
      height: 44,
      label: ctx.t('b1.cta.skip', 'Skip & Reveal'),
      tone: 'ghost',
      fontSize: 15,
      onClick: () => finishSortInteraction(true),
    });
    skipBtn.group.setAttribute('data-interactive', 'true');

    const undoBtn = createSvgPillButton(s2Layer, {
      x: 896,
      y: 794,
      width: 128,
      height: 36,
      label: ctx.t('b1.sort.undo', '← Undo'),
      tone: 'ghost',
      fontSize: 14,
      onClick: () => undoLast(),
    });
    undoBtn.group.setAttribute('data-interactive', 'true');

    const renderSettledPills = () => {
      leftZone.pillsLayer.innerHTML = '';
      rightZone.pillsLayer.innerHTML = '';
      const drawSide = (zone: typeof leftZone, isAi: boolean) => {
        const list = SORT_ITEMS.filter((it) => assignments.get(it.id) === zone.id);
        list.forEach((item, idx) => {
          const g = svgEl(
            'g',
            { transform: `translate(0, ${idx * 60})`, cursor: 'pointer', 'data-interactive': 'true' },
            zone.pillsLayer
          );
          const pillRect = svgEl(
            'rect',
            {
              x: 0,
              y: 0,
              width: 400,
              height: 48,
              rx: 24,
              fill: isAi ? 'rgba(0, 102, 255, 0.065)' : '#FFFFFF',
              stroke: isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border,
              'stroke-width': 1.2,
            },
            g
          );
          renderItemIcon(g, item.icon, 28, 24, 0.84, isAi ? colors.cobalt : colors.textPrimary);
          svgText(
            ctx.t(item.key, item.fallback),
            {
              x: 52,
              y: 30,
              fill: isAi ? colors.cobalt : colors.textPrimary,
              'font-family': fonts.ui,
              'font-size': 17.5,
              'font-weight': 500,
              'pointer-events': 'none',
            },
            g
          );
          const removeX = svgText(
            '×',
            {
              x: 378,
              y: 30,
              'text-anchor': 'middle',
              fill: isAi ? colors.cobalt : colors.textSubtle,
              'fill-opacity': 0.5,
              'font-family': fonts.mono,
              'font-size': 18,
              'font-weight': 600,
              'pointer-events': 'none',
            },
            g
          );
          g.addEventListener('pointerenter', () => {
            pillRect.setAttribute('stroke', isAi ? colors.cobalt : colors.textPrimary);
            removeX.setAttribute('fill-opacity', '1');
          });
          g.addEventListener('pointerleave', () => {
            pillRect.setAttribute('stroke', isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border);
            removeX.setAttribute('fill-opacity', '0.5');
          });
          g.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!interactiveOpen) return;
            assignments.delete(item.id);
            history = history.filter((hid) => hid !== item.id);
            queue.unshift(item);
            syncDeck(true);
          });
        });
      };
      drawSide(leftZone, false);
      drawSide(rightZone, true);
    };

    const syncDeck = (animatePop = false) => {
      cardAnimTween?.kill();
      cardAnimTween = null;
      const done = assignments.size;
      progressDots.forEach((d, idx) => {
        d.setAttribute('fill', idx < done ? colors.cobalt : idx === done ? colors.textPrimary : colors.borderStrong);
        d.setAttribute('r', idx === done && queue.length > 0 ? '6' : '4.5');
      });
      deckCounter.textContent = `${Math.min(done + 1, TOTAL_ITEMS)} / ${TOTAL_ITEMS}`;
      undoBtn.group.setAttribute('visibility', history.length > 0 ? 'visible' : 'hidden');
      renderSettledPills();

      if (queue.length === 0) {
        backCard2.setAttribute('visibility', 'hidden');
        backCard.setAttribute('visibility', 'hidden');
        activeCard.setAttribute('visibility', 'hidden');
        sortLeftBtn.group.setAttribute('visibility', 'hidden');
        sortRightBtn.group.setAttribute('visibility', 'hidden');
        finishSortInteraction(false);
        return;
      }

      backCard2.setAttribute('visibility', queue.length > 2 ? 'visible' : 'hidden');
      backCard.setAttribute('visibility', queue.length > 1 ? 'visible' : 'hidden');
      activeCard.setAttribute('visibility', 'visible');
      sortLeftBtn.group.setAttribute('visibility', 'visible');
      sortRightBtn.group.setAttribute('visibility', 'visible');
      const curr = queue[0];
      cardIconSlot.innerHTML = '';
      renderItemIcon(cardIconSlot, curr.icon, 0, -44, 2.1, colors.textPrimary);
      cardTitle.textContent = ctx.t(curr.key, curr.fallback);
      cardPose.x = CARD_CX;
      cardPose.y = CARD_CY;
      cardPose.rot = 0;
      cardPose.scale = animatePop ? 0.94 : 1;
      applyCardPose();
      activeCard.setAttribute('opacity', '1');
      activeCardBg.setAttribute('fill', '#FFFFFF');
      activeCardBg.setAttribute('stroke', colors.borderStrong);
      activeCardBg.setAttribute('stroke-width', '1.4');
      if (animatePop) {
        cardAnimTween = gsap.to(cardPose, {
          scale: 1,
          duration: 0.2,
          ease: 'back.out(1.6)',
          onUpdate: applyCardPose,
          onComplete: () => {
            cardAnimTween = null;
          },
        });
        gsap.fromTo(activeCardContent, { opacity: 0.25 }, { opacity: 1, duration: 0.18, ease: 'power2.out', overwrite: 'auto' });
      } else {
        gsap.set(activeCardContent, { opacity: 1, y: 0 });
      }
    };

    const commitAssignment = (bucket: BucketId) => {
      if (!interactiveOpen || queue.length === 0) return;
      const item = queue.shift()!;
      assignments.set(item.id, bucket);
      history.push(item.id);
      leftZone.setHighlight(false);
      rightZone.setHighlight(false);
      syncDeck(true);
    };

    const assignCurrent = (bucket: BucketId, animateFlyOff = false) => {
      if (!interactiveOpen || queue.length === 0) return;
      ctx.resumeIfPaused();
      // If a previous fly-off animation is mid-flight, finish it immediately so rapid clicks/keys never drop
      if (cardAnimTween) {
        cardAnimTween.progress(1);
        cardAnimTween.kill();
        cardAnimTween = null;
        if (queue.length === 0) return;
      }
      if (!animateFlyOff) {
        commitAssignment(bucket);
        return;
      }
      const dir = bucket === 'ai' ? 1 : -1;
      leftZone.setHighlight(bucket === 'notAi');
      rightZone.setHighlight(bucket === 'ai');
      activeCardBg.setAttribute('stroke', bucket === 'ai' ? colors.cobalt : colors.textPrimary);
      activeCardBg.setAttribute('stroke-width', '2.2');
      cardAnimTween = gsap.to(cardPose, {
        x: CARD_CX + dir * 320,
        y: cardPose.y - 14,
        rot: dir * 9,
        scale: 0.88,
        duration: 0.16,
        ease: 'power2.in',
        onUpdate: () => {
          applyCardPose();
          const t = Math.min(1, Math.abs(cardPose.x - CARD_CX) / 320);
          activeCard.setAttribute('opacity', String(Math.max(0.15, 1 - t * 0.85)));
        },
        onComplete: () => {
          cardAnimTween = null;
          commitAssignment(bucket);
        },
      });
    };

    const undoLast = () => {
      if (!interactiveOpen || history.length === 0) return;
      cardAnimTween?.kill();
      cardAnimTween = null;
      const lastId = history.pop()!;
      assignments.delete(lastId);
      const def = SORT_ITEMS.find((i) => i.id === lastId);
      if (def) queue.unshift(def);
      syncDeck(true);
    };

    // Silky pointer-captured drag & flick support for active card
    let dragging = false;
    let activePointerId: number | null = null;
    let dragOffset = { x: 0, y: 0 };
    let lastSample = { x: CARD_CX, t: 0 };
    let velocityX = 0;

    const resetCardVisualStyle = () => {
      activeCard.setAttribute('cursor', 'grab');
      leftZone.setHighlight(false);
      rightZone.setHighlight(false);
      activeCardBg.setAttribute('fill', '#FFFFFF');
      activeCardBg.setAttribute('stroke', colors.borderStrong);
      activeCardBg.setAttribute('stroke-width', '1.4');
    };

    const springBackToCenter = () => {
      resetCardVisualStyle();
      cardAnimTween?.kill();
      cardAnimTween = gsap.to(cardPose, {
        x: CARD_CX,
        y: CARD_CY,
        rot: 0,
        scale: 1,
        duration: 0.24,
        ease: 'back.out(1.5)',
        onUpdate: applyCardPose,
        onComplete: () => {
          cardAnimTween = null;
        },
      });
    };

    const onCardDown = (e: PointerEvent) => {
      if (!interactiveOpen || queue.length === 0) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const pt = clientToSvg(ctx.svg, e.clientX, e.clientY);
      if (!pt) return;
      cardAnimTween?.kill();
      cardAnimTween = null;
      dragging = true;
      activePointerId = e.pointerId;
      // Raise activeCard to the top of s2Layer so it always drags cleanly over zones & buttons
      s2Layer.appendChild(activeCard);
      dragOffset = { x: pt.x - cardPose.x, y: pt.y - cardPose.y };
      lastSample = { x: pt.x, t: performance.now() };
      velocityX = 0;
      activeCard.setAttribute('cursor', 'grabbing');
      cardPose.scale = 1.025;
      applyCardPose();
    };

    const onWindowMove = (e: PointerEvent) => {
      if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      e.preventDefault();
      const pt = clientToSvg(ctx.svg, e.clientX, e.clientY);
      if (!pt) return;
      const now = performance.now();
      const dt = now - lastSample.t;
      if (dt > 2) {
        const instVx = (pt.x - lastSample.x) / dt;
        velocityX = velocityX * 0.45 + instVx * 0.55;
        lastSample = { x: pt.x, t: now };
      }
      const nx = Math.max(260, Math.min(1660, pt.x - dragOffset.x));
      const ny = Math.max(210, Math.min(680, CARD_CY + (pt.y - dragOffset.y - CARD_CY) * 0.45));
      const dx = nx - CARD_CX;
      cardPose.x = nx;
      cardPose.y = ny;
      cardPose.rot = Math.max(-11, Math.min(11, dx * 0.028));
      cardPose.scale = 1.025;
      applyCardPose();

      const overLeft = dx < -DROP_THRESHOLD_X;
      const overRight = dx > DROP_THRESHOLD_X;
      leftZone.setHighlight(overLeft);
      rightZone.setHighlight(overRight);
      activeCardBg.setAttribute('fill', overRight ? '#F7FAFF' : overLeft ? '#FAFAFC' : '#FFFFFF');
      activeCardBg.setAttribute('stroke', overRight ? colors.cobalt : overLeft ? colors.textPrimary : colors.borderStrong);
      activeCardBg.setAttribute('stroke-width', overLeft || overRight ? '2.4' : '1.4');
    };

    const finishDrag = (e: PointerEvent, cancelled: boolean) => {
      if (!dragging || (activePointerId !== null && e.pointerId !== activePointerId)) return;
      dragging = false;
      activePointerId = null;
      if (cancelled) {
        springBackToCenter();
        return;
      }
      const dx = cardPose.x - CARD_CX;
      const flickLeft = velocityX < -0.45 && dx < -45;
      const flickRight = velocityX > 0.45 && dx > 45;
      if (dx < -DROP_THRESHOLD_X || flickLeft) {
        activeCard.setAttribute('cursor', 'grab');
        assignCurrent('notAi', true);
        return;
      }
      if (dx > DROP_THRESHOLD_X || flickRight) {
        activeCard.setAttribute('cursor', 'grab');
        assignCurrent('ai', true);
        return;
      }
      springBackToCenter();
    };

    const onWindowUp = (e: PointerEvent) => finishDrag(e, false);
    const onWindowCancel = (e: PointerEvent) => finishDrag(e, true);
    const onCardClick = (e: MouseEvent) => {
      e.stopPropagation();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!interactiveOpen || queue.length === 0) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        assignCurrent('notAi', true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        assignCurrent('ai', true);
      } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopImmediatePropagation();
        undoLast();
      }
    };

    activeCard.addEventListener('pointerdown', onCardDown);
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowCancel);
    activeCard.addEventListener('click', onCardClick);
    window.addEventListener('keydown', onKeyDown, true);
    cleanups.push(() => {
      activeCard.removeEventListener('pointerdown', onCardDown);
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowCancel);
      activeCard.removeEventListener('click', onCardClick);
      window.removeEventListener('keydown', onKeyDown, true);
    });

    // ═════════════════════════════════════════════════════════════════════════
    // ACT 3: COLUMNS & UMBRELLA (S3-A)
    // ═════════════════════════════════════════════════════════════════════════
    const s3Layer = svgEl('g', { class: 'b1-s3', opacity: 0 }, rootG);
    const s3Columns = svgEl('g', {}, s3Layer);
    const s3LeftHead = svgText(ctx.t('b1.bucket.notAi', 'Ordinary Software'), { x: 500, y: 204, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 32, 'font-weight': 600, 'letter-spacing': '-0.02em', opacity: 0 }, s3Columns);
    const s3RightHead = svgText(ctx.t('b1.bucket.ai', 'Artificial Intelligence'), { x: 1420, y: 204, 'text-anchor': 'middle', fill: colors.cobalt, 'font-family': fonts.display, 'font-size': 32, 'font-weight': 600, 'letter-spacing': '-0.02em', opacity: 0 }, s3Columns);
    const s3CenterLine = svgEl('line', { x1: 960, y1: 196, x2: 960, y2: 750, stroke: colors.border, 'stroke-width': 1.25 }, s3Columns);

    // Act 3b Micro-Diagrams: Deterministic Input → [f(x)] → Output vs. Messy Human Inputs → Unpredictable Paths
    const s3CuesG = svgEl('g', { opacity: 0 }, s3Columns);

    // Left: Crisp Deterministic Pipeline (centered at x=500, y=296)
    const s3DetLeftG = svgEl('g', { opacity: 0 }, s3CuesG);
    svgEl('rect', { x: 296, y: 278, width: 36, height: 36, rx: 9, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 2.2 }, s3DetLeftG);
    svgEl('circle', { cx: 314, cy: 296, r: 5, fill: colors.textPrimary }, s3DetLeftG);
    const s3DetStem1 = svgEl('path', { d: 'M 338 296 L 434 296', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, s3DetLeftG);
    const s3DetGate = svgEl('g', {}, s3DetLeftG);
    svgEl('rect', { x: 444, y: 270, width: 112, height: 52, rx: 13, fill: '#FAFAFC', stroke: colors.textPrimary, 'stroke-width': 2.4 }, s3DetGate);
    svgText('f(x)', { x: 500, y: 303, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 21, 'font-weight': 600 }, s3DetGate);
    const s3DetStem2 = svgEl('path', { d: 'M 562 296 L 656 296', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, s3DetLeftG);
    const s3DetHead = svgEl('path', { d: 'M 644 287 L 658 296 L 644 305', fill: 'none', stroke: colors.textPrimary, 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s3DetLeftG);
    const s3DetOut = svgEl('g', { opacity: 0 }, s3DetLeftG);
    svgEl('rect', { x: 668, y: 278, width: 36, height: 36, rx: 9, fill: colors.textPrimary }, s3DetOut);
    svgEl('path', { d: 'M 679 296 L 684 301 L 694 290', fill: 'none', stroke: '#FFFFFF', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s3DetOut);
    const s3DetPulse = svgEl('circle', { cx: 338, cy: 296, r: 5.5, fill: colors.textPrimary, opacity: 0 }, s3DetLeftG);

    // Right: Messy, Varied Human Inputs (face, voice wave, handwriting/language) → Tangled Unpredictable Paths
    const s3MessyRightG = svgEl('g', { opacity: 0 }, s3CuesG);
    const s3HumanBadges: SVGGElement[] = [];

    // Badge 1: Face silhouette (changing expressions/lighting)
    const faceBadgeAnchor = svgEl('g', { transform: 'translate(1236, 256)' }, s3MessyRightG);
    const faceBadge = svgEl('g', { opacity: 0 }, faceBadgeAnchor);
    svgEl('circle', { cx: 0, cy: 0, r: 16, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.6 }, faceBadge);
    svgEl('circle', { cx: -4.5, cy: -2.5, r: 1.7, fill: colors.cobalt }, faceBadge);
    svgEl('circle', { cx: 4.5, cy: -2.5, r: 1.7, fill: colors.cobalt }, faceBadge);
    svgEl('path', { d: 'M -5 4 Q 0 8.5 5 4', fill: 'none', stroke: colors.cobalt, 'stroke-width': 1.8, 'stroke-linecap': 'round' }, faceBadge);
    s3HumanBadges.push(faceBadge);

    // Badge 2: Human voice waveform
    const voiceBadgeAnchor = svgEl('g', { transform: 'translate(1224, 296)' }, s3MessyRightG);
    const voiceBadge = svgEl('g', { opacity: 0 }, voiceBadgeAnchor);
    svgEl('circle', { cx: 0, cy: 0, r: 16, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.6 }, voiceBadge);
    for (const [bx, bh] of [[-7, 4], [-3.5, 9], [0, 6], [3.5, 10], [7, 5]] as const) {
      svgEl('line', { x1: bx, y1: -bh, x2: bx, y2: bh, stroke: colors.cobalt, 'stroke-width': 1.9, 'stroke-linecap': 'round' }, voiceBadge);
    }
    s3HumanBadges.push(voiceBadge);

    // Badge 3: Handwritten / messy text squiggle
    const scriptBadgeAnchor = svgEl('g', { transform: 'translate(1236, 336)' }, s3MessyRightG);
    const scriptBadge = svgEl('g', { opacity: 0 }, scriptBadgeAnchor);
    svgEl('circle', { cx: 0, cy: 0, r: 16, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.6 }, scriptBadge);
    svgEl('path', { d: 'M -8 3 C -4 -7, -1 7, 3 -4 C 6 -8, 7 4, 9 1', fill: 'none', stroke: colors.cobalt, 'stroke-width': 2, 'stroke-linecap': 'round' }, scriptBadge);
    s3HumanBadges.push(scriptBadge);

    // Tangled unpredictable paths from human inputs toward a soft inference cloud
    const s3MessyPaths = [
      svgEl('path', { d: 'M 1256 256 C 1310 236, 1344 316, 1408 272 C 1456 238, 1492 310, 1554 288', fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, s3MessyRightG),
      svgEl('path', { d: 'M 1244 296 C 1296 322, 1338 258, 1402 298 C 1452 330, 1498 262, 1554 296', fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-opacity': 0.85 }, s3MessyRightG),
      svgEl('path', { d: 'M 1256 336 C 1318 346, 1352 282, 1418 320 C 1466 346, 1502 286, 1554 304', fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.3, 'stroke-linecap': 'round', 'stroke-opacity': 0.65 }, s3MessyRightG),
    ];

    const s3MessyTargetAnchor = svgEl('g', { transform: 'translate(1588, 296)' }, s3MessyRightG);
    const s3MessyTarget = svgEl('g', { opacity: 0 }, s3MessyTargetAnchor);
    svgEl('circle', { cx: 0, cy: 0, r: 24, fill: colors.cobaltSoft, stroke: colors.cobalt, 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }, s3MessyTarget);
    for (const [dx, dy, r] of [[-7, -5, 3], [6, -6, 2.5], [1, 3, 3.5], [-6, 7, 2.2], [8, 5, 2.6]] as const) {
      svgEl('circle', { cx: dx, cy: dy, r, fill: colors.cobalt, opacity: 0.78 }, s3MessyTarget);
    }

    const s3SlotPos = (bucket: BucketId, idx: number): Point2D => ({ x: bucket === 'notAi' ? 500 : 1420, y: 404 + idx * 92 });
    const s3Rows = SORT_ITEMS.map((item) => {
      const group = svgEl('g', { opacity: 0 }, s3Columns);
      const halo = svgEl('circle', { cx: -176, cy: 0, r: 24, fill: colors.surface }, group);
      const iconG = renderItemIcon(group, item.icon, -176, 0, 1.0, colors.textPrimary);
      const labelEl = svgText(ctx.t(item.key, item.fallback), { x: -136, y: 8, fill: colors.textPrimary, 'font-family': fonts.ui, 'font-size': 24, 'font-weight': 500, 'letter-spacing': '-0.01em' }, group);
      return { item, group, halo, iconG, labelEl };
    });

    // Act 3c: Umbrella Canopy + 3 Iconic Pillars (Perception, Strategy, Judgment)
    const s3Umbrella = svgEl('g', { opacity: 0 }, s3Layer);
    const s3CanopyGlow = svgEl('path', { d: 'M 540 402 Q 960 218 1380 402 Z', fill: 'rgba(0, 102, 255, 0.032)', opacity: 0 }, s3Umbrella);
    const s3CanopyRibL = svgEl('path', { d: 'M 960 310 Q 790 338 690 402', fill: 'none', stroke: colors.cobalt, 'stroke-opacity': 0.22, 'stroke-width': 2, 'stroke-linecap': 'round' }, s3Umbrella);
    const s3CanopyRibR = svgEl('path', { d: 'M 960 310 Q 1130 338 1230 402', fill: 'none', stroke: colors.cobalt, 'stroke-opacity': 0.22, 'stroke-width': 2, 'stroke-linecap': 'round' }, s3Umbrella);
    const s3CanopyArc = svgEl('path', { d: 'M 540 402 Q 960 218 1380 402', fill: 'none', stroke: colors.cobalt, 'stroke-width': 4, 'stroke-linecap': 'round' }, s3Umbrella);
    const s3Finial = svgEl('path', { d: 'M 960 310 L 960 288', fill: 'none', stroke: colors.cobalt, 'stroke-width': 3.5, 'stroke-linecap': 'round' }, s3Umbrella);
    const s3Tip = svgEl('circle', { cx: 960, cy: 310, r: 6.5, fill: colors.cobalt, opacity: 0 }, s3Umbrella);
    const s3DefLead = svgText(ctx.t('b1.s3.umbrellaLead', 'An umbrella goal — software for tasks requiring'), { x: 960, y: 468, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 29, 'font-weight': 500, opacity: 0 }, s3Umbrella);

    const s3PillarSpecs = [
      {
        x: 560,
        label: ctx.t('b1.pillar.perception', 'perception'),
        color: colors.cobalt,
        softFill: colors.cobaltSoft,
        drawIcon: (p: Element) => drawPerceptionPillarIcon(p, colors.cobalt),
      },
      {
        x: 960,
        label: ctx.t('b1.pillar.strategy', 'strategy'),
        color: colors.teal,
        softFill: colors.tealSoft,
        drawIcon: (p: Element) => drawStrategyPillarIcon(p, colors.teal),
      },
      {
        x: 1360,
        label: ctx.t('b1.pillar.judgment', 'judgment'),
        color: colors.violet,
        softFill: colors.violetSoft,
        drawIcon: (p: Element) => drawJudgmentPillarIcon(p, colors.violet),
      },
    ];
    const s3Pillars = s3PillarSpecs.map((p) => {
      const anchor = svgEl('g', { transform: `translate(${p.x}, 648)` }, s3Umbrella);
      const pg = svgEl('g', { opacity: 0 }, anchor);
      // Iconic mini-visual medallion above the word
      svgEl('circle', { cx: 0, cy: -58, r: 54, fill: p.softFill, stroke: p.color, 'stroke-opacity': 0.22, 'stroke-width': 1.5 }, pg);
      p.drawIcon(svgEl('g', { transform: 'translate(0, -58)' }, pg));
      // Word
      svgText(p.label, { x: 0, y: 44, 'text-anchor': 'middle', fill: p.color, 'font-family': fonts.display, 'font-size': 46, 'font-weight': 700, 'letter-spacing': '-0.03em' }, pg);
      // Quiet grounding rule
      svgEl('line', { x1: -28, y1: 66, x2: 28, y2: 66, stroke: p.color, 'stroke-opacity': 0.45, 'stroke-width': 3, 'stroke-linecap': 'round' }, pg);
      return pg;
    });

    // ═════════════════════════════════════════════════════════════════════════
    // ACT 4: FADE & FORK (S4-A)
    // ═════════════════════════════════════════════════════════════════════════
    const s4Layer = svgEl('g', { class: 'b1-s4', opacity: 0 }, rootG);
    const s4Act1 = svgEl('g', {}, s4Layer);

    // Subtle hairline connectors between the 3 AI-Effect examples
    svgEl('line', { x1: 658, y1: 495, x2: 778, y2: 495, stroke: colors.border, 'stroke-width': 1.4, 'stroke-dasharray': '4 6' }, s4Act1);
    svgEl('line', { x1: 1142, y1: 495, x2: 1262, y2: 495, stroke: colors.border, 'stroke-width': 1.4, 'stroke-dasharray': '4 6' }, s4Act1);

    // Left flanking example: Voice Dictation medallion (purely pictorial)
    const s4LeftHalo = svgEl('circle', { cx: 580, cy: 495, r: 66, fill: 'rgba(0, 102, 255, 0.055)' }, s4Act1);
    const s4LeftMonoHalo = svgEl('circle', { cx: 580, cy: 495, r: 66, fill: colors.surface, opacity: 0 }, s4Act1);
    const s4LeftIcon = renderItemIcon(s4Act1, 'voiceDictation', 580, 495, 2.0, colors.cobalt);
    const s4LeftBadgeAnchor = svgEl('g', { transform: 'translate(580, 396)' }, s4Act1);
    const s4LeftBadgeG = svgEl('g', {}, s4LeftBadgeAnchor);
    svgEl('rect', { x: -32, y: -16, width: 64, height: 32, rx: 16, fill: colors.cobalt }, s4LeftBadgeG);
    svgText(ctx.t('b1.s1.aiBadge', 'AI'), { x: 0, y: 6, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.mono, 'font-size': 15, 'font-weight': 700, 'letter-spacing': '0.08em' }, s4LeftBadgeG);
    const s4LeftCheck = svgEl('path', { d: 'M 632 544 L 640 552 L 656 534', fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s4Act1);

    // Right flanking example: Spam Filter medallion (purely pictorial)
    const s4RightHalo = svgEl('circle', { cx: 1340, cy: 495, r: 66, fill: 'rgba(0, 102, 255, 0.055)' }, s4Act1);
    const s4RightMonoHalo = svgEl('circle', { cx: 1340, cy: 495, r: 66, fill: colors.surface, opacity: 0 }, s4Act1);
    const s4RightIcon = renderItemIcon(s4Act1, 'spamFilter', 1340, 495, 2.0, colors.cobalt);
    const s4RightBadgeAnchor = svgEl('g', { transform: 'translate(1340, 396)' }, s4Act1);
    const s4RightBadgeG = svgEl('g', {}, s4RightBadgeAnchor);
    svgEl('rect', { x: -32, y: -16, width: 64, height: 32, rx: 16, fill: colors.cobalt }, s4RightBadgeG);
    svgText(ctx.t('b1.s1.aiBadge', 'AI'), { x: 0, y: 6, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.mono, 'font-size': 15, 'font-weight': 700, 'letter-spacing': '0.08em' }, s4RightBadgeG);
    const s4RightCheck = svgEl('path', { d: 'M 1392 544 L 1400 552 L 1416 534', fill: 'none', stroke: colors.green, 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s4Act1);

    // Center hero example: Translation
    const s4Halo = svgEl('circle', { cx: 960, cy: 495, r: 122, fill: 'rgba(0, 102, 255, 0.055)' }, s4Act1);
    const s4MonoHalo = svgEl('circle', { cx: 960, cy: 495, r: 122, fill: colors.surface, opacity: 0 }, s4Act1);
    const s4BadgeAnchor = svgEl('g', { transform: 'translate(960, 356)' }, s4Act1);
    const s4BadgeG = svgEl('g', {}, s4BadgeAnchor);
    svgEl('rect', { x: -44, y: -22, width: 88, height: 44, rx: 22, fill: colors.cobalt }, s4BadgeG);
    svgText(ctx.t('b1.s1.aiBadge', 'AI'), { x: 0, y: 7, 'text-anchor': 'middle', fill: '#FFFFFF', 'font-family': fonts.mono, 'font-size': 20, 'font-weight': 700, 'letter-spacing': '0.08em' }, s4BadgeG);
    const s4HeroIcon = renderItemIcon(s4Act1, 'googleTranslate', 960, 444, 1.75, colors.cobalt);
    const s4Word = svgText(ctx.t('b1.s4.item.translation', 'Translation'), { x: 960, y: 526, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 52, 'font-weight': 700, 'letter-spacing': '-0.03em' }, s4Act1);
    const s4Check = svgEl('path', { d: 'M 1114 504 L 1126 516 L 1150 490', fill: 'none', stroke: colors.green, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s4Act1);
    const s4JustSoft = svgText(ctx.t('b1.s4.justSoftwareLower', 'just software'), { x: 960, y: 650, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 22, 'font-weight': 500, opacity: 0 }, s4Act1);

    // Act 4b: Live GPS Map Screen + Under-the-Hood Split
    const s4Act2 = svgEl('g', { opacity: 0, 'data-target': 'gps-crack' }, s4Layer);
    const s4Curtain = svgEl('g', {}, s4Act2);
    // Crisp minimal GPS viewport card
    const s4ScreenBg = svgEl('rect', { x: 520, y: 392, width: 880, height: 186, rx: 24, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.5, filter: `url(#${shadowId})` }, s4Curtain);
    const s4ScreenRing = svgEl('rect', { x: 516, y: 388, width: 888, height: 194, rx: 27, fill: 'none', stroke: colors.cobalt, 'stroke-width': 2.5, opacity: 0 }, s4Curtain);
    // Faint city street grid inside GPS viewport
    for (const gx of [610, 720, 840, 960, 1080, 1200, 1310]) {
      svgEl('line', { x1: gx, y1: 404, x2: gx, y2: 566, stroke: '#F2F2F7', 'stroke-width': 1.4 }, s4Curtain);
    }
    for (const gy of [436, 485, 534]) {
      svgEl('line', { x1: 540, y1: gy, x2: 1380, y2: gy, stroke: '#F2F2F7', 'stroke-width': 1.4 }, s4Curtain);
    }
    const s4Route = svgEl('path', { d: 'M 610 500 C 760 442, 1140 554, 1310 492', fill: 'none', stroke: colors.cobalt, 'stroke-width': 5, 'stroke-linecap': 'round' }, s4Curtain);
    const s4PinA = svgEl('g', { transform: 'translate(610, 500)', opacity: 0 }, s4Curtain);
    svgEl('circle', { cx: 0, cy: 0, r: 10, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 3.5 }, s4PinA);
    svgText('A', { x: 0, y: 34, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 17, 'font-weight': 600 }, s4PinA);
    const s4PinB = svgEl('g', { transform: 'translate(1310, 492)', opacity: 0 }, s4Curtain);
    svgEl('circle', { cx: 0, cy: 0, r: 10, fill: colors.cobalt, stroke: '#FFFFFF', 'stroke-width': 3 }, s4PinB);
    svgText('B', { x: 0, y: 34, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.mono, 'font-size': 17, 'font-weight': 600 }, s4PinB);
    const s4Eta = svgEl('g', { transform: 'translate(960, 444)', opacity: 0 }, s4Curtain);
    svgEl('rect', { x: -56, y: -20, width: 112, height: 40, rx: 20, fill: colors.surface, stroke: colors.border, 'stroke-width': 1.2 }, s4Eta);
    svgText(ctx.t('b1.s4.eta', '18 min'), { x: 0, y: 7, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 18, 'font-weight': 600 }, s4Eta);

    // Fork connectors from lifted GPS screen (y=363) down to the two engine cards (y=468)
    const s4ForkL = svgEl('path', { d: 'M 960 364 C 960 422, 580 408, 580 468', fill: 'none', stroke: colors.borderStrong, 'stroke-width': 2, 'stroke-dasharray': '5 6' }, s4Act2);
    const s4ForkR = svgEl('path', { d: 'M 960 364 C 960 422, 1340 408, 1340 468', fill: 'none', stroke: colors.teal, 'stroke-opacity': 0.55, 'stroke-width': 2, 'stroke-dasharray': '5 6' }, s4Act2);

    // Left Engine: Real Shortest-Path Road-Network Calculation (Classic Math)
    const s4LeftUnder = svgEl('g', { opacity: 0 }, s4Act2);
    svgEl('rect', { x: 340, y: 472, width: 480, height: 276, rx: 22, fill: '#FAFAFC', stroke: colors.border, 'stroke-width': 1.4 }, s4LeftUnder);
    const s4MathSum = svgEl('g', { transform: 'translate(730, 504)', opacity: 0 }, s4LeftUnder);
    svgEl('rect', { x: -68, y: -15, width: 136, height: 30, rx: 15, fill: '#FFFFFF', stroke: colors.borderStrong, 'stroke-width': 1.2 }, s4MathSum);
    svgText('4 + 3 + 5 = 12', { x: 0, y: 5, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 13.5, 'font-weight': 600 }, s4MathSum);

    const graphG = svgEl('g', { transform: 'translate(580, 622)' }, s4LeftUnder);
    const gPts = [
      { x: -182, y: 10, on: true, tag: 'A' },
      { x: -72, y: -62, on: true, tag: '' },
      { x: -54, y: 66, on: false, tag: '' },
      { x: 6, y: 6, on: false, tag: '' },
      { x: 78, y: -54, on: true, tag: '' },
      { x: 86, y: 64, on: false, tag: '' },
      { x: 182, y: 4, on: true, tag: 'B' },
    ];
    // Non-optimal road edges + numeric distance weights
    const altEdges: ReadonlyArray<readonly [number, number, string, number, number]> = [
      [0, 2, '7', -126, 48],
      [1, 3, '6', -22, -24],
      [2, 3, '4', -34, 30],
      [2, 5, '9', 16, 78],
      [3, 4, '8', 32, -16],
      [3, 5, '5', 56, 32],
      [5, 6, '6', 142, 46],
    ];
    for (const [a, b, w, wx, wy] of altEdges) {
      svgEl('line', { x1: gPts[a].x, y1: gPts[a].y, x2: gPts[b].x, y2: gPts[b].y, stroke: colors.borderStrong, 'stroke-width': 1.8, 'stroke-dasharray': '5 5' }, graphG);
      svgText(w, { x: wx, y: wy, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 }, graphG);
    }
    // Shortest-path route (0 -> 1 -> 4 -> 6, total = 4 + 3 + 5 = 12)
    const s4GraphPath = svgEl(
      'path',
      {
        d: `M ${gPts[0].x} ${gPts[0].y} L ${gPts[1].x} ${gPts[1].y} L ${gPts[4].x} ${gPts[4].y} L ${gPts[6].x} ${gPts[6].y}`,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 3.8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      graphG
    );
    // Crisp weight badges on the shortest-path edges
    const optWeights: ReadonlyArray<readonly [string, number, number]> = [
      ['4', -132, -36],
      ['3', 4, -72],
      ['5', 138, -36],
    ];
    const s4OptWeightEls = optWeights.map(([w, wx, wy]) => {
      const wg = svgEl('g', { transform: `translate(${wx}, ${wy})`, opacity: 0 }, graphG);
      svgEl('circle', { cx: 0, cy: 0, r: 11.5, fill: '#FFFFFF', stroke: colors.textPrimary, 'stroke-width': 1.5 }, wg);
      svgText(w, { x: 0, y: 4.5, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 700 }, wg);
      return wg;
    });
    for (const p of gPts) {
      svgEl('circle', { cx: p.x, cy: p.y, r: p.on ? 8.5 : 5.5, fill: '#FFFFFF', stroke: p.on ? colors.textPrimary : colors.borderStrong, 'stroke-width': p.on ? 3 : 2 }, graphG);
      if (p.tag) {
        svgText(p.tag, { x: p.x, y: p.y + 26, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.mono, 'font-size': 14, 'font-weight': 700 }, graphG);
      }
    }
    svgText(ctx.t('b1.s4.classicMath', 'Classic Math'), { x: 580, y: 804, 'text-anchor': 'middle', fill: colors.textPrimary, 'font-family': fonts.display, 'font-size': 30, 'font-weight': 600, 'letter-spacing': '-0.02em' }, s4LeftUnder);

    // Right Engine: Live Shifting Traffic-Pattern Prediction (Learning)
    const s4RightUnder = svgEl('g', { opacity: 0 }, s4Act2);
    svgEl('rect', { x: 1100, y: 472, width: 480, height: 276, rx: 22, fill: '#FAFDFD', stroke: 'rgba(13, 148, 136, 0.24)', 'stroke-width': 1.4 }, s4RightUnder);
    const waveG = svgEl('g', { transform: 'translate(1340, 622)' }, s4RightUnder);
    // Subtle chart axes & horizontal congestion guide rails
    for (const gy of [-56, -8, 40]) {
      svgEl('line', { x1: -192, y1: gy, x2: 192, y2: gy, stroke: 'rgba(13, 148, 136, 0.11)', 'stroke-width': 1.2 }, waveG);
    }
    svgEl('line', { x1: -192, y1: 68, x2: 192, y2: 68, stroke: colors.borderStrong, 'stroke-width': 1.3 }, waveG);
    // Time-of-day ticks (pure numeric)
    for (const [tx, lbl] of [[-166, '08:00'], [-10, '08:15'], [148, '08:30']] as const) {
      svgEl('line', { x1: tx, y1: 68, x2: tx, y2: 74, stroke: colors.borderStrong, 'stroke-width': 1.4 }, waveG);
      svgText(lbl, { x: tx, y: 92, 'text-anchor': 'middle', fill: colors.textSubtle, 'font-family': fonts.mono, 'font-size': 12.5, 'font-weight': 500 }, waveG);
    }
    // Vertical "present moment" divider separating observed flow (left) from predicted flow (right)
    svgEl('line', { x1: -10, y1: -86, x2: -10, y2: 68, stroke: colors.borderStrong, 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }, waveG);
    // Subtle observed area fill
    svgEl('path', { d: 'M -186 38 C -144 34, -108 14, -68 20 C -42 24, -24 6, -10 2 L -10 68 L -186 68 Z', fill: colors.tealSoft, opacity: 0.45 }, waveG);
    // Observed solid traffic curve (left of divider)
    const s4WaveObs = svgEl('path', { d: 'M -186 38 C -144 34, -108 14, -68 20 C -42 24, -24 6, -10 2', fill: 'none', stroke: colors.teal, 'stroke-width': 3.6, 'stroke-linecap': 'round' }, waveG);
    // ClipPath so the dashed forecast curve + uncertainty band sweep rightward without losing dashes
    const predClipId = `ch01-b1-predclip-${ctx.uid}`;
    const predClipEl = svgEl('clipPath', { id: predClipId }, ctx.defs);
    const s4PredClipRect = svgEl('rect', { x: -12, y: -92, width: 0, height: 170 }, predClipEl);
    const s4PredGroup = svgEl('g', { 'clip-path': `url(#${predClipId})` }, waveG);
    // Expanding prediction confidence band (right of divider)
    const s4PredBand = svgEl(
      'path',
      {
        d: 'M -10 -4 C 24 -20, 52 -74, 92 -72 C 132 -70, 158 -46, 186 -42 L 186 6 C 158 2, 132 -22, 92 -24 C 52 -26, 24 12, -10 8 Z',
        fill: colors.tealSoft,
      },
      s4PredGroup
    );
    // Predicted traffic curve (dashed teal rising into congestion spike)
    svgEl(
      'path',
      {
        d: 'M -10 2 C 24 -4, 52 -50, 92 -48 C 132 -46, 158 -22, 186 -18',
        fill: 'none',
        stroke: colors.teal,
        'stroke-width': 3.6,
        'stroke-dasharray': '8 6',
        'stroke-linecap': 'round',
      },
      s4PredGroup
    );
    // Present-moment anchor dot on the curve
    svgEl('circle', { cx: -10, cy: 2, r: 5.5, fill: '#FFFFFF', stroke: colors.teal, 'stroke-width': 2.6 }, waveG);
    // Predicted congestion bottleneck indicator at peak (92, -48)
    const s4CongestionG = svgEl('g', { opacity: 0 }, waveG);
    svgEl('circle', { cx: 92, cy: -48, r: 22, fill: colors.orangeSoft }, s4CongestionG);
    const s4PulseDot = svgEl('circle', { cx: 92, cy: -48, r: 7.5, fill: colors.orange, stroke: '#FFFFFF', 'stroke-width': 2.5 }, s4CongestionG);
    svgText(ctx.t('b1.s4.learning', 'Learning'), { x: 1340, y: 804, 'text-anchor': 'middle', fill: colors.teal, 'font-family': fonts.display, 'font-size': 30, 'font-weight': 600, 'letter-spacing': '-0.02em' }, s4RightUnder);

    const s4ClosingQ = svgText(ctx.t('b1.s4.closingQuestion', "How do you build software when one fixed formula won't cut it?"), { x: 960, y: 922, 'text-anchor': 'middle', fill: colors.textMuted, 'font-family': fonts.ui, 'font-size': 24, 'font-weight': 500, opacity: 0 }, s4Layer);

    // ═════════════════════════════════════════════════════════════════════════
    // SNAP HELPERS & GRANULAR SLICES
    // ═════════════════════════════════════════════════════════════════════════
    const killAllBeatTweens = () => {
      pulseTween?.kill();
      pulseTween = null;
      cardAnimTween?.kill();
      cardAnimTween = null;
      gsap.killTweensOf(rootG);
      gsap.killTweensOf(rootG.querySelectorAll('*'));
    };

    const closeInteraction = () => {
      interactiveOpen = false;
      dragging = false;
      activePointerId = null;
      cardAnimTween?.kill();
      cardAnimTween = null;
      leftZone.setHighlight(false);
      rightZone.setHighlight(false);
      s2Layer.setAttribute('pointer-events', 'none');
      if (awaitingResolve) {
        const fn = awaitingResolve;
        awaitingResolve = null;
        fn();
      }
    };

    const resetS1Elements = () => {
      gsap.set(s1Act1, { opacity: 1, y: 0 });
      gsap.set(s1Act2, { opacity: 0, y: 0 });
      gsap.set(s1Nodes, { opacity: 1, y: 0 });
      for (const st of s1Stamps) {
        gsap.set(st.badge, { opacity: 0, scale: 1.95, y: 0, rotation: 0, transformOrigin: '50% 50%' });
        gsap.set(st.ripple, { opacity: 0, attr: { r: 26 } });
        prepStrokeDraw(st.strike);
      }
      gsap.set(s1ChatUnderG, { opacity: 0, y: 12 });
      gsap.set(s1ChatRespBars, { scaleX: 1, transformOrigin: '0% 50%' });
      gsap.set(s1BrushUnderG, { opacity: 0, y: 12 });
      s1BrushBox.setAttribute('stroke', colors.border);
      s1BrushBox.setAttribute('stroke-width', '1.3');
      prepStrokeDraw(s1TimerArc);

      gsap.set(s1InvRefs.map((r) => r.node), { opacity: 0, y: 20 });
      for (const r of s1InvRefs) {
        gsap.set(r.aiPill, { opacity: 1, y: 0 });
        gsap.set(r.colorHalo, { opacity: 1 });
        gsap.set(r.monoHalo, { opacity: 0 });
        gsap.set(r.labelEl, { fill: colors.textPrimary });
      }
      s1InvRefs[0].accentParts[0].setAttribute('stroke', colors.teal);
      s1InvRefs[0].accentParts[1].setAttribute('fill', colors.teal);
      s1InvRefs[1].accentParts[0].setAttribute('stroke', colors.teal);
      s1InvRefs[1].accentParts[1].setAttribute('stroke', colors.teal);

      // Reset Act 1b micro-pipelines
      s1TransArrow1.setAttribute('stroke', colors.teal);
      s1TransArrow2.setAttribute('stroke', colors.teal);
      s1TransMidBox.setAttribute('fill', colors.tealSoft);
      s1TransMidBox.setAttribute('stroke', colors.teal);
      s1TransMidGlyph.setAttribute('fill', colors.teal);
      s1TransEndBox.setAttribute('stroke', colors.teal);
      s1TransEndGlyph.setAttribute('fill', colors.teal);
      s1SpamGate.setAttribute('stroke', colors.teal);
      s1SpamPassPath.setAttribute('stroke', colors.teal);
      s1SpamOkCheck.setAttribute('stroke', colors.teal);
      s1SpamBlockPath.setAttribute('stroke', colors.rose);
      s1SpamCross.setAttribute('stroke', colors.rose);
      prepStrokeDraw(s1SpamPassPath);
      prepStrokeDraw(s1SpamBlockPath);

      gsap.set(s1TitleG, { opacity: 0, y: 18 });
      prepStrokeDraw(s1TitleLine);
    };

    const resetSortDeck = () => {
      sortSkipped = false;
      assignments.clear();
      history = [];
      queue = [...SORT_ITEMS];
      syncDeck(false);
      gsap.set(skipBtn.group, { opacity: 1, scale: 1 });
    };

    const prepareS3Columns = () => {
      const hasUserSort = !sortSkipped && assignments.size === TOTAL_ITEMS;
      gsap.set(s3Columns, { opacity: 1, y: 0 });
      gsap.set([s3LeftHead, s3RightHead], { opacity: 1, y: 0 });
      gsap.set(s3CuesG, { opacity: 0 });
      gsap.set([s3DetLeftG, s3DetOut, s3DetPulse, s3MessyRightG, s3MessyTarget], { opacity: 0 });
      gsap.set(s3DetPulse, { attr: { cx: 338 } });
      gsap.set(s3HumanBadges, { opacity: 0, scale: 0.7, transformOrigin: '50% 50%' });
      gsap.set(s3Umbrella, { opacity: 0 });
      gsap.set([s3CanopyGlow, s3Tip, s3DefLead], { opacity: 0, y: 0 });
      gsap.set(s3Pillars, { opacity: 0, y: 16 });
      gsap.set(s3CenterLine, { strokeDasharray: 'none', strokeDashoffset: 0 });

      prepStrokeDraw(s3DetStem1);
      prepStrokeDraw(s3DetStem2);
      prepStrokeDraw(s3DetHead);
      for (const mp of s3MessyPaths) prepStrokeDraw(mp);
      prepStrokeDraw(s3CanopyArc);
      prepStrokeDraw(s3CanopyRibL);
      prepStrokeDraw(s3CanopyRibR);
      prepStrokeDraw(s3Finial);

      const leftPlaced: SortItemDef[] = [];
      const rightPlaced: SortItemDef[] = [];
      for (const item of SORT_ITEMS) {
        const b: BucketId = hasUserSort ? (assignments.get(item.id) ?? item.truth) : item.truth;
        if (b === 'notAi') leftPlaced.push(item);
        else rightPlaced.push(item);
      }

      const startCoords = new Map<string, { bucket: BucketId; pt: Point2D; wrong: boolean }>();
      leftPlaced.forEach((it, idx) =>
        startCoords.set(it.id, { bucket: 'notAi', pt: s3SlotPos('notAi', idx), wrong: hasUserSort && it.truth !== 'notAi' })
      );
      rightPlaced.forEach((it, idx) =>
        startCoords.set(it.id, { bucket: 'ai', pt: s3SlotPos('ai', idx), wrong: hasUserSort && it.truth !== 'ai' })
      );

      for (const r of s3Rows) {
        const st = startCoords.get(r.item.id)!;
        setTransform(r.group, st.pt.x, st.pt.y, 1);
        gsap.set(r.group, { opacity: 1 });
        const isAi = st.bucket === 'ai';
        r.halo.setAttribute('fill', isAi ? 'rgba(0, 102, 255, 0.07)' : colors.surface);
        r.iconG.setAttribute('stroke', isAi ? colors.cobalt : colors.textPrimary);
        r.labelEl.setAttribute('fill', isAi ? colors.cobalt : colors.textPrimary);
      }
      return { hasUserSort, startCoords };
    };

    const resetS4Elements = () => {
      gsap.set(s4Act1, { opacity: 1, y: 0 });
      gsap.set([s4Halo, s4LeftHalo, s4RightHalo], { opacity: 1 });
      gsap.set([s4MonoHalo, s4LeftMonoHalo, s4RightMonoHalo], { opacity: 0 });
      gsap.set([s4BadgeG, s4LeftBadgeG, s4RightBadgeG], { opacity: 1, y: 0 });
      s4HeroIcon.setAttribute('stroke', colors.cobalt);
      s4LeftIcon.setAttribute('stroke', colors.cobalt);
      s4RightIcon.setAttribute('stroke', colors.cobalt);
      gsap.set(s4Word, { opacity: 1, y: 0, fill: colors.textPrimary });
      gsap.set(s4JustSoft, { opacity: 0, y: 10 });

      gsap.set(s4Act2, { opacity: 0 });
      gsap.set(s4Curtain, { y: 0 });
      gsap.set(s4ScreenRing, { opacity: 0 });
      s4ScreenBg.setAttribute('stroke', colors.borderStrong);
      // Preserve static SVG transform="translate(...)" on s4PinA, s4PinB, s4Eta, s4MathSum (never set y:0 on them!)
      gsap.set([s4PinA, s4PinB, s4Eta, s4LeftUnder, s4RightUnder, s4MathSum, s4CongestionG], { opacity: 0 });
      gsap.set(s4ClosingQ, { opacity: 0, y: 0 });
      gsap.set(s4PredClipRect, { attr: { width: 0 } });
      gsap.set(s4PredBand, { opacity: 1 });
      gsap.set(s4OptWeightEls, { opacity: 0 });
      s4PulseDot.setAttribute('r', '7.5');

      prepStrokeDraw(s4Check);
      prepStrokeDraw(s4LeftCheck);
      prepStrokeDraw(s4RightCheck);
      prepStrokeDraw(s4Route);
      prepStrokeDraw(s4ForkL);
      prepStrokeDraw(s4ForkR);
      prepStrokeDraw(s4GraphPath);
      prepStrokeDraw(s4WaveObs);
    };

    const reset = () => {
      killAllBeatTweens();
      closeInteraction();
      resetSortDeck();
      gsap.set([s1Layer, s2Layer, s3Layer, s4Layer], { opacity: 0 });
      resetS1Elements();
      resetS4Elements();
    };

    const waitIfActive = async (
      run: Parameters<NonNullable<BeatDefinition['mount']> extends never ? never : (r: import('../../engine/types').SliceRunHandle) => void>[0],
      tl: gsap.core.Timeline | null
    ) => {
      if (tl && tl.isActive() && tl.progress() < 0.999) {
        await run.waitTimeline(tl);
      }
    };

    reset();

    return {
      slices: [
        {
          id: 'b1-s1-hook',
          title: 'The AI Sticker Paradox',
          snap() {
            killAllBeatTweens();
            closeInteraction();
            gsap.set([s2Layer, s3Layer, s4Layer], { opacity: 0 });
            gsap.set(s1Layer, { opacity: 1 });
            resetS1Elements();
          },
          async play(run) {
            let lastTl: gsap.core.Timeline | null = null;
            const spoke = await run.speakCue('ch01-1.1-hook', {
              pauseAfterMs: 380,
              onMarker: {
                chatgpt: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(
                    s1Stamps[0].badge,
                    { opacity: 0, scale: 1.95 },
                    { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(2.1)' },
                    0
                  )
                    .fromTo(
                      s1Stamps[0].ripple,
                      { opacity: 0.6, attr: { r: 24 } },
                      { opacity: 0, attr: { r: 66 }, duration: 0.55, ease: 'power2.out' },
                      0.06
                    )
                    .fromTo(
                      s1ChatUnderG,
                      { opacity: 0, y: 12 },
                      { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', immediateRender: false },
                      0.18
                    )
                    .fromTo(
                      s1ChatRespBars,
                      { scaleX: 0.15 },
                      { scaleX: 1, duration: 0.42, stagger: 0.08, ease: 'power2.out', immediateRender: false },
                      0.32
                    );
                  lastTl = run.trackAnim(tl);
                },
                toothbrush: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(
                    s1Stamps[1].badge,
                    { opacity: 0, scale: 1.95 },
                    { opacity: 1, scale: 1, duration: 0.36, ease: 'back.out(2.1)' },
                    0
                  )
                    .fromTo(
                      s1Stamps[1].ripple,
                      { opacity: 0.6, attr: { r: 24 } },
                      { opacity: 0, attr: { r: 66 }, duration: 0.55, ease: 'power2.out' },
                      0.06
                    )
                    .fromTo(
                      s1BrushUnderG,
                      { opacity: 0, y: 12 },
                      { opacity: 1, y: 0, duration: 0.45, ease: 'power2.out', immediateRender: false },
                      0.18
                    )
                    .to(s1TimerArc, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.28);
                  lastTl = run.trackAnim(tl);
                },
                swap: () => {
                  // Visually debunk the toothbrush's AI sticker while spotlighting its simple 2:00 timer/sensor
                  const tl = gsap.timeline();
                  tl.to(s1Nodes[0], { opacity: 0.22, duration: 0.45, ease: 'power2.out' }, 0)
                    .to(s1Stamps[1].strike, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 0.08)
                    .to(s1Stamps[1].badge, { opacity: 0.28, y: 18, rotation: 14, duration: 0.48, ease: 'power2.inOut' }, 0.36)
                    .to(s1BrushBox, { attr: { stroke: colors.orange, 'stroke-width': 2 }, duration: 0.35 }, 0.2);
                  lastTl = run.trackAnim(tl);
                },
                invisible: () => {
                  const tl = gsap.timeline();
                  tl.to(s1Act1, { opacity: 0, y: -22, duration: 0.38, ease: 'power2.inOut' }, 0)
                    .set(s1Act2, { opacity: 1 }, 0.26)
                    .fromTo(
                      s1InvRefs.map((r) => r.node),
                      { opacity: 0, y: 20 },
                      { opacity: 1, y: 0, duration: 0.5, stagger: 0.18, ease: 'power3.out', immediateRender: false },
                      0.28
                    )
                    .to(s1SpamPassPath, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.56)
                    .to(s1SpamBlockPath, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, 0.66);
                  lastTl = run.trackAnim(tl);
                },
                fade: () => {
                  const tl = gsap.timeline();
                  tl.to(s1InvRefs.map((r) => r.aiPill), { opacity: 0, y: -12, duration: 0.65, stagger: 0.14, ease: 'power2.inOut' }, 0)
                    .to(s1InvRefs.map((r) => r.colorHalo), { opacity: 0, duration: 0.8, stagger: 0.14 }, 0.05)
                    .to(s1InvRefs.map((r) => r.monoHalo), { opacity: 1, duration: 0.8, stagger: 0.14 }, 0.05)
                    .to(s1InvRefs.flatMap((r) => r.accentParts), { attr: { stroke: colors.textMuted }, duration: 0.75 }, 0.1)
                    .to(s1InvRefs.map((r) => r.labelEl), { fill: colors.textMuted, duration: 0.75 }, 0.12)
                    .to([s1TransArrow1, s1TransArrow2, s1TransMidBox, s1TransEndBox, s1SpamGate, s1SpamPassPath, s1SpamOkCheck], { attr: { stroke: colors.textMuted }, duration: 0.75 }, 0.12)
                    .to(s1TransMidBox, { attr: { fill: colors.surface }, duration: 0.75 }, 0.12)
                    .to([s1TransMidGlyph, s1TransEndGlyph], { attr: { fill: colors.textMuted }, duration: 0.75 }, 0.12)
                    .to([s1SpamBlockPath, s1SpamCross], { attr: { stroke: colors.textSubtle }, duration: 0.75 }, 0.12);
                  lastTl = run.trackAnim(tl);
                },
                title: () => {
                  const tl = gsap.timeline();
                  tl.to(s1Act2, { opacity: 0, y: -18, duration: 0.42, ease: 'power2.inOut' }, 0)
                    .fromTo(s1TitleG, { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.58, ease: 'power3.out', immediateRender: false }, 0.28)
                    .to(s1TitleLine, { strokeDashoffset: 0, duration: 0.58, ease: 'power2.out' }, 0.5);
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);
          },
        },
        {
          id: 'b1-s2-sort',
          title: 'Test Your Intuition',
          interactive: true,
          snap() {
            killAllBeatTweens();
            closeInteraction();
            resetSortDeck();
            gsap.set([s1Layer, s3Layer, s4Layer], { opacity: 0 });
            gsap.set(s2Layer, { opacity: 1 });
          },
          async play(run) {
            s2Layer.setAttribute('pointer-events', 'auto');
            interactiveOpen = true;
            run.setInteractiveCue(true);

            const spoke = await run.speakCue('ch01-1.1-sort-prompt', {
              pauseAfterMs: 120,
              onMarker: {
                deck: () => {
                  if (!interactiveOpen) return;
                  const tl = gsap.timeline();
                  tl.fromTo(activeCardBg, { attr: { 'stroke-width': 2.8 } }, { attr: { 'stroke-width': 1.4 }, duration: 0.55, ease: 'power2.out' });
                  run.trackAnim(tl);
                },
                ordinary: () => {
                  if (!interactiveOpen) return;
                  leftZone.setHighlight(true);
                  const tl = gsap.timeline();
                  tl.to({}, { duration: 0.75, onComplete: () => { if (!dragging) leftZone.setHighlight(false); } });
                  run.trackAnim(tl);
                },
                ai: () => {
                  if (!interactiveOpen) return;
                  rightZone.setHighlight(true);
                  const tl = gsap.timeline();
                  tl.to({}, { duration: 0.75, onComplete: () => { if (!dragging) rightZone.setHighlight(false); } });
                  run.trackAnim(tl);
                },
                skip: () => {
                  if (!interactiveOpen) return;
                  const tl = gsap.timeline();
                  tl.to(skipBtn.group, { opacity: 0.55, duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut' });
                  run.trackAnim(tl);
                },
              },
            });
            if (!spoke || !run.isCurrent()) return;

            if (interactiveOpen) {
              await new Promise<void>((resolve) => {
                awaitingResolve = resolve;
                run.signal.addEventListener(
                  'abort',
                  () => {
                    if (awaitingResolve === resolve) awaitingResolve = null;
                    resolve();
                  },
                  { once: true }
                );
              });
            }
            if (!run.isCurrent()) return;
            run.setInteractiveCue(false);
            s2Layer.setAttribute('pointer-events', 'none');
            leftZone.setHighlight(false);
            rightZone.setHighlight(false);

            if (!sortSkipped && assignments.size === TOTAL_ITEMS) {
              let correctCount = 0;
              for (const item of SORT_ITEMS) {
                if (assignments.get(item.id) === item.truth) correctCount += 1;
              }
              ctx.hostBridge.reportScore({
                unitId: 'ai-foundations',
                chapterId: ctx.script.chapterId,
                partId: ctx.script.partId,
                score: correctCount,
                maxScore: TOTAL_ITEMS,
              });
            }
          },
        },
        {
          id: 'b1-s3-umbrella',
          title: 'What AI Really Means',
          snap() {
            killAllBeatTweens();
            closeInteraction();
            gsap.set([s1Layer, s2Layer, s4Layer], { opacity: 0 });
            gsap.set(s3Layer, { opacity: 1 });
            prepareS3Columns();
          },
          async play(run) {
            const { hasUserSort, startCoords } = prepareS3Columns();
            let correctCount = 0;
            if (hasUserSort) {
              for (const item of SORT_ITEMS) {
                if (assignments.get(item.id) === item.truth) correctCount += 1;
              }
            }
            const reactionCueId = !hasUserSort
              ? 'ch01-1.1-react-skipped'
              : correctCount >= 7
              ? 'ch01-1.1-react-strong'
              : correctCount >= 4
              ? 'ch01-1.1-react-mixed'
              : 'ch01-1.1-react-missed';

            // Gently curve any mismatched items across to their true column during the reaction cue
            const tl3a = gsap.timeline();
            let flipIdx = 0;
            for (const r of s3Rows) {
              const st = startCoords.get(r.item.id)!;
              const endPt = s3SlotPos(r.item.truth, getTrueSlotIndex(r.item));
              if (st.wrong || Math.abs(st.pt.x - endPt.x) > 1 || Math.abs(st.pt.y - endPt.y) > 1) {
                const tStart = 0.25 + flipIdx * 0.12;
                const p0 = st.pt;
                const c1 = { x: (p0.x + endPt.x) / 2, y: Math.min(p0.y, endPt.y) - (st.wrong ? 90 : 0) };
                const c2 = { x: (p0.x + endPt.x) / 2, y: Math.min(p0.y, endPt.y) - (st.wrong ? 90 : 0) };
                const prog = { t: 0 };
                if (st.wrong) {
                  tl3a.call(() => {
                    r.halo.setAttribute('fill', colors.roseSoft);
                    r.labelEl.setAttribute('fill', colors.rose);
                  }, undefined, tStart);
                }
                tl3a.to(
                  prog,
                  {
                    t: 1,
                    duration: st.wrong ? 0.65 : 0.4,
                    ease: 'power2.inOut',
                    onUpdate: () => {
                      const pt = cubicBezierPoint(p0, c1, c2, endPt, prog.t);
                      setTransform(r.group, pt.x, pt.y, 1);
                    },
                    onComplete: () => {
                      const isAi = r.item.truth === 'ai';
                      r.halo.setAttribute('fill', isAi ? 'rgba(0, 102, 255, 0.07)' : colors.surface);
                      r.iconG.setAttribute('stroke', isAi ? colors.cobalt : colors.textPrimary);
                      r.labelEl.setAttribute('fill', isAi ? colors.cobalt : colors.textPrimary);
                    },
                  },
                  tStart + (st.wrong ? 0.14 : 0.05)
                );
                flipIdx += 1;
              }
            }
            if (flipIdx > 0) run.trackAnim(tl3a);

            const spokeReact = await run.speakCue(reactionCueId, { pauseAfterMs: 260 });
            if (!spokeReact || !run.isCurrent()) return;
            if (flipIdx > 0) await waitIfActive(run, tl3a);

            let lastTl: gsap.core.Timeline | null = null;
            const spokeLabel = await run.speakCue('ch01-1.1-earn-label', {
              pauseAfterMs: 420,
              onMarker: {
                ordinary: () => {
                  const tl = gsap.timeline();
                  tl.to(s3CuesG, { opacity: 1, duration: 0.25, ease: 'power2.out' }, 0)
                    .to(s3DetLeftG, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 0.05);
                  lastTl = run.trackAnim(tl);
                },
                formula: () => {
                  const tl = gsap.timeline();
                  tl.to(s3DetStem1, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 0)
                    .to(s3DetStem2, { strokeDashoffset: 0, duration: 0.34, ease: 'power2.out' }, 0.3)
                    .to(s3DetHead, { strokeDashoffset: 0, duration: 0.2, ease: 'power2.out' }, 0.58)
                    .to(s3DetOut, { opacity: 1, duration: 0.28, ease: 'power2.out' }, 0.62)
                    .fromTo(
                      s3DetPulse,
                      { opacity: 1, attr: { cx: 338 } },
                      { opacity: 0, attr: { cx: 658 }, duration: 0.85, ease: 'power1.inOut', immediateRender: false },
                      0.15
                    );
                  lastTl = run.trackAnim(tl);
                },
                ai: () => {
                  const tl = gsap.timeline();
                  tl.set(s3MessyRightG, { opacity: 1 }, 0)
                    .to(s3HumanBadges, { opacity: 1, scale: 1, duration: 0.38, stagger: 0.1, ease: 'back.out(1.7)' }, 0)
                    .to(s3MessyPaths, { strokeDashoffset: 0, duration: 0.85, stagger: 0.12, ease: 'power2.inOut' }, 0.22)
                    .to(s3MessyTarget, { opacity: 1, duration: 0.38, ease: 'power2.out' }, 0.88);
                  lastTl = run.trackAnim(tl);
                },
                umbrella: () => {
                  const tl = gsap.timeline();
                  tl.to(s3Columns, { opacity: 0.06, duration: 0.65, ease: 'power2.inOut' }, 0)
                    .set(s3Umbrella, { opacity: 1 }, 0.25)
                    .to(s3CanopyArc, { strokeDashoffset: 0, duration: 0.72, ease: 'power2.out' }, 0.3)
                    .to([s3CanopyRibL, s3CanopyRibR, s3Finial], { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, 0.62)
                    .to([s3CanopyGlow, s3Tip], { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.72);
                  lastTl = run.trackAnim(tl);
                },
                lead: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(s3DefLead, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                perception: () => {
                  const tl = gsap.timeline();
                  tl.to(s3Pillars[0], { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                strategy: () => {
                  const tl = gsap.timeline();
                  tl.to(s3Pillars[1], { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                judgment: () => {
                  const tl = gsap.timeline();
                  tl.to(s3Pillars[2], { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spokeLabel || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);
          },
        },
        {
          id: 'b1-s4-gps',
          title: 'The AI Effect & Live GPS',
          snap() {
            killAllBeatTweens();
            closeInteraction();
            gsap.set([s1Layer, s2Layer, s3Layer], { opacity: 0 });
            gsap.set(s4Layer, { opacity: 1 });
            resetS4Elements();
          },
          async play(run) {
            let lastTl: gsap.core.Timeline | null = null;
            const spokeGps = await run.speakCue('ch01-1.1-gps', {
              pauseAfterMs: 360,
              onMarker: {
                intro: () => {
                  const tl = gsap.timeline();
                  tl.fromTo([s4LeftBadgeG, s4BadgeG, s4RightBadgeG], { y: -10 }, { y: 0, duration: 0.4, stagger: 0.08, ease: 'back.out(1.7)' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                reliable: () => {
                  const tl = gsap.timeline();
                  tl.to([s4LeftCheck, s4Check, s4RightCheck], { strokeDashoffset: 0, duration: 0.42, stagger: 0.1, ease: 'power2.out' }, 0);
                  lastTl = run.trackAnim(tl);
                },
                fade: () => {
                  const tl = gsap.timeline();
                  tl.to([s4LeftBadgeG, s4BadgeG, s4RightBadgeG], { opacity: 0, y: -18, duration: 0.58, stagger: 0.08, ease: 'power2.inOut' }, 0)
                    .to([s4LeftHalo, s4Halo, s4RightHalo], { opacity: 0, duration: 0.7 }, 0)
                    .to([s4LeftMonoHalo, s4MonoHalo, s4RightMonoHalo], { opacity: 1, duration: 0.7 }, 0)
                    .to([s4LeftIcon, s4HeroIcon, s4RightIcon], { attr: { stroke: colors.textMuted }, duration: 0.65 }, 0.06)
                    .to(s4Word, { fill: colors.textMuted, duration: 0.65 }, 0.06)
                    .to(s4JustSoft, { opacity: 1, y: 0, duration: 0.48, ease: 'power2.out' }, 0.3);
                  lastTl = run.trackAnim(tl);
                },
                gps: () => {
                  const tl = gsap.timeline();
                  tl.to(s4Act1, { opacity: 0, y: -22, duration: 0.45, ease: 'power2.inOut' }, 0)
                    .set(s4Act2, { opacity: 1 }, 0.35)
                    .to(s4PinA, { opacity: 1, duration: 0.28 }, 0.4)
                    .to(s4Route, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, 0.52)
                    .to(s4PinB, { opacity: 1, duration: 0.28 }, 1.15)
                    .to(s4Eta, { opacity: 1, duration: 0.32 }, 1.25);
                  lastTl = run.trackAnim(tl);
                },
                math: () => {
                  const tl = gsap.timeline();
                  tl.to(s4Curtain, { y: -214, duration: 0.72, ease: 'power3.inOut' }, 0)
                    .to(s4ForkL, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' }, 0.42)
                    .to(s4LeftUnder, { opacity: 1, duration: 0.42 }, 0.62)
                    .to(s4GraphPath, { strokeDashoffset: 0, duration: 0.78, ease: 'power2.inOut' }, 0.76)
                    .to(s4OptWeightEls, { opacity: 1, duration: 0.28, stagger: 0.16, ease: 'power2.out' }, 0.88)
                    .to(s4MathSum, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 1.38);
                  lastTl = run.trackAnim(tl);
                },
                learning: () => {
                  const tl = gsap.timeline();
                  tl.to(s4ForkR, { strokeDashoffset: 0, duration: 0.48, ease: 'power2.out' }, 0)
                    .to(s4RightUnder, { opacity: 1, duration: 0.42 }, 0.22)
                    .to(s4WaveObs, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, 0.35)
                    .to(s4PredClipRect, { attr: { width: 210 }, duration: 0.78, ease: 'power2.inOut' }, 0.72)
                    .to(s4CongestionG, { opacity: 1, duration: 0.35, ease: 'power2.out' }, 1.18);
                  lastTl = run.trackAnim(tl);
                  pulseTween?.kill();
                  pulseTween = run.trackAnim(
                    gsap.to(s4PulseDot, {
                      attr: { r: 10.5 },
                      duration: 1.25,
                      repeat: -1,
                      yoyo: true,
                      ease: 'sine.inOut',
                      delay: 1.45,
                    })
                  );
                },
                same: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(s4ScreenRing, { opacity: 0 }, { opacity: 0.85, duration: 0.35, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0)
                    .fromTo(s4Eta, { opacity: 0.55 }, { opacity: 1, duration: 0.45, ease: 'sine.inOut' }, 0);
                  lastTl = run.trackAnim(tl);
                },
              },
            });
            if (!spokeGps || !run.isCurrent()) return;
            await waitIfActive(run, lastTl);

            let handoffTl: gsap.core.Timeline | null = null;
            const spokeHandoff = await run.speakCue('ch01-1.1-handoff', {
              pauseAfterMs: 450,
              onMarker: {
                question: () => {
                  const tl = gsap.timeline();
                  tl.fromTo(s4ClosingQ, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' }, 0);
                  handoffTl = run.trackAnim(tl);
                },
              },
            });
            if (!spokeHandoff || !run.isCurrent()) return;
            await waitIfActive(run, handoffTl);
          },
        },
      ],
      reset,
      destroy() {
        reset();
        for (const fn of cleanups) fn();
        sortLeftBtn.group.remove();
        sortRightBtn.group.remove();
        skipBtn.group.remove();
        undoBtn.group.remove();
        predClipEl.remove();
        shadowDef?.remove();
        rootG.remove();
      },
    };
  },
};
