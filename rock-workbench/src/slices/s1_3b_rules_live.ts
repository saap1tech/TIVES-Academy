import gsap from 'gsap';
import { apiUrl, playerLocale } from '../api';
import { THEME } from '../theme';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import {
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
} from '../data/complexDatasets';
import {
  CLOSING_CAPTION,
  RULE_CHALLENGE_STEPS,
  type BakedBoundary,
  type RuleChallengeStep,
} from '../data/ruleChallengePlots';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

type BeatPhase = 'waiting' | 'checking' | 'confirming' | 'transitioning' | 'closed';

interface RuleCheckApiResponse {
  spokenText?: string;
  accepted?: boolean;
  drawBoundary?: boolean;
  advance?: boolean;
}

interface AttemptExchange {
  user: string;
  narrator: string;
}

const STUMPED_CLOSING_CAPTION =
  'Easy for your eyes, surprisingly messy to turn into neat rules. This is where AI steps in.';
const REQUEST_TIMEOUT_MS = 12000;

// ── Locked Plot Geometry (exact match to settled Slice 1.1c D: Rulers + Key & 1.3a)
const OX = 490;
const OY = 840;
const PLOT_W = 950;
const PLOT_H = 620;
const X_END = OX + PLOT_W; // 1440
const Y_TOP = OY - PLOT_H; // 220

const mapX = (temp: number) =>
  OX + ((temp - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)) * PLOT_W;
const mapY = (rain: number) =>
  OY - ((rain - RAIN_MIN) / (RAIN_MAX - RAIN_MIN)) * PLOT_H;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function polarToSvg(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const start = polarToSvg(cx, cy, r, startDeg);
  const end = polarToSvg(cx, cy, r, endDeg);
  const sweep = startDeg - endDeg;
  const largeArc = Math.abs(sweep) > 180 ? 1 : 0;
  const sweepFlag = sweep >= 0 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}

function diamondPath(cx: number, cy: number, r: number): string {
  const k = r * 0.28;
  return [
    `M ${cx} ${cy - r}`,
    `Q ${cx + k} ${cy - r + k} ${cx + r} ${cy}`,
    `Q ${cx + r - k} ${cy + k} ${cx} ${cy + r}`,
    `Q ${cx - k} ${cy + r - k} ${cx - r} ${cy}`,
    `Q ${cx - r + k} ${cy - k} ${cx} ${cy - r}`,
    'Z',
  ].join(' ');
}

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const aurora = BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim');
  if (aurora) {
    return aurora.create(underlay, overlay, shell);
  }
  return {
    setInteractive() {},
    destroy() {},
  };
}

function mountScopedStyle(css: string): () => void {
  const existing = document.querySelector<HTMLStyleElement>('style[data-rock-s13b="true"]');
  existing?.remove();
  const style = document.createElement('style');
  style.setAttribute('data-rock-s13b', 'true');
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

/* ────────────────────────────────────────────────────────────────────────────
 * Scoped CSS — Locked Floating Capsule (cqw-scaled to 16:9 stage) + Live States
 * ──────────────────────────────────────────────────────────────────────────── */

const S13B_STYLES = `
.s13b-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  container-type: inline-size;
  font-family: var(--font-ui);
  color: var(--ink);
}

.s13b-overlay *,
.s13b-overlay *::before,
.s13b-overlay *::after {
  box-sizing: border-box;
}

.s13b-dock-anchor {
  position: absolute;
  left: 50.26%;
  top: 90.6%;
  transform: translate(-50%, -50%);
  width: 48.2%;
  pointer-events: none;
}

.s13b-dock {
  pointer-events: auto;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.65cqw;
  background: #ffffff;
  border: 1.5px solid #d8d8e0;
  border-radius: 999px;
  padding: 0.42cqw 0.48cqw 0.42cqw 0.56cqw;
  transition:
    border-color 260ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 280ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-dock.is-turn {
  border-color: #7ce4d6;
  box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.085);
}

.s13b-dock:focus-within {
  border-color: #0d9488;
  box-shadow: 0 0 0 3.5px rgba(13, 148, 136, 0.14);
}

.s13b-steps {
  display: inline-flex;
  align-items: center;
  gap: 0.32cqw;
  flex-shrink: 0;
  pointer-events: none;
  user-select: none;
}

.s13b-step-dot {
  width: 1.56cqw;
  height: 1.56cqw;
  min-width: 22px;
  min-height: 22px;
  border-radius: 999px;
  border: 1.25px solid #eaeaef;
  background: #f5f5f7;
  color: #71717a;
  font-family: var(--font-mono);
  font-size: clamp(10px, 0.68cqw, 13px);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  user-select: none;
  transition:
    background-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 180ms cubic-bezier(0.22, 1, 0.36, 1),
    color 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-step-dot.is-done {
  background: rgba(22, 163, 74, 0.12);
  border-color: rgba(22, 163, 74, 0.38);
  color: #16a34a;
}

.s13b-step-dot.is-active {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
}

.s13b-divider {
  width: 1px;
  height: 1.45cqw;
  min-height: 18px;
  background: #eaeaef;
  flex-shrink: 0;
}

.s13b-form {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.48cqw;
}

.s13b-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: #111114;
  font-family: var(--font-ui);
  font-size: clamp(11.5px, 0.84cqw, 16px);
  font-weight: 500;
  letter-spacing: -0.01em;
  padding: 0.25cqw 0.2cqw;
}

.s13b-input::placeholder {
  color: #a1a1aa;
  font-weight: 400;
}

.s13b-input:disabled {
  opacity: 0.55;
  cursor: default;
}

.s13b-skip {
  appearance: none;
  border: none;
  background: transparent;
  color: #71717a;
  font-family: var(--font-ui);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  padding: 0.32cqw 0.52cqw;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-skip:hover:not(:disabled) {
  color: #111114;
  background: #f5f5f7;
}

.s13b-skip:disabled {
  opacity: 0.4;
  cursor: default;
}

.s13b-submit {
  appearance: none;
  border: 1px solid #eaeaef;
  background: #f5f5f7;
  color: #a1a1aa;
  height: 1.95cqw;
  min-height: 28px;
  padding: 0 0.92cqw;
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: clamp(11px, 0.75cqw, 14px);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.32cqw;
  cursor: default;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    background-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-submit.is-ready {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
  cursor: pointer;
}

.s13b-submit.is-ready:hover {
  background: #27272d;
  border-color: #27272d;
}

.s13b-submit.is-ready:active {
  transform: scale(0.97);
}

@keyframes s13bCheckingPulse {
  0%, 100% { opacity: 0.92; }
  50% { opacity: 0.56; }
}

.s13b-submit.is-checking {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
  cursor: progress;
  animation: s13bCheckingPulse 1.05s ease-in-out infinite;
}

.s13b-closed {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8cqw;
  padding-left: 0.25cqw;
}

.s13b-closed-note {
  font-size: clamp(11px, 0.78cqw, 14.5px);
  font-weight: 500;
  color: #71717a;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-closed-note.is-pulse {
  color: #0d9488;
}

.s13b-closed-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.42cqw;
  flex-shrink: 0;
}

.s13b-restart-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: #71717a;
  font-family: var(--font-ui);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  padding: 0.32cqw 0.54cqw;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  gap: 0.24cqw;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-restart-btn:hover {
  color: #111114;
  background: #f5f5f7;
}

.s13b-continue-btn {
  appearance: none;
  border: 1px solid #111114;
  background: #111114;
  color: #ffffff;
  height: 1.95cqw;
  min-height: 28px;
  padding: 0 0.98cqw;
  border-radius: 999px;
  font-family: var(--font-ui);
  font-size: clamp(11px, 0.75cqw, 14px);
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.32cqw;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    background-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    border-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}

.s13b-continue-btn:hover {
  background: #27272d;
  border-color: #27272d;
}

.s13b-continue-btn:active {
  transform: scale(0.97);
}

.s13b-hidden {
  display: none !important;
}

@keyframes s13bNudge {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

.s13b-nudge {
  animation: s13bNudge 260ms ease;
}

@keyframes s13bRetryPulse {
  0% {
    transform: translateX(0);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.085);
  }
  25% {
    transform: translateX(-3px);
    box-shadow: 0 0 0 5px rgba(13, 148, 136, 0.22);
  }
  58% {
    transform: translateX(3px);
    box-shadow: 0 0 0 4px rgba(13, 148, 136, 0.16);
  }
  82% {
    transform: translateX(-1.5px);
  }
  100% {
    transform: translateX(0);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.085);
  }
}

.s13b-retry-pulse {
  animation: s13bRetryPulse 340ms cubic-bezier(0.22, 1, 0.36, 1);
}
`;

/* ────────────────────────────────────────────────────────────────────────────
 * Boundary Geometry Helpers
 * ──────────────────────────────────────────────────────────────────────────── */

interface BoundaryPaths {
  strokeD: string;
  goodFillD: string;
  poorFillD: string;
  labelX: number;
  labelY: number;
  center?: { x: number; y: number; r: number };
  verticalX?: number;
}

function buildBoundaryPaths(boundary: BakedBoundary): BoundaryPaths {
  if (boundary.kind === 'vertical') {
    const bx = mapX(boundary.temp);
    return {
      strokeD: `M ${bx.toFixed(2)} ${Y_TOP} L ${bx.toFixed(2)} ${OY}`,
      goodFillD: `M ${OX} ${Y_TOP} L ${bx.toFixed(2)} ${Y_TOP} L ${bx.toFixed(2)} ${OY} L ${OX} ${OY} Z`,
      poorFillD: `M ${bx.toFixed(2)} ${Y_TOP} L ${X_END} ${Y_TOP} L ${X_END} ${OY} L ${bx.toFixed(2)} ${OY} Z`,
      labelX: bx,
      labelY: Y_TOP + 46,
      verticalX: bx,
    };
  }

  if (boundary.kind === 'diagonal') {
    const x1 = mapX(boundary.p1.temp);
    const y1 = mapY(boundary.p1.rain);
    const x2 = mapX(boundary.p2.temp);
    const y2 = mapY(boundary.p2.rain);
    return {
      strokeD: `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      goodFillD: `M ${OX} ${Y_TOP} L ${x2.toFixed(2)} ${Y_TOP} L ${x1.toFixed(2)} ${OY} L ${OX} ${OY} Z`,
      poorFillD: `M ${x2.toFixed(2)} ${Y_TOP} L ${X_END} ${Y_TOP} L ${X_END} ${OY} L ${x1.toFixed(2)} ${OY} Z`,
      labelX: (x1 + x2) / 2,
      labelY: (y1 + y2) / 2,
    };
  }

  // Circle boundary
  const cx = mapX(boundary.centerTemp);
  const cy = mapY(boundary.centerRain);
  const r =
    ((boundary.radiusTemp / (TEMP_MAX - TEMP_MIN)) * PLOT_W +
      (boundary.radiusRain / (RAIN_MAX - RAIN_MIN)) * PLOT_H) /
    2;

  const circleD = [
    `M ${cx.toFixed(2)} ${(cy - r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 ${cx.toFixed(2)} ${(cy + r).toFixed(2)}`,
    `A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 1 ${cx.toFixed(2)} ${(cy - r).toFixed(2)}`,
  ].join(' ');

  const plotOuterD = `M ${OX} ${Y_TOP} L ${X_END} ${Y_TOP} L ${X_END} ${OY} L ${OX} ${OY} Z`;

  return {
    strokeD: circleD,
    goodFillD: `${circleD} Z`,
    poorFillD: `${plotOuterD} ${circleD} Z`,
    labelX: cx,
    labelY: cy - r - 28,
    center: { x: cx, y: cy, r },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Floating Capsule UI Controller (Strictly Sequential Progress Indicators)
 * ──────────────────────────────────────────────────────────────────────────── */

interface CapsuleUiController {
  sync(state: {
    step: RuleChallengeStep;
    stepIdx: number;
    phase: BeatPhase;
    completed: Set<number>;
    hasFollowUp: boolean;
  }): void;
  clearInput(): void;
  focusInput(selectAll?: boolean): void;
  pulseRetry(): void;
  destroy(): void;
}

interface CapsuleUiCallbacks {
  onSubmit: (text: string, viaKeyboard: boolean) => void;
  onSkip: () => void;
  onContinue: () => void;
  onRestart: () => void;
  onPointerOverUi: () => void;
}

function createFloatingCapsuleUi(
  overlay: HTMLElement,
  cb: CapsuleUiCallbacks
): CapsuleUiController {
  const anchor = document.createElement('div');
  anchor.className = 's13b-dock-anchor';

  const dock = document.createElement('div');
  dock.className = 's13b-dock';
  dock.addEventListener('pointerenter', cb.onPointerOverUi);

  const stepsWrap = document.createElement('div');
  stepsWrap.className = 's13b-steps';
  stepsWrap.setAttribute('role', 'status');
  stepsWrap.setAttribute('aria-label', 'Step 1 of 4');

  const stepDots: HTMLSpanElement[] = RULE_CHALLENGE_STEPS.map((step) => {
    const dot = document.createElement('span');
    dot.className = 's13b-step-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.textContent = String(step.index);
    stepsWrap.append(dot);
    return dot;
  });

  const divider = document.createElement('div');
  divider.className = 's13b-divider';

  const form = document.createElement('form');
  form.className = 's13b-form';
  form.autocomplete = 'off';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 's13b-input';
  input.setAttribute('aria-label', 'Describe a rule to separate Good from Poor harvests');

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 's13b-skip';
  skipBtn.textContent = 'Skip';
  skipBtn.addEventListener('click', () => cb.onSkip());

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 's13b-submit';
  submitBtn.textContent = 'Check →';

  form.append(input, skipBtn, submitBtn);

  const closedRow = document.createElement('div');
  closedRow.className = 's13b-closed s13b-hidden';

  const DEFAULT_CLOSED_NOTE = '4 / 4 patterns explored';
  const closedNote = document.createElement('span');
  closedNote.className = 's13b-closed-note';
  closedNote.textContent = DEFAULT_CLOSED_NOTE;

  const closedActions = document.createElement('div');
  closedActions.className = 's13b-closed-actions';

  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 's13b-restart-btn';
  restartBtn.title = 'Testing shortcut: restart from Step 1';
  restartBtn.textContent = 'Restart ↺';

  const continueBtn = document.createElement('button');
  continueBtn.type = 'button';
  continueBtn.className = 's13b-continue-btn';
  continueBtn.textContent = 'Continue →';

  let continuePulseTimer: number | null = null;
  const resetContinuePulse = () => {
    if (continuePulseTimer !== null) {
      window.clearTimeout(continuePulseTimer);
      continuePulseTimer = null;
    }
    closedNote.textContent = DEFAULT_CLOSED_NOTE;
    closedNote.classList.remove('is-pulse');
  };

  restartBtn.addEventListener('click', () => {
    resetContinuePulse();
    cb.onRestart();
  });

  continueBtn.addEventListener('click', () => {
    resetContinuePulse();
    closedNote.textContent = 'Next beat coming up →';
    closedNote.classList.add('is-pulse');
    continuePulseTimer = window.setTimeout(() => {
      continuePulseTimer = null;
      closedNote.textContent = DEFAULT_CLOSED_NOTE;
      closedNote.classList.remove('is-pulse');
    }, 2000);
    cb.onContinue();
  });

  closedActions.append(restartBtn, continueBtn);
  closedRow.append(closedNote, closedActions);

  dock.append(stepsWrap, divider, form, closedRow);
  anchor.append(dock);
  overlay.append(anchor);

  let currentPhase: BeatPhase = 'waiting';
  let submitViaKeyboard = false;

  const updateReady = () => {
    const isChecking = currentPhase === 'checking';
    const ready = currentPhase === 'waiting' && input.value.trim().length > 0;
    submitBtn.classList.toggle('is-checking', isChecking);
    submitBtn.classList.toggle('is-ready', !isChecking && ready);
    submitBtn.disabled = isChecking;
  };

  input.addEventListener('input', updateReady);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      submitViaKeyboard = true;
    } else if (e.key === 'Escape') {
      input.blur();
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (currentPhase !== 'waiting') return;
    const text = input.value.trim();
    if (!text) {
      dock.classList.remove('s13b-nudge');
      void dock.offsetWidth;
      dock.classList.add('s13b-nudge');
      input.focus();
      submitViaKeyboard = false;
      return;
    }
    const viaKbd = submitViaKeyboard;
    submitViaKeyboard = false;
    cb.onSubmit(text, viaKbd);
  });

  return {
    sync({ step, stepIdx, phase, completed, hasFollowUp }) {
      currentPhase = phase;
      const isTurn = phase === 'waiting';
      const isChecking = phase === 'checking';
      const isClosed = phase === 'closed';

      dock.classList.toggle('is-turn', isTurn || isChecking);
      form.classList.toggle('s13b-hidden', isClosed);
      closedRow.classList.toggle('s13b-hidden', !isClosed);
      if (!isClosed) {
        resetContinuePulse();
      }

      input.placeholder = hasFollowUp ? 'Reply to continue…' : step.placeholder;
      input.disabled = !isTurn;
      skipBtn.disabled = !isTurn;
      skipBtn.textContent = stepIdx === 3 ? "I'm stumped" : 'Skip';
      submitBtn.textContent = isChecking
        ? 'Checking…'
        : stepIdx === 3
          ? 'Try rule →'
          : 'Check →';

      stepsWrap.setAttribute(
        'aria-label',
        isClosed
          ? 'All 4 rule patterns explored'
          : `Step ${step.index} of ${RULE_CHALLENGE_STEPS.length}: ${step.title}`
      );

      stepDots.forEach((dot, idx) => {
        const isDone =
          completed.has(idx) && (phase === 'confirming' || isClosed || idx !== stepIdx);
        const isActive = !isClosed && !isDone && idx === stepIdx;
        dot.classList.toggle('is-active', isActive);
        dot.classList.toggle('is-done', isDone);
        dot.textContent = isDone ? '✓' : String(idx + 1);
      });

      updateReady();
    },
    clearInput() {
      input.value = '';
      updateReady();
    },
    focusInput(selectAll = false) {
      input.focus();
      if (selectAll && input.value.length > 0) {
        input.select();
      }
    },
    pulseRetry() {
      dock.classList.remove('s13b-retry-pulse');
      void dock.offsetWidth;
      dock.classList.add('s13b-retry-pulse');
    },
    destroy() {
      resetContinuePulse();
      anchor.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Main Slice Renderer — Live LLM Rule Challenge (Beat 1.3b)
 * ──────────────────────────────────────────────────────────────────────────── */

interface SliceHandle {
  replay(): void;
  destroy(): void;
}

function renderLiveRuleChallengeSlice(
  container: HTMLElement,
  setCaption: (text: string) => void,
  shell: WorkbenchShellHooks
): SliceHandle {
  const removeScopedStyle = mountScopedStyle(S13B_STYLES);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${stage.width} ${stage.height}`,
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label':
      'Beat 1.3b: Progressive crop yield rule challenge with live LLM narrator evaluation, Aurora Rim turn cue, and Floating Capsule input',
  });

  const overlay = document.createElement('div');
  overlay.className = 's13b-overlay';

  container.replaceChildren(svg, overlay);

  // Layering: cueUnderlay -> main plot -> cueOverlay
  const cueUnderlay = svgEl('g', { class: 's13b-cue-underlay', 'pointer-events': 'none' }, svg);
  const root = svgEl('g', { class: 's13b-root' }, svg);
  const cueOverlay = svgEl('g', { class: 's13b-cue-overlay', 'pointer-events': 'none' }, svg);

  const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, shell);
  auroraCue.setInteractive(false, true);

  // SVG Defs: crisp clip-path for plot interior (regions & boundary strokes stay inside plot box)
  const defs = svgEl('defs', {}, root);
  const plotClip = svgEl('clipPath', { id: 's13b-plot-clip' }, defs);
  svgEl('rect', { x: OX, y: Y_TOP, width: PLOT_W, height: PLOT_H }, plotClip);

  // Scoped SVG styles
  const svgStyleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  svgStyleEl.textContent = `
    .s13b-root text { user-select: none; -webkit-user-select: none; }
  `;
  root.appendChild(svgStyleEl);

  // Full-stage transparent hit backdrop
  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix', 'pointer-events': 'none' }, root);
  for (let i = 1; i <= 8; i++) {
    for (let j = 1; j <= 5; j++) {
      svgEl(
        'circle',
        {
          cx: (OX + (i / 8.5) * PLOT_W).toFixed(1),
          cy: (OY - (j / 5.5) * PLOT_H).toFixed(1),
          r: 2.2,
          fill: colors.borderStrong,
          opacity: 0.6,
        },
        dotMatrix
      );
    }
  }

  // Soft Region Tint Layer (behind points, clipped cleanly to plot box)
  const regionLayer = svgEl(
    'g',
    { class: 'boundary-regions', 'clip-path': 'url(#s13b-plot-clip)', 'pointer-events': 'none' },
    root
  );

  // Color-accented Tactile Ruler Axes (exact locked D: Rulers + Key)
  const axesGroup = svgEl('g', { class: 'tactile-rulers', 'pointer-events': 'none' }, root);
  svgEl(
    'path',
    {
      d: `M ${OX} ${OY} L ${X_END} ${OY}`,
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    axesGroup
  );
  svgEl(
    'path',
    {
      d: `M ${OX} ${OY} L ${OX} ${Y_TOP}`,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.75,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.75,
    },
    axesGroup
  );
  svgEl(
    'circle',
    {
      cx: OX,
      cy: OY,
      r: 5.5,
      fill: colors.stageBg,
      stroke: colors.textPrimary,
      'stroke-width': 2.5,
    },
    axesGroup
  );

  for (let t = 12; t <= 40; t += 4) {
    const tx = mapX(t);
    const major = t % 8 === 4;
    svgEl(
      'line',
      {
        x1: tx,
        y1: OY,
        x2: tx,
        y2: OY + (major ? 10 : 6),
        stroke: colors.orange,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
    if (major) {
      svgText(
        `${t}°`,
        {
          x: tx,
          y: OY + 32,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        axesGroup
      );
    }
  }
  for (let r = 20; r <= 100; r += 20) {
    const ry = mapY(r);
    const major = r === 20 || r === 60 || r === 100;
    svgEl(
      'line',
      {
        x1: OX - (major ? 10 : 6),
        y1: ry,
        x2: OX,
        y2: ry,
        stroke: colors.cobalt,
        'stroke-opacity': major ? 0.65 : 0.32,
        'stroke-width': 1.75,
        'stroke-linecap': 'round',
      },
      axesGroup
    );
    if (major) {
      svgText(
        `${r}`,
        {
          x: OX - 18,
          y: ry + 5,
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        axesGroup
      );
    }
  }

  svgText(
    'Temperature',
    {
      x: X_END,
      y: OY + 72,
      'text-anchor': 'end',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );
  svgText(
    'Rainfall (mm)',
    {
      x: OX + 46,
      y: Y_TOP - 42,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 23,
      'font-weight': 600,
      'letter-spacing': '-0.02em',
    },
    axesGroup
  );

  // Docked Sun & Rain Emblems
  const sunGroup = svgEl(
    'g',
    { transform: `translate(${X_END + 54}, ${OY}) scale(0.43)` },
    axesGroup
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(234, 88, 12, 0.065)' }, sunGroup);
  svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 52,
      fill: 'none',
      stroke: colors.border,
      'stroke-width': 2,
      'stroke-dasharray': '4 7',
    },
    sunGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(0, 0, 52, 220, 18),
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 3,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    sunGroup
  );
  const sunRays = svgEl('g', { class: 'docked-sun-rays' }, sunGroup);
  for (let i = 0; i < 8; i++) {
    const inner = polarToSvg(0, 0, 27, i * 45);
    const outer = polarToSvg(0, 0, 37, i * 45);
    svgEl(
      'line',
      {
        x1: inner.x.toFixed(1),
        y1: inner.y.toFixed(1),
        x2: outer.x.toFixed(1),
        y2: outer.y.toFixed(1),
        stroke: colors.orange,
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
      },
      sunRays
    );
  }
  svgEl('circle', { cx: 0, cy: 0, r: 18, fill: colors.orange }, sunGroup);

  const rainGroup = svgEl(
    'g',
    { transform: `translate(${OX}, ${Y_TOP - 52}) scale(0.43)` },
    axesGroup
  );
  svgEl('circle', { cx: 0, cy: 0, r: 66, fill: 'rgba(0, 102, 255, 0.06)' }, rainGroup);
  svgEl(
    'ellipse',
    {
      cx: 0,
      cy: 34,
      rx: 28,
      ry: 7,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 1.75,
      'stroke-opacity': 0.25,
    },
    rainGroup
  );
  svgEl(
    'path',
    {
      d: 'M 0 -30 C 0 -30 20 -5 20 8 A 20 20 0 1 1 -20 8 C -20 -5 0 -30 0 -30 Z',
      fill: colors.cobalt,
    },
    rainGroup
  );
  svgEl(
    'path',
    {
      d: 'M -9 7 A 10 10 0 0 0 -2 17',
      fill: 'none',
      stroke: colors.stageBg,
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.65,
    },
    rainGroup
  );

  // Continuous gentle sun rotation
  const sunAngle = { deg: 0 };
  const sunSpin = gsap.to(sunAngle, {
    deg: 360,
    duration: 42,
    repeat: -1,
    ease: 'none',
    onUpdate: () => {
      sunRays.setAttribute('transform', `rotate(${sunAngle.deg.toFixed(2)})`);
    },
  });

  // Top-Right HARVEST Key
  const keyGroup = svgEl('g', { class: 'harvest-key', 'pointer-events': 'none' }, root);
  svgText(
    'HARVEST',
    {
      x: 1502,
      y: 196,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
      'letter-spacing': '0.08em',
    },
    keyGroup
  );

  const keyGoodRow = svgEl('g', { class: 'key-good-row' }, keyGroup);
  svgEl('circle', { cx: 1512, cy: 230, r: 8, fill: colors.green }, keyGoodRow);
  svgText(
    'Good yield',
    {
      x: 1532,
      y: 236,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    keyGoodRow
  );

  const keyPoorRow = svgEl('g', { class: 'key-poor-row' }, keyGroup);
  svgEl('path', { d: diamondPath(1512, 268, 9), fill: colors.rose }, keyPoorRow);
  svgText(
    'Poor yield',
    {
      x: 1532,
      y: 274,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 600,
    },
    keyPoorRow
  );

  const keySeasonsText = svgText(
    `${RULE_CHALLENGE_STEPS[0].points.length} seasons`,
    {
      x: 1502,
      y: 312,
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 14.5,
      'font-weight': 500,
    },
    keyGroup
  );

  // Live Hover Projection Crosshairs
  const crosshairsGroup = svgEl(
    'g',
    { class: 'hover-crosshairs', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverLineX = svgEl(
    'line',
    {
      x1: OX,
      y1: OY,
      x2: OX,
      y2: OY,
      stroke: colors.orange,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    crosshairsGroup
  );
  const hoverLineY = svgEl(
    'line',
    {
      x1: OX,
      y1: OY,
      x2: OX,
      y2: OY,
      stroke: colors.cobalt,
      'stroke-width': 2,
      'stroke-dasharray': '4 6',
      'stroke-opacity': 0.55,
    },
    crosshairsGroup
  );

  // Active Step Points Layer
  const pointsGroup = svgEl(
    'g',
    { class: 'dataset-points', 'pointer-events': 'none' },
    root
  );

  // Baked Geometric Boundary Stroke + Annotation Layer
  const boundaryClipGroup = svgEl(
    'g',
    { class: 'boundary-stroke-clipped', 'clip-path': 'url(#s13b-plot-clip)', 'pointer-events': 'none' },
    root
  );
  const boundaryAnnotGroup = svgEl(
    'g',
    { class: 'boundary-annotations', 'pointer-events': 'none' },
    root
  );

  // Sliding Axis Beads
  const beadsGroup = svgEl(
    'g',
    { class: 'hover-beads', opacity: 0, 'pointer-events': 'none' },
    root
  );

  const beadX = svgEl('g', { class: 'bead-x' }, beadsGroup);
  svgEl(
    'circle',
    { cx: 0, cy: OY, r: 7.5, fill: colors.stageBg, stroke: colors.orange, 'stroke-width': 3.25 },
    beadX
  );
  svgEl(
    'rect',
    { x: -37, y: OY + 14, width: 74, height: 26, rx: 13, fill: colors.orange },
    beadX
  );
  const beadXText = svgText(
    '24.0°C',
    {
      x: 0,
      y: OY + 32,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    beadX
  );

  const beadY = svgEl('g', { class: 'bead-y' }, beadsGroup);
  svgEl(
    'circle',
    { cx: OX, cy: 0, r: 7.5, fill: colors.stageBg, stroke: colors.cobalt, 'stroke-width': 3.25 },
    beadY
  );
  svgEl(
    'rect',
    { x: OX - 86, y: -13, width: 70, height: 26, rx: 13, fill: colors.cobalt },
    beadY
  );
  const beadYText = svgText(
    '68mm',
    {
      x: OX - 51,
      y: 5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.mono,
      'font-size': 13,
      'font-weight': 600,
    },
    beadY
  );

  // Top-Layer Historical Hover Marker
  const hoverMarker = svgEl(
    'g',
    { class: 'hover-marker', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const hoverMarkerInner = svgEl('g', { class: 'hover-marker-inner' }, hoverMarker);
  const hoverOuterRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 15.5,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.2,
      'stroke-opacity': 0.48,
    },
    hoverMarkerInner
  );
  const hoverCircle = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 9.8,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 3.2,
    },
    hoverMarkerInner
  );
  const hoverDiamond = svgEl(
    'path',
    {
      d: diamondPath(0, 0, 10.8),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 3.2,
      'stroke-linejoin': 'round',
    },
    hoverMarkerInner
  );

  // Hover Inspection Card
  const tooltip = svgEl(
    'g',
    { class: 'hover-tooltip', opacity: 0, 'pointer-events': 'none' },
    root
  );
  const tipW = 248;
  const tipH = 74;
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: tipW,
      height: tipH,
      rx: 13,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    tooltip
  );
  const tipDot = svgEl('circle', { cx: 22, cy: 25, r: 5.5, fill: colors.green }, tooltip);
  const tipDiamond = svgEl(
    'path',
    { d: diamondPath(22, 25, 6.5), fill: colors.rose },
    tooltip
  );
  const tipOutcome = svgText(
    'Good yield',
    {
      x: 37,
      y: 30,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 18,
      'font-weight': 600,
      'letter-spacing': '-0.015em',
    },
    tooltip
  );
  const tipYear = svgText(
    '2022',
    {
      x: tipW - 16,
      y: 29,
      'text-anchor': 'end',
      fill: colors.textSubtle,
      'font-family': fonts.mono,
      'font-size': 13.5,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl(
    'line',
    {
      x1: 16,
      y1: 42,
      x2: tipW - 16,
      y2: 42,
      stroke: colors.gridLine,
      'stroke-width': 1.25,
    },
    tooltip
  );
  svgEl('circle', { cx: 21, cy: 56, r: 3.5, fill: colors.orange }, tooltip);
  const tipTempText = svgText(
    '24.0 °C',
    {
      x: 32,
      y: 61,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    tooltip
  );
  svgEl('circle', { cx: 132, cy: 56, r: 3.5, fill: colors.cobalt }, tooltip);
  const tipRainText = svgText(
    '68 mm',
    {
      x: 143,
      y: 61,
      fill: colors.textPrimary,
      'font-family': fonts.mono,
      'font-size': 15,
      'font-weight': 500,
    },
    tooltip
  );

  // ── Runtime State
  interface RenderedPoint {
    pt: FarmPoint;
    px: number;
    py: number;
    shapeEl: SVGElement;
  }

  let stepIdx = 0;
  let phase: BeatPhase = 'waiting';
  let destroyed = false;
  let attemptHistory: AttemptExchange[] = [];
  const completedSteps = new Set<number>();
  let renderedPoints: RenderedPoint[] = [];

  let hoveredItem: RenderedPoint | null = null;
  let introTimer: gsap.core.Tween | null = null;
  let autoAdvanceTimer: gsap.core.Tween | null = null;
  let focusTimer: gsap.core.Tween | null = null;
  let transitionTl: gsap.core.Timeline | null = null;
  let boundaryTl: gsap.core.Timeline | null = null;

  let requestSeq = 0;
  let activeRequestCtrl: AbortController | null = null;
  let activeTimeoutId: number | null = null;

  const beadPos = { x: OX, y: OY };
  const tipPos = { x: OX, y: OY };
  const markerPop = { s: 1 };

  const abortPendingCheck = () => {
    requestSeq += 1;
    if (activeTimeoutId !== null) {
      window.clearTimeout(activeTimeoutId);
      activeTimeoutId = null;
    }
    if (activeRequestCtrl) {
      activeRequestCtrl.abort();
      activeRequestCtrl = null;
    }
  };

  // ── Magnetic Hover Inspection
  const syncCrosshairsAndBeads = () => {
    beadX.setAttribute('transform', `translate(${beadPos.x.toFixed(1)}, 0)`);
    beadY.setAttribute('transform', `translate(0, ${beadPos.y.toFixed(1)})`);
    hoverLineX.setAttribute('x1', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('x2', beadPos.x.toFixed(1));
    hoverLineX.setAttribute('y1', OY.toFixed(1));
    hoverLineX.setAttribute('y2', beadPos.y.toFixed(1));
    hoverLineY.setAttribute('x1', OX.toFixed(1));
    hoverLineY.setAttribute('x2', beadPos.x.toFixed(1));
    hoverLineY.setAttribute('y1', beadPos.y.toFixed(1));
    hoverLineY.setAttribute('y2', beadPos.y.toFixed(1));
  };

  const syncTooltip = () => {
    tooltip.setAttribute('transform', `translate(${tipPos.x.toFixed(1)}, ${tipPos.y.toFixed(1)})`);
  };

  const syncMarkerPop = () => {
    hoverMarkerInner.setAttribute('transform', `scale(${markerPop.s.toFixed(3)})`);
  };

  const applyHover = (item: RenderedPoint | null) => {
    if (item === hoveredItem) return;
    const wasHovering = hoveredItem !== null;
    hoveredItem = item;

    if (!item) {
      svg.style.cursor = 'default';
      gsap.killTweensOf([tipPos, markerPop, beadPos]);
      gsap.to([hoverMarker, tooltip, crosshairsGroup, beadsGroup], {
        opacity: 0,
        duration: 0.14,
        overwrite: 'auto',
      });
      gsap.to([keyGoodRow, keyPoorRow], { opacity: 1, duration: 0.16, overwrite: 'auto' });
      return;
    }

    svg.style.cursor = 'pointer';
    const isGood = item.pt.outcome === 'good';

    hoverOuterRing.setAttribute('stroke', isGood ? colors.green : colors.rose);
    hoverCircle.style.display = isGood ? '' : 'none';
    hoverDiamond.style.display = isGood ? 'none' : '';
    hoverMarker.setAttribute(
      'transform',
      `translate(${item.px.toFixed(1)}, ${item.py.toFixed(1)})`
    );

    tipDot.style.display = isGood ? '' : 'none';
    tipDiamond.style.display = isGood ? 'none' : '';
    tipOutcome.textContent = isGood ? 'Good yield' : 'Poor yield';
    tipOutcome.setAttribute('fill', isGood ? colors.green : colors.rose);
    tipYear.textContent = String(item.pt.year);
    tipTempText.textContent = `${item.pt.temp.toFixed(1)} °C`;
    tipRainText.textContent = `${item.pt.rain} mm`;

    const flipLeft = item.px > X_END - tipW - 28;
    const flipBelow = item.py < Y_TOP + tipH + 24;
    const rawTx = flipLeft ? item.px - tipW - 24 : item.px + 24;
    const rawTy = flipBelow ? item.py + 22 : item.py - tipH - 18;
    const tx = clamp(rawTx, OX + 10, X_END - tipW - 10);
    const ty = clamp(rawTy, Y_TOP + 10, OY - tipH - 10);

    beadXText.textContent = `${item.pt.temp.toFixed(1)}°C`;
    beadYText.textContent = `${item.pt.rain}mm`;
    gsap.killTweensOf(beadPos);
    if (!wasHovering) {
      beadPos.x = item.px;
      beadPos.y = item.py;
      syncCrosshairsAndBeads();
    } else {
      gsap.to(beadPos, {
        x: item.px,
        y: item.py,
        duration: 0.15,
        ease: 'power3.out',
        onUpdate: syncCrosshairsAndBeads,
      });
    }

    gsap.killTweensOf(tipPos);
    if (!wasHovering) {
      tipPos.x = tx;
      tipPos.y = ty;
      syncTooltip();
    } else {
      gsap.to(tipPos, {
        x: tx,
        y: ty,
        duration: 0.12,
        ease: 'power3.out',
        onUpdate: syncTooltip,
      });
    }

    gsap.to([hoverMarker, tooltip, crosshairsGroup, beadsGroup], {
      opacity: 1,
      duration: 0.14,
      overwrite: 'auto',
    });

    gsap.killTweensOf(markerPop);
    markerPop.s = 0.84;
    syncMarkerPop();
    gsap.to(markerPop, {
      s: 1,
      duration: 0.18,
      ease: 'back.out(2)',
      onUpdate: syncMarkerPop,
    });

    gsap.to(keyGoodRow, { opacity: isGood ? 1 : 0.42, duration: 0.15, overwrite: 'auto' });
    gsap.to(keyPoorRow, { opacity: isGood ? 0.42 : 1, duration: 0.15, overwrite: 'auto' });
  };

  const clientToSvg = (clientX: number, clientY: number) => {
    const ctm = root.getScreenCTM() ?? svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const local = pt.matrixTransform(ctm.inverse());
    return { x: local.x, y: local.y };
  };

  const onPointerMove = (event: PointerEvent) => {
    if (phase === 'transitioning') {
      applyHover(null);
      return;
    }
    const pos = clientToSvg(event.clientX, event.clientY);
    if (!pos) return;
    const { x, y } = pos;

    if (x < OX - 36 || x > X_END + 36 || y < Y_TOP - 36 || y > OY + 36) {
      applyHover(null);
      return;
    }

    let nearest: RenderedPoint | null = null;
    let bestDistSq = 20 * 20;
    for (const item of renderedPoints) {
      const dx = item.px - x;
      const dy = item.py - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        nearest = item;
      }
    }
    applyHover(nearest);
  };

  const onPointerLeave = () => applyHover(null);
  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);

  // ── Points Rendering & Locked Snappy Random-Order Pop-Out (0.77s) / Pop-In (1.01s)
  const buildPointsDom = (step: RuleChallengeStep): RenderedPoint[] => {
    pointsGroup.replaceChildren();
    const list: RenderedPoint[] = step.points.map((pt) => {
      const px = mapX(pt.temp);
      const py = mapY(pt.rain);
      const posG = svgEl(
        'g',
        { transform: `translate(${px.toFixed(1)}, ${py.toFixed(1)})` },
        pointsGroup
      );
      const shapeEl: SVGElement =
        pt.outcome === 'good'
          ? svgEl(
              'circle',
              {
                cx: 0,
                cy: 0,
                r: 5.7,
                fill: colors.green,
                stroke: colors.stageBg,
                'stroke-width': 1.9,
              },
              posG
            )
          : svgEl(
              'path',
              {
                d: diamondPath(0, 0, 6.5),
                fill: colors.rose,
                stroke: colors.stageBg,
                'stroke-width': 1.9,
                'stroke-linejoin': 'round',
              },
              posG
            );
      return { pt, px, py, shapeEl };
    });
    keySeasonsText.textContent = `${step.points.length} seasons`;
    return list;
  };

  const animatePointsIn = (list: RenderedPoint[]): gsap.core.Timeline => {
    const tl = gsap.timeline();
    if (list.length === 0) return tl;

    const shuffledEls = shuffleArray(list.map((item) => item.shapeEl));
    gsap.set(shuffledEls, { opacity: 0, scale: 0.25, svgOrigin: '0 0' });
    tl.to(
      shuffledEls,
      {
        opacity: 1,
        scale: 1,
        duration: 0.26,
        ease: 'back.out(1.5)',
        stagger: { amount: 0.75 },
      },
      0
    );
    return tl;
  };

  const animatePointsOut = (list: RenderedPoint[]): gsap.core.Timeline => {
    const tl = gsap.timeline();
    if (list.length === 0) return tl;

    const shuffledEls = shuffleArray(list.map((item) => item.shapeEl));
    tl.to(
      shuffledEls,
      {
        opacity: 0,
        scale: 0.25,
        svgOrigin: '0 0',
        duration: 0.22,
        ease: 'power2.in',
        stagger: { amount: 0.55 },
      },
      0
    );
    return tl;
  };

  // ── Boundary Clearing & Ink Precision Cut Draw-In
  const clearBoundary = (immediate = true) => {
    boundaryTl?.kill();
    boundaryTl = null;
    gsap.killTweensOf([regionLayer, boundaryClipGroup, boundaryAnnotGroup]);

    if (immediate) {
      regionLayer.replaceChildren();
      boundaryClipGroup.replaceChildren();
      boundaryAnnotGroup.replaceChildren();
      gsap.set([regionLayer, boundaryClipGroup, boundaryAnnotGroup], { opacity: 1 });
      return;
    }

    gsap.to([regionLayer, boundaryClipGroup, boundaryAnnotGroup], {
      opacity: 0,
      duration: 0.28,
      ease: 'power2.in',
      onComplete: () => {
        regionLayer.replaceChildren();
        boundaryClipGroup.replaceChildren();
        boundaryAnnotGroup.replaceChildren();
        gsap.set([regionLayer, boundaryClipGroup, boundaryAnnotGroup], { opacity: 1 });
      },
    });
  };

  const drawBakedBoundary = (boundary: BakedBoundary): gsap.core.Timeline => {
    clearBoundary(true);

    const geom = buildBoundaryPaths(boundary);
    const tl = gsap.timeline();

    const goodWash = svgEl(
      'path',
      {
        d: geom.goodFillD,
        fill: 'rgba(22, 163, 74, 0.06)',
        opacity: 0,
      },
      regionLayer
    );
    const poorWash = svgEl(
      'path',
      {
        d: geom.poorFillD,
        fill: 'rgba(225, 29, 72, 0.032)',
        'fill-rule': 'evenodd',
        opacity: 0,
      },
      regionLayer
    );

    const strokePath = svgEl(
      'path',
      {
        d: geom.strokeD,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 3.1,
        'stroke-linecap': 'round',
      },
      boundaryClipGroup
    );
    prepStrokeDraw(strokePath);

    const accentDots: SVGElement[] = [];
    if (geom.center) {
      accentDots.push(
        svgEl(
          'circle',
          {
            cx: geom.center.x.toFixed(1),
            cy: geom.center.y.toFixed(1),
            r: 5.5,
            fill: colors.stageBg,
            stroke: colors.textPrimary,
            'stroke-width': 2.6,
            opacity: 0,
          },
          boundaryAnnotGroup
        )
      );
    }
    if (geom.verticalX !== undefined) {
      accentDots.push(
        svgEl(
          'circle',
          {
            cx: geom.verticalX.toFixed(1),
            cy: OY,
            r: 6,
            fill: colors.textPrimary,
            stroke: colors.stageBg,
            'stroke-width': 2.2,
            opacity: 0,
          },
          boundaryAnnotGroup
        )
      );
    }

    const pillW = Math.max(132, Math.ceil(boundary.ruleNotation.length * 9.2 + 34));
    const pillH = 34;
    const clampedLabelX = clamp(geom.labelX, OX + pillW / 2 + 16, X_END - pillW / 2 - 16);
    const clampedLabelY = clamp(geom.labelY, Y_TOP + pillH / 2 + 14, OY - pillH / 2 - 14);

    const tagOuter = svgEl(
      'g',
      {
        class: 'boundary-callout-pos',
        transform: `translate(${clampedLabelX.toFixed(1)}, ${clampedLabelY.toFixed(1)})`,
      },
      boundaryAnnotGroup
    );
    const tagInner = svgEl(
      'g',
      {
        class: 'boundary-callout-inner',
        opacity: 0,
        transform: 'translate(0, 6) scale(0.92)',
      },
      tagOuter
    );
    svgEl(
      'rect',
      {
        x: (-pillW / 2).toFixed(1),
        y: (-pillH / 2).toFixed(1),
        width: pillW.toFixed(1),
        height: pillH,
        rx: pillH / 2,
        fill: colors.textPrimary,
        stroke: colors.stageBg,
        'stroke-width': 3,
        'paint-order': 'stroke',
      },
      tagInner
    );
    svgText(
      boundary.ruleNotation,
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: colors.stageBg,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 600,
      },
      tagInner
    );

    const tagAnim = { dy: 6, s: 0.92 };
    const syncTagTransform = () => {
      tagInner.setAttribute(
        'transform',
        `translate(0, ${tagAnim.dy.toFixed(2)}) scale(${tagAnim.s.toFixed(3)})`
      );
    };

    tl.to(strokePath, { strokeDashoffset: 0, duration: 0.62, ease: 'power3.out' }, 0)
      .to([goodWash, poorWash], { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.14)
      .to(accentDots, { opacity: 1, duration: 0.26, ease: 'power2.out' }, 0.34)
      .to(tagInner, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0.4)
      .to(
        tagAnim,
        {
          dy: 0,
          s: 1,
          duration: 0.34,
          ease: 'back.out(1.6)',
          onUpdate: syncTagTransform,
        },
        0.4
      );

    boundaryTl = tl;
    return tl;
  };

  // ── Sequential Flow & Capsule UI Management
  const cancelPendingFlow = () => {
    abortPendingCheck();
    introTimer?.kill();
    introTimer = null;
    autoAdvanceTimer?.kill();
    autoAdvanceTimer = null;
    focusTimer?.kill();
    focusTimer = null;
    transitionTl?.kill();
    transitionTl = null;
    boundaryTl?.kill();
    boundaryTl = null;
  };

  const syncUi = () => {
    uiCtrl.sync({
      step: RULE_CHALLENGE_STEPS[stepIdx],
      stepIdx,
      phase,
      completed: completedSteps,
      hasFollowUp: attemptHistory.length > 0,
    });
  };

  const goToStep = (
    targetIdx: number,
    options: { animateOut: boolean; focusAfter?: boolean }
  ) => {
    cancelPendingFlow();
    applyHover(null);
    const clampedIdx = clamp(targetIdx, 0, RULE_CHALLENGE_STEPS.length - 1);
    const nextStep = RULE_CHALLENGE_STEPS[clampedIdx];
    attemptHistory = [];

    if (!options.animateOut) {
      stepIdx = clampedIdx;
      phase = 'waiting';
      clearBoundary(true);
      renderedPoints = buildPointsDom(nextStep);
      transitionTl = animatePointsIn(renderedPoints);
      uiCtrl.clearInput();
      syncUi();
      setCaption(nextStep.promptCaption);
      auroraCue.setInteractive(true, false);
      if (options.focusAfter) uiCtrl.focusInput();
      return;
    }

    phase = 'transitioning';
    auroraCue.setInteractive(false, false);
    clearBoundary(false);
    syncUi();

    const outTl = animatePointsOut(renderedPoints);
    outTl.call(() => {
      if (destroyed) return;
      stepIdx = clampedIdx;
      phase = 'waiting';
      renderedPoints = buildPointsDom(nextStep);
      const inTl = animatePointsIn(renderedPoints);
      transitionTl = inTl;
      uiCtrl.clearInput();
      syncUi();
      setCaption(nextStep.promptCaption);
      introTimer = gsap.delayedCall(0.65, () => {
        if (destroyed || phase !== 'waiting') return;
        auroraCue.setInteractive(true, false);
      });
      if (options.focusAfter) {
        focusTimer = gsap.delayedCall(0.16, () => {
          if (!destroyed && phase === 'waiting') uiCtrl.focusInput();
        });
      }
    });
    transitionTl = outTl;
  };

  const enterClosedState = (closingText: string) => {
    cancelPendingFlow();
    applyHover(null);
    clearBoundary(false);
    attemptHistory = [];
    phase = 'closed';
    auroraCue.setInteractive(false, false);
    setCaption(closingText);
    syncUi();
  };

  const acceptAndAdvanceStep = (
    step: RuleChallengeStep,
    spokenText: string,
    drawBoundary: boolean,
    viaKeyboard: boolean
  ) => {
    if (stepIdx === 3 || !step.boundary) {
      completedSteps.add(stepIdx);
      enterClosedState(spokenText || CLOSING_CAPTION);
      return;
    }

    applyHover(null);
    phase = 'confirming';
    completedSteps.add(stepIdx);
    auroraCue.setInteractive(false, false);
    setCaption(spokenText || step.confirmCaption);

    const drawDuration = drawBoundary ? drawBakedBoundary(step.boundary).duration() : 0;
    syncUi();

    // Give ~2.0s comfortable reading pause after the boundary settles
    const advanceDelaySec = Math.max(2.15, drawDuration + 1.65);
    autoAdvanceTimer = gsap.delayedCall(advanceDelaySec, () => {
      if (destroyed) return;
      goToStep(stepIdx + 1, { animateOut: true, focusAfter: viaKeyboard });
    });
  };

  const requestLiveRuleCheck = async (
    step: RuleChallengeStep,
    userRule: string,
    viaKeyboard: boolean
  ) => {
    abortPendingCheck();
    const mySeq = requestSeq;
    const ctrl = new AbortController();
    activeRequestCtrl = ctrl;

    activeTimeoutId = window.setTimeout(() => {
      ctrl.abort();
    }, REQUEST_TIMEOUT_MS);

    const attemptNumber = attemptHistory.length + 1;
    const historySnapshot = attemptHistory.map((turn) => ({ ...turn }));

    const payload = {
      unitId: 'neural-networks-from-farms',
      chapterId: 'rock-chapter-1',
      partId: 'rock-farm-problem',
      locale: playerLocale(),
      courseId: 'neural-networks-from-farms',
      lessonId: 'rock-farm-problem',
      beatId: 'beat-1.3b',
      beatTitle: 'Beat 1.3 — Rule Challenge',
      trigger: 'milestone' as const,
      reactionStyle: 'rule-check' as const,
      stepId: step.id,
      stepIndex: step.index,
      userRule,
      attemptNumber,
      attemptHistory: historySnapshot,
      sceneState: {
        stepId: step.id,
        stepIndex: step.index,
        stepTitle: step.title,
        userRule,
        attemptCount: attemptNumber,
        attemptNumber,
        attemptHistory: historySnapshot,
      },
    };

    try {
      const res = await fetch(apiUrl('/api/tutor/react'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = (await res.json()) as RuleCheckApiResponse;
      if (destroyed || mySeq !== requestSeq || phase !== 'checking') return;

      const spokenText = typeof data.spokenText === 'string' ? data.spokenText.trim() : '';

      if (stepIdx === 3) {
        completedSteps.add(stepIdx);
        enterClosedState(spokenText || STUMPED_CLOSING_CAPTION);
        return;
      }

      const accepted = Boolean(data.accepted);
      const advance = Boolean(data.advance);
      const drawBoundary =
        typeof data.drawBoundary === 'boolean' ? data.drawBoundary : accepted;

      if (advance) {
        attemptHistory = [];
        acceptAndAdvanceStep(step, spokenText || step.confirmCaption, drawBoundary, viaKeyboard);
        return;
      }

      // Clarifying follow-up: record exchange, clear input for quick natural reply, keep Aurora Rim active & refocus
      const followUpText =
        spokenText ||
        'Look closely at how the green and red yields separate across the plot — how would you describe that line?';
      attemptHistory.push({ user: userRule, narrator: followUpText });
      uiCtrl.clearInput();
      phase = 'waiting';
      syncUi();
      setCaption(followUpText);
      uiCtrl.pulseRetry();
      uiCtrl.focusInput(false);
    } catch (err) {
      if (destroyed || mySeq !== requestSeq || phase !== 'checking') return;
      console.warn('[1.3b] Live rule check unavailable, falling back gracefully:', err);

      if (stepIdx === 3) {
        completedSteps.add(stepIdx);
        enterClosedState(STUMPED_CLOSING_CAPTION);
        return;
      }

      // Graceful offline fallback: draw boundary + confirm + advance so UI never hangs
      acceptAndAdvanceStep(step, step.confirmCaption, true, viaKeyboard);
    } finally {
      if (activeTimeoutId !== null) {
        window.clearTimeout(activeTimeoutId);
        activeTimeoutId = null;
      }
      if (activeRequestCtrl === ctrl) {
        activeRequestCtrl = null;
      }
    }
  };

  const handleSubmit = (text: string, viaKeyboard: boolean) => {
    if (phase !== 'waiting') return;
    const step = RULE_CHALLENGE_STEPS[stepIdx];
    phase = 'checking';
    syncUi();
    void requestLiveRuleCheck(step, text, viaKeyboard);
  };

  const handleSkip = () => {
    if (phase !== 'waiting') return;
    if (stepIdx === 3) {
      completedSteps.add(stepIdx);
      enterClosedState(STUMPED_CLOSING_CAPTION);
      return;
    }
    goToStep(stepIdx + 1, { animateOut: true, focusAfter: false });
  };

  const handleContinue = () => {
    // End of Slice 1.3b; parent story runtime will advance to the next beat.
  };

  const handleRestart = () => {
    completedSteps.clear();
    goToStep(0, { animateOut: true, focusAfter: false });
  };

  const uiCtrl = createFloatingCapsuleUi(overlay, {
    onSubmit: handleSubmit,
    onSkip: handleSkip,
    onContinue: handleContinue,
    onRestart: handleRestart,
    onPointerOverUi: () => applyHover(null),
  });

  const startFromBeginning = () => {
    cancelPendingFlow();
    applyHover(null);
    completedSteps.clear();
    clearBoundary(true);
    stepIdx = 0;
    attemptHistory = [];
    phase = 'waiting';
    auroraCue.setInteractive(false, true);

    const firstStep = RULE_CHALLENGE_STEPS[0];
    renderedPoints = buildPointsDom(firstStep);
    transitionTl = animatePointsIn(renderedPoints);
    uiCtrl.clearInput();
    syncUi();
    setCaption(firstStep.promptCaption);

    introTimer = gsap.delayedCall(0.75, () => {
      if (destroyed || phase !== 'waiting') return;
      auroraCue.setInteractive(true, false);
    });
  };

  startFromBeginning();

  return {
    replay() {
      startFromBeginning();
    },
    destroy() {
      destroyed = true;
      cancelPendingFlow();
      sunSpin.kill();
      gsap.killTweensOf([
        sunAngle,
        beadPos,
        tipPos,
        markerPop,
        hoverMarker,
        tooltip,
        crosshairsGroup,
        beadsGroup,
        keyGoodRow,
        keyPoorRow,
        regionLayer,
        boundaryClipGroup,
        boundaryAnnotGroup,
      ]);
      auroraCue.destroy();
      uiCtrl.destroy();
      svg.removeEventListener('pointermove', onPointerMove);
      svg.removeEventListener('pointerleave', onPointerLeave);
      svg.style.cursor = 'default';
      removeScopedStyle();
      svg.remove();
      overlay.remove();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Slice Definition — 1.3b Beat 1.3 Live LLM Rule Evaluation
 * ──────────────────────────────────────────────────────────────────────────── */

export const s1_3b_rules_live: SliceDefinition = {
  id: '1.3b',
  code: '1.3b',
  title: 'Beat 1.3b — Live Rule Challenge',
  narration: RULE_CHALLENGE_STEPS[0].promptCaption,
  defaultVariant: 'live',
  variants: [{ id: 'live', label: 'Live LLM Rule Check' }],
  mount(container, options): SliceInstance {
    const handle = renderLiveRuleChallengeSlice(
      container,
      options.setCaption,
      options.shell
    );

    return {
      replay() {
        handle.replay();
      },
      setVariant() {
        // Single locked Floating Capsule + Live LLM variant
      },
      destroy() {
        handle.destroy();
      },
    };
  },
};
