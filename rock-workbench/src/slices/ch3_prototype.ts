import gsap from 'gsap';
import chapter3Script from '../../../rock-content/chapter-03.json';
import { NarratorAudioEngine } from '../audio/narratorAudio';
import { svgEl } from '../svg';
import { THEME } from '../theme';
import { createBeat31Intro } from './ch3_beat31_intro';
import { createBeat32Act1 } from './ch3_beat32_act1';
import { createBalanceDualPlanes } from './ch3_balance_dual';
import { createBeat35FullMap } from './ch3_full_map';
import { createPureDualPlanes } from './ch3_pure_planes';
import {
  createChapter3Transport,
  type Beat3Index,
  type Beat3Meta,
} from './ch3_transport';
import { BOLD_CUE_VARIANTS, type BoldCueController } from './s1_2_cue_bold';
import type { SliceDefinition, SliceInstance, WorkbenchShellHooks } from './types';

const { stage } = THEME;

// ── Single Source of Truth from content/chapter-03.json ──────────────────────

interface ScriptCue {
  id: string;
  text?: string;
  pauseAfterMs?: number;
}

const CUE_MAP = new Map<string, ScriptCue>();
for (const beat of chapter3Script.beats) {
  for (const cue of beat.cues as ScriptCue[]) {
    CUE_MAP.set(cue.id, cue);
  }
}

function getCueText(id: string, fallback = ''): string {
  return CUE_MAP.get(id)?.text ?? fallback;
}

function getCuePauseMs(id: string, fallback = 1200): number {
  const val = CUE_MAP.get(id)?.pauseAfterMs;
  return typeof val === 'number' && val > 0 ? val : fallback;
}

const TRANSPORT_BEATS: readonly Beat3Meta[] = [
  { index: 0, code: '3.1', title: chapter3Script.beats[0]?.title ?? 'Hidden Space' },
  { index: 1, code: '3.2', title: chapter3Script.beats[1]?.title ?? 'Activations' },
  { index: 2, code: '3.3', title: chapter3Script.beats[2]?.title ?? 'Fold the Band' },
  { index: 3, code: '3.4', title: chapter3Script.beats[3]?.title ?? 'Auto-Train' },
  { index: 4, code: '3.5', title: chapter3Script.beats[4]?.title ?? 'Full Map' },
];

function createAuroraRimController(
  underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const aurora = BOLD_CUE_VARIANTS.find((v) => v.id === 'tidal-aurora-rim');
  if (aurora) return aurora.create(underlay, overlay, shell);
  return { setInteractive() {}, destroy() {} };
}

// ── Scoped CSS (Gallery Minimal Start Screen) ────────────────────────────────

const CH3_STYLES = `
.ch3-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
  container-type: inline-size;
  font-family: var(--font-ui);
  color: var(--ink);
  overflow: hidden;
}

.ch3-overlay *,
.ch3-overlay *::before,
.ch3-overlay *::after {
  box-sizing: border-box;
}

.ch3-start-screen {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1.1cqw;
  background: rgba(255, 255, 255, 0.985);
  pointer-events: auto;
  z-index: 8;
  transition: opacity 280ms cubic-bezier(0.22, 1, 0.36, 1);
}

.ch3-start-screen.is-hidden {
  opacity: 0;
  pointer-events: none;
  visibility: hidden;
}

.ch3-start-kicker {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #a1a1aa;
}

.ch3-start-btn {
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

.ch3-start-btn:hover {
  background: #232329;
  transform: translateY(-2px);
  box-shadow: 0 16px 34px -14px rgba(17, 17, 20, 0.45);
}

.ch3-start-btn:active {
  transform: translateY(0) scale(0.985);
}

.ch3-overlay .ch3-start-btn svg {
  width: clamp(13px, 0.92cqw, 17px);
  height: clamp(13px, 0.92cqw, 17px);
  fill: currentColor;
  display: block;
}

.ch3-start-sub {
  font-family: var(--font-mono);
  font-size: clamp(10.5px, 0.72cqw, 13.5px);
  font-weight: 500;
  color: #71717a;
  letter-spacing: -0.01em;
}

.ch3-svg-stage [tabindex="0"]:focus {
  outline: none;
}

.ch3-svg-stage [tabindex="0"]:focus-visible {
  outline: 2.5px solid #0066ff;
  outline-offset: 3px;
  border-radius: 999px;
}
`;

function injectScopedStyle(): () => void {
  const existing = document.querySelector<HTMLStyleElement>('style[data-rock-ch3-style="true"]');
  existing?.remove();
  const el = document.createElement('style');
  el.setAttribute('data-rock-ch3-style', 'true');
  el.textContent = CH3_STYLES;
  document.head.appendChild(el);
  return () => el.remove();
}

function estimateFallbackMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(2400, Math.min(12000, Math.round((words / 155) * 60_000) + 600));
}

// ── Main Chapter 3 Renderer & 5-Beat Audio/GSAP Orchestrator ─────────────────

function renderChapter3Prototype(
  container: HTMLElement,
  setCaption: (text: string) => void,
  shell: WorkbenchShellHooks,
  flow?: { autoStart?: boolean }
): SliceInstance {
  container.replaceChildren();
  const removeScopedStyle = injectScopedStyle();

  const svg = svgEl(
    'svg',
    {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      class: 'ch3-svg-stage',
      style: 'display:block; background:#FFFFFF; user-select:none; -webkit-user-select:none;',
    },
    container
  );

  const defs = svgEl('defs', {}, svg);
  const uid = Math.random().toString(36).slice(2, 7);

  // Layer ordering: Aurora Underlay -> Stage Worlds -> Aurora Overlay
  const auroraUnderlay = svgEl('g', { class: 'ch3-aurora-underlay' }, svg);
  const stageWorld = svgEl('g', { class: 'ch3-stage-world' }, svg);
  const auroraOverlay = svgEl('g', { class: 'ch3-aurora-overlay' }, svg);

  const auroraCue = createAuroraRimController(auroraUnderlay, auroraOverlay, shell);

  // HTML Overlay (Gallery Minimal Start Screen)
  const overlay = document.createElement('div');
  overlay.className = 'ch3-overlay';
  container.appendChild(overlay);

  const startScreen = document.createElement('div');
  startScreen.className = 'ch3-start-screen';
  const startKicker = document.createElement('div');
  startKicker.className = 'ch3-start-kicker';
  startKicker.textContent = 'Chapter 03 · Hidden Space & Learning';

  const startBtn = document.createElement('button');
  startBtn.type = 'button';
  startBtn.className = 'ch3-start-btn';
  const playSvg = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svgEl('path', { d: 'M 7 5.2 L 19.2 12 L 7 18.8 Z' }, playSvg);
  const startBtnLabel = document.createElement('span');
  startBtnLabel.textContent = 'Start Chapter 3';
  startBtn.append(playSvg, startBtnLabel);

  const startSub = document.createElement('div');
  startSub.className = 'ch3-start-sub';
  startSub.textContent = '~4 min · interactive with audio';
  startScreen.append(startKicker, startBtn, startSub);
  overlay.appendChild(startScreen);

  // ── Mount Modular Stage Controllers ────────────────────────────────────────
  const beat31Intro = createBeat31Intro({ parent: stageWorld, defs, uid });
  const purePlanes = createPureDualPlanes({
    svg,
    parent: stageWorld,
    defs,
    uid,
    onUserResume() {
      if (isPaused) setPausedState(false);
    },
  });
  const beat32Act1 = createBeat32Act1({ parent: stageWorld, defs, uid });

  const balanceDual = createBalanceDualPlanes({
    svg,
    parent: stageWorld,
    defs,
    uid,
    onLinearWallPayoff() {
      if (destroyed) return;
      if (isPaused) setPausedState(false);
      void triggerBeat32LinearPayoffAndActivations(runSeq);
    },
    onTrioStageChange(stageIdx) {
      if (destroyed) return;
      if (isPaused) setPausedState(false);
      const cueId = stageIdx === 1 ? '3.3-tanh' : '3.3-relu';
      const txt = getCueText(cueId);
      setCaption(txt);
      void audio.playBaked(cueId, estimateFallbackMs(txt));
    },
    onTrioComplete() {
      if (destroyed) return;
      if (isPaused) setPausedState(false);
      completedBeats.add(2);
      syncTransport();
      void runBeat34(runSeq, true);
    },
    onAutoTrainContinue() {
      if (destroyed) return;
      if (isPaused) setPausedState(false);
      completedBeats.add(3);
      syncTransport();
      void runBeat35(runSeq, true);
    },
    onUserResume() {
      if (isPaused) setPausedState(false);
    },
  });

  const fullMap = createBeat35FullMap({
    parent: stageWorld,
    defs,
    uid,
    onFinish() {
      if (destroyed) return;
      if (isPaused) setPausedState(false);
      void triggerBeat35Close(runSeq);
    },
    onReplayChapter() {
      if (destroyed) return;
      replayChapter();
    },
    onUserResume() {
      if (isPaused) setPausedState(false);
    },
  });

  // Gentle ambient sun-ray rotations
  const ambientAnims = new Set<gsap.core.Animation>();
  const spinRays = (el: SVGGElement, dur: number) => {
    const p = { deg: 0 };
    ambientAnims.add(
      gsap.to(p, {
        deg: 360,
        duration: dur,
        repeat: -1,
        ease: 'none',
        onUpdate: () => el.setAttribute('transform', `rotate(${p.deg.toFixed(1)})`),
      })
    );
  };
  spinRays(beat31Intro.bandSunRays, 36);
  spinRays(beat31Intro.netSunRays, 32);
  spinRays(fullMap.sunRays, 36);

  // ── Playback State, Pause-Aware Timelines & Audio Engine ───────────────────
  const audio = new NarratorAudioEngine();
  let destroyed = false;
  let started = false;
  let isPaused = false;
  let isInteractive = false;
  let activeBeat: Beat3Index = 0;
  let runSeq = 0;
  const completedBeats = new Set<Beat3Index>();

  const managedAnims = new Set<gsap.core.Animation>();
  interface PauseableWait {
    remainingMs: number;
    startedAt: number;
    timeoutId: number | null;
    finish: (ok: boolean) => void;
  }
  const activeWaits = new Set<PauseableWait>();

  const transport = createChapter3Transport(shell, TRANSPORT_BEATS, {
    onTogglePlayPause: () => togglePlayPause(),
    onSelectBeat: (b) => jumpToBeat(b),
    onToggleMute: () => {
      audio.setMuted(!audio.isMuted());
      syncTransport();
    },
  });

  const unsubSpeaking = audio.onSpeakingChange((speaking) => {
    transport.setSpeaking(speaking);
  });

  const syncTransport = () => {
    transport.sync({
      activeBeat,
      completedBeats,
      paused: isPaused,
      muted: audio.isMuted(),
      interactive: isInteractive,
      started,
      completed: completedBeats.has(4),
    });
  };

  const setInteractiveCue = (active: boolean, immediate = false) => {
    isInteractive = active;
    auroraCue.setInteractive(active, immediate);
    syncTransport();
  };

  const trackAnim = <T extends gsap.core.Animation>(anim: T): T => {
    managedAnims.add(anim);
    if (isPaused) anim.pause();
    return anim;
  };

  const killManagedAnims = () => {
    for (const anim of managedAnims) anim.kill();
    managedAnims.clear();
  };

  const clearAllWaits = () => {
    for (const w of Array.from(activeWaits)) {
      if (w.timeoutId !== null) window.clearTimeout(w.timeoutId);
      activeWaits.delete(w);
      w.finish(false);
    }
  };

  const waitPauseable = (ms: number, myRun: number): Promise<boolean> => {
    if (destroyed || myRun !== runSeq) return Promise.resolve(false);
    if (ms <= 0) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const entry: PauseableWait = {
        remainingMs: ms,
        startedAt: performance.now(),
        timeoutId: null,
        finish(ok: boolean) {
          if (settled) return;
          settled = true;
          activeWaits.delete(entry);
          resolve(ok && !destroyed && myRun === runSeq);
        },
      };
      activeWaits.add(entry);
      if (!isPaused) {
        entry.timeoutId = window.setTimeout(() => {
          entry.timeoutId = null;
          entry.finish(true);
        }, ms);
      }
    });
  };

  const waitTimeline = (tl: gsap.core.Timeline, myRun: number): Promise<boolean> => {
    trackAnim(tl);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        managedAnims.delete(tl);
        resolve(ok && !destroyed && myRun === runSeq);
      };
      tl.eventCallback('onComplete', () => done(true));
      tl.eventCallback('onInterrupt', () => done(false));
      if (tl.duration() <= 0.001) done(true);
    });
  };

  const playCueWithTimeline = async (
    cueId: string,
    tl: gsap.core.Timeline,
    myRun: number,
    breathMs = 240
  ): Promise<boolean> => {
    if (destroyed || myRun !== runSeq) return false;
    const text = getCueText(cueId);
    setCaption(text);
    const audioP = audio.playBaked(cueId, estimateFallbackMs(text));
    const tlP = waitTimeline(tl, myRun);
    await Promise.all([audioP, tlP]);
    if (destroyed || myRun !== runSeq) return false;
    if (breathMs > 0) return waitPauseable(breathMs, myRun);
    return true;
  };

  // Hide all stage roots cleanly using CSS style.display (NEVER SVG display="none" attribute!)
  const hideAllWorldsImmediate = () => {
    balanceDual.stopTraining();
    fullMap.stopTraining();
    gsap.set([beat31Intro.root, purePlanes.root, beat32Act1.root, balanceDual.root, fullMap.root], {
      opacity: 0,
      display: 'none',
    });
  };

  const fadeOutRoots = (roots: SVGGElement[], tl: gsap.core.Timeline, dur = 0.36) => {
    const visible = roots.filter((r) => r.style.display !== 'none');
    if (visible.length === 0) return;
    tl.to(visible, { opacity: 0, duration: dur, ease: 'power2.out' }, 0).set(
      visible,
      { display: 'none' },
      dur + 0.02
    );
  };

  // ── BEAT 3.1 — HIDDEN SPACE (8 Cues -> Linear-Only Dual Planes Pause) ──────
  const runBeat31 = async (myRun: number) => {
    activeBeat = 0;
    setInteractiveCue(false, true);
    hideAllWorldsImmediate();
    beat31Intro.reset();
    purePlanes.reset({ showActivationToggle: false, bareForWalk: true });
    syncTransport();

    // Cue 1: `3.1-band`
    {
      const tl = gsap.timeline();
      beat31Intro.buildBandCueTimeline(tl);
      if (!(await playCueWithTimeline('3.1-band', tl, myRun, 240))) return;
    }

    // Cue 2: `3.1-expand`
    {
      const tl = gsap.timeline();
      beat31Intro.buildExpandCueTimeline(tl);
      if (!(await playCueWithTimeline('3.1-expand', tl, myRun, 240))) return;
    }

    // Cue 3: `3.1-two-lines` (Two hidden neurons = two straight cuts on Temperature × Rainfall)
    {
      const tl = gsap.timeline();
      beat31Intro.buildTwoLinesTimeline(tl);
      if (!(await playCueWithTimeline('3.1-two-lines', tl, myRun, 260))) return;
    }

    // Cue 4: `3.1-hidden-space` (Output neuron only sees h₁ and h₂ -> Hidden Space opens)
    {
      const tl = gsap.timeline();
      beat31Intro.buildHiddenSpaceTimeline(tl);
      if (!(await playCueWithTimeline('3.1-hidden-space', tl, myRun, 240))) return;
    }

    // Cue 5: `3.1-output-line` (Output neuron draws one straight cut inside Hidden Space)
    {
      const tl = gsap.timeline();
      beat31Intro.buildOutputLineTimeline(tl);
      if (!(await playCueWithTimeline('3.1-output-line', tl, myRun, 280))) return;
    }

    // Cue 6: `3.1-walk-point` (Lift top schematic -> exact bare Dual Planes -> Pure Geometric Walk)
    {
      const tl = gsap.timeline();
      beat31Intro.buildLiftAwayTimeline(tl);
      tl.set(purePlanes.root, { display: '' }, 0.34)
        .to(purePlanes.root, { opacity: 1, duration: 0.36, ease: 'power2.out' }, 0.34);

      const walkTl = gsap.timeline();
      purePlanes.buildWalkPointTimeline(walkTl);
      tl.add(walkTl, 0.65);

      if (!(await playCueWithTimeline('3.1-walk-point', tl, myRun, 260))) return;
    }

    // Cue 7: `3.1-grid-bloom` (Radial bloom of all 361 OKLab dots across both spaces, pure Linear!)
    {
      const tl = gsap.timeline();
      purePlanes.buildGridBloomTimeline(tl);
      if (!(await playCueWithTimeline('3.1-grid-bloom', tl, myRun, 220))) return;
    }

    // Cue 8: `3.1-explore` (Aurora Rim activates — STRICTLY LINEAR ONLY!)
    if (destroyed || myRun !== runSeq) return;
    purePlanes.setInteractive(true, false);
    purePlanes.setOnContinue(() => {
      if (destroyed || myRun !== runSeq) return;
      if (isPaused) setPausedState(false);
      completedBeats.add(0);
      syncTransport();
      void runBeat32(runSeq, true);
    });

    setInteractiveCue(true, false);
    const exploreTxt = getCueText('3.1-explore');
    setCaption(exploreTxt);
    void audio.playBaked('3.1-explore', estimateFallbackMs(exploreTxt));
  };

  // ── BEAT 3.2 — LINEAR WALL -> ACTIVATIONS (Try Linear on Band First -> Hit Wall -> 1D Activations -> Folding Grid) ──
  const runBeat32 = async (myRun: number, continuous: boolean) => {
    activeBeat = 1;
    setInteractiveCue(false, !continuous);
    purePlanes.setInteractive(false, true);

    if (!continuous) {
      hideAllWorldsImmediate();
    } else {
      fullMap.stopTraining();
    }
    beat32Act1.reset();
    balanceDual.enterLinearWallMode(!continuous);
    syncTransport();

    const tl = gsap.timeline();
    if (continuous) {
      fadeOutRoots([beat31Intro.root, purePlanes.root, beat32Act1.root, fullMap.root], tl, 0.34);
    }
    tl.set(balanceDual.root, { display: '' }, continuous ? 0.34 : 0).to(
      balanceDual.root,
      { opacity: 1, duration: 0.44, ease: 'power2.out' },
      continuous ? 0.36 : 0.04
    );

    const wallTxt = getCueText('3.2-linear-wall');
    setCaption(wallTxt);
    void audio.playBaked('3.2-linear-wall', estimateFallbackMs(wallTxt));

    await waitTimeline(tl, myRun);
    if (destroyed || myRun !== runSeq) return;

    setInteractiveCue(true, false);
  };

  const triggerBeat32LinearPayoffAndActivations = async (myRun: number) => {
    if (destroyed || myRun !== runSeq) return;
    balanceDual.lockForLinearPayoff();
    setInteractiveCue(false, false);

    // Cue 2: `3.2-linear-payoff` (Why linear hidden layers collapse back into a single straight cut)
    const payoffTxt = getCueText('3.2-linear-payoff');
    setCaption(payoffTxt);
    const res = await audio.playBaked('3.2-linear-payoff', estimateFallbackMs(payoffTxt));
    if (!res.completed || destroyed || myRun !== runSeq) return;

    const pauseOk = await waitPauseable(getCuePauseMs('3.2-linear-payoff', 900), myRun);
    if (!pauseOk || destroyed || myRun !== runSeq) return;

    // Cue 3: `3.2-what-is` (Motivated transition into 1D activation functions!)
    beat32Act1.reset();
    {
      const tl = gsap.timeline();
      fadeOutRoots([balanceDual.root], tl, 0.36);
      const introTl = gsap.timeline();
      beat32Act1.buildIntroTimeline(introTl);
      tl.add(introTl, 0.34);
      if (!(await playCueWithTimeline('3.2-what-is', tl, myRun, 220))) return;
    }

    // Cue 4: `3.2-linear`
    {
      const tl = gsap.timeline();
      beat32Act1.buildLinearCueTimeline(tl);
      if (!(await playCueWithTimeline('3.2-linear', tl, myRun, 220))) return;
    }

    // Cue 5: `3.2-relu`
    {
      const tl = gsap.timeline();
      beat32Act1.buildReLUCueTimeline(tl);
      if (!(await playCueWithTimeline('3.2-relu', tl, myRun, 220))) return;
    }

    // Cue 6: `3.2-tanh`
    {
      const tl = gsap.timeline();
      beat32Act1.buildTanhCueTimeline(tl);
      if (!(await playCueWithTimeline('3.2-tanh', tl, myRun, 260))) return;
    }

    // Cue 7: `3.2-fold-explore` (Dissolve straight into Dual Planes WITH Linear|ReLU|tanh!)
    if (destroyed || myRun !== runSeq) return;
    purePlanes.reset({ showActivationToggle: true, bareForWalk: false });

    const transTl = gsap.timeline();
    beat32Act1.buildDissolveOutTimeline(transTl);
    const bloomTl = gsap.timeline();
    purePlanes.buildFullBloomRevealTimeline(bloomTl);
    transTl.add(bloomTl, 0.4);
    trackAnim(transTl);

    const foldTxt = getCueText('3.2-fold-explore');
    setCaption(foldTxt);
    void audio.playBaked('3.2-fold-explore', estimateFallbackMs(foldTxt));

    await waitTimeline(transTl, myRun);
    if (destroyed || myRun !== runSeq) return;

    purePlanes.setInteractive(true, false);
    purePlanes.setOnContinue(() => {
      if (destroyed || myRun !== runSeq) return;
      if (isPaused) setPausedState(false);
      completedBeats.add(1);
      syncTransport();
      void runBeat33(runSeq, true);
    });
    setInteractiveCue(true, false);
  };

  // ── BEAT 3.3 — FOLD THE BAND (ReLU -> tanh -> Seamless Into Beat 3.4 Auto-Train) ──
  const runBeat33 = async (myRun: number, continuous: boolean) => {
    activeBeat = 2;
    setInteractiveCue(false, !continuous);
    purePlanes.setInteractive(false, true);
    if (!continuous) {
      hideAllWorldsImmediate();
    } else {
      fullMap.stopTraining();
    }
    syncTransport();

    balanceDual.enterTrioMode(!continuous);

    const tl = gsap.timeline();
    if (continuous) {
      fadeOutRoots([beat31Intro.root, purePlanes.root, beat32Act1.root, fullMap.root], tl, 0.34);
    }
    tl.set(balanceDual.root, { display: '' }, continuous ? 0.34 : 0).to(
      balanceDual.root,
      { opacity: 1, duration: 0.44, ease: 'power2.out' },
      continuous ? 0.36 : 0.04
    );

    const reluTxt = getCueText('3.3-relu');
    setCaption(reluTxt);
    void audio.playBaked('3.3-relu', estimateFallbackMs(reluTxt));

    await waitTimeline(tl, myRun);
    if (destroyed || myRun !== runSeq) return;

    setInteractiveCue(true, false);
  };

  // ── BEAT 3.4 — AUTO-TRAIN (1 Cue -> Pause on Live Adam Balance Band) ───────
  const runBeat34 = async (myRun: number, continuous: boolean) => {
    activeBeat = 3;
    setInteractiveCue(false, !continuous);
    purePlanes.setInteractive(false, true);
    if (!continuous) {
      hideAllWorldsImmediate();
    } else {
      fullMap.stopTraining();
    }
    syncTransport();

    const learnerFolded = continuous && balanceDual.didLearnerFoldBand();
    const alreadyOnBalanceDual = continuous && balanceDual.root.style.display !== 'none';
    balanceDual.enterAutoTrainMode(alreadyOnBalanceDual);

    if (!alreadyOnBalanceDual) {
      const tl = gsap.timeline();
      if (continuous) {
        fadeOutRoots([beat31Intro.root, purePlanes.root, beat32Act1.root, fullMap.root], tl, 0.34);
      }
      tl.set(balanceDual.root, { display: '' }, continuous ? 0.34 : 0).to(
        balanceDual.root,
        { opacity: 1, duration: 0.44, ease: 'power2.out' },
        continuous ? 0.36 : 0.04
      );
      await waitTimeline(tl, myRun);
      if (destroyed || myRun !== runSeq) return;
    }

    setInteractiveCue(true, false);
    const cueId = learnerFolded ? '3.4-auto-train-solved' : '3.4-auto-train-skipped';
    const trainTxt = getCueText(cueId);
    setCaption(trainTxt);
    void audio.playBaked(cueId, estimateFallbackMs(trainTxt));
  };

  // ── BEAT 3.5 — GRAND FINALE: FULL MAP (ATOLL & VALLEYS, 2 Cues) ────────────
  const runBeat35 = async (myRun: number, continuous: boolean) => {
    activeBeat = 4;
    setInteractiveCue(false, !continuous);
    purePlanes.setInteractive(false, true);
    balanceDual.stopTraining();
    if (!continuous) {
      hideAllWorldsImmediate();
    }
    syncTransport();

    fullMap.reset(true);

    const tl = gsap.timeline();
    if (continuous) {
      fadeOutRoots([beat31Intro.root, purePlanes.root, beat32Act1.root, balanceDual.root], tl, 0.38);
    }
    tl.set(fullMap.root, { display: '' }, continuous ? 0.38 : 0).to(
      fullMap.root,
      { opacity: 1, duration: 0.48, ease: 'power2.out' },
      continuous ? 0.4 : 0.04
    );

    const scaleTxt = getCueText('3.5-scale-up');
    setCaption(scaleTxt);
    void audio.playBaked('3.5-scale-up', estimateFallbackMs(scaleTxt));

    await waitTimeline(tl, myRun);
    if (destroyed || myRun !== runSeq) return;

    setInteractiveCue(true, false);
  };

  const triggerBeat35Close = async (myRun: number) => {
    if (destroyed || myRun !== runSeq) return;
    setInteractiveCue(false, false);
    fullMap.enterCloseState();
    completedBeats.add(4);
    syncTransport();

    const closeTxt = getCueText('3.5-close');
    setCaption(closeTxt);
    await audio.playBaked('3.5-close', estimateFallbackMs(closeTxt));
  };

  // ── Top-Level Transport Control (Start, Pause/Resume, Beat Jump, Replay) ───
  const cancelEverything = () => {
    runSeq += 1;
    audio.stop();
    killManagedAnims();
    clearAllWaits();
    balanceDual.stopTraining();
    fullMap.stopTraining();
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

    purePlanes.setGlobalPaused(isPaused);
    beat32Act1.setGlobalPaused(isPaused);
    balanceDual.setGlobalPaused(isPaused);
    fullMap.setGlobalPaused(isPaused);

    if (isPaused) {
      audio.pause();
      for (const anim of ambientAnims) anim.pause();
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
      for (const anim of ambientAnims) anim.resume();
      for (const anim of managedAnims) anim.resume();
      const now = performance.now();
      for (const w of activeWaits) {
        if (w.timeoutId === null) {
          w.startedAt = now;
          w.timeoutId = window.setTimeout(() => {
            w.timeoutId = null;
            w.finish(!destroyed);
          }, Math.max(16, w.remainingMs));
        }
      }
    }
    syncTransport();
  };

  const jumpToBeat = (beat: Beat3Index) => {
    audio.unlock();
    dismissStartScreen();
    cancelEverything();
    if (isPaused) setPausedState(false);

    const myRun = runSeq;
    syncTransport();

    if (beat === 0) void runBeat31(myRun);
    else if (beat === 1) void runBeat32(myRun, false);
    else if (beat === 2) void runBeat33(myRun, false);
    else if (beat === 3) void runBeat34(myRun, false);
    else void runBeat35(myRun, false);
  };

  const togglePlayPause = () => {
    if (!started || completedBeats.has(4)) {
      replayChapter();
      return;
    }
    setPausedState(!isPaused);
  };

  const replayChapter = () => {
    completedBeats.clear();
    jumpToBeat(0);
  };

  startBtn.addEventListener('click', () => jumpToBeat(0));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const role = target?.getAttribute?.('role');
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'BUTTON' ||
        role === 'button' ||
        role === 'slider' ||
        role === 'tab' ||
        role === 'radio' ||
        target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
    togglePlayPause();
  };
  window.addEventListener('keydown', onKeyDown);

  // Initial serene white pre-start state
  hideAllWorldsImmediate();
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
      // Single unified Chapter 3 prototype
    },
    destroy() {
      destroyed = true;
      cancelEverything();
      for (const anim of ambientAnims) anim.kill();
      ambientAnims.clear();
      beat31Intro.destroy();
      purePlanes.destroy();
      beat32Act1.destroy();
      balanceDual.destroy();
      fullMap.destroy();
      unsubSpeaking();
      audio.destroy();
      auroraCue.destroy();
      transport.destroy();
      window.removeEventListener('keydown', onKeyDown);
      removeScopedStyle();
      svg.remove();
      overlay.remove();
    },
  };
}

export const ch3_prototype: SliceDefinition = {
  id: 'ch3',
  code: 'Ch. 3',
  title: 'Chapter 3 — Hidden Space & Learning',
  narration: '',
  defaultVariant: 'full',
  variants: [{ id: 'full', label: 'End-to-End · Audio' }],
  mount(container, options): SliceInstance {
    return renderChapter3Prototype(container, options.setCaption, options.shell, {
      autoStart: options.autoStart,
    });
  },
};
