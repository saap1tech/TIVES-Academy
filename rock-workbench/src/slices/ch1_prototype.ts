import gsap from 'gsap';
import chapter1Script from '../../../rock-content/chapter-01.json';
import { apiUrl, playerLocale } from '../api';
import { NarratorAudioEngine } from '../audio/narratorAudio';
import { ATOLL_TEST_FARMS, type AtollTestFarm } from '../data/atollTestFarms';
import {
  COMPLEX_DATASETS,
  RAIN_MAX,
  RAIN_MIN,
  TEMP_MAX,
  TEMP_MIN,
  type FarmPoint,
  type YieldOutcome,
} from '../data/complexDatasets';
import {
  CLOSING_CAPTION,
  RULE_CHALLENGE_STEPS,
  type BakedBoundary,
  type RuleChallengeStep,
} from '../data/ruleChallengePlots';
import { prepStrokeDraw, svgEl, svgText } from '../svg';
import { THEME } from '../theme';
import {
  createChapterTransport,
  type BeatIndex,
  type BeatMeta,
} from './ch1_transport';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { colors, fonts, stage } = THEME;

// ── Single Source of Truth from content/chapter-01.json
interface ScriptCue {
  id: string;
  text?: string;
  pauseAfterMs?: number;
}

const CUE_MAP = new Map<string, ScriptCue>();
for (const beat of chapter1Script.beats) {
  for (const cue of beat.cues as ScriptCue[]) {
    CUE_MAP.set(cue.id, cue);
  }
}

function getCueText(id: string, fallback = ''): string {
  return CUE_MAP.get(id)?.text ?? fallback;
}

function getCuePauseMs(id: string, fallback = 2000): number {
  const val = CUE_MAP.get(id)?.pauseAfterMs;
  return typeof val === 'number' && val > 0 ? val : fallback;
}

const TRANSPORT_BEATS: BeatMeta[] = [
  { index: 0, code: '1.1', title: chapter1Script.beats[0]?.title ?? 'The Setting' },
  { index: 1, code: '1.2', title: chapter1Script.beats[1]?.title ?? 'Your Turn' },
  { index: 2, code: '1.3', title: chapter1Script.beats[2]?.title ?? 'Try Writing the Rule' },
];

type RuleStepOutcome = 'solved' | 'assisted' | 'skipped';

const BRIDGE_CUE_ID = '1.3-bridge';

function resolveB13StepCueId(
  stepIdx: number,
  prevOutcome: RuleStepOutcome | null
): string {
  if (stepIdx === 0) return '1.3-step-1-vertical';
  if (stepIdx === 1) {
    if (prevOutcome === 'assisted') return '1.3-step-2-diagonal-assisted';
    if (prevOutcome === 'skipped') return '1.3-step-2-diagonal-skipped';
    return '1.3-step-2-diagonal';
  }
  if (stepIdx === 2) {
    if (prevOutcome === 'assisted') return '1.3-step-3-circle-assisted';
    if (prevOutcome === 'skipped') return '1.3-step-3-circle-skipped';
    return '1.3-step-3-circle';
  }
  return '1.3-step-4-complex';
}

// ── Locked Stage Geometry (matches 1.1b Variant D, 1.1c, 1.2a/b, 1.3a/b)
const OX = 490;
const OY = 840;
const PLOT_W = 950;
const PLOT_H = 620;
const X_END = OX + PLOT_W; // 1440
const Y_TOP = OY - PLOT_H; // 220

const PASSIVE_DOTS_OPACITY = 1.0;
const ACTIVE_DOTS_OPACITY = 0.4;
const MIN_REVEAL_SETTLE_MS = 480;
const RULE_REQUEST_TIMEOUT_MS = 12000;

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

function checkPath(cx: number, cy: number, s: number): string {
  return `M ${(cx - s * 0.55).toFixed(1)} ${(cy + s * 0.02).toFixed(1)} L ${(cx - s * 0.12).toFixed(1)} ${(cy + s * 0.45).toFixed(1)} L ${(cx + s * 0.62).toFixed(1)} ${(cy - s * 0.42).toFixed(1)}`;
}

function crossPath(cx: number, cy: number, s: number): string {
  const d = s * 0.42;
  return `M ${(cx - d).toFixed(1)} ${(cy - d).toFixed(1)} L ${(cx + d).toFixed(1)} ${(cy + d).toFixed(1)} M ${(cx + d).toFixed(1)} ${(cy - d).toFixed(1)} L ${(cx - d).toFixed(1)} ${(cy + d).toFixed(1)}`;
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

function parseFarmTargetId(target: string | undefined): (1 | 2 | 3 | 4) | null {
  if (!target) return null;
  const match = /^farm-([1-4])$/.exec(target.trim());
  if (!match) return null;
  return Number(match[1]) as 1 | 2 | 3 | 4;
}

// ── Boundary Geometry Helper (Beat 1.3)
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

// ── Scoped CSS for Start Overlay + Beat 1.3 Floating Capsule
const CH1_STYLES = `
.ch1-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 3;
  container-type: inline-size;
  font-family: var(--font-ui);
  color: var(--ink);
}

.ch1-overlay *,
.ch1-overlay *::before,
.ch1-overlay *::after {
  box-sizing: border-box;
}

/* Clean Gallery-Minimal Start Overlay */
.ch1-start-screen {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1cqw;
  background: rgba(255, 255, 255, 0.98);
  pointer-events: auto;
  transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-start-screen.is-hidden {
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
}

.ch1-start-kicker {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #a1a1aa;
}

.ch1-start-btn {
  appearance: none;
  border: 1px solid #111114;
  background: #111114;
  color: #ffffff;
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
    transform 200ms cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 220ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 160ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-start-btn:hover {
  background: #232329;
  transform: translateY(-2px);
  box-shadow: 0 16px 34px -14px rgba(17, 17, 20, 0.45);
}

.ch1-start-btn:active {
  transform: translateY(0) scale(0.985);
}

.ch1-start-btn svg {
  width: clamp(13px, 0.92cqw, 17px);
  height: clamp(13px, 0.92cqw, 17px);
  fill: currentColor;
  display: block;
}

.ch1-start-sub {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  color: #71717a;
  letter-spacing: -0.01em;
}

/* Beat 1.3 Locked Floating Capsule */
.ch1-dock-anchor {
  position: absolute;
  left: 50.26%;
  top: 90.6%;
  transform: translate(-50%, -50%);
  width: 48.2%;
  pointer-events: none;
  opacity: 0;
  transition:
    opacity 260ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-dock-anchor.is-visible {
  opacity: 1;
}

.ch1-dock-anchor.is-hidden {
  display: none;
}

.ch1-dock {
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
    box-shadow 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-dock.is-turn {
  border-color: #7ce4d6;
  box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.085);
}

.ch1-dock:focus-within {
  border-color: #0d9488;
  box-shadow: 0 0 0 3.5px rgba(13, 148, 136, 0.14);
}

.ch1-steps {
  display: inline-flex;
  align-items: center;
  gap: 0.32cqw;
  flex-shrink: 0;
  pointer-events: none;
  user-select: none;
}

.ch1-step-dot {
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

.ch1-step-dot.is-done {
  background: rgba(22, 163, 74, 0.12);
  border-color: rgba(22, 163, 74, 0.38);
  color: #16a34a;
}

.ch1-step-dot.is-assisted {
  background: rgba(0, 102, 255, 0.09);
  border-color: rgba(0, 102, 255, 0.34);
  color: #0066ff;
}

.ch1-step-dot.is-skipped {
  background: #f5f5f7;
  border-color: #d8d8e0;
  color: #a1a1aa;
}

.ch1-step-dot.is-active {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
}

.ch1-divider {
  width: 1px;
  height: 1.45cqw;
  min-height: 18px;
  background: #eaeaef;
  flex-shrink: 0;
}

.ch1-form {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.48cqw;
}

.ch1-input {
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

.ch1-input::placeholder {
  color: #a1a1aa;
  font-weight: 400;
}

.ch1-input:disabled {
  opacity: 0.55;
  cursor: default;
}

.ch1-skip {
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

.ch1-skip:hover:not(:disabled) {
  color: #111114;
  background: #f5f5f7;
}

.ch1-skip:disabled {
  opacity: 0.4;
  cursor: default;
}

.ch1-submit {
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

.ch1-submit.is-ready {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
  cursor: pointer;
}

.ch1-submit.is-ready:hover {
  background: #27272d;
  border-color: #27272d;
}

.ch1-submit.is-ready:active {
  transform: scale(0.97);
}

@keyframes ch1CheckingPulse {
  0%, 100% { opacity: 0.92; }
  50% { opacity: 0.56; }
}

.ch1-submit.is-checking {
  background: #111114;
  border-color: #111114;
  color: #ffffff;
  cursor: progress;
  animation: ch1CheckingPulse 1.05s ease-in-out infinite;
}

.ch1-closed {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7cqw;
  padding-left: 0.25cqw;
  min-width: 0;
}

.ch1-closed-note {
  font-size: clamp(11px, 0.78cqw, 14.5px);
  font-weight: 500;
  color: #71717a;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-closed-note.is-complete {
  color: #16a34a;
  font-weight: 600;
}

.ch1-closed-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.42cqw;
  flex-shrink: 0;
}

.ch1-replay-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: #71717a;
  font-family: var(--font-ui);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  padding: 0.32cqw 0.54cqw;
  border-radius: 999px;
  cursor: pointer;
  white-space: nowrap;
  transition:
    color 150ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-replay-btn:hover {
  color: #111114;
  background: #f5f5f7;
}

.ch1-continue-btn {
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
  transition:
    background-color 160ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 120ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch1-continue-btn:hover {
  background: #27272d;
}

.ch1-continue-btn:active {
  transform: scale(0.97);
}

.ch1-start-btn:focus-visible,
.ch1-skip:focus-visible,
.ch1-submit:focus-visible,
.ch1-continue-btn:focus-visible {
  outline: 2.5px solid #0066ff;
  outline-offset: 2.5px;
}

.ch1-hidden {
  display: none !important;
}

@keyframes ch1Nudge {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

.ch1-nudge {
  animation: ch1Nudge 260ms ease;
}

@keyframes ch1RetryPulse {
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
  100% {
    transform: translateX(0);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.085);
  }
}

.ch1-retry-pulse {
  animation: ch1RetryPulse 340ms cubic-bezier(0.22, 1, 0.36, 1);
}
`;

function mountScopedStyle(css: string): () => void {
  const existing = document.querySelector<HTMLStyleElement>('style[data-rock-ch1="true"]');
  existing?.remove();
  const style = document.createElement('style');
  style.setAttribute('data-rock-ch1', 'true');
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

// ── API Types
interface StageAction {
  type: 'highlight' | 'clear_highlight' | 'set_param' | 'run_demo' | 'goto_beat';
  target?: string;
  durationMs?: number;
}

interface DebriefApiResponse {
  spokenText?: string;
  actions?: StageAction[];
  silent?: boolean;
}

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

interface PositionedTestFarm {
  farm: AtollTestFarm;
  px: number;
  py: number;
}

const TEST_FARMS: PositionedTestFarm[] = ATOLL_TEST_FARMS.map((farm) => ({
  farm,
  px: mapX(farm.temp),
  py: mapY(farm.rain),
}));

interface RenderedPoint {
  pt: FarmPoint;
  px: number;
  py: number;
  shapeEl: SVGElement;
  visible: boolean;
}

type Beat12Phase = 'idle' | 'classify' | 'revealed';
type Beat13Phase = 'idle' | 'waiting' | 'checking' | 'confirming' | 'transitioning' | 'closed';

/* ────────────────────────────────────────────────────────────────────────────
 * Continuous Single-Stage Chapter 1 Renderer
 * ──────────────────────────────────────────────────────────────────────────── */

function renderChapter1Prototype(
  container: HTMLElement,
  setCaption: (text: string) => void,
  shell: WorkbenchShellHooks,
  flow?: { autoStart?: boolean; onNextChapter?: () => void }
): SliceInstance {
  const removeScopedStyle = mountScopedStyle(CH1_STYLES);
  const audio = new NarratorAudioEngine();

  const svg = svgEl('svg', {
    viewBox: `0 0 ${stage.width} ${stage.height}`,
    preserveAspectRatio: 'xMidYMid meet',
    role: 'img',
    'aria-label': 'Chapter 1: The Problem — interactive prototype with narration',
  });

  const overlay = document.createElement('div');
  overlay.className = 'ch1-overlay';
  container.replaceChildren(svg, overlay);

  // ── Layer Order: Aurora Rim Underlay -> Unified Stage Root -> Aurora Rim Overlay
  const cueUnderlay = svgEl('g', { class: 'ch1-cue-underlay', 'pointer-events': 'none' }, svg);
  const root = svgEl('g', { class: 'ch1-stage-root' }, svg);
  const cueOverlay = svgEl('g', { class: 'ch1-cue-overlay', 'pointer-events': 'none' }, svg);

  const auroraCue = createAuroraRimController(cueUnderlay, cueOverlay, shell);
  auroraCue.setInteractive(false, true);

  // Scoped SVG hover cursor & keyboard focus-visible rules
  const svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  svgStyle.textContent = `
    .ch1-hit { cursor: pointer; }
    .ch1-disabled { cursor: default; }
    .ch1-ghost-hover:hover .ch1-ghost-bg { fill: #F5F5F7; }
    .ch1-ghost-hover:hover .ch1-ghost-txt { fill: #111114; }
    .ch1-primary-hover:hover .ch1-primary-bg { fill: #26262C; }
    .ch1-svg-btn { outline: none; }
    .ch1-svg-btn:focus { outline: none; }
    .ch1-svg-btn:focus-visible .ch1-kbd-ring { opacity: 1 !important; }
    .ch1-stage-root text { user-select: none; -webkit-user-select: none; }
  `;
  root.appendChild(svgStyle);

  // Shared SVG defs (plot clip + Variant B dotted arc clip)
  const defs = svgEl('defs', {}, root);
  const plotClip = svgEl('clipPath', { id: 'ch1-plot-clip' }, defs);
  svgEl('rect', { x: OX, y: Y_TOP, width: PLOT_W, height: PLOT_H }, plotClip);

  // Full-stage transparent pointer hit backdrop
  svgEl(
    'rect',
    { x: 0, y: 0, width: stage.width, height: stage.height, fill: 'transparent' },
    root
  );

  /* ==========================================================================
   * LAYER A — 2D Tactile Rulers Coordinate Space (Shared across 1.1b -> 1.3)
   * ========================================================================== */
  const spaceLayer = svgEl('g', { class: 'ch1-space-layer' }, root);

  // Whisper-light dot-matrix field
  const dotMatrix = svgEl('g', { class: 'dot-matrix', 'pointer-events': 'none' }, spaceLayer);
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

  // Beat 1.3 Region Wash Layer (behind axes & points, clipped to plot)
  const regionLayer = svgEl(
    'g',
    { class: 'ch1-region-layer', 'clip-path': 'url(#ch1-plot-clip)', 'pointer-events': 'none' },
    spaceLayer
  );

  // Tactile Ruler Axes
  const axesGroup = svgEl('g', { class: 'tactile-rulers', 'pointer-events': 'none' }, spaceLayer);
  const xRuler = svgEl(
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
  const yRuler = svgEl(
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
  const cornerNode = svgEl(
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

  const rulerTicks = svgEl('g', { class: 'ruler-ticks' }, axesGroup);
  const xTickLabels: { x: number; el: SVGTextElement }[] = [];
  const yTickLabels: { y: number; el: SVGTextElement }[] = [];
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
      rulerTicks
    );
    if (major) {
      const lbl = svgText(
        `${t}°`,
        {
          x: tx,
          y: OY + 32,
          'text-anchor': 'middle',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        rulerTicks
      );
      xTickLabels.push({ x: tx, el: lbl });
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
      rulerTicks
    );
    if (major) {
      const lbl = svgText(
        `${r}`,
        {
          x: OX - 18,
          y: ry + 5,
          'text-anchor': 'end',
          fill: colors.textSubtle,
          'font-family': fonts.mono,
          'font-size': 15,
        },
        rulerTicks
      );
      yTickLabels.push({ y: ry, el: lbl });
    }
  }

  const rulerTitles = svgEl('g', { class: 'ruler-titles' }, axesGroup);
  svgText(
    'Temperature (°C)',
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
    rulerTitles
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
    rulerTitles
  );

  // Top-Right HARVEST Key + Season Counter
  const keyGroup = svgEl('g', { class: 'harvest-key', 'pointer-events': 'none' }, spaceLayer);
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

  const keyGoodRow = svgEl(
    'g',
    { class: 'key-good-row', transform: 'translate(1512, 230)' },
    keyGroup
  );
  const keyGoodInner = svgEl('g', { class: 'key-good-inner' }, keyGoodRow);
  const keyGoodRipple = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 8,
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 2.2,
      opacity: 0,
    },
    keyGoodInner
  );
  svgEl('circle', { cx: 0, cy: 0, r: 8, fill: colors.green }, keyGoodInner);
  const keyGoodText = svgText(
    'Good yield',
    {
      x: 20,
      y: 6,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    keyGoodInner
  );

  const keyPoorRow = svgEl(
    'g',
    { class: 'key-poor-row', transform: 'translate(1512, 268)' },
    keyGroup
  );
  const keyPoorInner = svgEl('g', { class: 'key-poor-inner' }, keyPoorRow);
  const keyPoorRipple = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 8,
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 2.2,
      opacity: 0,
    },
    keyPoorInner
  );
  svgEl('path', { d: diamondPath(0, 0, 9), fill: colors.rose }, keyPoorInner);
  const keyPoorText = svgText(
    'Poor yield',
    {
      x: 20,
      y: 6,
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 20,
      'font-weight': 500,
    },
    keyPoorInner
  );

  // Shared Crosshairs (used by 1.1b examples + live hover + 1.2 farm spotlight)
  const crosshairsGroup = svgEl(
    'g',
    { class: 'shared-crosshairs', opacity: 0, 'pointer-events': 'none' },
    spaceLayer
  );
  const crossLineX = svgEl(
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
  const crossLineY = svgEl(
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

  // Unified Dataset Points Layer (shared continuously across 1.1c -> 1.2 -> 1.3!)
  const pointsGroup = svgEl(
    'g',
    { class: 'dataset-points', 'pointer-events': 'none' },
    spaceLayer
  );

  // 1.1b Example Showcase Tags (Farm A / Farm B)
  const exampleLayer = svgEl('g', { class: 'example-farms', 'pointer-events': 'none' }, spaceLayer);
  const fA = { x: mapX(24), y: mapY(68) };
  const fB = { x: mapX(36), y: mapY(18) };

  const fADotWrap = svgEl(
    'g',
    { transform: `translate(${fA.x.toFixed(2)}, ${fA.y.toFixed(2)})` },
    exampleLayer
  );
  const fADot = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 14,
      fill: colors.green,
      stroke: colors.stageBg,
      'stroke-width': 4,
    },
    fADotWrap
  );
  const fATag = svgEl('g', { class: 'farm-a-tag' }, exampleLayer);
  svgText(
    'Good yield',
    {
      x: fA.x + 24,
      y: fA.y + 7,
      fill: colors.green,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    fATag
  );

  const fBDotWrap = svgEl(
    'g',
    { transform: `translate(${fB.x.toFixed(2)}, ${fB.y.toFixed(2)})` },
    exampleLayer
  );
  const fBDot = svgEl(
    'path',
    {
      d: diamondPath(0, 0, 15),
      fill: colors.rose,
      stroke: colors.stageBg,
      'stroke-width': 4,
      'stroke-linejoin': 'round',
    },
    fBDotWrap
  );
  const fBTag = svgEl('g', { class: 'farm-b-tag' }, exampleLayer);
  svgText(
    'Poor yield',
    {
      x: fB.x + 24,
      y: fB.y + 7,
      fill: colors.rose,
      'font-family': fonts.ui,
      'font-size': 21,
      'font-weight': 600,
    },
    fBTag
  );

  // Beat 1.3 Baked Boundary Layers (above points)
  const boundaryClipGroup = svgEl(
    'g',
    { class: 'ch1-boundary-stroke', 'clip-path': 'url(#ch1-plot-clip)', 'pointer-events': 'none' },
    spaceLayer
  );
  const boundaryAnnotGroup = svgEl(
    'g',
    { class: 'ch1-boundary-annot', 'pointer-events': 'none' },
    spaceLayer
  );

  // Shared Sliding Axis Beads
  const beadsGroup = svgEl(
    'g',
    { class: 'shared-beads', opacity: 0, 'pointer-events': 'none' },
    spaceLayer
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

  // Top-Layer Historical Hover Marker (always full 1.0 opacity)
  const hoverMarker = svgEl(
    'g',
    { class: 'hover-marker', opacity: 0, 'pointer-events': 'none' },
    spaceLayer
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

  // Beat 1.2 AI Spotlight Halo (hover uses the single crisp marker focusRing — no duplicate outer halo)
  const spotlightOuter = svgEl(
    'g',
    { class: 'narrator-spotlight', opacity: 0, 'pointer-events': 'none' },
    spaceLayer
  );
  svgEl('circle', { cx: 0, cy: 0, r: 36, fill: 'rgba(0, 102, 255, 0.095)' }, spotlightOuter);
  const spotlightSteadyRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 30,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.2,
      'stroke-opacity': 0.72,
    },
    spotlightOuter
  );
  const spotlightPulseRing = svgEl(
    'circle',
    {
      cx: 0,
      cy: 0,
      r: 28,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.0,
      opacity: 0,
    },
    spotlightOuter
  );

  // Beat 1.2 Markers Layer (uses CSS style.display, never SVG display="none")
  const markersLayer = svgEl('g', { class: 'test-farms-layer' }, spaceLayer);
  markersLayer.style.display = 'none';

  // Beat 1.2 Topmost UI Layer (hover hint pill, solid-black reveal pills, bottom capsule)
  const beat12UiLayer = svgEl('g', { class: 'beat12-ui-layer' }, spaceLayer);

  /* ==========================================================================
   * LAYER B — Beat 1.1 Opener (6 Factors -> Variant B -> Docked Axis Emblems)
   * Rendered above spaceLayer so sunEmblem & rainEmblem glide seamlessly to
   * the axis tips and remain permanently docked for the rest of Chapter 1!
   * ========================================================================== */
  const openerLayer = svgEl('g', { class: 'ch1-opener-layer', 'pointer-events': 'none' }, root);

  // ── 6-Factor Opener Flow Arcs (dissolve out during 1.1a-simplify)
  const openerArcsGroup = svgEl('g', { class: 'opener-extra-arcs' }, openerLayer);
  const extraArcSpecs = [
    // Sunlight (outer top-left) sweeps gracefully above Temperature into Yield
    {
      d: 'M 400 272 C 620 120, 960 220, 1214 498',
      stroke: '#D97706',
      opacity: 0.42,
    },
    // Soil (outer mid-left) routes through the open corridor above Pests into Yield
    {
      d: 'M 364 522 C 480 390, 900 415, 1212 528',
      stroke: '#9A5B32',
      opacity: 0.38,
    },
    // Wind (outer bottom-left) sweeps gracefully below Rainfall into Yield
    {
      d: 'M 372 808 C 620 946, 960 850, 1214 582',
      stroke: '#64748B',
      opacity: 0.42,
    },
    // Pests (inner center) flows straight into Yield
    {
      d: 'M 712 540 C 900 540, 1020 540, 1212 540',
      stroke: '#B45309',
      opacity: 0.45,
    },
    // Opener-position Temperature & Rainfall arcs (before gliding to Variant B)
    {
      d: 'M 796 280 C 965 280, 1045 488, 1212 516',
      stroke: colors.orange,
      opacity: 0.68,
    },
    {
      d: 'M 736 800 C 945 800, 1045 592, 1212 564',
      stroke: colors.cobalt,
      opacity: 0.68,
    },
  ];
  const openerArcs = extraArcSpecs.map((spec) =>
    svgEl(
      'path',
      {
        d: spec.d,
        fill: 'none',
        stroke: spec.stroke,
        'stroke-width': 3.6,
        'stroke-linecap': 'round',
        'stroke-dasharray': '0.1 18',
        'stroke-opacity': spec.opacity,
      },
      openerArcsGroup
    )
  );

  // ── 4 Extra Real-World Environmental Factors (boxless Variant B vector craft)
  const extraFactorsGroup = svgEl('g', { class: 'extra-factors' }, openerLayer);

  const buildExtraFactor = (
    cx: number,
    cy: number,
    title: string,
    _sub: string,
    _accent: string,
    haloFill: string,
    drawGlyph: (g: SVGGElement) => void
  ) => {
    const g = svgEl('g', { class: `factor-${title.toLowerCase()}` }, extraFactorsGroup);
    svgEl('circle', { cx, cy, r: 44, fill: haloFill }, g);
    svgEl(
      'circle',
      {
        cx,
        cy,
        r: 35,
        fill: 'none',
        stroke: colors.border,
        'stroke-width': 1.6,
        'stroke-dasharray': '3 6',
      },
      g
    );
    const glyphG = svgEl('g', { transform: `translate(${cx}, ${cy})` }, g);
    drawGlyph(glyphG);

    svgText(
      title,
      {
        x: cx + 64,
        y: cy + 9,
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 27,
        'font-weight': 600,
        'letter-spacing': '-0.02em',
      },
      g
    );
    return g;
  };

  // 1. Sunlight (outer top-left)
  const factorSunlight = buildExtraFactor(
    218,
    280,
    'Sunlight',
    '8.4 hrs',
    '#D97706',
    'rgba(217, 119, 6, 0.07)',
    (g) => {
      svgEl('circle', { cx: 0, cy: -2, r: 9, fill: '#D97706', 'fill-opacity': 0.88 }, g);
      for (let i = 0; i < 6; i++) {
        const p1 = polarToSvg(0, -2, 14, i * 60 + 15);
        const p2 = polarToSvg(0, -2, 21, i * 60 + 15);
        svgEl(
          'line',
          {
            x1: p1.x.toFixed(1),
            y1: p1.y.toFixed(1),
            x2: p2.x.toFixed(1),
            y2: p2.y.toFixed(1),
            stroke: '#D97706',
            'stroke-width': 2.5,
            'stroke-linecap': 'round',
          },
          g
        );
      }
      svgEl(
        'line',
        {
          x1: -18,
          y1: 16,
          x2: 18,
          y2: 16,
          stroke: '#D97706',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
          'stroke-opacity': 0.5,
        },
        g
      );
    }
  );

  // 2. Soil (outer mid-left)
  const factorSoil = buildExtraFactor(
    218,
    540,
    'Soil',
    'pH 6.4',
    '#9A5B32',
    'rgba(154, 91, 50, 0.075)',
    (g) => {
      svgEl(
        'path',
        {
          d: 'M -19 -6 Q 0 -13 19 -6',
          fill: 'none',
          stroke: '#9A5B32',
          'stroke-width': 2.8,
          'stroke-linecap': 'round',
        },
        g
      );
      svgEl(
        'path',
        {
          d: 'M -16 4 Q 0 -2 16 4',
          fill: 'none',
          stroke: '#9A5B32',
          'stroke-width': 2.4,
          'stroke-linecap': 'round',
          'stroke-opacity': 0.72,
        },
        g
      );
      svgEl(
        'path',
        {
          d: 'M -11 14 Q 0 10 11 14',
          fill: 'none',
          stroke: '#9A5B32',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
          'stroke-opacity': 0.45,
        },
        g
      );
      svgEl('circle', { cx: -6, cy: -13, r: 2.3, fill: '#9A5B32' }, g);
      svgEl('circle', { cx: 8, cy: -14, r: 1.9, fill: '#9A5B32', 'fill-opacity': 0.7 }, g);
    }
  );

  // 3. Wind (outer bottom-left)
  const factorWind = buildExtraFactor(
    218,
    800,
    'Wind',
    '14 km/h',
    '#64748B',
    'rgba(100, 116, 139, 0.075)',
    (g) => {
      svgEl(
        'path',
        {
          d: 'M -19 -4 L 8 -4 A 6 6 0 1 0 3 -14',
          fill: 'none',
          stroke: '#64748B',
          'stroke-width': 2.6,
          'stroke-linecap': 'round',
        },
        g
      );
      svgEl(
        'path',
        {
          d: 'M -16 6 L 14 6 A 5.5 5.5 0 1 1 9 15',
          fill: 'none',
          stroke: '#64748B',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          'stroke-opacity': 0.75,
        },
        g
      );
    }
  );

  // 4. Pests (inner center, aligned cleanly between Temperature & Rainfall)
  const factorPests = buildExtraFactor(
    538,
    540,
    'Pests',
    'Low risk',
    '#B45309',
    'rgba(180, 83, 9, 0.07)',
    (g) => {
      svgEl(
        'ellipse',
        {
          cx: 0,
          cy: 3,
          rx: 10.5,
          ry: 13,
          fill: 'rgba(180, 83, 9, 0.14)',
          stroke: '#B45309',
          'stroke-width': 2.3,
        },
        g
      );
      svgEl('circle', { cx: 0, cy: -12, r: 5, fill: '#B45309' }, g);
      svgEl(
        'line',
        { x1: 0, y1: -8, x2: 0, y2: 16, stroke: '#B45309', 'stroke-width': 2 },
        g
      );
      for (const side of [-1, 1]) {
        for (const ly of [-4, 3, 10]) {
          svgEl(
            'line',
            {
              x1: side * 10,
              y1: ly,
              x2: side * 17,
              y2: ly + 2,
              stroke: '#B45309',
              'stroke-width': 2,
              'stroke-linecap': 'round',
            },
            g
          );
        }
      }
    }
  );

  const extraFactorEls = [factorSunlight, factorSoil, factorPests, factorWind];

  // ── Exact Locked 1.1a Variant B Dotted Flow Arcs + Chevrons
  const variantBFlowGroup = svgEl('g', { class: 'variant-b-flows' }, openerLayer);
  const upperArc = svgEl(
    'path',
    {
      d: 'M 776 382 C 958 382, 1020 510, 1212 522',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-dasharray': '0.1 18',
      'stroke-opacity': 0.78,
    },
    variantBFlowGroup
  );
  const lowerArc = svgEl(
    'path',
    {
      d: 'M 776 698 C 958 698, 1020 570, 1212 558',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 4.5,
      'stroke-linecap': 'round',
      'stroke-dasharray': '0.1 18',
      'stroke-opacity': 0.78,
    },
    variantBFlowGroup
  );
  svgEl(
    'path',
    {
      d: 'M 1218 514 L 1230 523 L 1217 531',
      fill: 'none',
      stroke: colors.orange,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.85,
    },
    variantBFlowGroup
  );
  svgEl(
    'path',
    {
      d: 'M 1217 549 L 1230 557 L 1218 566',
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-opacity': 0.85,
    },
    variantBFlowGroup
  );

  // ── Exact Locked Variant B Sun / Temperature Emblem (drawn at local 0,0; home: 420,374)
  const sunOrigin = { x: 420, y: 374 };
  const sunEmblem = svgEl('g', { class: 'ch1-sun-emblem' }, openerLayer);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 66, fill: 'rgba(234, 88, 12, 0.065)' },
    sunEmblem
  );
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
    sunEmblem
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
    sunEmblem
  );
  const sunRays = svgEl('g', { class: 'ch1-sun-rays' }, sunEmblem);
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
  svgEl('circle', { cx: 0, cy: 0, r: 18, fill: colors.orange }, sunEmblem);

  // Local origin (0,0) = Variant B anchor (516, 374)
  const tempLabelOrigin = { x: 516, y: 374 };
  const tempLabel = svgEl('g', { class: 'ch1-temp-label' }, openerLayer);
  svgText(
    'Temperature',
    {
      x: 0,
      y: 12,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    tempLabel
  );

  // ── Exact Locked Variant B Raindrop / Rainfall Emblem (drawn at local 0,0; home: 420,696)
  const rainOrigin = { x: 420, y: 696 };
  const rainEmblem = svgEl('g', { class: 'ch1-rain-emblem' }, openerLayer);
  svgEl(
    'circle',
    { cx: 0, cy: 0, r: 66, fill: 'rgba(0, 102, 255, 0.06)' },
    rainEmblem
  );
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
    rainEmblem
  );
  svgEl(
    'path',
    {
      d: 'M 0 -30 C 0 -30 20 -5 20 8 A 20 20 0 1 1 -20 8 C -20 -5 0 -30 0 -30 Z',
      fill: colors.cobalt,
    },
    rainEmblem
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
    rainEmblem
  );

  const streakSpecs = [
    { x: -38, y: -24, len: 18 },
    { x: 36, y: -26, len: 16 },
    { x: -30, y: 8, len: 14 },
    { x: 30, y: 6, len: 15 },
  ];
  const rainStreaks = streakSpecs.map((s) =>
    svgEl(
      'line',
      {
        x1: s.x,
        y1: s.y,
        x2: s.x - 5,
        y2: s.y + s.len,
        stroke: colors.cobalt,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.55,
      },
      rainEmblem
    )
  );

  // Local origin (0,0) = Variant B anchor (516, 696)
  const rainLabelOrigin = { x: 516, y: 696 };
  const rainLabel = svgEl('g', { class: 'ch1-rain-label' }, openerLayer);
  svgText(
    'Rainfall',
    {
      x: 0,
      y: 12,
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 36,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    rainLabel
  );

  // ── Exact Locked Variant B Yield Sprout + Semicircular Gauge (drawn at local 0,0; home: 1425,550)
  const yieldOrigin = { x: 1425, y: 550 };
  const yieldGroup = svgEl('g', { class: 'ch1-yield' }, openerLayer);
  const gaugeR = 114;

  svgEl(
    'path',
    {
      d: describeArc(0, 0, gaugeR, 200, -20),
      fill: 'none',
      stroke: colors.gridLine,
      'stroke-width': 8,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(0, 0, gaugeR, 200, 96),
      fill: 'none',
      stroke: colors.rose,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.42,
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: describeArc(0, 0, gaugeR, 84, -20),
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 8,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.88,
    },
    yieldGroup
  );

  const yieldKnobInit = polarToSvg(0, 0, gaugeR, 90);
  const yieldKnob = svgEl(
    'circle',
    {
      cx: yieldKnobInit.x,
      cy: yieldKnobInit.y,
      r: 9,
      fill: colors.stageBg,
      stroke: colors.green,
      'stroke-width': 4,
    },
    yieldGroup
  );

  svgText(
    'Poor',
    {
      x: -122,
      y: 70,
      'text-anchor': 'middle',
      fill: colors.rose,
      'fill-opacity': 0.8,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 500,
    },
    yieldGroup
  );
  svgText(
    'Good',
    {
      x: 122,
      y: 70,
      'text-anchor': 'middle',
      fill: colors.green,
      'font-family': fonts.mono,
      'font-size': 17,
      'font-weight': 600,
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: 'M -50 36 Q 0 26 50 36',
      fill: 'none',
      stroke: colors.borderStrong,
      'stroke-width': 2.5,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: 'M 0 31 L 0 -40',
      fill: 'none',
      stroke: colors.green,
      'stroke-width': 4.2,
      'stroke-linecap': 'round',
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: 'M 0 -8 C -2 -38 -32 -48 -48 -38 C -46 -12 -22 -2 0 -8 Z',
      fill: colors.green,
    },
    yieldGroup
  );
  svgEl(
    'path',
    {
      d: 'M 0 -22 C 2 -56 36 -66 54 -52 C 50 -24 24 -14 0 -22 Z',
      fill: colors.green,
      'fill-opacity': 0.88,
    },
    yieldGroup
  );
  svgText(
    'Yield',
    {
      x: 0,
      y: 106,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 40,
      'font-weight': 600,
      'letter-spacing': '-0.025em',
    },
    yieldGroup
  );

  /* ==========================================================================
   * LAYER C — Beat 1.2 Mystery Markers, Reveal Pills & Bottom Capsule
   * ========================================================================== */
  const markerR = 18;
  const farmNodes = TEST_FARMS.map((tf) => {
    const outer = svgEl(
      'g',
      {
        class: `ch1-marker ch1-svg-btn ch1-hit farm-marker-${tf.farm.id}`,
        transform: `translate(${tf.px.toFixed(1)}, ${tf.py.toFixed(1)})`,
        'data-ui-interactive': 'true',
        role: 'button',
        tabindex: '-1',
        'aria-label': `Farm ${tf.farm.id} (${tf.farm.temp}°C, ${tf.farm.rain} mm)`,
      },
      markersLayer
    );

    svgEl('circle', { cx: 0, cy: 0, r: 28, fill: 'transparent' }, outer);
    const inner = svgEl('g', { class: 'marker-inner' }, outer);

    svgEl(
      'circle',
      {
        class: 'ch1-kbd-ring',
        cx: 0,
        cy: 0,
        r: markerR + 10.5,
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2.8,
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );

    const ripple = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 2.4,
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );
    const focusRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 7,
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2.4,
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );
    const predHalo = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 6,
        fill: 'none',
        stroke: colors.green,
        'stroke-width': 2,
        'stroke-dasharray': '4 4',
        opacity: 0,
        'pointer-events': 'none',
      },
      inner
    );
    const revealRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR + 6.5,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 2.2,
        'pointer-events': 'none',
      },
      inner
    );
    revealRing.style.display = 'none';

    const bodyGroup = svgEl('g', { 'pointer-events': 'none' }, inner);

    const unmarkedGroup = svgEl('g', {}, bodyGroup);
    svgEl('circle', { cx: 0, cy: 0, r: markerR + 3, fill: colors.stageBg }, unmarkedGroup);
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: colors.stageBg,
        stroke: colors.textPrimary,
        'stroke-width': 2.8,
      },
      unmarkedGroup
    );
    svgText(
      '?',
      {
        x: 0,
        y: 7.5,
        'text-anchor': 'middle',
        fill: colors.textPrimary,
        'font-family': fonts.ui,
        'font-size': 22,
        'font-weight': 700,
      },
      unmarkedGroup
    );

    const goodGroup = svgEl('g', {}, bodyGroup);
    goodGroup.style.display = 'none';
    svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: markerR,
        fill: colors.green,
        stroke: colors.stageBg,
        'stroke-width': 3.2,
      },
      goodGroup
    );
    svgEl('circle', { cx: 0, cy: 0, r: 4.5, fill: colors.stageBg }, goodGroup);

    const poorGroup = svgEl('g', {}, bodyGroup);
    poorGroup.style.display = 'none';
    svgEl(
      'path',
      {
        d: diamondPath(0, 0, markerR + 2.8),
        fill: colors.rose,
        stroke: colors.stageBg,
        'stroke-width': 3.2,
        'stroke-linejoin': 'round',
      },
      poorGroup
    );
    svgEl('path', { d: diamondPath(0, 0, 5), fill: colors.stageBg }, poorGroup);

    const indexTag = svgEl(
      'g',
      { transform: `translate(${markerR + 2}, ${markerR - 1})`, 'pointer-events': 'none' },
      inner
    );
    const indexBg = svgEl(
      'rect',
      {
        x: -13,
        y: -10,
        width: 26,
        height: 20,
        rx: 10,
        fill: colors.textPrimary,
        stroke: colors.stageBg,
        'stroke-width': 2,
      },
      indexTag
    );
    svgText(
      String(tf.farm.id),
      {
        x: 0,
        y: 4.5,
        'text-anchor': 'middle',
        fill: colors.stageBg,
        'font-family': fonts.mono,
        'font-size': 11.5,
        'font-weight': 600,
      },
      indexTag
    );

    // Solid-Black Reveal Pill
    const revealPillOuter = svgEl(
      'g',
      {
        transform: `translate(${tf.px.toFixed(1)}, ${tf.py.toFixed(1)})`,
        'pointer-events': 'none',
      },
      beat12UiLayer
    );
    revealPillOuter.style.display = 'none';
    const revealPillInner = svgEl('g', {}, revealPillOuter);
    svgEl(
      'line',
      {
        x1: 0,
        y1: -24,
        x2: 0,
        y2: -36,
        stroke: colors.textPrimary,
        'stroke-width': 1.6,
        'stroke-linecap': 'round',
      },
      revealPillInner
    );
    const pillBox = svgEl('g', { transform: 'translate(0, -53)' }, revealPillInner);
    const pillRect = svgEl(
      'rect',
      { x: -56, y: -17, width: 112, height: 34, rx: 17, fill: colors.textPrimary },
      pillBox
    );
    const pillCheck = svgEl(
      'path',
      {
        d: checkPath(-33, 0, 9.5),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
      pillBox
    );
    const pillCross = svgEl(
      'path',
      {
        d: crossPath(-29, 0, 9.2),
        fill: 'none',
        stroke: colors.stageBg,
        'stroke-width': 2.4,
        'stroke-linecap': 'round',
      },
      pillBox
    );
    pillCross.style.display = 'none';
    const pillLabel = svgText(
      'Correct',
      {
        x: -18,
        y: 5,
        fill: colors.stageBg,
        'font-family': fonts.ui,
        'font-size': 14.5,
        'font-weight': 600,
        'letter-spacing': '-0.01em',
      },
      pillBox
    );

    const anim = { y: 0, sx: 1, sy: 1, opacity: 1 };
    const pillAnim = { y: 12, s: 0.86, opacity: 0 };
    let rippleTween: gsap.core.Tween | null = null;

    const syncAnim = () => {
      inner.setAttribute(
        'transform',
        `translate(0, ${anim.y.toFixed(2)}) scale(${anim.sx.toFixed(3)}, ${anim.sy.toFixed(3)})`
      );
      inner.setAttribute('opacity', anim.opacity.toFixed(3));
    };

    const setShape = (outcome: YieldOutcome | null) => {
      unmarkedGroup.style.display = outcome === null ? '' : 'none';
      goodGroup.style.display = outcome === 'good' ? '' : 'none';
      poorGroup.style.display = outcome === 'poor' ? '' : 'none';
    };

    const pop = (peak = 1.22) => {
      gsap.killTweensOf(anim);
      anim.y = 0;
      anim.opacity = 1;
      anim.sx = peak;
      anim.sy = peak;
      syncAnim();
      gsap.to(anim, {
        sx: 1,
        sy: 1,
        duration: 0.28,
        ease: 'back.out(2.1)',
        onUpdate: syncAnim,
      });
    };

    const pulseRipple = (color: string) => {
      rippleTween?.kill();
      const rp = { r: markerR, opacity: 0.52 };
      ripple.setAttribute('stroke', color);
      rippleTween = gsap.to(rp, {
        r: markerR + 24,
        opacity: 0,
        duration: 0.42,
        ease: 'power2.out',
        onUpdate: () => {
          ripple.setAttribute('r', rp.r.toFixed(1));
          ripple.setAttribute('opacity', rp.opacity.toFixed(3));
        },
      });
    };

    const killTweens = () => {
      gsap.killTweensOf(anim);
      gsap.killTweensOf(pillAnim);
      rippleTween?.kill();
    };

    return {
      tf,
      outer,
      focusRing,
      predHalo,
      revealRing,
      indexBg,
      revealPillOuter,
      revealPillInner,
      pillRect,
      pillCheck,
      pillCross,
      pillLabel,
      anim,
      pillAnim,
      syncAnim,
      setShape,
      pop,
      pulseRipple,
      killTweens,
    };
  });

  // Compact hover hint pill above hovered `?` farm
  const hintPill = svgEl('g', { opacity: 0, 'pointer-events': 'none' }, beat12UiLayer);
  const hintRect = svgEl(
    'rect',
    { x: -64, y: -15, width: 128, height: 30, rx: 15, fill: colors.textPrimary },
    hintPill
  );
  const hintText = svgText(
    'Click → Good',
    {
      x: 0,
      y: 4.5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.ui,
      'font-size': 13,
      'font-weight': 500,
    },
    hintPill
  );

  // Beat 1.2 Bottom-Center Floating Capsule
  const barW = 552;
  const barH = 54;
  const barX = Math.round(OX + PLOT_W / 2 - barW / 2);
  const barY = 958;

  const beat12BarWrap = svgEl(
    'g',
    { class: 'ch1-b12-bar-wrap', transform: `translate(${barX}, ${barY})` },
    beat12UiLayer
  );
  beat12BarWrap.style.display = 'none';
  const beat12Bar = svgEl('g', { 'data-ui-interactive': 'true' }, beat12BarWrap);
  svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: barW,
      height: barH,
      rx: 27,
      fill: colors.stageBg,
      stroke: colors.borderStrong,
      'stroke-width': 1.5,
    },
    beat12Bar
  );

  const barTokens = TEST_FARMS.map((tf, i) => {
    const cx = 36 + i * 52;
    const cy = barH / 2;
    const g = svgEl(
      'g',
      {
        class: 'ch1-svg-btn ch1-hit',
        transform: `translate(${cx}, ${cy})`,
        'data-ui-interactive': 'true',
        role: 'button',
        tabindex: '-1',
        'aria-label': `Farm ${tf.farm.id}`,
      },
      beat12Bar
    );
    svgEl('circle', { cx: 0, cy: 0, r: 22, fill: 'transparent' }, g);
    svgEl(
      'circle',
      {
        class: 'ch1-kbd-ring',
        cx: 0,
        cy: 0,
        r: 20.5,
        fill: 'none',
        stroke: colors.cobalt,
        'stroke-width': 2.5,
        opacity: 0,
        'pointer-events': 'none',
      },
      g
    );
    const emptyCircle = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 15,
        fill: colors.surface,
        stroke: colors.borderStrong,
        'stroke-width': 1.5,
        'stroke-dasharray': '3 3',
      },
      g
    );
    const goodCircle = svgEl(
      'circle',
      { cx: 0, cy: 0, r: 15, fill: colors.green },
      g
    );
    goodCircle.style.display = 'none';
    const poorDiamond = svgEl(
      'path',
      { d: diamondPath(0, 0, 16.5), fill: colors.rose },
      g
    );
    poorDiamond.style.display = 'none';
    const numTxt = svgText(
      String(tf.farm.id),
      {
        x: 0,
        y: 5,
        'text-anchor': 'middle',
        fill: colors.textMuted,
        'font-family': fonts.mono,
        'font-size': 13.5,
        'font-weight': 600,
        'pointer-events': 'none',
      },
      g
    );
    const verdictRing = svgEl(
      'circle',
      {
        cx: 0,
        cy: 0,
        r: 19.5,
        fill: 'none',
        stroke: colors.textPrimary,
        'stroke-width': 1.8,
        'pointer-events': 'none',
      },
      g
    );
    verdictRing.style.display = 'none';

    return {
      tf,
      g,
      emptyCircle,
      goodCircle,
      poorDiamond,
      numTxt,
      verdictRing,
    };
  });

  svgEl(
    'line',
    { x1: 232, y1: 12, x2: 232, y2: barH - 12, stroke: colors.border, 'stroke-width': 1.4 },
    beat12Bar
  );

  const b12SubmitBtn = svgEl(
    'g',
    {
      class: 'ch1-svg-btn ch1-disabled',
      transform: 'translate(248, 8)',
      'data-ui-interactive': 'true',
      role: 'button',
      tabindex: '-1',
      'aria-disabled': 'true',
      'aria-label': 'Classify all 4 farms before submitting (0 of 4 marked)',
    },
    beat12Bar
  );
  svgEl(
    'rect',
    {
      class: 'ch1-kbd-ring',
      x: -3.5,
      y: -3.5,
      width: 299,
      height: 45,
      rx: 22.5,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      opacity: 0,
      'pointer-events': 'none',
    },
    b12SubmitBtn
  );
  const b12SubmitBg = svgEl(
    'rect',
    {
      class: 'ch1-primary-bg',
      x: 0,
      y: 0,
      width: 292,
      height: 38,
      rx: 19,
      fill: colors.surface,
      stroke: colors.border,
      'stroke-width': 1.25,
    },
    b12SubmitBtn
  );
  const b12SubmitTxt = svgText(
    'Click markers (0/4)',
    {
      x: 146,
      y: 24,
      'text-anchor': 'middle',
      fill: colors.textSubtle,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    b12SubmitBtn
  );

  // Post-reveal right controls: Score + quiet Retry + primary Continue →
  const b12RevealedRight = svgEl(
    'g',
    { transform: 'translate(248, 8)', 'data-ui-interactive': 'true' },
    beat12Bar
  );
  b12RevealedRight.style.display = 'none';
  const b12ScoreTxt = svgText(
    '3 / 4 correct',
    {
      x: 48,
      y: 24,
      'text-anchor': 'middle',
      fill: colors.textPrimary,
      'font-family': fonts.ui,
      'font-size': 14.5,
      'font-weight': 700,
    },
    b12RevealedRight
  );

  const b12RetryBtn = svgEl(
    'g',
    {
      class: 'ch1-svg-btn ch1-hit ch1-ghost-hover',
      transform: 'translate(106, 0)',
      'data-ui-interactive': 'true',
      role: 'button',
      tabindex: '-1',
      'aria-label': 'Retry classifying the 4 farms',
    },
    b12RevealedRight
  );
  svgEl(
    'rect',
    {
      class: 'ch1-kbd-ring',
      x: -3.5,
      y: -3.5,
      width: 71,
      height: 45,
      rx: 22.5,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      opacity: 0,
      'pointer-events': 'none',
    },
    b12RetryBtn
  );
  svgEl(
    'rect',
    {
      class: 'ch1-ghost-bg',
      x: 0,
      y: 0,
      width: 64,
      height: 38,
      rx: 19,
      fill: 'transparent',
    },
    b12RetryBtn
  );
  svgText(
    'Retry',
    {
      class: 'ch1-ghost-txt',
      x: 32,
      y: 23.5,
      'text-anchor': 'middle',
      fill: colors.textMuted,
      'font-family': fonts.ui,
      'font-size': 13.5,
      'font-weight': 500,
      'pointer-events': 'none',
    },
    b12RetryBtn
  );

  const b12ContinueBtn = svgEl(
    'g',
    {
      class: 'ch1-svg-btn ch1-hit ch1-primary-hover',
      transform: 'translate(176, 0)',
      'data-ui-interactive': 'true',
      role: 'button',
      tabindex: '-1',
      'aria-label': 'Continue to Try Writing the Rule',
    },
    b12RevealedRight
  );
  svgEl(
    'rect',
    {
      class: 'ch1-kbd-ring',
      x: -3.5,
      y: -3.5,
      width: 123,
      height: 45,
      rx: 22.5,
      fill: 'none',
      stroke: colors.cobalt,
      'stroke-width': 2.5,
      opacity: 0,
      'pointer-events': 'none',
    },
    b12ContinueBtn
  );
  svgEl(
    'rect',
    {
      class: 'ch1-primary-bg',
      x: 0,
      y: 0,
      width: 116,
      height: 38,
      rx: 19,
      fill: colors.textPrimary,
    },
    b12ContinueBtn
  );
  svgText(
    'Continue →',
    {
      x: 58,
      y: 23.5,
      'text-anchor': 'middle',
      fill: colors.stageBg,
      'font-family': fonts.ui,
      'font-size': 14,
      'font-weight': 600,
      'pointer-events': 'none',
    },
    b12ContinueBtn
  );

  /* ==========================================================================
   * LAYER D — HTML Overlays (Start Screen + Beat 1.3 Floating Capsule)
   * ========================================================================== */
  const startScreen = document.createElement('div');
  startScreen.className = 'ch1-start-screen';

  const startKicker = document.createElement('div');
  startKicker.className = 'ch1-start-kicker';
  startKicker.textContent = `Chapter 0${chapter1Script.chapter} · ${chapter1Script.title}`;

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'ch1-start-btn';
  const startPlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  startPlaySvg.setAttribute('viewBox', '0 0 24 24');
  startPlaySvg.setAttribute('aria-hidden', 'true');
  const startPlayPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  startPlayPath.setAttribute('d', 'M 7 5.2 L 19.2 12 L 7 18.8 Z');
  startPlaySvg.appendChild(startPlayPath);
  startBtn.append(startPlaySvg, document.createTextNode('Start Chapter 1'));

  const startSub = document.createElement('div');
  startSub.className = 'ch1-start-sub';
  startSub.textContent = '~2 min · interactive with audio';

  startScreen.append(startKicker, startBtn, startSub);
  overlay.appendChild(startScreen);

  // Beat 1.3 Floating Capsule DOM
  const b13Anchor = document.createElement('div');
  b13Anchor.className = 'ch1-dock-anchor is-hidden';

  const b13Dock = document.createElement('div');
  b13Dock.className = 'ch1-dock';

  const b13StepsWrap = document.createElement('div');
  b13StepsWrap.className = 'ch1-steps';
  b13StepsWrap.setAttribute('role', 'status');

  const b13StepDots: HTMLSpanElement[] = RULE_CHALLENGE_STEPS.map((step) => {
    const dot = document.createElement('span');
    dot.className = 'ch1-step-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.textContent = String(step.index);
    b13StepsWrap.append(dot);
    return dot;
  });

  const b13Divider = document.createElement('div');
  b13Divider.className = 'ch1-divider';

  const b13Form = document.createElement('form');
  b13Form.className = 'ch1-form';
  b13Form.autocomplete = 'off';

  const b13Input = document.createElement('input');
  b13Input.type = 'text';
  b13Input.className = 'ch1-input';
  b13Input.setAttribute('aria-label', 'Describe a rule to separate Good yields from Poor yields');

  const b13SkipBtn = document.createElement('button');
  b13SkipBtn.type = 'button';
  b13SkipBtn.className = 'ch1-skip';
  b13SkipBtn.textContent = 'Skip';

  const b13SubmitBtn = document.createElement('button');
  b13SubmitBtn.type = 'submit';
  b13SubmitBtn.className = 'ch1-submit';
  b13SubmitBtn.textContent = 'Check →';

  b13Form.append(b13Input, b13SkipBtn, b13SubmitBtn);

  const b13ClosedRow = document.createElement('div');
  b13ClosedRow.className = 'ch1-closed ch1-hidden';

  const b13ClosedNote = document.createElement('span');
  b13ClosedNote.className = 'ch1-closed-note';
  b13ClosedNote.textContent = 'Chapter 1 complete';

  const b13ClosedActions = document.createElement('div');
  b13ClosedActions.className = 'ch1-closed-actions';

  const b13ContinueBtn = document.createElement('button');
  b13ContinueBtn.type = 'button';
  b13ContinueBtn.className = 'ch1-continue-btn';
  b13ContinueBtn.textContent = flow?.onNextChapter ? 'Chapter 2 →' : 'Continue →';

  b13ClosedActions.append(b13ContinueBtn);
  b13ClosedRow.append(b13ClosedNote, b13ClosedActions);

  b13Dock.append(b13StepsWrap, b13Divider, b13Form, b13ClosedRow);
  b13Anchor.append(b13Dock);
  overlay.append(b13Anchor);

  /* ==========================================================================
   * RUNTIME STATE, PAUSE-AWARE TIMING & ANIMATION MANAGEMENT
   * ========================================================================== */
  let destroyed = false;
  let started = false;
  let isPaused = false;
  let activeBeat: BeatIndex = 0;
  let turnActive = false;
  let runSeq = 0; // Monotonic guard — incremented on beat jump, replay, or destroy
  const completedBeats = new Set<BeatIndex>();

  // Explicit local-origin SVG transform states (zero GSAP svgOrigin matrix drift across replays/jumps!)
  const sunXf = { x: sunOrigin.x, y: sunOrigin.y, s: 1 };
  const rainXf = { x: rainOrigin.x, y: rainOrigin.y, s: 1 };
  const tempLabelXf = { x: tempLabelOrigin.x, y: tempLabelOrigin.y, s: 1 };
  const rainLabelXf = { x: rainLabelOrigin.x, y: rainLabelOrigin.y, s: 1 };
  const yieldXf = { x: yieldOrigin.x, y: yieldOrigin.y, s: 1 };
  const fADotScale = { s: 0 };
  const fBDotScale = { s: 0 };
  const keyGoodScale = { s: 1 };
  const keyPoorScale = { s: 1 };

  const applyXf = (el: SVGGElement, xf: { x: number; y: number; s: number }) => {
    el.setAttribute(
      'transform',
      `translate(${xf.x.toFixed(2)}, ${xf.y.toFixed(2)}) scale(${xf.s.toFixed(4)})`
    );
  };
  const syncSunXf = () => applyXf(sunEmblem, sunXf);
  const syncRainXf = () => applyXf(rainEmblem, rainXf);
  const syncTempLabelXf = () => applyXf(tempLabel, tempLabelXf);
  const syncRainLabelXf = () => applyXf(rainLabel, rainLabelXf);
  const syncYieldXf = () => applyXf(yieldGroup, yieldXf);
  const syncFADotScale = () => fADot.setAttribute('transform', `scale(${fADotScale.s.toFixed(4)})`);
  const syncFBDotScale = () => fBDot.setAttribute('transform', `scale(${fBDotScale.s.toFixed(4)})`);
  const syncKeyGoodScale = () =>
    keyGoodInner.setAttribute('transform', `scale(${keyGoodScale.s.toFixed(4)})`);
  const syncKeyPoorScale = () =>
    keyPoorInner.setAttribute('transform', `scale(${keyPoorScale.s.toFixed(4)})`);

  // Ambient continuous animations (pause/resume with transport!)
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
  const arcMarch = gsap.to([upperArc, lowerArc, ...openerArcs], {
    strokeDashoffset: -18.1,
    duration: 1.05,
    repeat: -1,
    ease: 'none',
  });

  // Managed choreography timelines/tweens for clean pause/resume & cancellation
  const managedAnims = new Set<gsap.core.Animation>();

  const trackAnim = <T extends gsap.core.Animation>(anim: T): T => {
    managedAnims.add(anim);
    if (isPaused) anim.pause();
    return anim;
  };

  const killManagedAnims = () => {
    for (const anim of managedAnims) {
      anim.kill();
    }
    managedAnims.clear();
  };

  const waitTimeline = (tl: gsap.core.Timeline, myRun: number): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (destroyed || myRun !== runSeq) {
        tl.kill();
        resolve(false);
        return;
      }
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        managedAnims.delete(tl);
        resolve(ok);
      };
      tl.eventCallback('onComplete', () => finish(!destroyed && myRun === runSeq));
      tl.eventCallback('onInterrupt', () => finish(false));
      trackAnim(tl);
    });
  };

  interface PauseableWaitEntry {
    remainingMs: number;
    startedAt: number;
    timeoutId: number | null;
    finish: (ok: boolean) => void;
  }
  const activeWaits = new Set<PauseableWaitEntry>();

  const clearAllWaits = () => {
    for (const w of activeWaits) {
      if (w.timeoutId !== null) window.clearTimeout(w.timeoutId);
      w.finish(false);
    }
    activeWaits.clear();
  };

  const waitPauseable = (ms: number, myRun: number): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (destroyed || myRun !== runSeq) {
        resolve(false);
        return;
      }
      const entry: PauseableWaitEntry = {
        remainingMs: Math.max(0, ms),
        startedAt: performance.now(),
        timeoutId: null,
        finish: (ok: boolean) => {
          activeWaits.delete(entry);
          resolve(ok);
        },
      };
      activeWaits.add(entry);
      if (!isPaused) {
        entry.timeoutId = window.setTimeout(() => {
          entry.timeoutId = null;
          entry.finish(!destroyed && myRun === runSeq);
        }, entry.remainingMs);
      }
    });
  };

  // Active AbortController for network/TTS calls
  let activeApiCtrl: AbortController | null = null;
  let activeApiTimeout: number | null = null;

  const abortPendingApi = () => {
    if (activeApiTimeout !== null) {
      window.clearTimeout(activeApiTimeout);
      activeApiTimeout = null;
    }
    if (activeApiCtrl) {
      activeApiCtrl.abort();
      activeApiCtrl = null;
    }
  };

  // Points & Hover Runtime State
  let renderedPoints: RenderedPoint[] = [];
  let hoverEnabled = false;
  let hoveredItem: RenderedPoint | null = null;
  let hoverPinnedAxes: { px: number; py: number; temp: number; rain: number } | null = null;
  let spotlightAxes: { px: number; py: number; temp: number; rain: number } | null = null;
  let hoveredFarmId: (1 | 2 | 3 | 4) | null = null;

  const beadPos = { x: OX, y: OY };
  const markerPop = { s: 1 };
  const b12BarAnim = { y: 18, opacity: 0 };

  let spotlightFadeTween: gsap.core.Tween | null = null;
  let spotlightPulseTl: gsap.core.Timeline | null = null;
  let spotlightClearTimer: gsap.core.Tween | null = null;

  // Beat 1.2 State
  let b12Phase: Beat12Phase = 'idle';
  const b12Picks: Record<1 | 2 | 3 | 4, YieldOutcome | null> = {
    1: null,
    2: null,
    3: null,
    4: null,
  };
  const b12ClickCounts: Record<1 | 2 | 3 | 4, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let b12TurnStartMs = performance.now();

  // Beat 1.3 State
  let b13Phase: Beat13Phase = 'idle';
  let b13StepIdx = 0;
  let b13AttemptHistory: AttemptExchange[] = [];
  const b13Completed = new Set<number>();
  const b13Outcomes: Record<0 | 1 | 2, RuleStepOutcome | null> = {
    0: null,
    1: null,
    2: null,
  };
  let b13SubmitViaKeyboard = false;
  let b13CompleteAck = false;

  // ── Transport Bar Mount
  const transport = createChapterTransport(shell, TRANSPORT_BEATS, {
    onTogglePlayPause: () => togglePlayPause(),
    onSelectBeat: (beat) => jumpToBeat(beat),
    onToggleMute: () => {
      audio.setMuted(!audio.isMuted());
      syncTransport();
    },
  });

  const unsubSpeaking = audio.onSpeakingChange((speaking) => {
    transport.setSpeaking(speaking);
  });

  const setInteractiveCue = (active: boolean, immediate = false) => {
    turnActive = active;
    auroraCue.setInteractive(active, immediate);
    syncTransport();
  };

  const syncTransport = () => {
    transport.sync({
      activeBeat,
      completedBeats,
      paused: isPaused,
      muted: audio.isMuted(),
      interactive: turnActive,
      started,
      completed: b13Phase === 'closed',
    });
  };

  /* ==========================================================================
   * SHARED VISUAL HELPERS (Crosshairs, Beads, Hover, Points, Boundaries)
   * ========================================================================== */
  const syncTickOcclusion = (beadsVisible: boolean) => {
    for (const t of xTickLabels) {
      const hidden = beadsVisible && Math.abs(beadPos.x - t.x) < 42;
      t.el.setAttribute('opacity', hidden ? '0' : '1');
    }
    for (const t of yTickLabels) {
      const hidden = beadsVisible && Math.abs(beadPos.y - t.y) < 22;
      t.el.setAttribute('opacity', hidden ? '0' : '1');
    }
  };

  const syncCrosshairsAndBeads = () => {
    beadX.setAttribute('transform', `translate(${beadPos.x.toFixed(1)}, 0)`);
    beadY.setAttribute('transform', `translate(0, ${beadPos.y.toFixed(1)})`);
    crossLineX.setAttribute('x1', beadPos.x.toFixed(1));
    crossLineX.setAttribute('x2', beadPos.x.toFixed(1));
    crossLineX.setAttribute('y1', OY.toFixed(1));
    crossLineX.setAttribute('y2', beadPos.y.toFixed(1));
    crossLineY.setAttribute('x1', OX.toFixed(1));
    crossLineY.setAttribute('x2', beadPos.x.toFixed(1));
    crossLineY.setAttribute('y1', beadPos.y.toFixed(1));
    crossLineY.setAttribute('y2', beadPos.y.toFixed(1));
    syncTickOcclusion(true);
  };

  const syncMarkerPop = () => {
    hoverMarkerInner.setAttribute('transform', `scale(${markerPop.s.toFixed(3)})`);
  };

  const syncB12BarAnim = () => {
    beat12Bar.setAttribute('transform', `translate(0, ${b12BarAnim.y.toFixed(1)})`);
    beat12Bar.setAttribute('opacity', b12BarAnim.opacity.toFixed(3));
  };

  const getFallbackPinnedAxes = () => hoverPinnedAxes ?? spotlightAxes;

  const moveAxesTo = (px: number, py: number, temp: number, rain: number, animate: boolean) => {
    beadXText.textContent = `${temp.toFixed(1)}°C`;
    beadYText.textContent = `${rain}mm`;
    gsap.killTweensOf(beadPos);
    if (!animate) {
      beadPos.x = px;
      beadPos.y = py;
      syncCrosshairsAndBeads();
    } else {
      gsap.to(beadPos, {
        x: px,
        y: py,
        duration: 0.15,
        ease: 'power3.out',
        onUpdate: syncCrosshairsAndBeads,
      });
    }
    gsap.to([crosshairsGroup, beadsGroup], { opacity: 1, duration: 0.15, overwrite: 'auto' });
  };

  const restorePinnedOrHideAxes = () => {
    if (hoveredItem) return;
    const pinned = getFallbackPinnedAxes();
    if (pinned) {
      moveAxesTo(pinned.px, pinned.py, pinned.temp, pinned.rain, true);
    } else {
      syncTickOcclusion(false);
      gsap.to([crosshairsGroup, beadsGroup], { opacity: 0, duration: 0.15, overwrite: 'auto' });
    }
  };

  const clearHoverImmediate = () => {
    hoveredItem = null;
    svg.style.cursor = 'default';
    syncTickOcclusion(false);
    gsap.killTweensOf([
      beadPos,
      markerPop,
      hoverMarker,
      crosshairsGroup,
      beadsGroup,
      keyGoodRow,
      keyPoorRow,
    ]);
    gsap.set([hoverMarker, crosshairsGroup, beadsGroup], { opacity: 0 });
    gsap.set([keyGoodRow, keyPoorRow], { opacity: 1 });
    if (activeBeat === 0 && b12Phase === 'idle') {
      gsap.set(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY });
    }
  };

  const applyHistoricalHover = (item: RenderedPoint | null) => {
    if (item === hoveredItem) return;
    const wasHovering = hoveredItem !== null;
    const axesVisible = wasHovering || getFallbackPinnedAxes() !== null;
    hoveredItem = item;

    const isPassive11c = activeBeat === 0;

    if (!item) {
      svg.style.cursor = 'default';
      gsap.killTweensOf([markerPop]);
      if (isPassive11c) {
        gsap.to(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY, duration: 0.16, overwrite: 'auto' });
      }
      gsap.to(hoverMarker, { opacity: 0, duration: 0.14, overwrite: 'auto' });
      gsap.to([keyGoodRow, keyPoorRow], { opacity: 1, duration: 0.16, overwrite: 'auto' });
      restorePinnedOrHideAxes();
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

    moveAxesTo(item.px, item.py, item.pt.temp, item.pt.rain, axesVisible);

    if (isPassive11c) {
      gsap.to(pointsGroup, { opacity: 0.58, duration: 0.15, overwrite: 'auto' });
    }
    gsap.to(hoverMarker, { opacity: 1, duration: 0.14, overwrite: 'auto' });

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

  // Build points into `pointsGroup` with local-origin wrappers so both wave-bloom and random pop-in/out share identical DOM
  const buildPointsDom = (points: readonly FarmPoint[], initiallyVisible = true): RenderedPoint[] => {
    pointsGroup.replaceChildren();
    const list: RenderedPoint[] = points.map((pt) => {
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
      return { pt, px, py, shapeEl, visible: initiallyVisible };
    });
    return list;
  };

  const animatePointsOutRandom = (list: RenderedPoint[]): gsap.core.Timeline => {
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

  const animatePointsInRandom = (list: RenderedPoint[]): gsap.core.Timeline => {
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

  const clearBoundary = (immediate = true) => {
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
      { d: geom.goodFillD, fill: 'rgba(22, 163, 74, 0.06)', opacity: 0 },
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

    tl.to(strokePath, { strokeDashoffset: 0, duration: 0.62, ease: 'power3.out' }, 0)
      .to([goodWash, poorWash], { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.14)
      .to(accentDots, { opacity: 1, duration: 0.26, ease: 'power2.out' }, 0.34);

    if (boundary.kind !== 'circle') {
      const pillW = Math.max(132, Math.ceil(boundary.ruleNotation.length * 9.2 + 34));
      const pillH = 34;
      const clampedX = clamp(geom.labelX, OX + pillW / 2 + 16, X_END - pillW / 2 - 16);
      const clampedY = clamp(geom.labelY, Y_TOP + pillH / 2 + 14, OY - pillH / 2 - 14);

      const tagOuter = svgEl(
        'g',
        { transform: `translate(${clampedX.toFixed(1)}, ${clampedY.toFixed(1)})` },
        boundaryAnnotGroup
      );
      const tagInner = svgEl(
        'g',
        { opacity: 0, transform: 'translate(0, 6) scale(0.92)' },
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
      const syncTag = () => {
        tagInner.setAttribute(
          'transform',
          `translate(0, ${tagAnim.dy.toFixed(2)}) scale(${tagAnim.s.toFixed(3)})`
        );
      };

      tl.to(tagInner, { opacity: 1, duration: 0.24, ease: 'power2.out' }, 0.4).to(
        tagAnim,
        { dy: 0, s: 1, duration: 0.34, ease: 'back.out(1.6)', onUpdate: syncTag },
        0.4
      );
    }

    return tl;
  };

  /* ==========================================================================
   * SPOTLIGHT & BEAT 1.2 INTERACTION CONTROLLERS
   * ========================================================================== */
  const clearSpotlight = (immediate = false) => {
    spotlightClearTimer?.kill();
    spotlightPulseTl?.kill();
    spotlightFadeTween?.kill();
    spotlightAxes = null;

    if (immediate) {
      gsap.set(spotlightOuter, { opacity: 0 });
      gsap.set(spotlightPulseRing, { opacity: 0, attr: { r: 28 } });
      if (!hoveredItem && !hoverPinnedAxes) {
        syncTickOcclusion(false);
        gsap.set([crosshairsGroup, beadsGroup], { opacity: 0 });
      }
      return;
    }

    spotlightFadeTween = gsap.to(spotlightOuter, {
      opacity: 0,
      duration: 0.34,
      ease: 'power2.out',
    });
    gsap.set(spotlightPulseRing, { opacity: 0 });
    restorePinnedOrHideAxes();
  };

  const spotlightFarm = (farmId: 1 | 2 | 3 | 4, durationMs = 5500) => {
    const tf = TEST_FARMS[farmId - 1];
    const node = farmNodes[farmId - 1];
    if (!tf || !node) return;

    spotlightClearTimer?.kill();
    spotlightPulseTl?.kill();
    spotlightFadeTween?.kill();

    spotlightOuter.setAttribute('transform', `translate(${tf.px.toFixed(1)}, ${tf.py.toFixed(1)})`);
    gsap.set(spotlightSteadyRing, { attr: { r: 30 } });

    spotlightFadeTween = gsap.fromTo(
      spotlightOuter,
      { opacity: 0 },
      { opacity: 1, duration: 0.38, ease: 'power2.out' }
    );

    const pulseState = { r: 26, opacity: 0.68 };
    spotlightPulseTl = gsap.timeline({ repeat: -1, repeatDelay: 0.35 });
    spotlightPulseTl.fromTo(
      pulseState,
      { r: 26, opacity: 0.68 },
      {
        r: 52,
        opacity: 0,
        duration: 1.45,
        ease: 'power2.out',
        onUpdate: () => {
          spotlightPulseRing.setAttribute('r', pulseState.r.toFixed(1));
          spotlightPulseRing.setAttribute('opacity', pulseState.opacity.toFixed(3));
        },
      }
    );

    node.pop(1.14);

    const axesVisible = hoveredItem !== null || getFallbackPinnedAxes() !== null;
    spotlightAxes = { px: tf.px, py: tf.py, temp: tf.farm.temp, rain: tf.farm.rain };
    if (!hoveredItem && !hoverPinnedAxes) {
      moveAxesTo(tf.px, tf.py, tf.farm.temp, tf.farm.rain, axesVisible);
    }

    const clampedSec = Math.min(Math.max(durationMs, 2000), 12000) / 1000;
    spotlightClearTimer = gsap.delayedCall(clampedSec, () => {
      clearSpotlight(false);
    });
  };

  const executeStageActions = (actions: StageAction[] | undefined) => {
    if (!Array.isArray(actions) || actions.length === 0) return;
    for (const action of actions) {
      if (!action || typeof action !== 'object') continue;
      if (action.type === 'clear_highlight') {
        clearSpotlight(false);
      } else if (action.type === 'highlight') {
        const farmId = parseFarmTargetId(action.target);
        if (farmId) {
          spotlightFarm(farmId, typeof action.durationMs === 'number' ? action.durationMs : 5500);
        }
      }
    }
  };

  const b12MarkedCount = () =>
    TEST_FARMS.reduce((n, tf) => n + (b12Picks[tf.farm.id] ? 1 : 0), 0);

  const refreshB12Hint = () => {
    if (!hoveredFarmId || b12Phase !== 'classify') {
      gsap.to(hintPill, { opacity: 0, duration: 0.12, overwrite: 'auto' });
      return;
    }
    const tf = TEST_FARMS[hoveredFarmId - 1];
    const pick = b12Picks[hoveredFarmId];
    const label = pick === 'good' ? 'Click → Poor' : 'Click → Good';
    hintText.textContent = label;
    const estW = 122;
    hintRect.setAttribute('x', (-estW / 2).toFixed(1));
    hintRect.setAttribute('width', estW.toFixed(1));
    const clampedHintX = clamp(tf.px, OX + estW / 2 + 8, X_END - estW / 2 - 8);
    const clampedHintY = clamp(tf.py - 46, Y_TOP + 22, OY - 22);
    hintPill.setAttribute(
      'transform',
      `translate(${clampedHintX.toFixed(1)}, ${clampedHintY.toFixed(1)})`
    );
    gsap.to(hintPill, { opacity: 1, duration: 0.14, overwrite: 'auto' });
  };

  const syncB12UI = () => {
    const count = b12MarkedCount();
    const ready = count === 4;
    const revealed = b12Phase === 'revealed';
    const isClassify = b12Phase === 'classify';

    farmNodes.forEach((n) => {
      const id = n.tf.farm.id;
      const pick = b12Picks[id];
      const focused = hoveredFarmId === id && isClassify;
      n.focusRing.setAttribute('opacity', focused ? '1' : '0');
      n.outer.setAttribute(
        'class',
        `ch1-marker ch1-svg-btn ${revealed ? 'ch1-disabled' : 'ch1-hit'} farm-marker-${id}`
      );
      n.outer.setAttribute('tabindex', isClassify ? '0' : '-1');
      n.outer.setAttribute('aria-disabled', isClassify ? 'false' : 'true');

      const coords = `${n.tf.farm.temp}°C, ${n.tf.farm.rain} mm`;
      if (isClassify) {
        const status =
          pick === 'good'
            ? 'marked Good yield. Press Enter or Space to switch to Poor yield.'
            : pick === 'poor'
              ? 'marked Poor yield. Press Enter or Space to switch to Good yield.'
              : 'unmarked. Press Enter or Space to mark Good yield.';
        n.outer.setAttribute('aria-label', `Farm ${id} (${coords}): ${status}`);
      } else {
        const isRight = pick === n.tf.farm.truth;
        const truthLabel = n.tf.farm.truth === 'good' ? 'Good' : 'Poor';
        n.outer.setAttribute(
          'aria-label',
          `Farm ${id} (${coords}): ${isRight ? 'Correct' : 'Wrong'}, actual ${truthLabel} yield.`
        );
      }

      if (!revealed) {
        n.revealRing.style.display = 'none';
        n.revealPillOuter.style.display = 'none';
        n.setShape(pick);
        if (!pick) {
          n.predHalo.setAttribute('opacity', '0');
          n.indexBg.setAttribute('fill', focused ? colors.cobalt : colors.textPrimary);
        } else {
          n.predHalo.setAttribute('stroke', pick === 'good' ? colors.green : colors.rose);
          n.predHalo.setAttribute('opacity', focused ? '0' : '0.5');
          n.indexBg.setAttribute('fill', pick === 'good' ? colors.green : colors.rose);
        }
      } else {
        n.predHalo.setAttribute('opacity', '0');
        n.indexBg.setAttribute('fill', colors.textPrimary);
      }
    });

    barTokens.forEach((t) => {
      const id = t.tf.farm.id;
      const pick = b12Picks[id];
      const shown = revealed ? t.tf.farm.truth : pick;
      t.g.setAttribute('class', `ch1-svg-btn ${revealed ? 'ch1-disabled' : 'ch1-hit'}`);
      t.g.setAttribute('tabindex', isClassify ? '0' : '-1');
      t.g.setAttribute('aria-disabled', isClassify ? 'false' : 'true');
      const tokenStatus = !isClassify
        ? `${t.tf.farm.truth === 'good' ? 'Good' : 'Poor'} yield`
        : pick === 'good'
          ? 'marked Good yield'
          : pick === 'poor'
            ? 'marked Poor yield'
            : 'unmarked';
      t.g.setAttribute('aria-label', `Farm ${id} (${tokenStatus})`);
      t.emptyCircle.style.display = shown ? 'none' : '';
      t.goodCircle.style.display = shown === 'good' ? '' : 'none';
      t.poorDiamond.style.display = shown === 'poor' ? '' : 'none';
      t.numTxt.setAttribute('fill', shown ? colors.stageBg : colors.textMuted);

      if (revealed) {
        const right = pick === t.tf.farm.truth;
        t.verdictRing.style.display = '';
        t.verdictRing.setAttribute('stroke', right ? colors.textPrimary : colors.textMuted);
        t.verdictRing.setAttribute('stroke-dasharray', right ? '' : '3 3');
      } else {
        t.verdictRing.style.display = 'none';
      }
    });

    if (!revealed) {
      b12SubmitBtn.style.display = '';
      b12RevealedRight.style.display = 'none';
      b12RetryBtn.setAttribute('tabindex', '-1');
      b12ContinueBtn.setAttribute('tabindex', '-1');
      if (ready) {
        b12SubmitBtn.setAttribute('class', 'ch1-svg-btn ch1-hit ch1-primary-hover');
        b12SubmitBtn.setAttribute('tabindex', '0');
        b12SubmitBtn.setAttribute('aria-disabled', 'false');
        b12SubmitBtn.setAttribute('aria-label', 'Submit all 4 farm classifications');
        b12SubmitBg.setAttribute('fill', colors.textPrimary);
        b12SubmitBg.setAttribute('stroke', colors.textPrimary);
        b12SubmitTxt.setAttribute('fill', colors.stageBg);
        b12SubmitTxt.textContent = 'Submit all 4 →';
      } else {
        b12SubmitBtn.setAttribute('class', 'ch1-svg-btn ch1-disabled');
        b12SubmitBtn.setAttribute('tabindex', '-1');
        b12SubmitBtn.setAttribute('aria-disabled', 'true');
        b12SubmitBtn.setAttribute(
          'aria-label',
          `Classify all 4 farms before submitting (${count} of 4 marked)`
        );
        b12SubmitBg.setAttribute('fill', colors.surface);
        b12SubmitBg.setAttribute('stroke', colors.border);
        b12SubmitTxt.setAttribute('fill', colors.textSubtle);
        b12SubmitTxt.textContent = `Click markers (${count}/4)`;
      }
    } else {
      const correct = TEST_FARMS.filter((tf) => b12Picks[tf.farm.id] === tf.farm.truth).length;
      b12SubmitBtn.style.display = 'none';
      b12SubmitBtn.setAttribute('tabindex', '-1');
      b12RevealedRight.style.display = '';
      b12RetryBtn.setAttribute('tabindex', '0');
      b12ContinueBtn.setAttribute('tabindex', '0');
      b12ScoreTxt.textContent = `${correct} / 4 correct`;
    }

    refreshB12Hint();
  };

  const setHoveredFarm = (id: (1 | 2 | 3 | 4) | null) => {
    hoveredFarmId = id;
    if (id && b12Phase === 'classify') {
      const tf = TEST_FARMS[id - 1];
      applyHistoricalHover(null);
      const axesVisible = hoveredItem !== null || getFallbackPinnedAxes() !== null;
      hoverPinnedAxes = { px: tf.px, py: tf.py, temp: tf.farm.temp, rain: tf.farm.rain };
      moveAxesTo(tf.px, tf.py, tf.farm.temp, tf.farm.rain, axesVisible);
    } else {
      hoverPinnedAxes = null;
      restorePinnedOrHideAxes();
    }
    syncB12UI();
  };

  const clearBeat12Immediate = () => {
    b12Phase = 'idle';
    hoveredFarmId = null;
    hoverPinnedAxes = null;
    clearSpotlight(true);
    gsap.set(hintPill, { opacity: 0 });
    gsap.set([markersLayer, beat12BarWrap, ...farmNodes.map((n) => n.revealPillOuter)], {
      opacity: 1,
    });
    farmNodes.forEach((n) => {
      n.killTweens();
      n.outer.setAttribute('tabindex', '-1');
      n.revealPillOuter.style.display = 'none';
      n.revealRing.style.display = 'none';
    });
    barTokens.forEach((t) => {
      t.g.setAttribute('tabindex', '-1');
    });
    b12SubmitBtn.setAttribute('tabindex', '-1');
    b12RetryBtn.setAttribute('tabindex', '-1');
    b12ContinueBtn.setAttribute('tabindex', '-1');
    markersLayer.style.display = 'none';
    beat12BarWrap.style.display = 'none';
  };

  const hideBeat13CapsuleImmediate = () => {
    b13Phase = 'idle';
    b13AttemptHistory = [];
    b13Outcomes[0] = null;
    b13Outcomes[1] = null;
    b13Outcomes[2] = null;
    b13Anchor.classList.remove('is-visible');
    b13Anchor.classList.add('is-hidden');
  };

  const getB13SummaryText = (): string => {
    const outcomes = [b13Outcomes[0], b13Outcomes[1], b13Outcomes[2]];
    const solved = outcomes.filter((o) => o === 'solved').length;
    const assisted = outcomes.filter((o) => o === 'assisted').length;
    const skipped = outcomes.filter((o) => o === 'skipped').length;
    let base: string;
    if (assisted === 0 && skipped === 0) {
      base = `${solved} / 3 rules solved`;
    } else if (assisted > 0 && skipped === 0) {
      base = `${solved} / 3 solved · ${assisted} assisted`;
    } else if (assisted === 0 && skipped > 0) {
      base = `${solved} / 3 rules solved · ${skipped} skipped`;
    } else {
      base = `${solved} solved · ${assisted} assisted · ${skipped} skipped`;
    }
    return b13CompleteAck ? `${base} ✓` : base;
  };

  const syncB13Capsule = () => {
    const step = RULE_CHALLENGE_STEPS[b13StepIdx];
    const isTurn = b13Phase === 'waiting';
    const isChecking = b13Phase === 'checking';
    const isClosed = b13Phase === 'closed';

    b13Dock.classList.toggle('is-turn', isTurn || isChecking);
    b13Form.classList.toggle('ch1-hidden', isClosed);
    b13ClosedRow.classList.toggle('ch1-hidden', !isClosed);

    b13Input.placeholder =
      b13AttemptHistory.length > 0 ? 'Reply to continue…' : step.placeholder;
    b13Input.disabled = !isTurn;
    b13SkipBtn.disabled = !isTurn;
    b13SkipBtn.textContent = b13StepIdx === 3 ? "I'm stumped" : 'Skip';
    b13SubmitBtn.textContent = isChecking
      ? 'Checking…'
      : b13StepIdx === 3
        ? 'Try rule →'
        : 'Check →';

    const ready = isTurn && b13Input.value.trim().length > 0;
    b13SubmitBtn.classList.toggle('is-checking', isChecking);
    b13SubmitBtn.classList.toggle('is-ready', !isChecking && ready);
    b13SubmitBtn.disabled = isChecking;

    const summaryText = getB13SummaryText();
    b13ClosedNote.textContent = summaryText;
    b13ClosedNote.classList.toggle('is-complete', b13CompleteAck);

    b13StepsWrap.setAttribute(
      'aria-label',
      isClosed
        ? `Rule challenge complete: ${summaryText}`
        : `Step ${step.index} of ${RULE_CHALLENGE_STEPS.length}: ${step.title}`
    );

    b13StepDots.forEach((dot, idx) => {
      if (idx < 3) {
        const outcome = b13Outcomes[idx as 0 | 1 | 2];
        const settled = b13Phase === 'confirming' || isClosed || idx !== b13StepIdx;
        const isDone = outcome === 'solved' && settled;
        const isAssisted = outcome === 'assisted' && settled;
        const isSkipped = outcome === 'skipped' && settled;
        const isActive = !isClosed && !isDone && !isAssisted && !isSkipped && idx === b13StepIdx;
        dot.classList.toggle('is-active', isActive);
        dot.classList.toggle('is-done', isDone);
        dot.classList.toggle('is-assisted', isAssisted);
        dot.classList.toggle('is-skipped', isSkipped);
        dot.textContent = isDone || isAssisted ? '✓' : isSkipped ? '–' : String(idx + 1);
      } else {
        const isDone = b13Completed.has(3) && isClosed;
        const isActive = !isClosed && idx === b13StepIdx;
        dot.classList.toggle('is-active', isActive);
        dot.classList.toggle('is-done', isDone);
        dot.classList.remove('is-assisted', 'is-skipped');
        dot.textContent = isDone ? '✓' : '4';
      }
    });
  };

  /* ==========================================================================
   * POINTER / LIVE MAGNETIC HOVER HANDLER
   * ========================================================================== */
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
    if (!hoverEnabled || b13Phase === 'transitioning') {
      applyHistoricalHover(null);
      return;
    }
    const pos = clientToSvg(event.clientX, event.clientY);
    if (!pos) return;
    const { x, y } = pos;

    const targetEl = event.target instanceof Element ? event.target : null;
    if (targetEl?.closest('[data-ui-interactive="true"]')) {
      applyHistoricalHover(null);
      return;
    }

    if (b12Phase !== 'idle') {
      for (const tf of TEST_FARMS) {
        const dx = tf.px - x;
        const dy = tf.py - y;
        if (dx * dx + dy * dy <= 28 * 28) {
          applyHistoricalHover(null);
          return;
        }
      }
    }

    if (x < OX - 36 || x > X_END + 36 || y < Y_TOP - 36 || y > OY + 36) {
      applyHistoricalHover(null);
      return;
    }

    let nearest: RenderedPoint | null = null;
    let bestDistSq = 20 * 20;
    for (const item of renderedPoints) {
      if (!item.visible) continue;
      const dx = item.px - x;
      const dy = item.py - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        nearest = item;
      }
    }
    applyHistoricalHover(nearest);
  };

  const onPointerLeave = () => applyHistoricalHover(null);
  svg.addEventListener('pointermove', onPointerMove);
  svg.addEventListener('pointerleave', onPointerLeave);

  /* ==========================================================================
   * STAGE SNAPSHOT SETTERS (Clean instant resets for beat jumps)
   * ========================================================================== */
  const snapToDockedCoordinateSpace = () => {
    gsap.killTweensOf([
      sunXf,
      rainXf,
      tempLabelXf,
      rainLabelXf,
      yieldXf,
      fADotScale,
      fBDotScale,
      keyGoodScale,
      keyPoorScale,
    ]);

    // Hide opener elements except the permanently docked Sun & Rain emblems
    gsap.set([openerArcsGroup, extraFactorsGroup, variantBFlowGroup, tempLabel, rainLabel, yieldGroup], {
      opacity: 0,
    });
    gsap.set(rainStreaks, { opacity: 0 });

    // Dock Sun & Rain emblems pixel-identically to locked Variant D (`s1_1b_space.ts` / `s1_2b_debrief.ts` / `s1_3b_rules_live.ts`)
    sunXf.x = X_END + 54;
    sunXf.y = OY;
    sunXf.s = 0.43;
    syncSunXf();
    gsap.set(sunEmblem, { opacity: 1 });

    rainXf.x = OX;
    rainXf.y = Y_TOP - 52;
    rainXf.s = 0.43;
    syncRainXf();
    gsap.set(rainEmblem, { opacity: 1 });

    // Show coordinate plane fully settled
    xRuler.style.strokeDasharray = 'none';
    xRuler.style.strokeDashoffset = '0';
    yRuler.style.strokeDasharray = 'none';
    yRuler.style.strokeDashoffset = '0';
    gsap.set([dotMatrix, cornerNode, rulerTicks, rulerTitles, keyGroup], {
      opacity: 1,
      y: 0,
    });
    keyGoodScale.s = 1;
    keyPoorScale.s = 1;
    syncKeyGoodScale();
    syncKeyPoorScale();
    keyGoodText.setAttribute('fill', colors.textPrimary);
    keyGoodText.setAttribute('font-weight', '600');
    keyPoorText.setAttribute('fill', colors.textPrimary);
    keyPoorText.setAttribute('font-weight', '600');
    gsap.set([keyGoodRipple, keyPoorRipple], { opacity: 0 });
    gsap.set([fADot, fBDot, fATag, fBTag], { opacity: 0 });
  };

  const snapToPreBeat11 = () => {
    hoverEnabled = false;
    clearHoverImmediate();
    clearBeat12Immediate();
    hideBeat13CapsuleImmediate();
    clearBoundary(true);
    pointsGroup.replaceChildren();
    renderedPoints = [];

    gsap.killTweensOf([
      sunXf,
      rainXf,
      tempLabelXf,
      rainLabelXf,
      yieldXf,
      fADotScale,
      fBDotScale,
      keyGoodScale,
      keyPoorScale,
    ]);

    // Reset 2D coordinate space hidden
    prepStrokeDraw(xRuler);
    prepStrokeDraw(yRuler);
    gsap.set([dotMatrix, cornerNode, rulerTicks, rulerTitles], { opacity: 0 });
    gsap.set(keyGroup, { opacity: 0, y: -10 });
    keyGoodText.setAttribute('fill', colors.textMuted);
    keyGoodText.setAttribute('font-weight', '500');
    keyPoorText.setAttribute('fill', colors.textMuted);
    keyPoorText.setAttribute('font-weight', '500');
    gsap.set([keyGoodRipple, keyPoorRipple], { opacity: 0, attr: { r: 8 } });
    keyGoodScale.s = 1;
    keyPoorScale.s = 1;
    syncKeyGoodScale();
    syncKeyPoorScale();

    fADotScale.s = 0;
    fBDotScale.s = 0;
    syncFADotScale();
    syncFBDotScale();
    gsap.set([fADot, fBDot], { opacity: 0 });
    gsap.set([fATag, fBTag], { opacity: 0, x: -10 });

    // Prepare Opener elements hidden for graceful 6-factor entrance
    gsap.set(openerArcsGroup, { opacity: 0 });
    gsap.set(extraFactorsGroup, { opacity: 1, x: 0 });
    gsap.set(extraFactorEls, { opacity: 0, x: -18 });
    gsap.set(variantBFlowGroup, { opacity: 0 });

    // Position Temperature & Rainfall at their exact 6-factor opener slots (Column 2: cx=538, label x=602)
    sunXf.x = 538;
    sunXf.y = 280;
    sunXf.s = 0.64;
    syncSunXf();
    gsap.set(sunEmblem, { opacity: 0 });

    tempLabelXf.x = 602;
    tempLabelXf.y = 280;
    tempLabelXf.s = 0.78;
    syncTempLabelXf();
    gsap.set(tempLabel, { opacity: 0 });

    rainXf.x = 538;
    rainXf.y = 800;
    rainXf.s = 0.64;
    syncRainXf();
    gsap.set(rainEmblem, { opacity: 0 });

    rainLabelXf.x = 602;
    rainLabelXf.y = 800;
    rainLabelXf.s = 0.78;
    syncRainLabelXf();
    gsap.set(rainLabel, { opacity: 0 });

    gsap.set(rainStreaks, { opacity: 0.55 });

    // Reset Yield sprout + gauge at locked Variant B origin (1425, 550)
    yieldXf.x = yieldOrigin.x;
    yieldXf.y = yieldOrigin.y;
    yieldXf.s = 0.92;
    syncYieldXf();
    gsap.set(yieldGroup, { opacity: 0 });
    yieldKnob.setAttribute('cx', yieldKnobInit.x.toFixed(2));
    yieldKnob.setAttribute('cy', yieldKnobInit.y.toFixed(2));
  };

  /* ==========================================================================
   * BEAT 1.1 — THE SETTING (5 Cues -> 2.0s Pause -> Seamless Auto-Advance)
   * ========================================================================== */
  const runBeat11 = async (myRun: number) => {
    activeBeat = 0;
    setInteractiveCue(false, true);
    snapToPreBeat11();
    syncTransport();

    // ── Cue 1: 1.1-opener-factors (6 environmental factors -> Yield)
    setCaption(getCueText('1.1-opener-factors'));
    const openerAudioP = audio.playBaked('1.1-opener-factors', 5200);

    const knobState = { angle: 90 };
    const openerTl = gsap.timeline();
    openerTl
      .to(yieldGroup, { opacity: 1, duration: 0.58, ease: 'power3.out' }, 0.05)
      .to(
        yieldXf,
        { s: 1, duration: 0.58, ease: 'power3.out', onUpdate: syncYieldXf },
        0.05
      )
      .to(
        [factorSunlight, factorSoil, factorPests, factorWind],
        { opacity: 1, x: 0, duration: 0.48, stagger: 0.14, ease: 'power3.out' },
        0.18
      )
      .to(sunEmblem, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.34)
      .to(
        sunXf,
        { s: 0.72, duration: 0.48, ease: 'back.out(1.6)', onUpdate: syncSunXf },
        0.34
      )
      .to(tempLabel, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.38)
      .to(rainEmblem, { opacity: 1, duration: 0.48, ease: 'power2.out' }, 0.48)
      .to(
        rainXf,
        { s: 0.72, duration: 0.48, ease: 'back.out(1.6)', onUpdate: syncRainXf },
        0.48
      )
      .to(rainLabel, { opacity: 1, duration: 0.42, ease: 'power2.out' }, 0.52)
      .to(openerArcsGroup, { opacity: 1, duration: 0.65, ease: 'power2.out' }, 0.62)
      .to(
        knobState,
        {
          angle: 42,
          duration: 0.85,
          ease: 'power2.inOut',
          onUpdate: () => {
            const p = polarToSvg(0, 0, gaugeR, knobState.angle);
            yieldKnob.setAttribute('cx', p.x.toFixed(2));
            yieldKnob.setAttribute('cy', p.y.toFixed(2));
          },
        },
        0.9
      );

    await Promise.all([waitTimeline(openerTl, myRun), openerAudioP]);
    if (destroyed || myRun !== runSeq) return;

    // ── Cue 2: 1.1a-simplify (4 extra factors dissolve -> exact locked Variant B)
    setCaption(getCueText('1.1a-simplify'));
    const simplifyAudioP = audio.playBaked('1.1a-simplify', 4800);

    const simplifyTl = gsap.timeline();
    simplifyTl
      .to(openerArcsGroup, { opacity: 0, duration: 0.42, ease: 'power2.in' }, 0.08)
      .to(
        extraFactorEls,
        {
          opacity: 0,
          x: -26,
          duration: 0.55,
          stagger: 0.05,
          ease: 'power2.inOut',
        },
        0.12
      )
      .to(
        sunXf,
        {
          x: sunOrigin.x,
          y: sunOrigin.y,
          s: 1,
          duration: 0.78,
          ease: 'power3.inOut',
          onUpdate: syncSunXf,
        },
        0.32
      )
      .to(
        tempLabelXf,
        {
          x: tempLabelOrigin.x,
          y: tempLabelOrigin.y,
          s: 1,
          duration: 0.78,
          ease: 'power3.inOut',
          onUpdate: syncTempLabelXf,
        },
        0.32
      )
      .to(
        rainXf,
        {
          x: rainOrigin.x,
          y: rainOrigin.y,
          s: 1,
          duration: 0.78,
          ease: 'power3.inOut',
          onUpdate: syncRainXf,
        },
        0.36
      )
      .to(
        rainLabelXf,
        {
          x: rainLabelOrigin.x,
          y: rainLabelOrigin.y,
          s: 1,
          duration: 0.78,
          ease: 'power3.inOut',
          onUpdate: syncRainLabelXf,
        },
        0.36
      )
      .to(variantBFlowGroup, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.82);

    await Promise.all([waitTimeline(simplifyTl, myRun), simplifyAudioP]);
    if (destroyed || myRun !== runSeq) return;

    // ── Cue 3: 1.1b-space (Variant B unfolds into locked D: Rulers + Key)
    setCaption(getCueText('1.1b-space'));
    const spaceAudioP = audio.playBaked('1.1b-space', 4200);

    const unfoldTl = gsap.timeline();
    unfoldTl
      .to(
        [variantBFlowGroup, tempLabel, rainLabel],
        { opacity: 0, duration: 0.35, ease: 'power2.in' },
        0.04
      )
      .to(
        yieldXf,
        {
          x: 1545,
          y: 245,
          s: 0.56,
          duration: 0.65,
          ease: 'power3.inOut',
          onUpdate: syncYieldXf,
        },
        0.08
      )
      .to(yieldGroup, { opacity: 0, duration: 0.65, ease: 'power3.inOut' }, 0.08)
      .to(
        sunXf,
        {
          x: X_END + 54,
          y: OY,
          s: 0.43,
          duration: 0.82,
          ease: 'power3.inOut',
          onUpdate: syncSunXf,
        },
        0.1
      )
      .to(
        rainXf,
        {
          x: OX,
          y: Y_TOP - 52,
          s: 0.43,
          duration: 0.82,
          ease: 'power3.inOut',
          onUpdate: syncRainXf,
        },
        0.1
      )
      .to(rainStreaks, { opacity: 0, duration: 0.25 }, 0.16)
      .to(cornerNode, { opacity: 1, duration: 0.2 }, 0.42)
      .to(
        [xRuler, yRuler],
        { strokeDashoffset: 0, duration: 0.58, ease: 'power2.out' },
        0.44
      )
      .to(keyGroup, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out' }, 0.62)
      .to(dotMatrix, { opacity: 1, duration: 0.45, ease: 'power2.out' }, 0.7)
      .to([rulerTicks, rulerTitles], { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0.74);

    await Promise.all([waitTimeline(unfoldTl, myRun), spaceAudioP]);
    if (destroyed || myRun !== runSeq) return;

    // ── Cue 4: 1.1b-examples (Sliding axis beads dial in Farm A & Farm B)
    setCaption(getCueText('1.1b-examples'));
    const examplesAudioP = audio.playBaked('1.1b-examples', 4600);

    const slider = { temp: 12, rain: 10 };
    const syncExampleSliders = () => {
      beadPos.x = mapX(slider.temp);
      beadPos.y = mapY(slider.rain);
      beadXText.textContent = `${Math.round(slider.temp)}°C`;
      beadYText.textContent = `${Math.round(slider.rain)}mm`;
      syncCrosshairsAndBeads();
    };
    syncExampleSliders();

    const examplesTl = gsap.timeline();
    examplesTl
      .to([crosshairsGroup, beadsGroup], { opacity: 1, duration: 0.28 }, 0.05)
      .to(
        slider,
        {
          temp: 24,
          rain: 68,
          duration: 0.82,
          ease: 'power2.inOut',
          onUpdate: syncExampleSliders,
        },
        0.18
      )
      .to(fADot, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 1.0)
      .to(
        fADotScale,
        { s: 1, duration: 0.4, ease: 'back.out(2)', onUpdate: syncFADotScale },
        1.0
      )
      .call(
        () => {
          keyGoodText.setAttribute('fill', colors.textPrimary);
          keyGoodText.setAttribute('font-weight', '600');
        },
        undefined,
        1.02
      )
      .to(
        keyGoodScale,
        {
          s: 1.06,
          duration: 0.18,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: syncKeyGoodScale,
        },
        1.02
      )
      .fromTo(
        keyGoodRipple,
        { opacity: 0.75, attr: { r: 8 } },
        { opacity: 0, attr: { r: 22 }, duration: 0.55, ease: 'power2.out' },
        1.02
      )
      .to(fATag, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 1.14)
      .to(
        slider,
        {
          temp: 36,
          rain: 18,
          duration: 0.85,
          ease: 'power2.inOut',
          onUpdate: syncExampleSliders,
        },
        1.68
      )
      .to(fBDot, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 2.55)
      .to(
        fBDotScale,
        { s: 1, duration: 0.4, ease: 'back.out(2)', onUpdate: syncFBDotScale },
        2.55
      )
      .call(
        () => {
          keyPoorText.setAttribute('fill', colors.textPrimary);
          keyPoorText.setAttribute('font-weight', '600');
        },
        undefined,
        2.57
      )
      .to(
        keyPoorScale,
        {
          s: 1.06,
          duration: 0.18,
          yoyo: true,
          repeat: 1,
          ease: 'power2.out',
          onUpdate: syncKeyPoorScale,
        },
        2.57
      )
      .fromTo(
        keyPoorRipple,
        { opacity: 0.75, attr: { r: 8 } },
        { opacity: 0, attr: { r: 22 }, duration: 0.55, ease: 'power2.out' },
        2.57
      )
      .to(fBTag, { opacity: 1, x: 0, duration: 0.35, ease: 'power3.out' }, 2.69);

    await Promise.all([waitTimeline(examplesTl, myRun), examplesAudioP]);
    if (destroyed || myRun !== runSeq) return;

    // ── Cue 5: 1.1c-dataset (334 Atoll & Valleys historical seasons wave-bloom + live hover)
    setCaption(getCueText('1.1c-dataset'));
    const datasetAudioP = audio.playBaked('1.1c-dataset', 4200);

    const atollDataset = COMPLEX_DATASETS['atoll-valleys'];
    gsap.set(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY });
    renderedPoints = buildPointsDom(atollDataset.points, false);

    const anchorA = renderedPoints[0];
    const anchorB = renderedPoints[1];
    anchorA.visible = true;
    anchorB.visible = true;
    gsap.set(anchorA.shapeEl, { opacity: 1, scale: 2.35, svgOrigin: '0 0' });
    gsap.set(anchorB.shapeEl, { opacity: 1, scale: 2.35, svgOrigin: '0 0' });

    const rest = renderedPoints.slice(2);
    rest.forEach((item) => {
      gsap.set(item.shapeEl, { opacity: 0, scale: 0, svgOrigin: '0 0' });
    });

    const ordered = [...rest].sort((a, b) => {
      const waveA = (a.px - OX) / PLOT_W + ((OY - a.py) / PLOT_H) * 0.25;
      const waveB = (b.px - OX) / PLOT_W + ((OY - b.py) / PLOT_H) * 0.25;
      return waveA - waveB;
    });

    // Enable live magnetic hover right as the dataset blooms
    hoverEnabled = true;

    const bloomTl = gsap.timeline();
    bloomTl
      .to([crosshairsGroup, beadsGroup], { opacity: 0, duration: 0.25, ease: 'power2.out', onComplete: () => syncTickOcclusion(false) }, 0)
      .set([fADot, fBDot], { opacity: 0 }, 0)
      .to([fATag, fBTag], { opacity: 0, duration: 0.3, ease: 'power2.in' }, 0.08)
      .to([anchorA.shapeEl, anchorB.shapeEl], { scale: 1, duration: 0.48, ease: 'power3.inOut' }, 0.14);

    const totalSpread = 1.12;
    ordered.forEach((item, idx) => {
      const t = 0.24 + (idx / Math.max(1, ordered.length - 1)) * totalSpread;
      bloomTl.to(
        item.shapeEl,
        {
          opacity: 1,
          scale: 1,
          duration: 0.26,
          ease: 'back.out(1.5)',
          onStart: () => {
            item.visible = true;
          },
        },
        t
      );
    });

    await Promise.all([waitTimeline(bloomTl, myRun), datasetAudioP]);
    if (destroyed || myRun !== runSeq) return;

    // Calm 2.0s breathing pause matching chapter-01.json (`pauseAfterMs: 2000`)
    const breathOk = await waitPauseable(getCuePauseMs('1.1c-dataset', 2000), myRun);
    if (!breathOk || destroyed || myRun !== runSeq) return;

    completedBeats.add(0);
    syncTransport();

    // Seamless auto-advance straight into Beat 1.2 (zero re-render flash!)
    enterBeat12(myRun, true);
  };

  /* ==========================================================================
   * BEAT 1.2 — YOUR TURN (Aurora Rim + 4 Curated `?` Farms + Live Debrief + TTS)
   * ========================================================================== */
  const clearB12Picks = () => {
    b12Picks[1] = null;
    b12Picks[2] = null;
    b12Picks[3] = null;
    b12Picks[4] = null;
    b12ClickCounts[1] = 0;
    b12ClickCounts[2] = 0;
    b12ClickCounts[3] = 0;
    b12ClickCounts[4] = 0;
    b12TurnStartMs = performance.now();
  };

  const playB12SimultaneousDrop = () => {
    gsap.set([markersLayer, beat12BarWrap, ...farmNodes.map((n) => n.revealPillOuter)], {
      opacity: 1,
    });
    markersLayer.style.display = '';
    beat12BarWrap.style.display = '';

    b12BarAnim.y = 18;
    b12BarAnim.opacity = 0;
    syncB12BarAnim();
    trackAnim(
      gsap.to(b12BarAnim, {
        y: 0,
        opacity: 1,
        duration: 0.42,
        delay: 0.12,
        ease: 'power3.out',
        onUpdate: syncB12BarAnim,
      })
    );

    const dropTl = gsap.timeline();
    farmNodes.forEach((n, i) => {
      n.killTweens();
      n.anim.y = -28;
      n.anim.sx = 0.45;
      n.anim.sy = 0.45;
      n.anim.opacity = 0;
      n.syncAnim();

      dropTl.to(
        n.anim,
        {
          y: 0,
          sx: 1,
          sy: 1,
          opacity: 1,
          duration: 0.42,
          ease: 'back.out(1.75)',
          onUpdate: n.syncAnim,
          onComplete: () => n.pulseRipple(colors.textPrimary),
        },
        0.1 + i * 0.05
      );
    });
    trackAnim(dropTl);
  };

  const enterBeat12 = (myRun: number, seamlessFrom11: boolean) => {
    if (destroyed || myRun !== runSeq) return;
    activeBeat = 1;
    hideBeat13CapsuleImmediate();
    clearBoundary(true);
    clearB12Picks();
    hoveredFarmId = null;
    hoverPinnedAxes = null;
    clearSpotlight(true);

    const atollDataset = COMPLEX_DATASETS['atoll-valleys'];
    if (!seamlessFrom11 || renderedPoints.length !== atollDataset.points.length) {
      snapToDockedCoordinateSpace();
      renderedPoints = buildPointsDom(atollDataset.points, true);
      gsap.set(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY });
    } else {
      // Clear any active hover dim from 1.1c cleanly without flashing dots
      applyHistoricalHover(null);
    }

    hoverEnabled = true;
    b12Phase = 'classify';
    b12TurnStartMs = performance.now();

    // Activate Aurora Rim + dim background dots 1.0 -> 0.40 + drop 4 `?` farms
    setInteractiveCue(true, false);
    trackAnim(
      gsap.to(pointsGroup, {
        opacity: ACTIVE_DOTS_OPACITY,
        duration: 0.62,
        ease: 'power2.out',
      })
    );

    syncB12UI();
    playB12SimultaneousDrop();
    syncTransport();

    // Play baked 1.2-handoff narration (user can interact immediately!)
    setCaption(getCueText('1.2-handoff'));
    void audio.playBaked('1.2-handoff', 5000);
  };

  const toggleFarmPick = (id: 1 | 2 | 3 | 4) => {
    if (b12Phase !== 'classify') return;
    const next: YieldOutcome = b12Picks[id] === 'good' ? 'poor' : 'good';
    b12Picks[id] = next;
    b12ClickCounts[id] += 1;
    syncB12UI();
    const node = farmNodes[id - 1];
    node.pop(1.25);
    node.pulseRipple(next === 'good' ? colors.green : colors.rose);
  };

  const runB12RevealChoreography = () => {
    farmNodes.forEach((n) => {
      const pick = b12Picks[n.tf.farm.id];
      const truth = n.tf.farm.truth;
      const isRight = pick === truth;

      n.revealRing.style.display = '';
      n.revealRing.setAttribute('stroke', isRight ? colors.textPrimary : colors.textMuted);
      n.revealRing.setAttribute('stroke-dasharray', isRight ? '' : '4 4');

      n.revealPillOuter.style.display = '';
      if (isRight) {
        n.pillRect.setAttribute('x', '-56');
        n.pillRect.setAttribute('width', '112');
        n.pillCheck.style.display = '';
        n.pillCross.style.display = 'none';
        n.pillLabel.setAttribute('x', '-18');
        n.pillLabel.textContent = 'Correct';
      } else {
        n.pillRect.setAttribute('x', '-51');
        n.pillRect.setAttribute('width', '102');
        n.pillCheck.style.display = 'none';
        n.pillCross.style.display = '';
        n.pillLabel.setAttribute('x', '-15');
        n.pillLabel.textContent = 'Wrong';
      }

      if (isRight) {
        n.setShape(truth);
        n.pop(1.22);
        n.pulseRipple(colors.textPrimary);
      } else {
        n.killTweens();
        n.setShape(pick);
        n.anim.y = 0;
        n.anim.sx = 1;
        n.anim.sy = 1;
        n.anim.opacity = 1;
        n.syncAnim();

        const flipTl = gsap.timeline();
        flipTl
          .to(n.anim, {
            sx: 0.06,
            sy: 1.08,
            duration: 0.14,
            ease: 'power2.in',
            onUpdate: n.syncAnim,
          })
          .call(() => {
            n.setShape(truth);
            n.pulseRipple(colors.textMuted);
          })
          .to(n.anim, {
            sx: 1,
            sy: 1,
            duration: 0.28,
            ease: 'back.out(2)',
            onUpdate: n.syncAnim,
          });
        trackAnim(flipTl);
      }

      n.pillAnim.y = 14;
      n.pillAnim.s = 0.85;
      n.pillAnim.opacity = 0;
      n.revealPillInner.setAttribute('transform', 'translate(0, 14) scale(0.85)');
      n.revealPillInner.setAttribute('opacity', '0');

      trackAnim(
        gsap.to(n.pillAnim, {
          y: 0,
          s: 1,
          opacity: 1,
          duration: 0.32,
          delay: isRight ? 0.05 : 0.14,
          ease: 'back.out(1.7)',
          onUpdate: () => {
            n.revealPillInner.setAttribute(
              'transform',
              `translate(0, ${n.pillAnim.y.toFixed(1)}) scale(${n.pillAnim.s.toFixed(3)})`
            );
            n.revealPillInner.setAttribute('opacity', n.pillAnim.opacity.toFixed(3));
          },
        })
      );
    });
  };

  const buildB12TelemetryPayload = () => {
    const elapsedSec = Number(
      Math.max(0.1, (performance.now() - b12TurnStartMs) / 1000).toFixed(1)
    );

    const farms = ATOLL_TEST_FARMS.map((farm) => {
      const guess = b12Picks[farm.id] ?? 'good';
      // 1 click = good, 2 clicks = poor (initial choice); any further clicks are mind-changes
      const flipCount = Math.max(0, b12ClickCounts[farm.id] - 2);
      return {
        id: farm.id,
        targetId: `farm-${farm.id}` as const,
        label: farm.label,
        temp: farm.temp,
        rain: farm.rain,
        guess,
        truth: farm.truth,
        correct: guess === farm.truth,
        difficulty: farm.difficulty,
        flipCount,
        localContext: farm.localContext,
      };
    });

    const score = farms.filter((f) => f.correct).length;
    const wrongFarmIds = farms.filter((f) => !f.correct).map((f) => f.id);
    const hesitatedFarmIds = farms.filter((f) => f.flipCount >= 1).map((f) => f.id);
    const totalFlipCount = farms.reduce((sum, f) => sum + f.flipCount, 0);

    const summaryParts = [
      `Human viewer classified 4 new farms by eye: ${score}/4 correct in ${elapsedSec}s`,
    ];
    if (wrongFarmIds.length > 0) {
      summaryParts.push(`missed ${wrongFarmIds.map((id) => `Farm ${id}`).join(', ')}`);
    } else {
      summaryParts.push('all 4 correct');
    }
    if (hesitatedFarmIds.length > 0) {
      summaryParts.push(
        `hesitated/flipped on ${hesitatedFarmIds.map((id) => `Farm ${id}`).join(', ')}`
      );
    }

    return {
      unitId: 'neural-networks-from-farms',
      chapterId: 'rock-chapter-1',
      partId: 'rock-farm-problem',
      locale: playerLocale(),
      courseId: 'neural-networks-from-farms',
      lessonId: 'rock-farm-problem',
      beatId: 'beat-1.2',
      beatTitle: 'Beat 1.2 — Your Turn',
      trigger: 'milestone' as const,
      reactionStyle: 'narrator' as const,
      allowSilence: true,
      milestoneId: 'atoll_four_farms_submitted',
      milestoneSummary: `${summaryParts.join('; ')}.`,
      beatContext:
        'A human viewer ("you") just classified 4 new farms by eye on the Temperature vs. Rainfall scatter plot — no ML model exists yet. Farm 1 (clear Good yield, inside the upper-right Good-yield cluster), Farm 2 (clear Poor yield, lower-right hot-and-dry Poor-yield region), Farm 3 (tricky Poor yield, inside the small Poor-yield hole trapped in the middle of the big Good-yield ring), Farm 4 (borderline Good yield, right on the edge of the small lower-left Good-yield cluster). All 4 true outcomes just revealed simultaneously.',
      recentTranscript: [getCueText('1.2-handoff')],
      stageSurface: {
        targets: ATOLL_TEST_FARMS.map((f) => ({
          id: `farm-${f.id}`,
          description: `Farm ${f.id} (${f.temp}°C, ${f.rain}mm, truth=${f.truth}, ${f.difficulty})`,
        })),
      },
      sceneState: {
        dataset: 'atoll-valleys',
        score,
        total: 4,
        elapsedSec,
        totalFlipCount,
        wrongFarmIds,
        hesitatedFarmIds,
        farms,
      },
    };
  };

  const buildOfflineB12Debrief = (
    payload: ReturnType<typeof buildB12TelemetryPayload>
  ): { text: string; spotlightId: (1 | 2 | 3 | 4) | null } => {
    const wrong = payload.sceneState.wrongFarmIds;
    if (wrong.length === 0) return { text: '', spotlightId: null };
    if (wrong.length === 4) {
      return { text: 'You called all four backwards — Good yields sit in the green clusters, and Poor yields sit in the red regions.', spotlightId: null };
    }
    if (wrong.includes(3)) {
      return {
        text: 'Farm 3 is the tricky one — it sits inside the small Poor-yield hole trapped in the middle of the Good-yield ring.',
        spotlightId: 3,
      };
    }
    if (wrong.includes(4)) {
      return {
        text: 'Farm 4 sits right on the borderline of that lower-left Good-yield cluster, so it is easy to call either way.',
        spotlightId: 4,
      };
    }
    const id = wrong[0] as 1 | 2 | 3 | 4;
    return {
      text: `Take another look at Farm ${id} — its surrounding neighbors point the other way.`,
      spotlightId: id,
    };
  };

  const requestB12Debrief = async (myRun: number) => {
    abortPendingApi();
    const submittedAt = performance.now();
    const ctrl = new AbortController();
    activeApiCtrl = ctrl;

    activeApiTimeout = window.setTimeout(() => {
      ctrl.abort();
    }, RULE_REQUEST_TIMEOUT_MS);

    const payload = buildB12TelemetryPayload();

    try {
      const res = await fetch(apiUrl('/api/tutor/react'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      if (activeApiTimeout !== null) {
        window.clearTimeout(activeApiTimeout);
        activeApiTimeout = null;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as DebriefApiResponse;
      if (destroyed || myRun !== runSeq || b12Phase !== 'revealed') return;

      const waitMs = Math.max(0, MIN_REVEAL_SETTLE_MS - (performance.now() - submittedAt));
      if (waitMs > 0) {
        const ok = await waitPauseable(waitMs, myRun);
        if (!ok || destroyed || myRun !== runSeq || b12Phase !== 'revealed') return;
      }

      const spoken = typeof data.spokenText === 'string' ? data.spokenText.trim() : '';
      if (data.silent === true || !spoken) {
        setCaption('');
        return;
      }

      // Unified monochrome NARRATOR bar + optional farm spotlight + live /api/tts voice!
      setCaption(spoken);
      executeStageActions(data.actions);
      await audio.speakLive(spoken, ctrl.signal);
    } catch (err) {
      if (activeApiTimeout !== null) {
        window.clearTimeout(activeApiTimeout);
        activeApiTimeout = null;
      }
      if (destroyed || myRun !== runSeq || b12Phase !== 'revealed') return;
      console.warn('[ch1] Beat 1.2 debrief unavailable, using graceful offline fallback:', err);
      const fb = buildOfflineB12Debrief(payload);
      if (fb.text) {
        setCaption(fb.text);
        if (fb.spotlightId) spotlightFarm(fb.spotlightId, 5200);
      }
    } finally {
      if (activeApiCtrl === ctrl) activeApiCtrl = null;
    }
  };

  const submitBeat12 = () => {
    if (b12Phase !== 'classify' || b12MarkedCount() < 4) return;
    if (isPaused) setPausedState(false);
    audio.stop();
    b12Phase = 'revealed';
    setHoveredFarm(null);
    setInteractiveCue(false, false);
    setCaption('');
    syncB12UI();
    runB12RevealChoreography();
    void requestB12Debrief(runSeq);
  };

  const retryBeat12 = () => {
    if (activeBeat !== 1) return;
    if (isPaused) setPausedState(false);
    abortPendingApi();
    audio.stop();
    clearSpotlight(false);
    clearB12Picks();
    setHoveredFarm(null);
    b12Phase = 'classify';
    setInteractiveCue(true, false);
    syncB12UI();
    farmNodes.forEach((n) => n.pop(1.12));
    setCaption(getCueText('1.2-handoff'));
  };

  /* ==========================================================================
   * BEAT 1.3 — TRY WRITING THE RULE (4 Progressive Steps + Live Check + TTS)
   * ========================================================================== */
  const showBeat13Capsule = () => {
    b13Anchor.classList.remove('is-hidden');
    requestAnimationFrame(() => {
      if (!destroyed && activeBeat === 2) {
        b13Anchor.classList.add('is-visible');
      }
    });
  };

  const enterBeat13 = async (myRun: number, seamlessFrom12: boolean) => {
    if (destroyed || myRun !== runSeq) return;
    activeBeat = 2;
    b13Completed.clear();
    b13Outcomes[0] = null;
    b13Outcomes[1] = null;
    b13Outcomes[2] = null;
    b13StepIdx = 0;
    b13AttemptHistory = [];
    b13CompleteAck = false;
    b13Input.value = '';
    clearBoundary(true);
    applyHistoricalHover(null);

    if (seamlessFrom12) {
      // 1. Clear Beat 1.2 markers, reveal pills, spotlight & bottom bar while keeping the 334-farm regional map visible
      b12Phase = 'idle';
      setHoveredFarm(null);
      clearSpotlight(false);
      setInteractiveCue(false, false);

      const fadeB12Tl = gsap.timeline();
      fadeB12Tl.to(
        [markersLayer, beat12BarWrap, ...farmNodes.map((n) => n.revealPillOuter)],
        { opacity: 0, duration: 0.28, ease: 'power2.in' },
        0
      );
      fadeB12Tl.to(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY, duration: 0.24 }, 0);
      await waitTimeline(fadeB12Tl, myRun);
      if (destroyed || myRun !== runSeq) return;

      clearBeat12Immediate();
      gsap.set([markersLayer, beat12BarWrap, ...farmNodes.map((n) => n.revealPillOuter)], {
        opacity: 1,
      });

      // Speak the bridge line while the full regional farm map is still on screen
      b13Phase = 'transitioning';
      syncTransport();
      setCaption(getCueText(BRIDGE_CUE_ID));
      await audio.playBaked(BRIDGE_CUE_ID, 5600);
      if (destroyed || myRun !== runSeq) return;

      // 2. Pop out the regional farm map before swapping to Step 1
      const outTl = animatePointsOutRandom(renderedPoints);
      await waitTimeline(outTl, myRun);
      if (destroyed || myRun !== runSeq) return;
    } else {
      clearBeat12Immediate();
      snapToDockedCoordinateSpace();
      gsap.set(pointsGroup, { opacity: PASSIVE_DOTS_OPACITY });
    }

    // Pop in Step 1 (Vertical Split) farms, THEN speak the Step 1 prompt & activate Aurora Rim
    const firstStep = RULE_CHALLENGE_STEPS[0];
    b13Phase = 'transitioning';
    renderedPoints = buildPointsDom(firstStep.points, false);
    hoverEnabled = true;

    syncB13Capsule();
    showBeat13Capsule();
    syncTransport();

    const inTl = animatePointsInRandom(renderedPoints);
    await waitTimeline(inTl, myRun);
    if (destroyed || myRun !== runSeq) return;

    // 3. Step 1 is now settled on screen — unlock interaction and speak Step 1 prompt
    b13Phase = 'waiting';
    syncB13Capsule();
    setInteractiveCue(true, false);

    const step1CueId = resolveB13StepCueId(0, null);
    setCaption(getCueText(step1CueId, firstStep.promptCaption));
    void audio.playBaked(step1CueId, 4600);
  };

  const transitionToB13Step = async (targetIdx: number, focusAfter: boolean, myRun: number) => {
    if (destroyed || myRun !== runSeq) return;
    const clampedIdx = clamp(targetIdx, 0, RULE_CHALLENGE_STEPS.length - 1);
    const nextStep = RULE_CHALLENGE_STEPS[clampedIdx];
    const prevOutcome =
      clampedIdx >= 1 && clampedIdx <= 3
        ? b13Outcomes[(clampedIdx - 1) as 0 | 1 | 2]
        : null;

    applyHistoricalHover(null);
    b13Phase = 'transitioning';
    b13AttemptHistory = [];
    setInteractiveCue(false, false);
    clearBoundary(false);
    syncB13Capsule();

    const outTl = animatePointsOutRandom(renderedPoints);
    await waitTimeline(outTl, myRun);
    if (destroyed || myRun !== runSeq) return;

    b13StepIdx = clampedIdx;
    renderedPoints = buildPointsDom(nextStep.points, false);
    b13Input.value = '';
    syncB13Capsule();

    const inTl = animatePointsInRandom(renderedPoints);
    await waitTimeline(inTl, myRun);
    if (destroyed || myRun !== runSeq) return;

    b13Phase = 'waiting';
    syncB13Capsule();
    setInteractiveCue(true, false);
    if (focusAfter) b13Input.focus();

    const cueId = resolveB13StepCueId(clampedIdx, prevOutcome);
    setCaption(getCueText(cueId, nextStep.promptCaption));
    void audio.playBaked(cueId, 4400);
  };

  const enterB13ClosedState = async (
    closingText: string,
    mode: 'live' | 'baked-stumped',
    myRun: number,
    signal?: AbortSignal
  ) => {
    if (destroyed || myRun !== runSeq) return;
    applyHistoricalHover(null);
    clearBoundary(false);
    b13AttemptHistory = [];
    b13Completed.add(3);
    completedBeats.add(2);
    b13Phase = 'closed';
    setInteractiveCue(false, false);
    setCaption(closingText);
    syncB13Capsule();
    syncTransport();

    if (mode === 'baked-stumped') {
      await audio.playBaked('1.3-close-stumped', 5600);
    } else {
      await audio.speakLive(closingText, signal);
    }
  };

  const acceptB13Step = async (
    step: RuleChallengeStep,
    spokenText: string,
    drawBoundary: boolean,
    outcome: 'solved' | 'assisted',
    viaKeyboard: boolean,
    myRun: number,
    signal?: AbortSignal
  ) => {
    if (destroyed || myRun !== runSeq) return;

    if (b13StepIdx === 3 || !step.boundary) {
      await enterB13ClosedState(spokenText || CLOSING_CAPTION, 'live', myRun, signal);
      return;
    }

    applyHistoricalHover(null);
    b13Phase = 'confirming';
    b13Outcomes[b13StepIdx as 0 | 1 | 2] = outcome;
    b13Completed.add(b13StepIdx);
    setInteractiveCue(false, false);
    setCaption(spokenText || step.confirmCaption);
    syncB13Capsule();

    // Wait cleanly for BOTH boundary draw AND live /api/tts audio!
    const drawP = drawBoundary
      ? waitTimeline(drawBakedBoundary(step.boundary), myRun)
      : Promise.resolve(true);
    const speakP = audio.speakLive(spokenText || step.confirmCaption, signal);

    await Promise.all([drawP, speakP]);
    if (destroyed || myRun !== runSeq || b13Phase !== 'confirming') return;

    // Short 0.6s breath before swapping to next step
    const breathOk = await waitPauseable(600, myRun);
    if (!breathOk || destroyed || myRun !== runSeq || b13Phase !== 'confirming') return;

    await transitionToB13Step(b13StepIdx + 1, viaKeyboard, myRun);
  };

  const skipB13Step = async (myRun: number) => {
    if (destroyed || myRun !== runSeq || b13Phase !== 'waiting') return;
    if (b13StepIdx === 3) {
      const stumpedText = getCueText('1.3-close-stumped', CLOSING_CAPTION);
      await enterB13ClosedState(stumpedText, 'baked-stumped', myRun);
      return;
    }

    const step = RULE_CHALLENGE_STEPS[b13StepIdx];
    applyHistoricalHover(null);
    b13Phase = 'confirming';
    b13Outcomes[b13StepIdx as 0 | 1 | 2] = 'skipped';
    b13AttemptHistory = [];
    setInteractiveCue(false, false);
    setCaption(step.confirmCaption);
    syncB13Capsule();

    // Draw the separating boundary briefly so skipping still leaves a clear visual takeaway
    if (step.boundary) {
      const drew = await waitTimeline(drawBakedBoundary(step.boundary), myRun);
      if (!drew || destroyed || myRun !== runSeq || b13Phase !== 'confirming') return;
    }

    const pauseOk = await waitPauseable(900, myRun);
    if (!pauseOk || destroyed || myRun !== runSeq || b13Phase !== 'confirming') return;

    await transitionToB13Step(b13StepIdx + 1, false, myRun);
  };

  const requestB13RuleCheck = async (
    step: RuleChallengeStep,
    userRule: string,
    viaKeyboard: boolean,
    myRun: number
  ) => {
    abortPendingApi();
    const ctrl = new AbortController();
    activeApiCtrl = ctrl;

    activeApiTimeout = window.setTimeout(() => {
      ctrl.abort();
    }, RULE_REQUEST_TIMEOUT_MS);

    const attemptNumber = b13AttemptHistory.length + 1;
    const historySnapshot = b13AttemptHistory.map((turn) => ({ ...turn }));

    const payload = {
      unitId: 'neural-networks-from-farms',
      chapterId: 'rock-chapter-1',
      partId: 'rock-farm-problem',
      locale: playerLocale(),
      courseId: 'neural-networks-from-farms',
      lessonId: 'rock-farm-problem',
      beatId: 'beat-1.3',
      beatTitle: 'Beat 1.3 — Try Writing the Rule',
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

      if (activeApiTimeout !== null) {
        window.clearTimeout(activeApiTimeout);
        activeApiTimeout = null;
      }

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as RuleCheckApiResponse;
      if (destroyed || myRun !== runSeq || b13Phase !== 'checking') return;

      const spokenText = typeof data.spokenText === 'string' ? data.spokenText.trim() : '';

      if (b13StepIdx === 3) {
        const fallback = getCueText('1.3-close-stumped', CLOSING_CAPTION);
        await enterB13ClosedState(spokenText || fallback, 'live', myRun, ctrl.signal);
        return;
      }

      const accepted = Boolean(data.accepted);
      const advance = Boolean(data.advance);
      const drawBoundary =
        typeof data.drawBoundary === 'boolean' ? data.drawBoundary : accepted;

      if (advance) {
        const outcome: 'solved' | 'assisted' = attemptNumber === 1 ? 'solved' : 'assisted';
        b13AttemptHistory = [];
        await acceptB13Step(
          step,
          spokenText || step.confirmCaption,
          drawBoundary,
          outcome,
          viaKeyboard,
          myRun,
          ctrl.signal
        );
        return;
      }

      // Clarifying follow-up: record exchange, clear input for quick natural reply, keep Aurora Rim active & speak TTS
      const followUpText =
        spokenText ||
        'Look closely at where the Good and Poor farms divide across the map — how would you separate them?';
      b13AttemptHistory.push({ user: userRule, narrator: followUpText });
      b13Input.value = '';
      b13Phase = 'waiting';
      syncB13Capsule();
      setCaption(followUpText);
      b13Dock.classList.remove('ch1-retry-pulse');
      void b13Dock.offsetWidth;
      b13Dock.classList.add('ch1-retry-pulse');
      b13Input.focus();
      void audio.speakLive(followUpText);
    } catch (err) {
      if (activeApiTimeout !== null) {
        window.clearTimeout(activeApiTimeout);
        activeApiTimeout = null;
      }
      if (destroyed || myRun !== runSeq || b13Phase !== 'checking') return;
      console.warn('[ch1] Rule check unavailable, using graceful fallback:', err);

      if (b13StepIdx === 3) {
        const stumpedText = getCueText('1.3-close-stumped', CLOSING_CAPTION);
        await enterB13ClosedState(stumpedText, 'baked-stumped', myRun);
        return;
      }

      const fallbackOutcome: 'solved' | 'assisted' =
        attemptNumber === 1 ? 'solved' : 'assisted';
      await acceptB13Step(step, step.confirmCaption, true, fallbackOutcome, viaKeyboard, myRun);
    } finally {
      if (activeApiCtrl === ctrl) activeApiCtrl = null;
    }
  };

  /* ==========================================================================
   * TOP-LEVEL TRANSPORT CONTROL (Start, Pause/Resume, Beat Jump, Replay)
   * ========================================================================== */
  const cancelEverything = () => {
    runSeq += 1;
    abortPendingApi();
    audio.stop();
    killManagedAnims();
    clearAllWaits();
    clearHoverImmediate();
  };

  const dismissStartScreen = () => {
    if (!started) {
      started = true;
      startBtn.blur();
      startBtn.disabled = true;
      startScreen.classList.add('is-hidden');
      startScreen.setAttribute('aria-hidden', 'true');
    }
  };

  const setPausedState = (nextPaused: boolean) => {
    if (isPaused === nextPaused) return;
    isPaused = nextPaused;

    if (isPaused) {
      audio.pause();
      sunSpin.pause();
      arcMarch.pause();
      for (const anim of managedAnims) anim.pause();
      const now = performance.now();
      for (const w of activeWaits) {
        if (w.timeoutId !== null) {
          window.clearTimeout(w.timeoutId);
          w.timeoutId = null;
          w.remainingMs = Math.max(0, w.remainingMs - (now - w.startedAt));
        }
      }
    } else {
      audio.resume();
      sunSpin.resume();
      arcMarch.resume();
      for (const anim of managedAnims) anim.resume();
      const now = performance.now();
      for (const w of activeWaits) {
        if (w.timeoutId === null) {
          w.startedAt = now;
          const capturedRun = runSeq;
          w.timeoutId = window.setTimeout(() => {
            w.timeoutId = null;
            w.finish(!destroyed && capturedRun === runSeq);
          }, Math.max(16, w.remainingMs));
        }
      }
    }

    syncTransport();
  };

  const jumpToBeat = (beat: BeatIndex) => {
    audio.unlock();
    dismissStartScreen();
    cancelEverything();
    if (isPaused) setPausedState(false);

    const myRun = runSeq;
    if (beat === 0) {
      void runBeat11(myRun);
    } else if (beat === 1) {
      enterBeat12(myRun, false);
    } else {
      void enterBeat13(myRun, false);
    }
  };

  const togglePlayPause = () => {
    if (!started || b13Phase === 'closed') {
      replayChapter();
      return;
    }
    setPausedState(!isPaused);
  };

  const replayChapter = () => {
    completedBeats.clear();
    jumpToBeat(0);
  };

  /* ==========================================================================
   * WIRE INTERACTIVE EVENT LISTENERS
   * ========================================================================== */
  startBtn.addEventListener('click', () => {
    jumpToBeat(0);
  });

  const wireSvgButtonKeydown = (el: SVGGElement, onActivate: () => void) => {
    el.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        onActivate();
      }
    });
  };

  const continueFromBeat12 = () => {
    if (b12Phase !== 'revealed') return;
    if (isPaused) setPausedState(false);
    abortPendingApi();
    audio.stop();
    completedBeats.add(1);
    syncTransport();
    void enterBeat13(runSeq, true);
  };

  // Beat 1.2 SVG Events (Mouse + Keyboard)
  farmNodes.forEach((n) => {
    n.outer.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFarmPick(n.tf.farm.id);
    });
    wireSvgButtonKeydown(n.outer, () => toggleFarmPick(n.tf.farm.id));
    n.outer.addEventListener('pointerenter', () => setHoveredFarm(n.tf.farm.id));
    n.outer.addEventListener('pointerleave', () => {
      if (hoveredFarmId === n.tf.farm.id) setHoveredFarm(null);
    });
    n.outer.addEventListener('focus', () => {
      if (b12Phase === 'classify') setHoveredFarm(n.tf.farm.id);
    });
    n.outer.addEventListener('blur', () => {
      if (hoveredFarmId === n.tf.farm.id) setHoveredFarm(null);
    });
  });

  barTokens.forEach((t) => {
    t.g.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFarmPick(t.tf.farm.id);
    });
    wireSvgButtonKeydown(t.g, () => toggleFarmPick(t.tf.farm.id));
    t.g.addEventListener('pointerenter', () => setHoveredFarm(t.tf.farm.id));
    t.g.addEventListener('pointerleave', () => {
      if (hoveredFarmId === t.tf.farm.id) setHoveredFarm(null);
    });
    t.g.addEventListener('focus', () => {
      if (b12Phase === 'classify') setHoveredFarm(t.tf.farm.id);
    });
    t.g.addEventListener('blur', () => {
      if (hoveredFarmId === t.tf.farm.id) setHoveredFarm(null);
    });
  });

  b12SubmitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    submitBeat12();
  });
  wireSvgButtonKeydown(b12SubmitBtn, () => submitBeat12());

  b12RetryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    retryBeat12();
  });
  wireSvgButtonKeydown(b12RetryBtn, () => retryBeat12());

  b12ContinueBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    continueFromBeat12();
  });
  wireSvgButtonKeydown(b12ContinueBtn, () => continueFromBeat12());

  // Beat 1.3 Capsule Events
  b13Dock.addEventListener('pointerenter', () => applyHistoricalHover(null));
  b13Input.addEventListener('input', () => syncB13Capsule());
  b13Input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      b13SubmitViaKeyboard = true;
    } else if (e.key === 'Escape') {
      b13Input.blur();
    }
  });

  b13Form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (b13Phase !== 'waiting') return;
    if (isPaused) setPausedState(false);
    const text = b13Input.value.trim();
    if (!text) {
      b13Dock.classList.remove('ch1-nudge');
      void b13Dock.offsetWidth;
      b13Dock.classList.add('ch1-nudge');
      b13Input.focus();
      b13SubmitViaKeyboard = false;
      return;
    }
    const viaKbd = b13SubmitViaKeyboard;
    b13SubmitViaKeyboard = false;
    const step = RULE_CHALLENGE_STEPS[b13StepIdx];
    audio.stop();
    b13Phase = 'checking';
    syncB13Capsule();
    void requestB13RuleCheck(step, text, viaKbd, runSeq);
  });

  b13SkipBtn.addEventListener('click', () => {
    if (b13Phase !== 'waiting') return;
    if (isPaused) setPausedState(false);
    abortPendingApi();
    audio.stop();
    void skipB13Step(runSeq);
  });

  b13ContinueBtn.addEventListener('click', () => {
    if (flow?.onNextChapter) {
      flow.onNextChapter();
      return;
    }
    b13CompleteAck = true;
    syncB13Capsule();
  });

  // Spacebar toggles Play/Pause when not typing in an input or activating a button
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as Element | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'BUTTON' ||
        (target as HTMLElement).isContentEditable ||
        target.getAttribute('role') === 'button' ||
        Boolean(target.closest('[role="button"]')))
    ) {
      return;
    }
    event.preventDefault();
    togglePlayPause();
  };
  window.addEventListener('keydown', onKeyDown);

  // Initial serene start state (pure white stage, Start Chapter 1 button centered)
  snapToPreBeat11();
  setCaption('');
  syncTransport();
  if (flow?.autoStart) {
    jumpToBeat(0);
  }

  return {
    replay() {
      replayChapter();
    },
    setVariant() {
      // Single unified Chapter 1 prototype
    },
    destroy() {
      destroyed = true;
      cancelEverything();
      sunSpin.kill();
      arcMarch.kill();
      clearSpotlight(true);
      farmNodes.forEach((n) => n.killTweens());
      gsap.killTweensOf([
        sunAngle,
        sunXf,
        rainXf,
        tempLabelXf,
        rainLabelXf,
        yieldXf,
        fADotScale,
        fBDotScale,
        keyGoodScale,
        keyPoorScale,
        beadPos,
        markerPop,
        b12BarAnim,
        hoverMarker,
        crosshairsGroup,
        beadsGroup,
        keyGoodRow,
        keyPoorRow,
        pointsGroup,
        hintPill,
        spotlightOuter,
        regionLayer,
        boundaryClipGroup,
        boundaryAnnotGroup,
      ]);
      unsubSpeaking();
      audio.destroy();
      auroraCue.destroy();
      transport.destroy();
      window.removeEventListener('keydown', onKeyDown);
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
 * Slice Definition — Ch. 1 Full End-to-End Chapter 1 Prototype
 * ──────────────────────────────────────────────────────────────────────────── */

export const ch1_prototype: SliceDefinition = {
  id: 'ch1',
  code: 'Ch. 1',
  title: 'Chapter 1 — The Problem',
  narration: '',
  defaultVariant: 'full',
  variants: [{ id: 'full', label: 'End-to-End · Audio' }],
  mount(container, options): SliceInstance {
    return renderChapter1Prototype(container, options.setCaption, options.shell, {
      autoStart: options.autoStart,
      onNextChapter: options.onNextChapter,
    });
  },
};
