import gsap from 'gsap';
import {
  clientToSvg,
  createSoftShadowDef,
  createSvgPillButton,
  svgEl,
  svgText,
} from '../../../../engine/svg';
import { THEME } from '../../../../engine/theme';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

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

interface SortState {
  assignments: Map<string, BucketId>;
  skipped: boolean;
  revealed: boolean;
}

interface SortMetrics {
  sortedCount: number;
  correctCount: number;
  skipped: boolean;
}

const SORT_ITEMS: readonly SortItemDef[] = [
  {
    id: 'slidingDoor',
    key: 'b1.item.slidingDoor',
    fallback: 'Supermarket sliding door',
    truth: 'notAi',
    icon: 'slidingDoor',
  },
  {
    id: 'spamFilter',
    key: 'b1.item.spamFilter',
    fallback: 'Email spam filter',
    truth: 'ai',
    icon: 'spamFilter',
  },
  {
    id: 'googleTranslate',
    key: 'b1.item.googleTranslate',
    fallback: 'Google Translate',
    truth: 'ai',
    icon: 'googleTranslate',
  },
  {
    id: 'spreadsheetSum',
    key: 'b1.item.spreadsheetSum',
    fallback: 'Spreadsheet SUM formula',
    truth: 'notAi',
    icon: 'spreadsheetSum',
  },
  {
    id: 'photoSearch',
    key: 'b1.item.photoSearch',
    fallback: 'Phone photo search ("dog")',
    truth: 'ai',
    icon: 'photoSearch',
  },
  {
    id: 'microwaveTimer',
    key: 'b1.item.microwaveTimer',
    fallback: 'Microwave countdown timer',
    truth: 'notAi',
    icon: 'microwaveTimer',
  },
  {
    id: 'voiceDictation',
    key: 'b1.item.voiceDictation',
    fallback: 'Voice-to-text dictation',
    truth: 'ai',
    icon: 'voiceDictation',
  },
  {
    id: 'spellcheck',
    key: 'b1.item.spellcheck',
    fallback: 'Dictionary spell-check lookup',
    truth: 'notAi',
    icon: 'spellcheck',
  },
] as const;

const TOTAL_ITEMS = SORT_ITEMS.length;

function computeMetrics(state: SortState): SortMetrics {
  let correctCount = 0;
  for (const item of SORT_ITEMS) {
    if (state.assignments.get(item.id) === item.truth) {
      correctCount += 1;
    }
  }
  return {
    sortedCount: state.assignments.size,
    correctCount,
    skipped: state.skipped,
  };
}

function getReactionCueId(metrics: SortMetrics): string {
  if (metrics.skipped) return 'ch01-1.1-react-skipped';
  if (metrics.correctCount >= 7) return 'ch01-1.1-react-strong';
  if (metrics.correctCount >= 4) return 'ch01-1.1-react-mixed';
  return 'ch01-1.1-react-missed';
}

function getReactionCaption(ctx: SliceMountContext, metrics: SortMetrics): string {
  const cueId = getReactionCueId(metrics);
  const cueText = ctx.getCueText(cueId);
  if (cueText) return cueText;
  if (metrics.skipped) {
    return ctx.t('b1.sort.captionSkipped', "Here's how those eight split.");
  }
  return `${metrics.correctCount} / ${TOTAL_ITEMS}`;
}

// ── Minimal Vector Icons (24×24 coordinate space) ────────────────────────────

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

// ═════════════════════════════════════════════════════════════════════════════
// VARIANT A — Refined Open Triage Deck (Video-First Minimalism)
// ═════════════════════════════════════════════════════════════════════════════

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const cleanups: Array<() => void> = [];
  const shadowId = `s2a-shadow-${ctx.uid}`;
  createSoftShadowDef(ctx.defs, shadowId);
  const shadowDef = ctx.defs.querySelector(`#${shadowId}`);

  const stage = svgEl('g', { class: 's2-variant-a' }, ctx.root);

  const state: SortState = {
    assignments: new Map(),
    skipped: false,
    revealed: false,
  };
  let history: string[] = [];
  let queue: SortItemDef[] = [...SORT_ITEMS];

  // ── Left & Right Open Target Zones (no heavy boxed borders) ────────────────
  const ZONE_Y = 140;
  const ZONE_H = 740;
  const ZONE_W = 470;
  const LEFT_X = 110;
  const RIGHT_X = 1340;

  interface TargetZone {
    id: BucketId;
    x: number;
    group: SVGGElement;
    tintBg: SVGRectElement;
    underline: SVGLineElement;
    pillsLayer: SVGGElement;
    setHighlight(active: boolean): void;
  }

  const buildZone = (id: BucketId, x: number): TargetZone => {
    const isAi = id === 'ai';
    const accent = isAi ? colors.cobalt : colors.textPrimary;
    const hoverFill = isAi ? 'rgba(0, 102, 255, 0.045)' : 'rgba(17, 17, 20, 0.025)';

    const group = svgEl(
      'g',
      {
        transform: `translate(${x}, ${ZONE_Y})`,
        cursor: 'pointer',
        role: 'button',
        tabindex: '0',
      },
      stage
    );

    // Whisper-invisible hit & hover region (no card border)
    const tintBg = svgEl(
      'rect',
      {
        x: 0,
        y: 0,
        width: ZONE_W,
        height: ZONE_H,
        rx: 28,
        fill: 'transparent',
      },
      group
    );

    // Open typography heading + quiet arrow hint
    const titleX = isAi ? ZONE_W / 2 : ZONE_W / 2;
    svgText(
      isAi
        ? ctx.t('b1.bucket.ai', 'Artificial Intelligence')
        : ctx.t('b1.bucket.notAi', 'Ordinary Software'),
      {
        x: titleX,
        y: 62,
        'text-anchor': 'middle',
        fill: accent,
        'font-family': fonts.display,
        'font-size': 28,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
        'pointer-events': 'none',
      },
      group
    );

    // Minimal keyboard arrow cue beneath title
    svgText(
      isAi ? '→' : '←',
      {
        x: titleX,
        y: 94,
        'text-anchor': 'middle',
        fill: isAi ? colors.cobalt : colors.textSubtle,
        'fill-opacity': 0.55,
        'font-family': fonts.mono,
        'font-size': 16,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      group
    );

    // Subtle open hairline under heading
    const underline = svgEl(
      'line',
      {
        x1: 95,
        y1: 114,
        x2: ZONE_W - 95,
        y2: 114,
        stroke: isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border,
        'stroke-width': 1.5,
        'stroke-linecap': 'round',
        'pointer-events': 'none',
      },
      group
    );

    const pillsLayer = svgEl('g', { transform: 'translate(35, 144)' }, group);

    const setHighlight = (active: boolean) => {
      tintBg.setAttribute('fill', active ? hoverFill : 'transparent');
      underline.setAttribute(
        'stroke',
        active ? accent : isAi ? 'rgba(0, 102, 255, 0.22)' : colors.border
      );
      underline.setAttribute('stroke-width', active ? '2.4' : '1.5');
    };

    const onEnter = () => {
      if (queue.length === 0) return;
      setHighlight(true);
    };
    const onLeave = () => setHighlight(false);
    const onClick = () => {
      if (queue.length === 0) return;
      assignCurrent(id);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && queue.length > 0) {
        e.preventDefault();
        assignCurrent(id);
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

    return { id, x, group, tintBg, underline, pillsLayer, setHighlight };
  };

  const leftZone = buildZone('notAi', LEFT_X);
  const rightZone = buildZone('ai', RIGHT_X);

  // ── Center Stage: Minimal Dots + Single Crisp Floating Card ────────────────
  const centerGroup = svgEl('g', {}, stage);

  // Minimal progress dots + tiny counter
  const dotsGroup = svgEl('g', { transform: 'translate(960, 224)' }, centerGroup);
  const progressDots: SVGCircleElement[] = [];
  for (let i = 0; i < TOTAL_ITEMS; i++) {
    const dx = (i - (TOTAL_ITEMS - 1) / 2) * 22;
    const dot = svgEl(
      'circle',
      { cx: dx, cy: 0, r: 4.5, fill: colors.borderStrong },
      dotsGroup
    );
    progressDots.push(dot);
  }
  const deckCounter = svgText(
    `1 / ${TOTAL_ITEMS}`,
    {
      x: 960,
      y: 262,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
      style: 'font-variant-numeric: tabular-nums;',
    },
    centerGroup
  );

  // Subtle single deck shadow card behind active card
  const backCard = svgEl(
    'rect',
    {
      x: 702,
      y: 344,
      width: 516,
      height: 350,
      rx: 26,
      fill: '#FAFAFC',
      stroke: colors.border,
      'stroke-width': 1.2,
    },
    centerGroup
  );

  // Active Focus Card (centered at 960, 505)
  const CARD_CX = 960;
  const CARD_CY = 505;
  const CARD_W = 540;
  const CARD_H = 356;

  const activeCard = svgEl(
    'g',
    {
      transform: `translate(${CARD_CX}, ${CARD_CY})`,
      cursor: 'grab',
      filter: `url(#${shadowId})`,
    },
    centerGroup
  );

  const activeCardBg = svgEl(
    'rect',
    {
      x: -CARD_W / 2,
      y: -CARD_H / 2,
      width: CARD_W,
      height: CARD_H,
      rx: 26,
      fill: '#FFFFFF',
      stroke: colors.borderStrong,
      'stroke-width': 1.4,
    },
    activeCard
  );

  const cardIconHalo = svgEl(
    'circle',
    { cx: 0, cy: -48, r: 58, fill: colors.surface, 'pointer-events': 'none' },
    activeCard
  );
  const cardIconSlot = svgEl('g', { 'pointer-events': 'none' }, activeCard);

  const cardTitle = svgText(
    '',
    {
      x: 0,
      y: 72,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 31,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
      'pointer-events': 'none',
    },
    activeCard
  );

  // Completion state in center (clean, quiet, open)
  const doneGroup = svgEl('g', { transform: `translate(${CARD_CX}, ${CARD_CY})`, opacity: 0 }, centerGroup);
  const doneTitle = svgText(
    '',
    {
      x: 0,
      y: -8,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 38,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    doneGroup
  );
  const doneSub = svgText(
    '',
    {
      x: 0,
      y: 34,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 18,
      'font-weight': 500,
    },
    doneGroup
  );

  // ── Quiet Bottom Controls (centered cleanly below the card) ────────────────
  const skipBtn = createSvgPillButton(stage, {
    x: 853,
    y: 760,
    width: 214,
    height: 46,
    label: ctx.t('b1.cta.skip', 'Skip & Reveal'),
    tone: 'ghost',
    fontSize: 15.5,
    onClick: () => handleSkip(),
  });

  const undoBtn = createSvgPillButton(stage, {
    x: 896,
    y: 820,
    width: 128,
    height: 36,
    label: ctx.t('b1.sort.undo', '← Undo'),
    tone: 'ghost',
    fontSize: 14,
    onClick: () => undoLast(),
  });

  const continueBtn = createSvgPillButton(stage, {
    x: 855,
    y: 742,
    width: 210,
    height: 50,
    label: ctx.t('b1.cta.continue', 'Continue'),
    tone: 'primary',
    fontSize: 16,
    onClick: () => handleContinue(),
  });

  const resetBtn = createSvgPillButton(stage, {
    x: 896,
    y: 810,
    width: 128,
    height: 36,
    label: ctx.t('b1.sort.reset', 'Reset'),
    tone: 'ghost',
    fontSize: 14,
    onClick: () => resetAll(),
  });

  // ── Render Settled Airy Pills in Each Side ─────────────────────────────────
  const renderSettledPills = () => {
    leftZone.pillsLayer.innerHTML = '';
    rightZone.pillsLayer.innerHTML = '';

    const leftItems: SortItemDef[] = [];
    const rightItems: SortItemDef[] = [];
    for (const item of SORT_ITEMS) {
      const assigned = state.assignments.get(item.id);
      if (assigned === 'notAi') leftItems.push(item);
      if (assigned === 'ai') rightItems.push(item);
    }

    const drawSide = (zone: TargetZone, items: SortItemDef[], isAi: boolean) => {
      items.forEach((item, idx) => {
        const y = idx * 66;
        const g = svgEl('g', { transform: `translate(0, ${y})`, cursor: state.revealed ? 'default' : 'pointer' }, zone.pillsLayer);

        const isCorrect = item.truth === zone.id;
        let bgFill = isAi ? 'rgba(0, 102, 255, 0.055)' : colors.surface;
        let strokeColor = 'transparent';
        let labelColor: string = isAi ? colors.cobalt : colors.textPrimary;

        if (state.revealed && !state.skipped) {
          bgFill = isCorrect ? colors.greenSoft : colors.roseSoft;
          strokeColor = isCorrect ? 'rgba(22, 163, 74, 0.25)' : 'rgba(225, 29, 72, 0.25)';
          labelColor = isCorrect ? colors.green : colors.rose;
        }

        svgEl(
          'rect',
          {
            x: 0,
            y: 0,
            width: 400,
            height: 52,
            rx: 26,
            fill: bgFill,
            stroke: strokeColor,
            'stroke-width': 1.2,
          },
          g
        );

        renderItemIcon(g, item.icon, 28, 26, 0.85, labelColor);

        svgText(
          ctx.t(item.key, item.fallback),
          {
            x: 54,
            y: 32,
            fill: labelColor,
            'font-family': fonts.ui,
            'font-size': 16.5,
            'font-weight': 500,
          },
          g
        );

        // Tap a placed pill before reveal to swap it to the other side
        if (!state.revealed) {
          g.addEventListener('click', (e) => {
            e.stopPropagation();
            state.assignments.set(item.id, zone.id === 'ai' ? 'notAi' : 'ai');
            renderSettledPills();
            syncUI();
          });
        }
      });
    };

    drawSide(leftZone, leftItems, false);
    drawSide(rightZone, rightItems, true);
  };

  // ── Sync Deck & Controls ───────────────────────────────────────────────────
  const renderActiveCard = (animate = false) => {
    const current = queue[0];
    if (!current) {
      activeCard.setAttribute('display', 'none');
      backCard.setAttribute('display', 'none');
      return;
    }

    activeCard.removeAttribute('display');
    if (queue.length > 1) {
      backCard.removeAttribute('display');
    } else {
      backCard.setAttribute('display', 'none');
    }

    cardIconSlot.innerHTML = '';
    renderItemIcon(cardIconSlot, current.icon, 0, -48, 2.35, colors.textPrimary);
    cardTitle.textContent = ctx.t(current.key, current.fallback);
    activeCardBg.setAttribute('stroke', colors.borderStrong);
    cardIconHalo.setAttribute('fill', colors.surface);

    gsap.killTweensOf(activeCard);
    if (animate) {
      gsap.fromTo(
        activeCard,
        { x: CARD_CX, y: CARD_CY + 14, rotation: 0, scale: 0.96, opacity: 0 },
        { x: CARD_CX, y: CARD_CY, rotation: 0, scale: 1, opacity: 1, duration: 0.24, ease: 'power2.out' }
      );
    } else {
      gsap.set(activeCard, { x: CARD_CX, y: CARD_CY, rotation: 0, scale: 1, opacity: 1 });
    }
  };

  const syncUI = () => {
    const metrics = computeMetrics(state);
    const done = metrics.sortedCount === TOTAL_ITEMS || state.skipped;

    progressDots.forEach((dot, i) => {
      if (i < metrics.sortedCount) {
        dot.setAttribute('fill', colors.textPrimary);
      } else if (i === metrics.sortedCount && !done) {
        dot.setAttribute('fill', colors.cobalt);
      } else {
        dot.setAttribute('fill', colors.borderStrong);
      }
    });

    if (done) {
      deckCounter.textContent = `${TOTAL_ITEMS} / ${TOTAL_ITEMS}`;
      doneTitle.textContent = state.skipped
        ? ctx.t('b1.sort.doneSkipped', 'Here is the split')
        : ctx.t('b1.sort.doneSorted', 'All 8 sorted');
      doneSub.textContent = state.revealed
        ? state.skipped
          ? '4 · 4'
          : `${metrics.correctCount} / ${TOTAL_ITEMS}`
        : ctx.t('b1.sort.readyHint', 'Ready to see why');
      gsap.to(doneGroup, { opacity: 1, duration: 0.28, overwrite: 'auto' });
    } else {
      deckCounter.textContent = `${Math.min(metrics.sortedCount + 1, TOTAL_ITEMS)} / ${TOTAL_ITEMS}`;
      gsap.set(doneGroup, { opacity: 0 });
    }

    skipBtn.setVisible(!done);
    undoBtn.setVisible(!done && history.length > 0);
    continueBtn.setVisible(done && !state.revealed);
    resetBtn.setVisible(done);
  };

  const assignCurrent = (bucket: BucketId) => {
    const current = queue[0];
    if (!current || state.revealed) return;

    queue = queue.slice(1);
    history.push(current.id);
    state.assignments.set(current.id, bucket);

    const targetX = bucket === 'notAi' ? LEFT_X + ZONE_W / 2 : RIGHT_X + ZONE_W / 2;
    const targetRot = bucket === 'notAi' ? -7 : 7;

    leftZone.setHighlight(false);
    rightZone.setHighlight(false);

    gsap.to(activeCard, {
      x: targetX,
      y: CARD_CY - 20,
      rotation: targetRot,
      scale: 0.72,
      opacity: 0,
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => {
        renderSettledPills();
        renderActiveCard(true);
        syncUI();
      },
    });
  };

  const undoLast = () => {
    if (history.length === 0 || state.revealed) return;
    const lastId = history.pop()!;
    state.assignments.delete(lastId);
    const item = SORT_ITEMS.find((it) => it.id === lastId);
    if (item) queue = [item, ...queue];
    renderSettledPills();
    renderActiveCard(true);
    syncUI();
  };

  const handleSkip = () => {
    state.skipped = true;
    state.revealed = true;
    queue = [];
    history = [];
    state.assignments.clear();
    for (const item of SORT_ITEMS) {
      state.assignments.set(item.id, item.truth);
    }
    leftZone.setHighlight(false);
    rightZone.setHighlight(false);
    renderActiveCard(false);
    renderSettledPills();
    syncUI();
    ctx.setCaption(getReactionCaption(ctx, computeMetrics(state)));
  };

  const handleContinue = () => {
    if (state.revealed) return;
    state.revealed = true;
    renderSettledPills();
    syncUI();
    ctx.setCaption(getReactionCaption(ctx, computeMetrics(state)));
  };

  const resetAll = () => {
    state.assignments.clear();
    state.skipped = false;
    state.revealed = false;
    history = [];
    queue = [...SORT_ITEMS];
    leftZone.setHighlight(false);
    rightZone.setHighlight(false);
    renderSettledPills();
    renderActiveCard(true);
    syncUI();
    ctx.setCaption(ctx.getCueText('ch01-1.1-sort-prompt'));
  };

  // ── Pointer Drag on Active Card ────────────────────────────────────────────
  let dragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let currentDx = 0;

  const onPointerDown = (e: PointerEvent) => {
    if (queue.length === 0 || state.revealed) return;
    const pt = clientToSvg(ctx.svg, e.clientX, e.clientY);
    if (!pt) return;
    dragging = true;
    dragStartX = pt.x;
    dragStartY = pt.y;
    currentDx = 0;
    activeCard.setAttribute('cursor', 'grabbing');
    try {
      activeCard.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const pt = clientToSvg(ctx.svg, e.clientX, e.clientY);
    if (!pt) return;
    const dx = pt.x - dragStartX;
    const dy = (pt.y - dragStartY) * 0.25;
    currentDx = dx;
    const rot = Math.max(-10, Math.min(10, dx / 26));
    gsap.set(activeCard, { x: CARD_CX + dx, y: CARD_CY + dy, rotation: rot });

    const leftHot = dx < -110;
    const rightHot = dx > 110;
    leftZone.setHighlight(leftHot);
    rightZone.setHighlight(rightHot);
    activeCardBg.setAttribute(
      'stroke',
      rightHot ? colors.cobalt : leftHot ? colors.textPrimary : colors.borderStrong
    );
  };

  const finishDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    activeCard.setAttribute('cursor', 'grab');
    try {
      activeCard.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (currentDx < -115) {
      assignCurrent('notAi');
    } else if (currentDx > 115) {
      assignCurrent('ai');
    } else {
      leftZone.setHighlight(false);
      rightZone.setHighlight(false);
      activeCardBg.setAttribute('stroke', colors.borderStrong);
      gsap.to(activeCard, {
        x: CARD_CX,
        y: CARD_CY,
        rotation: 0,
        duration: 0.26,
        ease: 'power3.out',
      });
    }
  };

  activeCard.addEventListener('pointerdown', onPointerDown);
  activeCard.addEventListener('pointermove', onPointerMove);
  activeCard.addEventListener('pointerup', finishDrag);
  activeCard.addEventListener('pointercancel', finishDrag);

  // Keyboard ← / → / Backspace
  const onKeyDown = (e: KeyboardEvent) => {
    if (state.revealed || queue.length === 0) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      assignCurrent('notAi');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      assignCurrent('ai');
    } else if (e.key === 'Backspace' || e.key === 'z') {
      undoLast();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  cleanups.push(() => {
    activeCard.removeEventListener('pointerdown', onPointerDown);
    activeCard.removeEventListener('pointermove', onPointerMove);
    activeCard.removeEventListener('pointerup', finishDrag);
    activeCard.removeEventListener('pointercancel', finishDrag);
    window.removeEventListener('keydown', onKeyDown);
  });

  // Initial mount
  resetAll();

  return {
    replay: resetAll,
    destroy() {
      for (const fn of cleanups) fn();
      gsap.killTweensOf([activeCard, doneGroup]);
      shadowDef?.remove();
      stage.remove();
    },
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// SLICE EXPORT
// ═════════════════════════════════════════════════════════════════════════════

export const s2Sort: SlicePrototype = {
  id: 'b1-s2-sort',
  beatCode: '1.1',
  order: 2,
  title: '8-Item Intuition Sort',
  subtitle: 'Optional interactive sort: Ordinary Software vs. Artificial Intelligence',
  cueIds: ['ch01-1.1-sort-prompt'],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Triage Deck',
      summary:
        'Open whitespace triage deck: one crisp floating card in the center, subtle hoverable target sides, drag + click + ←/→ keyboard support, and a quiet Skip & Reveal pill.',
    },
  ],
  mount(ctx: SliceMountContext): SliceInstance {
    return mountVariantA(ctx);
  },
};
