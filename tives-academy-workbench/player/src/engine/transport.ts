import { getChromeText } from './i18n';
import type { Locale, ShellHooks } from './types';

export interface TransportSliceMeta {
  flatIndex: number;
  beatIndex: number;
  sliceIndex: number;
  id: string;
  title?: string;
  interactive?: boolean;
}

export interface TransportBeatMeta {
  index: number;
  id: string;
  code: string;
  title: string;
  slices: TransportSliceMeta[];
}

export interface TransportState {
  activeBeat: number;
  activeFlatSlice: number;
  totalSlices: number;
  completedSlices: ReadonlySet<number>;
  paused: boolean;
  muted: boolean;
  playbackRate: number;
  captionsVisible: boolean;
  fullscreen: boolean;
  interactive: boolean;
  pauseDisabled?: boolean;
  started: boolean;
  completed?: boolean;
}

export interface TransportCallbacks {
  onTogglePlayPause: () => void;
  onPrevSlice: () => void;
  onNextSlice: () => void;
  onSelectBeat: (beatIndex: number) => void;
  onSelectSlice: (flatSliceIndex: number) => void;
  onToggleMute: () => void;
  onCycleSpeed: () => void;
  onToggleCaptions: () => void;
  onToggleShortcuts: () => void;
  onToggleFullscreen: () => void;
}

export interface TransportController {
  sync(state: TransportState): void;
  setSpeaking(speaking: boolean): void;
  destroy(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeSvgIcon(paths: string[], viewBox = '0 0 24 24'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  }
  return svg;
}

function blurOnMouseClick(btn: HTMLButtonElement): void {
  btn.addEventListener('click', (e) => {
    if (e.detail > 0) btn.blur();
  });
}

function formatRate(rate: number): string {
  return `${Number.isInteger(rate) ? rate : Number(rate.toFixed(2))}×`;
}

const TRANSPORT_CSS = `
.ta-caption-dock {
  flex-direction: column;
  gap: 8px;
  padding-top: 2px;
  padding-bottom: clamp(10px, 1.8vh, 18px);
}

/* Gallery Minimal Docked Transport Bar */
.ta-transport-dock {
  width: min(980px, 100%);
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 7px 12px 8px;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: 0 2px 10px rgba(17, 17, 20, 0.04);
  transition:
    border-color 220ms var(--ease-default),
    opacity 220ms var(--ease-default),
    visibility 220ms var(--ease-default);
}

.ta-transport-dock.is-prestart {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.ta-transport-dock button:focus {
  outline: none;
}

.ta-transport-dock button:focus-visible {
  outline: 2px solid var(--cobalt);
  outline-offset: 2px;
}

/* Segmented Chapter / Slice Scrubber */
.ta-scrubber-wrap {
  position: relative;
  width: 100%;
  padding: 4px 0 2px;
  display: flex;
  align-items: center;
}

.ta-scrubber {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
}

.ta-scrubber-chapter {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}

.ta-scrubber-seg {
  appearance: none;
  border: none;
  padding: 0;
  flex: 1 1 0;
  height: 4px;
  border-radius: 999px;
  background: var(--border-strong);
  opacity: 0.72;
  cursor: pointer;
  position: relative;
  transition:
    height 150ms var(--ease-default),
    background-color 160ms var(--ease-default),
    opacity 150ms var(--ease-default);
}

/* Expanded hit target without visual bloat */
.ta-scrubber-seg::before {
  content: '';
  position: absolute;
  inset: -8px 0;
}

.ta-scrubber-wrap:hover .ta-scrubber-seg {
  height: 7px;
  opacity: 0.88;
}

.ta-scrubber-seg:hover {
  opacity: 1 !important;
  background: var(--muted);
}

.ta-scrubber-seg.is-done {
  background: var(--ink);
  opacity: 0.55;
}

.ta-scrubber-seg.is-active {
  background: var(--cobalt);
  opacity: 1;
  height: 6px;
}

.ta-scrubber-wrap:hover .ta-scrubber-seg.is-active {
  height: 8px;
}

.ta-scrubber-seg.is-interactive.is-active {
  background: var(--teal);
}

.ta-scrubber-seg.is-interactive:not(.is-active)::after {
  content: '';
  position: absolute;
  right: 2px;
  top: 50%;
  width: 4px;
  height: 4px;
  border-radius: 999px;
  transform: translateY(-50%);
  background: var(--teal);
  opacity: 0.9;
}

.ta-scrubber-tooltip {
  position: absolute;
  bottom: calc(100% + 10px);
  left: 0;
  transform: translateX(-50%) translateY(4px);
  padding: 5px 10px;
  border-radius: 8px;
  background: var(--hud-pill-bg);
  color: var(--hud-pill-text);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  opacity: 0;
  transition: opacity 130ms var(--ease-default), transform 130ms var(--ease-default);
  z-index: 12;
  box-shadow: 0 6px 18px rgba(17, 17, 20, 0.18);
}

.ta-scrubber-tooltip.is-visible {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}

/* Controls Row */
.ta-controls-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.ta-controls-left,
.ta-controls-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}

.ta-controls-left {
  flex: 1 1 auto;
}

.ta-controls-right {
  flex-shrink: 0;
}

.ta-transport-play {
  appearance: none;
  border: none;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: var(--ink);
  color: var(--bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition:
    opacity 140ms var(--ease-default),
    transform 110ms var(--ease-default);
}

.ta-transport-play:hover:not(:disabled) {
  opacity: 0.88;
}

.ta-transport-play:active:not(:disabled) {
  transform: scale(0.94);
}

.ta-transport-play:disabled {
  opacity: 0.32;
  cursor: default;
}

.ta-transport-play svg {
  width: 13px;
  height: 13px;
  fill: currentColor;
  display: block;
}

.ta-transport-play svg.ta-transport-replay-icon {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ta-transport-icon {
  appearance: none;
  border: none;
  width: 29px;
  height: 29px;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition:
    background-color 140ms var(--ease-default),
    color 140ms var(--ease-default);
}

.ta-transport-icon:hover:not(:disabled) {
  background: var(--surface);
  color: var(--ink);
}

.ta-transport-icon:disabled {
  opacity: 0.32;
  cursor: default;
}

.ta-transport-icon.is-active {
  color: var(--cobalt);
  background: var(--surface);
}

.ta-transport-icon.is-muted {
  color: var(--rose);
  background: rgba(225, 29, 72, 0.06);
}

.ta-transport-icon svg {
  width: 15px;
  height: 15px;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
}

.ta-transport-pill {
  appearance: none;
  border: 1px solid var(--border);
  height: 27px;
  padding: 0 8px;
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition:
    background-color 140ms var(--ease-default),
    border-color 140ms var(--ease-default),
    color 140ms var(--ease-default);
}

.ta-transport-pill:hover {
  background: var(--surface);
  border-color: var(--border-strong);
  color: var(--ink);
}

.ta-transport-pill.is-active {
  color: var(--ink);
  border-color: var(--border-strong);
  background: var(--surface);
}

.ta-transport-sep {
  width: 1px;
  height: 16px;
  background: var(--border);
  flex-shrink: 0;
  margin: 0 3px;
}

.ta-chapter-readout {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 0 4px;
}

.ta-slice-counter {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
}

.ta-chapter-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ta-chapter-badge {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 999px;
  background: rgba(13, 148, 136, 0.1);
  color: var(--teal);
  border: 1px solid rgba(13, 148, 136, 0.28);
  flex-shrink: 0;
}

.ta-chapter-badge[hidden] {
  display: none;
}

@media (max-width: 780px) {
  .ta-transport-dock {
    padding: 6px 10px 7px;
  }

  .ta-chapter-title {
    display: none;
  }
}
`;

export function createPartTransport(
  shell: ShellHooks,
  beats: readonly TransportBeatMeta[],
  locale: Locale,
  callbacks: TransportCallbacks
): TransportController {
  const existingStyle = document.querySelector<HTMLStyleElement>(
    'style[data-ta-transport="true"]'
  );
  existingStyle?.remove();

  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-ta-transport', 'true');
  styleEl.textContent = TRANSPORT_CSS;
  document.head.appendChild(styleEl);

  shell.captionDockEl.classList.add('ta-caption-dock');

  const dock = document.createElement('div');
  dock.className = 'ta-transport-dock is-prestart';
  dock.setAttribute('role', 'region');
  dock.setAttribute('aria-label', getChromeText(locale, 'playbackControls'));

  // ── Top Row: Segmented Beat / Slice Scrubber ─────────────────────────────
  const scrubberWrap = document.createElement('div');
  scrubberWrap.className = 'ta-scrubber-wrap';

  const scrubber = document.createElement('div');
  scrubber.className = 'ta-scrubber';

  const tooltip = document.createElement('div');
  tooltip.className = 'ta-scrubber-tooltip';

  const segByFlatIdx = new Map<number, HTMLButtonElement>();
  const sliceMetaByFlatIdx = new Map<
    number,
    { beatCode: string; beatTitle: string; sliceTitle?: string; interactive?: boolean }
  >();

  beats.forEach((beat) => {
    const chapterEl = document.createElement('div');
    chapterEl.className = 'ta-scrubber-chapter';
    chapterEl.style.flexGrow = String(Math.max(1, beat.slices.length));
    chapterEl.style.flexBasis = '0';

    for (const sl of beat.slices) {
      const seg = document.createElement('button');
      seg.type = 'button';
      seg.className = 'ta-scrubber-seg';
      if (sl.interactive) seg.classList.add('is-interactive');
      const showSliceSuffix = Boolean(sl.title && sl.title !== beat.title);
      const label = showSliceSuffix
        ? `${beat.code} · ${beat.title} — ${sl.title}`
        : `${beat.code} · ${beat.title}`;
      seg.setAttribute('aria-label', label);
      blurOnMouseClick(seg);
      seg.addEventListener('click', () => callbacks.onSelectSlice(sl.flatIndex));

      const showTip = () => {
        const wrapRect = scrubberWrap.getBoundingClientRect();
        const segRect = seg.getBoundingClientRect();
        const centerPx = segRect.left + segRect.width / 2 - wrapRect.left;
        const clamped = Math.max(72, Math.min(wrapRect.width - 72, centerPx));
        tooltip.textContent = label;
        tooltip.style.left = `${clamped}px`;
        tooltip.classList.add('is-visible');
      };

      seg.addEventListener('pointerenter', showTip);
      seg.addEventListener('focus', showTip);

      chapterEl.appendChild(seg);
      segByFlatIdx.set(sl.flatIndex, seg);
      sliceMetaByFlatIdx.set(sl.flatIndex, {
        beatCode: beat.code,
        beatTitle: beat.title,
        sliceTitle: showSliceSuffix ? sl.title : undefined,
        interactive: sl.interactive,
      });
    }

    scrubber.appendChild(chapterEl);
  });

  scrubberWrap.addEventListener('pointerleave', () => {
    tooltip.classList.remove('is-visible');
  });
  scrubberWrap.addEventListener('focusout', () => {
    tooltip.classList.remove('is-visible');
  });

  scrubberWrap.append(scrubber, tooltip);

  // ── Bottom Row: Player Controls ──────────────────────────────────────────
  const controlsRow = document.createElement('div');
  controlsRow.className = 'ta-controls-row';

  const leftGroup = document.createElement('div');
  leftGroup.className = 'ta-controls-left';

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'ta-transport-play';
  playBtn.title = getChromeText(locale, 'pauseShortcut');
  blurOnMouseClick(playBtn);
  playBtn.addEventListener('click', () => callbacks.onTogglePlayPause());

  const playIcon = makeSvgIcon(['M 7 5.2 L 19.2 12 L 7 18.8 Z']);
  const pauseIcon = makeSvgIcon([
    'M 6.5 5 H 10.2 V 19 H 6.5 Z',
    'M 13.8 5 H 17.5 V 19 H 13.8 Z',
  ]);
  const replayIcon = makeSvgIcon([
    'M 3 12 a 9 9 0 1 0 3 -6.7 L 3 8',
    'M 3 3 v 5 h 5',
  ]);
  replayIcon.classList.add('ta-transport-replay-icon');
  playBtn.appendChild(playIcon);

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'ta-transport-icon';
  prevBtn.title = getChromeText(locale, 'prevSlice');
  prevBtn.setAttribute('aria-label', getChromeText(locale, 'prevSlice'));
  prevBtn.appendChild(makeSvgIcon(['M19 20L9 12l10-8v16z', 'M5 19V5']));
  blurOnMouseClick(prevBtn);
  prevBtn.addEventListener('click', () => callbacks.onPrevSlice());

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'ta-transport-icon';
  nextBtn.title = getChromeText(locale, 'nextSlice');
  nextBtn.setAttribute('aria-label', getChromeText(locale, 'nextSlice'));
  nextBtn.appendChild(makeSvgIcon(['M5 4l10 8-10 8V4z', 'M19 5v14']));
  blurOnMouseClick(nextBtn);
  nextBtn.addEventListener('click', () => callbacks.onNextSlice());

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'ta-transport-icon';
  muteBtn.title = getChromeText(locale, 'muteNarration');
  blurOnMouseClick(muteBtn);
  muteBtn.addEventListener('click', () => callbacks.onToggleMute());

  const volOnIcon = makeSvgIcon([
    'M11 5L6 9H2v6h4l5 4V5z',
    'M15.54 8.46a5 5 0 0 1 0 7.07',
    'M19.07 4.93a10 10 0 0 1 0 14.14',
  ]);
  const volOffIcon = makeSvgIcon([
    'M11 5L6 9H2v6h4l5 4V5z',
    'M23 9l-6 6',
    'M17 9l6 6',
  ]);
  muteBtn.appendChild(volOnIcon);

  const sep = document.createElement('span');
  sep.className = 'ta-transport-sep';

  const readout = document.createElement('div');
  readout.className = 'ta-chapter-readout';

  const sliceCounter = document.createElement('span');
  sliceCounter.className = 'ta-slice-counter';
  sliceCounter.textContent = '1 / 1';

  const chapterTitle = document.createElement('span');
  chapterTitle.className = 'ta-chapter-title';

  const interactiveBadge = document.createElement('span');
  interactiveBadge.className = 'ta-chapter-badge';
  interactiveBadge.textContent = getChromeText(locale, 'interactiveBadge');
  interactiveBadge.hidden = true;

  readout.append(sliceCounter, chapterTitle, interactiveBadge);
  leftGroup.append(playBtn, prevBtn, nextBtn, muteBtn, sep, readout);

  const rightGroup = document.createElement('div');
  rightGroup.className = 'ta-controls-right';

  const speedBtn = document.createElement('button');
  speedBtn.type = 'button';
  speedBtn.className = 'ta-transport-pill';
  speedBtn.textContent = '1×';
  speedBtn.title = getChromeText(locale, 'speedTooltip');
  speedBtn.setAttribute('aria-label', getChromeText(locale, 'speedLabel'));
  blurOnMouseClick(speedBtn);
  speedBtn.addEventListener('click', () => callbacks.onCycleSpeed());

  const ccBtn = document.createElement('button');
  ccBtn.type = 'button';
  ccBtn.className = 'ta-transport-pill is-active';
  ccBtn.textContent = 'CC';
  ccBtn.title = getChromeText(locale, 'captionsHide');
  ccBtn.setAttribute('aria-label', getChromeText(locale, 'captionsHide'));
  blurOnMouseClick(ccBtn);
  ccBtn.addEventListener('click', () => callbacks.onToggleCaptions());

  const shortcutsBtn = document.createElement('button');
  shortcutsBtn.type = 'button';
  shortcutsBtn.className = 'ta-transport-icon';
  shortcutsBtn.title = getChromeText(locale, 'shortcutsTooltip');
  shortcutsBtn.setAttribute('aria-label', getChromeText(locale, 'shortcutsTooltip'));
  shortcutsBtn.appendChild(
    makeSvgIcon([
      'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
      'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3',
      'M12 17h.01',
    ])
  );
  blurOnMouseClick(shortcutsBtn);
  shortcutsBtn.addEventListener('click', () => callbacks.onToggleShortcuts());

  const fsBtn = document.createElement('button');
  fsBtn.type = 'button';
  fsBtn.className = 'ta-transport-icon';
  fsBtn.title = getChromeText(locale, 'fullscreenEnter');
  fsBtn.setAttribute('aria-label', getChromeText(locale, 'fullscreenEnter'));
  blurOnMouseClick(fsBtn);
  fsBtn.addEventListener('click', () => callbacks.onToggleFullscreen());

  const fsEnterIcon = makeSvgIcon([
    'M8 3H5a2 2 0 0 0-2 2v3',
    'M21 8V5a2 2 0 0 0-2-2h-3',
    'M3 16v3a2 2 0 0 0 2 2h3',
    'M16 21h3a2 2 0 0 0 2-2v-3',
  ]);
  const fsExitIcon = makeSvgIcon([
    'M4 14h6v6',
    'M20 10h-6V4',
    'M14 10l7-7',
    'M3 21l7-7',
  ]);
  fsBtn.appendChild(fsEnterIcon);

  rightGroup.append(speedBtn, ccBtn, shortcutsBtn, fsBtn);

  controlsRow.append(leftGroup, rightGroup);
  dock.append(scrubberWrap, controlsRow);
  shell.captionDockEl.appendChild(dock);

  const appEl = shell.rootEl ?? shell.viewportEl.parentElement;

  return {
    sync(state) {
      dock.classList.toggle('is-prestart', !state.started);
      appEl?.classList.toggle('is-prestart', !state.started);

      const isCompleted = state.started && Boolean(state.completed);
      playBtn.disabled = Boolean(state.pauseDisabled);
      if (isCompleted) {
        playBtn.replaceChildren(replayIcon);
      } else if (!state.started || state.paused) {
        playBtn.replaceChildren(playIcon);
      } else {
        playBtn.replaceChildren(pauseIcon);
      }

      const playTitle = state.pauseDisabled
        ? getChromeText(locale, 'pauseDisabledInteractive')
        : !state.started
          ? getChromeText(locale, 'play')
          : isCompleted
            ? getChromeText(locale, 'replayPart')
            : state.paused
              ? getChromeText(locale, 'resumeShortcut')
              : getChromeText(locale, 'pauseShortcut');
      playBtn.title = playTitle;
      playBtn.setAttribute('aria-label', playTitle);

      nextBtn.disabled = state.activeFlatSlice >= state.totalSlices - 1;
      prevBtn.disabled = false;

      for (const [flatIdx, seg] of segByFlatIdx.entries()) {
        const isActive = state.started && flatIdx === state.activeFlatSlice;
        const isDone = state.completedSlices.has(flatIdx);
        seg.classList.toggle('is-active', isActive);
        seg.classList.toggle('is-done', isDone && !isActive);
        seg.setAttribute('aria-current', isActive ? 'step' : 'false');
      }

      sliceCounter.textContent = `${state.activeFlatSlice + 1} / ${Math.max(1, state.totalSlices)}`;
      const meta = sliceMetaByFlatIdx.get(state.activeFlatSlice);
      if (meta) {
        chapterTitle.textContent = meta.sliceTitle
          ? `${meta.beatCode} · ${meta.sliceTitle}`
          : `${meta.beatCode} · ${meta.beatTitle}`;
      } else {
        chapterTitle.textContent = '';
      }
      interactiveBadge.hidden = !state.interactive;

      muteBtn.classList.toggle('is-muted', state.muted);
      muteBtn.replaceChildren(state.muted ? volOffIcon : volOnIcon);
      const muteLabel = state.muted
        ? getChromeText(locale, 'unmuteNarration')
        : getChromeText(locale, 'muteNarration');
      muteBtn.title = muteLabel;
      muteBtn.setAttribute('aria-label', muteLabel);

      speedBtn.textContent = formatRate(state.playbackRate);
      speedBtn.classList.toggle('is-active', state.playbackRate !== 1);

      ccBtn.classList.toggle('is-active', state.captionsVisible);
      const ccLabel = state.captionsVisible
        ? getChromeText(locale, 'captionsHide')
        : getChromeText(locale, 'captionsShow');
      ccBtn.title = ccLabel;
      ccBtn.setAttribute('aria-label', ccLabel);

      fsBtn.replaceChildren(state.fullscreen ? fsExitIcon : fsEnterIcon);
      const fsLabel = state.fullscreen
        ? getChromeText(locale, 'fullscreenExit')
        : getChromeText(locale, 'fullscreenEnter');
      fsBtn.title = fsLabel;
      fsBtn.setAttribute('aria-label', fsLabel);
    },

    setSpeaking(_speaking) {
      // Narrator badge removed; kept for TransportController interface compatibility
    },

    destroy() {
      appEl?.classList.remove('is-prestart');
      dock.remove();
      shell.captionDockEl.classList.remove('ta-caption-dock');
      styleEl.remove();
    },
  };
}
