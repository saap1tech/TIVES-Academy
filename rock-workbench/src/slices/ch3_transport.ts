import type { WorkbenchShellHooks } from './types';

export type Beat3Index = 0 | 1 | 2 | 3 | 4;

export interface Beat3Meta {
  index: Beat3Index;
  code: string;
  title: string;
}

export interface Chapter3TransportState {
  activeBeat: Beat3Index;
  completedBeats: ReadonlySet<Beat3Index>;
  paused: boolean;
  muted: boolean;
  interactive: boolean;
  started: boolean;
  completed?: boolean;
}

export interface Chapter3TransportCallbacks {
  onTogglePlayPause: () => void;
  onSelectBeat: (beat: Beat3Index) => void;
  onToggleMute: () => void;
}

export interface Chapter3TransportController {
  sync(state: Chapter3TransportState): void;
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

const TRANSPORT_CSS = `
.ch3-caption-dock {
  flex-direction: column;
  gap: 8px;
  padding-top: 2px;
  padding-bottom: clamp(10px, 1.8vh, 18px);
}

/* Subtle 3-bar monochrome speaking pulse inside NARRATOR badge */
.ch3-speaking-bars {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 10px;
  margin-left: 2px;
  opacity: 0;
  width: 0;
  overflow: hidden;
  transition:
    opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
    width 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-speaking-bars.is-speaking {
  opacity: 0.92;
  width: 11px;
}

.ch3-speaking-bars span {
  display: block;
  width: 2px;
  height: 4px;
  border-radius: 999px;
  background: currentColor;
  transform-origin: center bottom;
}

@keyframes ch3SpeakBar {
  0%, 100% { height: 3px; opacity: 0.55; }
  50% { height: 10px; opacity: 1; }
}

.ch3-speaking-bars.is-speaking span:nth-child(1) {
  animation: ch3SpeakBar 0.72s ease-in-out infinite 0s;
}
.ch3-speaking-bars.is-speaking span:nth-child(2) {
  animation: ch3SpeakBar 0.72s ease-in-out infinite 0.16s;
}
.ch3-speaking-bars.is-speaking span:nth-child(3) {
  animation: ch3SpeakBar 0.72s ease-in-out infinite 0.32s;
}

/* Slim Gallery-Minimal 5-Beat Transport Bar */
.ch3-transport {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 4px 6px 4px 5px;
  max-width: min(980px, 100%);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition:
    border-color 240ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 220ms cubic-bezier(0.22, 1, 0.36, 1),
    visibility 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-transport.is-prestart {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.ch3-transport-play:focus,
.ch3-beat-seg:focus,
.ch3-transport-mute:focus {
  outline: none;
}

.ch3-transport-play:focus-visible,
.ch3-beat-seg:focus-visible,
.ch3-transport-mute:focus-visible {
  outline: 2px solid var(--cobalt);
  outline-offset: 2px;
}

.ch3-transport-play {
  appearance: none;
  border: none;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: #111114;
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition:
    background-color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-transport-play:hover {
  background: #27272d;
}

.ch3-transport-play:active {
  transform: scale(0.94);
}

.ch3-transport-play svg {
  width: 13px;
  height: 13px;
  fill: currentColor;
  display: block;
}

.ch3-transport-play svg.ch3-transport-replay-icon {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.ch3-transport-beats {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: var(--surface);
  border-radius: 999px;
  padding: 2px;
}

.ch3-beat-seg {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  padding: 5px 10px 5px 8px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-beat-seg:hover {
  color: var(--ink);
  background: rgba(255, 255, 255, 0.65);
}

.ch3-beat-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #d8d8e0;
  flex-shrink: 0;
  transition:
    background-color 200ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-beat-code {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: -0.02em;
  opacity: 0.78;
}

.ch3-beat-seg.is-done {
  color: var(--ink);
}

.ch3-beat-seg.is-done .ch3-beat-dot {
  background: #16a34a;
}

.ch3-beat-seg.is-active {
  background: #ffffff;
  border-color: var(--border);
  color: var(--ink);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(17, 17, 20, 0.05);
}

.ch3-beat-seg.is-active .ch3-beat-code {
  opacity: 1;
}

.ch3-beat-seg.is-active .ch3-beat-dot {
  background: #0066ff;
  box-shadow: 0 0 0 3px rgba(0, 102, 255, 0.14);
}

.ch3-beat-seg.is-active.is-interactive .ch3-beat-dot {
  background: #0d9488;
  box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.18);
}

.ch3-transport-mute {
  appearance: none;
  border: 1px solid transparent;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: transparent;
  color: var(--muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition:
    background-color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-transport-mute:hover {
  background: var(--surface);
  color: var(--ink);
}

.ch3-transport-mute.is-muted {
  color: #e11d48;
  background: rgba(225, 29, 72, 0.06);
}

.ch3-transport-mute svg {
  width: 15px;
  height: 15px;
  stroke: currentColor;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
  display: block;
}

@media (max-width: 960px) {
  .ch3-beat-title {
    display: none;
  }
  .ch3-beat-seg {
    padding: 5px 10px;
  }
}
`;

export function createChapter3Transport(
  shell: WorkbenchShellHooks,
  beats: readonly Beat3Meta[],
  cb: Chapter3TransportCallbacks
): Chapter3TransportController {
  const existingStyle = document.querySelector<HTMLStyleElement>(
    'style[data-rock-ch3-transport="true"]'
  );
  existingStyle?.remove();

  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-rock-ch3-transport', 'true');
  styleEl.textContent = TRANSPORT_CSS;
  document.head.appendChild(styleEl);

  shell.captionDockEl.classList.add('ch3-caption-dock');
  shell.stageFrameEl.classList.add('ch3-stage-frame');

  // Subtle 3-bar speaking indicator mounted right next to NARRATOR inside badge
  const speakingBars = document.createElement('span');
  speakingBars.className = 'ch3-speaking-bars';
  speakingBars.setAttribute('aria-hidden', 'true');
  speakingBars.append(
    document.createElement('span'),
    document.createElement('span'),
    document.createElement('span')
  );
  shell.captionBadgeEl.appendChild(speakingBars);

  // Slim Transport Bar
  const bar = document.createElement('div');
  bar.className = 'ch3-transport';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Chapter 3 playback controls');

  // Play / Pause button
  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'ch3-transport-play';
  playBtn.setAttribute('aria-label', 'Play Chapter 3');

  const playIcon = makeSvgIcon(['M 7 5.2 L 19.2 12 L 7 18.8 Z']);
  const pauseIcon = makeSvgIcon([
    'M 6.5 5 H 10.2 V 19 H 6.5 Z',
    'M 13.8 5 H 17.5 V 19 H 13.8 Z',
  ]);
  const replayIcon = makeSvgIcon([
    'M 3 12 a 9 9 0 1 0 3 -6.7 L 3 8',
    'M 3 3 v 5 h 5',
  ]);
  replayIcon.classList.add('ch3-transport-replay-icon');
  pauseIcon.style.display = 'none';
  replayIcon.style.display = 'none';
  playBtn.append(playIcon, pauseIcon, replayIcon);
  playBtn.addEventListener('click', (event) => {
    if (event.detail > 0) playBtn.blur();
    cb.onTogglePlayPause();
  });

  // 5-Beat Segmented Navigation Bar
  const beatsNav = document.createElement('nav');
  beatsNav.className = 'ch3-transport-beats';
  beatsNav.setAttribute('aria-label', 'Chapter 3 beats');

  const beatButtons: HTMLButtonElement[] = beats.map((b) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ch3-beat-seg';
    btn.dataset.beat = String(b.index);
    btn.title = `Jump to ${b.code} ${b.title}`;

    const dot = document.createElement('span');
    dot.className = 'ch3-beat-dot';

    const code = document.createElement('span');
    code.className = 'ch3-beat-code';
    code.textContent = b.code;

    const title = document.createElement('span');
    title.className = 'ch3-beat-title';
    title.textContent = b.title;

    btn.append(dot, code, title);
    btn.addEventListener('click', (event) => {
      if (event.detail > 0) btn.blur();
      cb.onSelectBeat(b.index);
    });
    beatsNav.appendChild(btn);
    return btn;
  });

  // Mute / Unmute button
  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'ch3-transport-mute';
  muteBtn.setAttribute('aria-label', 'Mute narration');
  muteBtn.title = 'Mute / Unmute narration';

  const volOnIcon = makeSvgIcon([
    'M 11 5 L 6 9 H 2 V 15 H 6 L 11 19 Z',
    'M 15.5 8.5 A 5 5 0 0 1 15.5 15.5',
    'M 18.5 5.8 A 9 9 0 0 1 18.5 18.2',
  ]);
  const volOffIcon = makeSvgIcon([
    'M 11 5 L 6 9 H 2 V 15 H 6 L 11 19 Z',
    'M 22 9 L 16 15',
    'M 16 9 L 22 15',
  ]);
  volOffIcon.style.display = 'none';
  muteBtn.append(volOnIcon, volOffIcon);
  muteBtn.addEventListener('click', (event) => {
    if (event.detail > 0) muteBtn.blur();
    cb.onToggleMute();
  });

  bar.append(playBtn, beatsNav, muteBtn);
  shell.captionDockEl.appendChild(bar);

  const appEl = shell.viewportEl.parentElement;

  return {
    sync(state) {
      bar.classList.toggle('is-prestart', !state.started);
      appEl?.classList.toggle('is-prestart', !state.started);

      const isCompleted = state.started && Boolean(state.completed);
      const showPlay = !isCompleted && (!state.started || state.paused);
      const showPause = !isCompleted && state.started && !state.paused;
      playIcon.style.display = showPlay ? 'block' : 'none';
      pauseIcon.style.display = showPause ? 'block' : 'none';
      replayIcon.style.display = isCompleted ? 'block' : 'none';
      playBtn.setAttribute(
        'aria-label',
        !state.started
          ? 'Start Chapter 3'
          : isCompleted
            ? 'Replay Chapter 3'
            : state.paused
              ? 'Resume'
              : 'Pause'
      );
      playBtn.title = !state.started
        ? 'Start Chapter 3'
        : isCompleted
          ? 'Replay Chapter 3'
          : state.paused
            ? 'Resume (Space)'
            : 'Pause (Space)';

      beatButtons.forEach((btn, idx) => {
        const bIdx = idx as Beat3Index;
        const isActive = state.started && state.activeBeat === bIdx;
        const isDone = state.completedBeats.has(bIdx);
        btn.classList.toggle('is-active', isActive);
        btn.classList.toggle('is-done', isDone && !isActive);
        btn.classList.toggle('is-interactive', isActive && state.interactive);
        btn.setAttribute('aria-current', isActive ? 'step' : 'false');
      });

      muteBtn.classList.toggle('is-muted', state.muted);
      volOnIcon.style.display = state.muted ? 'none' : 'block';
      volOffIcon.style.display = state.muted ? 'block' : 'none';
      muteBtn.setAttribute('aria-label', state.muted ? 'Unmute narration' : 'Mute narration');
    },
    setSpeaking(speaking) {
      if (!speakingBars.isConnected) {
        shell.captionBadgeEl.appendChild(speakingBars);
      }
      speakingBars.classList.toggle('is-speaking', speaking);
    },
    destroy() {
      appEl?.classList.remove('is-prestart');
      speakingBars.remove();
      bar.remove();
      shell.captionDockEl.classList.remove('ch3-caption-dock');
      shell.stageFrameEl.classList.remove('ch3-stage-frame');
      styleEl.remove();
    },
  };
}
