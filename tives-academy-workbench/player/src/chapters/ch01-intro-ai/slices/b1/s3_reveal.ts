import gsap from 'gsap';
import { THEME } from '../../../../engine/theme';
import {
  cubicBezierPoint,
  prepStrokeDraw,
  setTransform,
  svgEl,
  svgText,
  type Point2D,
} from '../../../../engine/svg';
import type { SliceInstance, SliceMountContext, SlicePrototype } from '../types';

const { colors, fonts } = THEME;

type BucketKind = 'notAi' | 'ai';
type PreviewState = 'strong' | 'mixed' | 'missed' | 'skipped';

interface SortItemDef {
  id: string;
  key: string;
  fallback: string;
  truth: BucketKind;
  icon:
    | 'door'
    | 'sum'
    | 'timer'
    | 'book'
    | 'spam'
    | 'photo'
    | 'translate'
    | 'voice';
}

const ITEMS: readonly SortItemDef[] = [
  { id: 'slidingDoor', key: 'b1.item.slidingDoor', fallback: 'Supermarket sliding door', truth: 'notAi', icon: 'door' },
  { id: 'spreadsheetSum', key: 'b1.item.spreadsheetSum', fallback: 'Spreadsheet SUM formula', truth: 'notAi', icon: 'sum' },
  { id: 'microwaveTimer', key: 'b1.item.microwaveTimer', fallback: 'Microwave countdown timer', truth: 'notAi', icon: 'timer' },
  { id: 'spellcheck', key: 'b1.item.spellcheck', fallback: 'Dictionary spell-check lookup', truth: 'notAi', icon: 'book' },
  { id: 'spamFilter', key: 'b1.item.spamFilter', fallback: 'Email spam filter', truth: 'ai', icon: 'spam' },
  { id: 'photoSearch', key: 'b1.item.photoSearch', fallback: 'Phone photo search ("dog")', truth: 'ai', icon: 'photo' },
  { id: 'googleTranslate', key: 'b1.item.googleTranslate', fallback: 'Google Translate', truth: 'ai', icon: 'translate' },
  { id: 'voiceDictation', key: 'b1.item.voiceDictation', fallback: 'Voice-to-text dictation', truth: 'ai', icon: 'voice' },
];

const BRANCH_CUE: Record<PreviewState, string> = {
  strong: 'ch01-1.1-react-strong',
  mixed: 'ch01-1.1-react-mixed',
  missed: 'ch01-1.1-react-missed',
  skipped: 'ch01-1.1-react-skipped',
};

const MISMATCHED_IDS: Record<PreviewState, ReadonlySet<string>> = {
  strong: new Set<string>(),
  mixed: new Set<string>(['slidingDoor', 'spamFilter', 'googleTranslate']),
  missed: new Set<string>([
    'slidingDoor',
    'microwaveTimer',
    'spellcheck',
    'spamFilter',
    'photoSearch',
    'googleTranslate',
  ]),
  skipped: new Set<string>(),
};

interface InitialSlot {
  bucket: BucketKind;
  index: number;
  mismatched: boolean;
}

function computeInitialLayout(state: PreviewState): Map<string, InitialSlot> {
  const wrongSet = MISMATCHED_IDS[state];
  const notAiList: SortItemDef[] = [];
  const aiList: SortItemDef[] = [];

  for (const item of ITEMS) {
    const isWrong = wrongSet.has(item.id);
    const startBucket: BucketKind = isWrong
      ? item.truth === 'notAi'
        ? 'ai'
        : 'notAi'
      : item.truth;
    if (startBucket === 'notAi') notAiList.push(item);
    else aiList.push(item);
  }

  const result = new Map<string, InitialSlot>();
  notAiList.forEach((item, idx) =>
    result.set(item.id, { bucket: 'notAi', index: idx, mismatched: wrongSet.has(item.id) })
  );
  aiList.forEach((item, idx) =>
    result.set(item.id, { bucket: 'ai', index: idx, mismatched: wrongSet.has(item.id) })
  );
  return result;
}

function getTrueSlotIndex(item: SortItemDef): number {
  return ITEMS.filter((it) => it.truth === item.truth).findIndex((it) => it.id === item.id);
}

// ── Minimal Stroke Icons (centered at 0, 0) ──────────────────────────────────

function appendItemIcon(parent: Element, icon: SortItemDef['icon'], stroke: string): SVGGElement {
  const g = svgEl(
    'g',
    {
      fill: 'none',
      stroke,
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    parent
  );

  switch (icon) {
    case 'door':
      svgEl('rect', { x: -9, y: -9, width: 18, height: 18, rx: 2.5 }, g);
      svgEl('line', { x1: 0, y1: -9, x2: 0, y2: 9 }, g);
      svgEl('path', { d: 'M -5.5 0 L -2.5 0 M 2.5 0 L 5.5 0' }, g);
      break;
    case 'sum':
      svgEl('path', { d: 'M 7 -8 L -6 -8 L 1.5 0 L -6 8 L 7 8' }, g);
      break;
    case 'timer':
      svgEl('circle', { cx: 0, cy: 1, r: 8 }, g);
      svgEl('path', { d: 'M -3 -9.5 L 3 -9.5 M 0 1 L 4 -2.5' }, g);
      break;
    case 'book':
      svgEl('path', { d: 'M -8 -7 L -1 -7 Q 0 -7 0 -4.5 L 0 8 Q 0 6 -1 6 L -8 6 Z' }, g);
      svgEl('path', { d: 'M 8 -7 L 1 -7 Q 0 -7 0 -4.5 L 0 8 Q 0 6 1 6 L 8 6 Z' }, g);
      break;
    case 'spam':
      svgEl('rect', { x: -9, y: -6.5, width: 18, height: 13, rx: 2 }, g);
      svgEl('path', { d: 'M -9 -5 L 0 1.8 L 9 -5' }, g);
      break;
    case 'photo':
      svgEl('rect', { x: -9, y: -7.5, width: 18, height: 15, rx: 2 }, g);
      svgEl('circle', { cx: -3.5, cy: -2.5, r: 1.7 }, g);
      svgEl('path', { d: 'M -8 5.5 L -2.5 0 L 2 4.5 L 5 1.8 L 8 5.5' }, g);
      break;
    case 'translate':
      svgEl('path', { d: 'M -9 -4.5 L 0 -4.5 M -4.5 -8 L -4.5 -4.5 M -7 -4.5 Q -4.5 1 0 3.5 M -1.5 -4.5 Q -3.5 1 -8 3.5' }, g);
      svgEl('path', { d: 'M 2.5 8 L 5.8 -2 L 9 8 M 3.5 5 L 8 5' }, g);
      break;
    case 'voice':
      svgEl('line', { x1: -7, y1: -2.5, x2: -7, y2: 2.5 }, g);
      svgEl('line', { x1: -2.3, y1: -7, x2: -2.3, y2: 7 }, g);
      svgEl('line', { x1: 2.3, y1: -4.5, x2: 2.3, y2: 4.5 }, g);
      svgEl('line', { x1: 7, y1: -8, x2: 7, y2: 8 }, g);
      break;
  }
  return g;
}

// ── Ultra-Quiet Top-Right Preview Switcher ───────────────────────────────────

function buildQuietPreviewSwitcher(
  parent: SVGGElement,
  ctx: SliceMountContext,
  initialState: PreviewState,
  onSelect: (state: PreviewState) => void
): { setActive: (s: PreviewState) => void; destroy: () => void } {
  const options: readonly { id: PreviewState; label: string; width: number }[] = [
    { id: 'strong', label: ctx.t('b1.preview.strongShort', 'Strong'), width: 72 },
    { id: 'mixed', label: ctx.t('b1.preview.mixedShort', 'Mixed'), width: 66 },
    { id: 'missed', label: ctx.t('b1.preview.missedShort', 'Missed'), width: 72 },
    { id: 'skipped', label: ctx.t('b1.preview.skippedShort', 'Skipped'), width: 78 },
  ];

  const gap = 4;
  const pad = 4;
  const totalW = options.reduce((s, o) => s + o.width, 0) + gap * (options.length - 1) + pad * 2;
  const g = svgEl('g', { transform: `translate(${1856 - totalW}, 34)`, opacity: 0.78 }, parent);

  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: totalW,
      height: 32,
      rx: 16,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1,
    },
    g
  );

  const pills = new Map<PreviewState, { rect: SVGRectElement; label: SVGTextElement }>();
  const cleanups: Array<() => void> = [];
  let cursor = pad;

  for (const opt of options) {
    const btn = svgEl(
      'g',
      {
        transform: `translate(${cursor}, ${pad})`,
        cursor: 'pointer',
        role: 'button',
        tabindex: '0',
      },
      g
    );
    const rect = svgEl(
      'rect',
      { x: 0, y: 0, width: opt.width, height: 24, rx: 12, fill: 'transparent' },
      btn
    );
    const label = svgText(
      opt.label,
      {
        x: opt.width / 2,
        y: 16,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.ui,
        'font-size': 12.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      btn
    );

    const activate = () => onSelect(opt.id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    };
    btn.addEventListener('click', activate);
    btn.addEventListener('keydown', onKey);
    cleanups.push(() => {
      btn.removeEventListener('click', activate);
      btn.removeEventListener('keydown', onKey);
    });

    pills.set(opt.id, { rect, label });
    cursor += opt.width + gap;
  }

  const setActive = (active: PreviewState) => {
    for (const [id, els] of pills.entries()) {
      const isOn = id === active;
      els.rect.setAttribute('fill', isOn ? colors.textPrimary : 'transparent');
      els.label.setAttribute('fill', isOn ? '#FFFFFF' : colors.textMuted);
    }
  };
  setActive(initialState);

  return {
    setActive,
    destroy: () => {
      for (const fn of cleanups) fn();
      g.remove();
    },
  };
}

// ── Variant A: Video-Sequenced Columns & Umbrella ────────────────────────────

function mountVariantA(ctx: SliceMountContext): SliceInstance {
  const stage = svgEl('g', { class: 's3-variant-a' }, ctx.root);
  let state: PreviewState = 'mixed';
  let tl: gsap.core.Timeline | null = null;

  const switcher = buildQuietPreviewSwitcher(stage, ctx, state, (next) => {
    state = next;
    switcher.setActive(next);
    runSequence();
  });

  // ── Layer 1 & 2: Open 4 vs. 4 Columns + Minimal Contrast Cues ─────────────
  const columnsGroup = svgEl('g', { class: 's3-columns-scene' }, stage);

  // Column headings (open typography, no boxes)
  const leftHead = svgText(
    ctx.t('b1.bucket.notAi', 'Ordinary Software'),
    {
      x: 500,
      y: 230,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.display,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    columnsGroup
  );

  const rightHead = svgText(
    ctx.t('b1.bucket.ai', 'Artificial Intelligence'),
    {
      x: 1420,
      y: 230,
      'text-anchor': 'middle',
      fill: colors.cobalt,
      'font-family': fonts.display,
      'font-size': 32,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
      opacity: 0,
    },
    columnsGroup
  );

  // Subtle center breathing hairline
  const centerLine = svgEl(
    'line',
    {
      x1: 960,
      y1: 210,
      x2: 960,
      y2: 750,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    columnsGroup
  );
  prepStrokeDraw(centerLine);

  // Phase 2 Minimal Visual Cues: Crisp Straight Arrow (Left) vs. Organic Wave (Right)
  const cuesGroup = svgEl('g', { class: 's3-contrast-cues', opacity: 0 }, columnsGroup);

  // Left cue: A ────→ B
  svgText(
    'A',
    {
      x: 374,
      y: 298,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    cuesGroup
  );
  const straightStem = svgEl(
    'path',
    {
      d: 'M 402 291 L 594 291',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    },
    cuesGroup
  );
  const straightHead = svgEl(
    'path',
    {
      d: 'M 582 282 L 596 291 L 582 300',
      fill: 'none',
      stroke: colors.textPrimary,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    cuesGroup
  );
  svgText(
    'B',
    {
      x: 626,
      y: 298,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.mono,
      'font-size': 20,
      'font-weight': 600,
    },
    cuesGroup
  );

  // Right cue: Organic wavy human-input line
  const organicWave = svgEl(
    'path',
    {
      d: 'M 1270 292 C 1306 266, 1330 318, 1368 286 C 1404 256, 1434 322, 1474 288 C 1510 258, 1534 312, 1570 288',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 3,
      'stroke-linecap': 'round',
    },
    cuesGroup
  );

  // 8 Open Item Rows (no enclosing card boxes)
  const itemsLayer = svgEl('g', { class: 's3-items-layer' }, columnsGroup);

  const slotPos = (bucket: BucketKind, idx: number): Point2D => ({
    x: bucket === 'notAi' ? 500 : 1420,
    y: 382 + idx * 96,
  });

  interface RowRefs {
    item: SortItemDef;
    group: SVGGElement;
    halo: SVGCircleElement;
    iconG: SVGGElement;
    labelEl: SVGTextElement;
  }

  const rowRefs: RowRefs[] = ITEMS.map((item) => {
    const group = svgEl('g', { opacity: 0 }, itemsLayer);
    // Open horizontal alignment centered around local x = 0 (anchor at x = -185)
    const halo = svgEl(
      'circle',
      { cx: -176, cy: 0, r: 24, fill: colors.surface },
      group
    );
    const iconAnchor = svgEl('g', { transform: 'translate(-176, 0)' }, group);
    const iconG = appendItemIcon(iconAnchor, item.icon, colors.textPrimary);

    const labelEl = svgText(
      ctx.t(item.key, item.fallback),
      {
        x: -136,
        y: 8,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 24,
        'font-weight': 500,
        'letter-spacing': '-0.01em',
      },
      group
    );

    return { item, group, halo, iconG, labelEl };
  });

  // ── Phase 3: Clean Umbrella Arc + Plain-English Definition ────────────────
  const umbrellaGroup = svgEl('g', { class: 's3-umbrella-scene', opacity: 0 }, stage);

  // Single elegant umbrella canopy arc + minimalist handle
  const canopyArc = svgEl(
    'path',
    {
      d: 'M 660 448 Q 960 284 1260 448',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4,
      'stroke-linecap': 'round',
    },
    umbrellaGroup
  );
  const canopyGlow = svgEl(
    'path',
    {
      d: 'M 660 448 Q 960 284 1260 448 Z',
      fill: 'rgba(0, 102, 255, 0.035)',
      opacity: 0,
    },
    umbrellaGroup
  );
  const umbrellaTip = svgEl(
    'circle',
    { cx: 960, cy: 366, r: 6, fill: colors.cobalt, opacity: 0 },
    umbrellaGroup
  );

  // Headline above pillars
  const defLead = svgText(
    ctx.t('b1.s3.umbrellaLead', 'An umbrella goal — software for tasks requiring'),
    {
      x: 960,
      y: 526,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 30,
      'font-weight': 500,
      'letter-spacing': '-0.01em',
      opacity: 0,
    },
    umbrellaGroup
  );

  // Three large, confident semantic keywords with generous breathing room
  const pillarsGroup = svgEl('g', { class: 's3-pillars' }, umbrellaGroup);
  const pillarSpecs = [
    { x: 650, label: ctx.t('b1.pillar.perception', 'perception'), color: colors.cobalt },
    { x: 960, label: ctx.t('b1.pillar.strategy', 'strategy'), color: colors.teal },
    { x: 1270, label: ctx.t('b1.pillar.judgment', 'judgment'), color: colors.violet },
  ];

  const pillarEls: SVGGElement[] = pillarSpecs.map((p, idx) => {
    const anchor = svgEl('g', { transform: `translate(${p.x}, 614)` }, pillarsGroup);
    const pg = svgEl('g', { opacity: 0 }, anchor);
    svgText(
      p.label,
      {
        x: 0,
        y: 0,
        'text-anchor': 'middle',
        fill: p.color,
        'font-family': fonts.display,
        'font-size': 52,
        'font-weight': 700,
        'letter-spacing': '-0.03em',
      },
      pg
    );
    if (idx < pillarSpecs.length - 1) {
      svgEl(
        'circle',
        { cx: 155, cy: -16, r: 4, fill: colors.borderStrong },
        pg
      );
    }
    return pg;
  });

  // ── Video Choreography ────────────────────────────────────────────────────
  const runSequence = () => {
    if (tl) {
      tl.kill();
      tl = null;
    }

    ctx.setCaption(ctx.getCueText(BRANCH_CUE[state]));

    const initialLayout = computeInitialLayout(state);

    // Reset layers
    gsap.set(columnsGroup, { opacity: 1, y: 0 });
    gsap.set([leftHead, rightHead], { opacity: 0, y: 12 });
    gsap.set(cuesGroup, { opacity: 0 });
    gsap.set(umbrellaGroup, { opacity: 0 });
    gsap.set([canopyGlow, umbrellaTip, defLead], { opacity: 0 });
    gsap.set(pillarEls, { opacity: 0, y: 14 });

    prepStrokeDraw(centerLine);
    prepStrokeDraw(straightStem);
    prepStrokeDraw(straightHead);
    prepStrokeDraw(organicWave);
    prepStrokeDraw(canopyArc);

    // Position all 8 items at their initial buckets
    for (const r of rowRefs) {
      const slot = initialLayout.get(r.item.id)!;
      const startPt = slotPos(slot.bucket, slot.index);
      setTransform(r.group, startPt.x, startPt.y, 1);
      gsap.set(r.group, { opacity: 0 });

      const isAiBucket = slot.bucket === 'ai';
      r.halo.setAttribute('fill', isAiBucket ? 'rgba(0, 102, 255, 0.07)' : colors.surface);
      r.iconG.setAttribute('stroke', isAiBucket ? colors.cobalt : colors.textPrimary);
      r.labelEl.setAttribute('fill', isAiBucket ? colors.cobalt : colors.textPrimary);
    }

    tl = gsap.timeline();

    // Phase 1: Columns & items settle cleanly on open white space
    tl.to(centerLine, { strokeDashoffset: 0, duration: 0.45, ease: 'power2.inOut' }, 0.05)
      .to([leftHead, rightHead], { opacity: 1, y: 0, duration: 0.45, stagger: 0.1, ease: 'power2.out' }, 0.12)
      .to(
        rowRefs.map((r) => r.group),
        { opacity: 1, duration: 0.4, stagger: 0.05, ease: 'power2.out' },
        0.25
      );

    // Phase 1b: Gently drift any mismatched items across to their true side
    const hasMismatches = MISMATCHED_IDS[state].size > 0;
    let phase2Start = 1.15;

    if (hasMismatches) {
      let mismatchIdx = 0;
      for (const r of rowRefs) {
        const slot = initialLayout.get(r.item.id)!;
        const startPt = slotPos(slot.bucket, slot.index);
        const endPt = slotPos(r.item.truth, getTrueSlotIndex(r.item));

        if (slot.mismatched) {
          const t = 1.05 + mismatchIdx * 0.14;
          mismatchIdx += 1;

          // Briefly tint rose while crossing
          tl.call(
            () => {
              r.halo.setAttribute('fill', colors.roseSoft);
              r.iconG.setAttribute('stroke', colors.rose);
              r.labelEl.setAttribute('fill', colors.rose);
            },
            undefined,
            t
          );

          const p0 = startPt;
          const p3 = endPt;
          const arcLift = (mismatchIdx % 2 === 0 ? -1 : 1) * 55;
          const p1 = { x: p0.x + (p3.x - p0.x) * 0.35, y: p0.y + arcLift };
          const p2 = { x: p0.x + (p3.x - p0.x) * 0.65, y: p3.y + arcLift };
          const prog = { v: 0 };

          tl.to(
            prog,
            {
              v: 1,
              duration: 0.72,
              ease: 'power2.inOut',
              onUpdate: () => {
                const pt = cubicBezierPoint(p0, p1, p2, p3, prog.v);
                setTransform(r.group, pt.x, pt.y, 1);
              },
              onComplete: () => {
                const isAi = r.item.truth === 'ai';
                r.halo.setAttribute('fill', isAi ? 'rgba(0, 102, 255, 0.07)' : colors.surface);
                r.iconG.setAttribute('stroke', isAi ? colors.cobalt : colors.textPrimary);
                r.labelEl.setAttribute('fill', isAi ? colors.cobalt : colors.textPrimary);
              },
            },
            t + 0.12
          );
        } else if (startPt.y !== endPt.y) {
          const prog = { v: 0 };
          tl.to(
            prog,
            {
              v: 1,
              duration: 0.55,
              ease: 'power2.inOut',
              onUpdate: () => {
                const y = startPt.y + (endPt.y - startPt.y) * prog.v;
                setTransform(r.group, endPt.x, y, 1);
              },
            },
            1.15
          );
        }
      }
      phase2Start = 2.35;
    }

    // Phase 2: Two minimal contrast cues draw cleanly (A -> B vs. organic wave)
    tl.call(() => ctx.setCaption(ctx.getCueText('ch01-1.1-earn-label')), undefined, phase2Start)
      .to(cuesGroup, { opacity: 1, duration: 0.2 }, phase2Start)
      .to(straightStem, { strokeDashoffset: 0, duration: 0.5, ease: 'power2.out' }, phase2Start + 0.08)
      .to(straightHead, { strokeDashoffset: 0, duration: 0.22, ease: 'power2.out' }, phase2Start + 0.48)
      .to(organicWave, { strokeDashoffset: 0, duration: 0.75, ease: 'power2.inOut' }, phase2Start + 0.25);

    // Phase 3: Columns gently recede so the umbrella & definition land with full breathing room
    const phase3Start = phase2Start + 2.1;
    tl.to(columnsGroup, { opacity: 0.1, y: -32, duration: 0.75, ease: 'power2.inOut' }, phase3Start)
      .set(umbrellaGroup, { opacity: 1 }, phase3Start + 0.35)
      .to(canopyArc, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, phase3Start + 0.4)
      .to(canopyGlow, { opacity: 1, duration: 0.6, ease: 'power2.out' }, phase3Start + 0.85)
      .to(umbrellaTip, { opacity: 1, duration: 0.3, ease: 'power2.out' }, phase3Start + 0.85)
      .fromTo(
        defLead,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' },
        phase3Start + 0.95
      )
      .to(
        pillarEls,
        { opacity: 1, y: 0, duration: 0.48, stagger: 0.16, ease: 'power3.out' },
        phase3Start + 1.25
      );
  };

  runSequence();

  return {
    replay: runSequence,
    destroy() {
      if (tl) {
        tl.kill();
        tl = null;
      }
      switcher.destroy();
      stage.remove();
    },
  };
}

// ── Slice Export ─────────────────────────────────────────────────────────────

export const s3Reveal: SlicePrototype = {
  id: 'b1-s3-reveal',
  beatCode: '1.1',
  order: 3,
  title: 'Score-Aware Reaction & Earned AI Label',
  subtitle: 'Video-sequenced 4 vs. 4 reveal, minimal contrast cues, and the AI umbrella definition.',
  cueIds: [
    'ch01-1.1-react-strong',
    'ch01-1.1-react-mixed',
    'ch01-1.1-react-missed',
    'ch01-1.1-react-skipped',
    'ch01-1.1-earn-label',
  ],
  defaultVariant: 'a',
  variants: [
    {
      id: 'a',
      label: 'A · Columns & Umbrella',
      summary:
        'Open 4 vs. 4 columns with mismatched items drifting across, minimal A→B vs. organic wave cues, then receding cleanly for the umbrella arc and perception · strategy · judgment.',
    },
  ],
  mount(ctx: SliceMountContext): SliceInstance {
    return mountVariantA(ctx);
  },
};
