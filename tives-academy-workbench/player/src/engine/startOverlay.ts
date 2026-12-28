import { svgEl } from './svg';

export interface StartOverlayOptions {
  kicker: string;
  buttonLabel: string;
  subtitle?: string;
  onStart: () => void;
}

export interface StartOverlayHandle {
  el: HTMLElement;
  hide(): void;
  show(): void;
  destroy(): void;
}

const START_OVERLAY_CSS = `
.ta-start-screen {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1cqw;
  background: var(--start-overlay-bg);
  pointer-events: auto;
  z-index: 8;
  transition:
    opacity 280ms var(--ease-default),
    visibility 280ms var(--ease-default);
}

.ta-start-screen.is-hidden {
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
}

.ta-start-kicker {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--subtle);
}

.ta-start-btn {
  appearance: none;
  border: 1px solid var(--ink);
  background: var(--ink);
  color: var(--bg);
  font-family: var(--font-ui);
  font-size: clamp(14px, 1.05cqw, 19px);
  font-weight: 600;
  letter-spacing: -0.015em;
  padding: clamp(11px, 0.88cqw, 16px) clamp(22px, 1.8cqw, 34px);
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.65cqw;
  cursor: pointer;
  box-shadow: 0 10px 26px -14px rgba(17, 17, 20, 0.42);
  transition:
    transform 200ms var(--ease-default),
    box-shadow 220ms var(--ease-default),
    opacity 160ms var(--ease-default);
}

.ta-start-btn:hover {
  opacity: 0.9;
  transform: translateY(-2px);
  box-shadow: 0 16px 34px -14px rgba(17, 17, 20, 0.45);
}

.ta-start-btn:active {
  transform: translateY(0) scale(0.985);
}

.ta-start-btn:focus-visible {
  outline: 2px solid var(--cobalt);
  outline-offset: 3px;
}

.ta-start-btn svg {
  width: clamp(13px, 0.92cqw, 17px);
  height: clamp(13px, 0.92cqw, 17px);
  fill: currentColor;
  display: block;
}

.ta-start-sub {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  color: var(--muted);
  letter-spacing: -0.01em;
}
`;

function ensureStyle(): void {
  if (document.querySelector('style[data-ta-start-overlay="true"]')) return;
  const el = document.createElement('style');
  el.setAttribute('data-ta-start-overlay', 'true');
  el.textContent = START_OVERLAY_CSS;
  document.head.appendChild(el);
}

/**
 * Gallery Minimal pre-start screen mounted inside a Part's overlay container.
 * Unlocks browser audio cleanly via user click gesture before starting playback.
 */
export function createStartOverlay(
  parent: HTMLElement,
  opts: StartOverlayOptions
): StartOverlayHandle {
  ensureStyle();

  const screen = document.createElement('div');
  screen.className = 'ta-start-screen';

  const kicker = document.createElement('div');
  kicker.className = 'ta-start-kicker';
  kicker.textContent = opts.kicker;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ta-start-btn';

  const playSvg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svgEl('path', { d: 'M 7 5.2 L 19.2 12 L 7 18.8 Z' }, playSvg);

  const label = document.createElement('span');
  label.textContent = opts.buttonLabel;
  btn.append(playSvg, label);

  btn.addEventListener('click', () => {
    opts.onStart();
  });

  screen.append(kicker, btn);

  if (opts.subtitle) {
    const sub = document.createElement('div');
    sub.className = 'ta-start-sub';
    sub.textContent = opts.subtitle;
    screen.append(sub);
  }

  parent.appendChild(screen);

  return {
    el: screen,
    hide() {
      screen.classList.add('is-hidden');
    },
    show() {
      screen.classList.remove('is-hidden');
    },
    destroy() {
      screen.remove();
    },
  };
}
