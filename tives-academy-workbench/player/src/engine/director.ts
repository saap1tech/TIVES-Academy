import { NarratorAudioEngine } from './audio';
import { createAuroraRim } from './auroraRim';
import { createStageBackground } from './backgrounds';
import { createStringTranslator, getChromeText } from './i18n';
import { parseMarkedText } from './markers';
import { createStartOverlay } from './startOverlay';
import { svgEl } from './svg';
import { THEME } from './theme';
import {
  createPartTransport,
  type TransportBeatMeta,
  type TransportSliceMeta,
} from './transport';
import type {
  BeatDefinition,
  BeatInstance,
  BeatRunHandle,
  BeatScript,
  BeatSliceDefinition,
  CueScript,
  PartInstance,
  PartMountOptions,
  PartScript,
} from './types';

export interface CreatePartPlayerConfig {
  unitId: string;
  chapterId: string;
  partId: string;
  code: string;
  estimatedMinutes?: number;
  script: PartScript;
  beats: readonly BeatDefinition[];
}

interface MountedBeatEntry {
  def: BeatDefinition;
  script: BeatScript;
  layer: SVGGElement;
  instance: BeatInstance;
}

interface FlatSliceEntry {
  flatIndex: number;
  beatIndex: number;
  sliceIndex: number;
  isExplicitSlice: boolean;
  beat: MountedBeatEntry;
  slice: BeatSliceDefinition;
}

interface PauseableWait {
  remainingMs: number;
  startedAt: number;
  timeoutId: number | null;
  finish: (ok: boolean) => void;
}

const { stage } = THEME;
const PREV_SLICE_RESTART_THRESHOLD_MS = 1500;
const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

function isInteractiveInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    target.isContentEditable
  ) {
    return true;
  }
  return target.getAttribute('role') === 'slider';
}

function isClickableStageChild(target: EventTarget | null, stageSvg: SVGSVGElement): boolean {
  let node = target as Element | null;
  while (node && node !== stageSvg) {
    const tag = node.tagName.toLowerCase();
    if (
      tag === 'button' ||
      tag === 'a' ||
      tag === 'input' ||
      tag === 'select' ||
      tag === 'textarea' ||
      node.hasAttribute('data-interactive') ||
      node.getAttribute('role') === 'button' ||
      node.getAttribute('role') === 'slider' ||
      node.classList.contains('ta-stage-overlay')
    ) {
      return true;
    }
    const cursor = window.getComputedStyle(node).cursor;
    if (cursor === 'pointer' || cursor === 'grab' || cursor === 'grabbing') {
      return true;
    }
    node = node.parentElement;
  }
  return false;
}

function formatRateLabel(rate: number): string {
  return `${Number.isInteger(rate) ? rate : Number(rate.toFixed(2))}×`;
}

/**
 * Pause-aware Part player and Beat/Slice orchestrator.
 * - Composes an ordered list of modular `BeatDefinition` modules.
 * - Supports both slice-based Beats (`slices[]` with deterministic `snap()`) and
 *   legacy single-pass Beats (`play(run)` wrapped automatically as an implicit slice).
 * - Coordinates `NarratorAudioEngine` (`audio.currentTime` markers + playback speed),
 *   crossfadeable `StageBackground`, `createPartTransport`, `createAuroraRim`,
 *   `createStartOverlay`, `HostBridge`, keyboard shortcuts, and `visibilitychange` auto-pause.
 */
export function createPartPlayer(
  container: HTMLElement,
  config: CreatePartPlayerConfig,
  options: PartMountOptions
): PartInstance {
  container.replaceChildren();

  const { script, beats: beatDefs } = config;
  const { locale, shell, hostBridge, setCaption } = options;
  const uid = Math.random().toString(36).slice(2, 7);

  // Resolve script beats map
  const scriptBeatMap = new Map<string, BeatScript>();
  for (const bs of script.beats) {
    scriptBeatMap.set(bs.id, bs);
  }

  // Filter enabled beats (or solo beat if requested)
  let filteredDefs = beatDefs.filter((def) => {
    const bs = scriptBeatMap.get(def.id);
    if (options.soloBeatId) return def.id === options.soloBeatId;
    return bs ? bs.enabled !== false : true;
  });
  if (filteredDefs.length === 0 && beatDefs.length > 0) {
    filteredDefs = [beatDefs[0]];
  }

  // Index all cues from slices, flat cues, and outroCues
  const cueMap = new Map<string, CueScript>();
  for (const bs of script.beats) {
    for (const sl of bs.slices || []) {
      for (const c of sl.cues || []) cueMap.set(c.id, c);
    }
    for (const c of bs.cues || []) cueMap.set(c.id, c);
    for (const c of bs.outroCues || []) cueMap.set(c.id, c);
  }

  const translate = createStringTranslator(script);

  // Two-layer crossfadeable stage background (`z-index: 0`) behind the SVG stage
  const stageBg = createStageBackground(container);

  // Build transparent 16:9 SVG stage (`.stage-frame` owns `var(--stage-bg)` and `.ta-stage-bg` sits behind)
  const svg = svgEl(
    'svg',
    {
      viewBox: `0 0 ${stage.width} ${stage.height}`,
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'xMidYMid meet',
      class: 'ta-svg-stage',
      style: 'display:block; background:transparent; user-select:none; -webkit-user-select:none;',
    },
    container
  );
  const defs = svgEl('defs', {}, svg);
  const stageWorld = svgEl('g', { class: 'ta-stage-world' }, svg);

  // HTML overlay for start screen and optional beat HUD overlays
  const overlayEl = document.createElement('div');
  overlayEl.className = 'ta-stage-overlay';
  container.appendChild(overlayEl);

  // Container-relative Aurora Rim waiting cue
  const auroraCue = createAuroraRim(shell);

  // Audio engine scoped to locale + optional script TTS voice
  const audio = new NarratorAudioEngine({
    locale,
    voice: script.ttsVoice,
  });

  // Playback runtime state
  let destroyed = false;
  let started = false;
  let isPaused = false;
  let isInteractive = false;
  let isInteractiveAwaitingInput = false;
  let isCompleted = false;
  let activeBeatIdx = 0;
  let activeFlatIdx = 0;
  let runSeq = 0;
  let activeAbortCtrl: AbortController | null = null;
  const completedSlices = new Set<number>();

  // Track active slice elapsed playback time (pause- & speed-aware) for smart `←` behavior
  let sliceElapsedMs = 0;
  let sliceClockResumedAt: number | null = null;

  const getSliceElapsedMs = (): number => {
    if (sliceClockResumedAt === null) return sliceElapsedMs;
    const rawDelta = Math.max(0, performance.now() - sliceClockResumedAt);
    return sliceElapsedMs + rawDelta * audio.getPlaybackRate();
  };

  const resetSliceClock = () => {
    sliceElapsedMs = 0;
    sliceClockResumedAt = isPaused ? null : performance.now();
  };

  const pauseSliceClock = () => {
    if (sliceClockResumedAt !== null) {
      sliceElapsedMs +=
        Math.max(0, performance.now() - sliceClockResumedAt) * audio.getPlaybackRate();
      sliceClockResumedAt = null;
    }
  };

  const resumeSliceClock = () => {
    if (sliceClockResumedAt === null) {
      sliceClockResumedAt = performance.now();
    }
  };

  const managedAnims = new Set<gsap.core.Animation>();
  const activeWaits = new Set<PauseableWait>();
  let resumeWaiter: ((ok: boolean) => void) | null = null;

  const clearResumeWaiter = (ok: boolean) => {
    if (!resumeWaiter) return;
    const fn = resumeWaiter;
    resumeWaiter = null;
    fn(ok);
  };

  const waitUntilResumed = (myRun: number): Promise<boolean> => {
    if (destroyed || myRun !== runSeq) return Promise.resolve(false);
    if (!isPaused) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      clearResumeWaiter(false);
      resumeWaiter = (ok) => {
        resolve(ok && !destroyed && myRun === runSeq);
      };
    });
  };

  const resumeIfPaused = () => {
    if (isPaused) setPausedState(false);
  };

  // Mount every active beat module inside its own hidden SVG layer
  const mountedBeats: MountedBeatEntry[] = filteredDefs.map((def) => {
    const beatScript: BeatScript = scriptBeatMap.get(def.id) ?? {
      id: def.id,
      code: def.code,
      title: def.title,
      type: def.type,
      enabled: true,
      cues: [],
    };
    const layer = svgEl(
      'g',
      { class: `ta-beat-layer ta-beat-${def.id}`, style: 'display:none;' },
      stageWorld
    );
    const variant =
      (options.soloBeatId === def.id && options.variant) ||
      options.variant ||
      def.defaultVariant ||
      def.variants?.[0]?.id ||
      'default';

    const instance = def.mount({
      svg,
      defs,
      root: layer,
      overlayEl,
      uid: `${uid}-${def.id}`,
      locale,
      variant,
      script,
      beatScript,
      audio,
      shell,
      bg: stageBg,
      hostBridge,
      t: translate,
      getCue: (cueId) => cueMap.get(cueId),
      resumeIfPaused,
    });

    return { def, script: beatScript, layer, instance };
  });

  // Flatten all slices across mounted beats into one navigable timeline.
  // Legacy Beats without `slices` are wrapped automatically as a single implicit slice.
  const flatSlices: FlatSliceEntry[] = [];
  const transportMeta: TransportBeatMeta[] = mountedBeats.map((beat, beatIndex) => {
    const hasExplicitSlices = Boolean(beat.instance.slices && beat.instance.slices.length > 0);
    const beatSlices: readonly BeatSliceDefinition[] = hasExplicitSlices
      ? beat.instance.slices!
      : [
          {
            id: beat.def.id,
            title: beat.script.title || beat.def.title,
            interactive: beat.def.type === 'interactive',
            background: beat.script.background,
            snap: () => beat.instance.reset(),
            play: async (run) => {
              if (beat.instance.play) {
                await beat.instance.play(run);
              }
            },
          },
        ];

    const slicesMeta: TransportSliceMeta[] = [];
    beatSlices.forEach((slice, sliceIndex) => {
      const flatIndex = flatSlices.length;
      flatSlices.push({
        flatIndex,
        beatIndex,
        sliceIndex,
        isExplicitSlice: hasExplicitSlices,
        beat,
        slice,
      });
      slicesMeta.push({
        flatIndex,
        beatIndex,
        sliceIndex,
        id: slice.id,
        title: slice.title,
        interactive: slice.interactive,
      });
    });

    return {
      index: beatIndex,
      id: beat.def.id,
      code: beat.script.code || beat.def.code,
      title: beat.script.title || beat.def.title,
      slices: slicesMeta,
    };
  });

  const applyPlaybackRate = (nextRate: number, showToast = true) => {
    const prevRate = audio.getPlaybackRate();
    if (sliceClockResumedAt !== null) {
      const now = performance.now();
      sliceElapsedMs += Math.max(0, now - sliceClockResumedAt) * prevRate;
      sliceClockResumedAt = now;
    }

    audio.setPlaybackRate(nextRate);
    const rate = audio.getPlaybackRate();

    for (const anim of managedAnims) {
      anim.timeScale(rate);
    }

    // Re-scale active pauseable waits smoothly
    for (const w of activeWaits) {
      if (w.timeoutId !== null && !isPaused) {
        window.clearTimeout(w.timeoutId);
        const elapsedWall = Math.max(0, performance.now() - w.startedAt);
        w.remainingMs = Math.max(0, w.remainingMs - elapsedWall * prevRate);
        w.startedAt = performance.now();
        w.timeoutId = window.setTimeout(() => {
          w.timeoutId = null;
          w.finish(true);
        }, Math.max(16, w.remainingMs / rate));
      }
    }

    syncTransport();
    if (showToast) {
      shell.showHud(
        getChromeText(locale, 'speedHud', { rate: formatRateLabel(rate) }),
        'speed'
      );
    }
  };

  const stepPlaybackRate = (delta: -1 | 1) => {
    const current = audio.getPlaybackRate();
    let idx = PLAYBACK_RATES.findIndex((r) => Math.abs(r - current) < 0.01);
    if (idx < 0) idx = 1;
    const nextIdx = Math.max(0, Math.min(PLAYBACK_RATES.length - 1, idx + delta));
    applyPlaybackRate(PLAYBACK_RATES[nextIdx], true);
  };

  const cyclePlaybackRate = () => {
    const current = audio.getPlaybackRate();
    const idx = PLAYBACK_RATES.findIndex((r) => Math.abs(r - current) < 0.01);
    const nextIdx = (idx + 1) % PLAYBACK_RATES.length;
    applyPlaybackRate(PLAYBACK_RATES[nextIdx], true);
  };

  const toggleMute = (showToast = true) => {
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    syncTransport();
    if (showToast) {
      shell.showHud(
        getChromeText(locale, nextMuted ? 'mutedHud' : 'unmutedHud'),
        nextMuted ? 'mute' : 'unmute'
      );
    }
  };

  const toggleCaptionsWithHud = () => {
    const visible = shell.toggleCaptions();
    shell.showHud(
      getChromeText(locale, visible ? 'captionsOnHud' : 'captionsOffHud'),
      'captions'
    );
  };

  const toggleFullscreenWithHud = () => {
    const willEnter = !shell.isFullscreen();
    shell.toggleFullscreen();
    shell.showHud(
      getChromeText(locale, willEnter ? 'fullscreenHud' : 'exitFullscreenHud'),
      'fullscreen'
    );
  };

  const transport = createPartTransport(shell, transportMeta, locale, {
    onTogglePlayPause: () => togglePlayPause(false),
    onPrevSlice: () => stepPrevSlice(false),
    onNextSlice: () => stepNextSlice(false),
    onSelectBeat: (beatIdx) => jumpToBeatIndex(beatIdx),
    onSelectSlice: (flatIdx) => jumpToSlice(flatIdx),
    onToggleMute: () => toggleMute(false),
    onCycleSpeed: () => cyclePlaybackRate(),
    onToggleCaptions: () => toggleCaptionsWithHud(),
    onToggleShortcuts: () => shell.toggleShortcutsModal(),
    onToggleFullscreen: () => shell.toggleFullscreen(),
  });

  const unsubSpeaking = audio.onSpeakingChange((speaking) => {
    transport.setSpeaking(speaking);
  });

  const syncTransport = () => {
    transport.sync({
      activeBeat: activeBeatIdx,
      activeFlatSlice: activeFlatIdx,
      totalSlices: flatSlices.length,
      completedSlices,
      paused: isPaused,
      muted: audio.isMuted(),
      playbackRate: audio.getPlaybackRate(),
      captionsVisible: shell.isCaptionsVisible(),
      fullscreen: shell.isFullscreen(),
      interactive: isInteractive,
      pauseDisabled: isInteractiveAwaitingInput,
      started,
      completed: isCompleted,
    });
  };

  const unsubFs = shell.onFullscreenChange(() => syncTransport());
  const unsubCaptions = shell.onCaptionsChange(() => syncTransport());

  const hasSliceCues = (entry: FlatSliceEntry | undefined): boolean => {
    if (!entry) return false;
    if (entry.isExplicitSlice) {
      const sliceScript = entry.beat.script.slices?.find((s) => s.id === entry.slice.id);
      return Boolean(sliceScript?.cues && sliceScript.cues.length > 0);
    }
    return Boolean(entry.beat.script.cues && entry.beat.script.cues.length > 0);
  };

  const setInteractiveCue = (active: boolean, immediate = false) => {
    isInteractive = active;
    if (!active) {
      isInteractiveAwaitingInput = false;
    } else if (!hasSliceCues(flatSlices[activeFlatIdx])) {
      isInteractiveAwaitingInput = true;
      if (flatSlices[activeFlatIdx]?.isExplicitSlice) {
        setCaption('');
      }
    }
    auroraCue.setInteractive(active, immediate);
    syncTransport();
  };

  const trackAnim = <T extends gsap.core.Animation>(anim: T): T => {
    managedAnims.add(anim);
    anim.timeScale(audio.getPlaybackRate());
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

  const cancelCurrentRun = () => {
    runSeq += 1;
    clearResumeWaiter(false);
    if (activeAbortCtrl) {
      activeAbortCtrl.abort();
      activeAbortCtrl = null;
    }
    audio.stop();
    clearAllWaits();
    killManagedAnims();
    pauseSliceClock();
    isInteractiveAwaitingInput = false;
    setInteractiveCue(false, true);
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
        const delayWall = Math.max(16, ms / audio.getPlaybackRate());
        entry.timeoutId = window.setTimeout(() => {
          entry.timeoutId = null;
          entry.finish(true);
        }, delayWall);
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

  const setPausedState = (paused: boolean) => {
    if (destroyed || !started || isInteractiveAwaitingInput || isPaused === paused) return;
    isPaused = paused;
    const rate = audio.getPlaybackRate();
    if (paused) {
      pauseSliceClock();
      audio.pause();
      for (const anim of managedAnims) anim.pause();
      for (const w of activeWaits) {
        if (w.timeoutId !== null) {
          window.clearTimeout(w.timeoutId);
          w.timeoutId = null;
          const elapsedWall = Math.max(0, performance.now() - w.startedAt);
          w.remainingMs = Math.max(0, w.remainingMs - elapsedWall * rate);
        }
      }
    } else {
      resumeSliceClock();
      audio.resume();
      for (const anim of managedAnims) {
        if (anim.paused()) {
          anim.timeScale(rate);
          anim.resume();
        }
      }
      for (const w of activeWaits) {
        if (w.timeoutId === null) {
          w.startedAt = performance.now();
          w.timeoutId = window.setTimeout(() => {
            w.timeoutId = null;
            w.finish(true);
          }, Math.max(16, w.remainingMs / rate));
        }
      }
      clearResumeWaiter(true);
    }
    syncTransport();
  };

  let visibleBeatIdx = -1;
  const showOnlyBeat = (beatIdx: number) => {
    if (visibleBeatIdx === beatIdx) return;
    mountedBeats.forEach((entry, i) => {
      if (i === beatIdx) {
        entry.layer.style.display = '';
      } else {
        entry.layer.style.display = 'none';
        entry.instance.reset();
      }
    });
    visibleBeatIdx = beatIdx;
  };

  const resolveSliceDefaultBg = (entry: FlatSliceEntry) => {
    const sliceScript = entry.beat.script.slices?.find((s) => s.id === entry.slice.id);
    return (
      entry.slice.background ??
      sliceScript?.background ??
      entry.beat.script.background ??
      'default'
    );
  };

  const resolveSliceFirstCaption = (entry: FlatSliceEntry): string | null => {
    const sliceScript = entry.beat.script.slices?.find((s) => s.id === entry.slice.id);
    const firstCue = sliceScript?.cues?.[0] ?? entry.beat.script.cues?.[0];
    if (!firstCue?.text) return null;
    return parseMarkedText(firstCue.text).displayText || null;
  };

  const runFromFlatSlice = async (startFlatIdx: number, startPaused = false) => {
    cancelCurrentRun();
    if (destroyed || flatSlices.length === 0) return;

    const clampedStart = Math.max(0, Math.min(startFlatIdx, flatSlices.length - 1));
    const myRun = runSeq;
    const abortCtrl = new AbortController();
    activeAbortCtrl = abortCtrl;
    isPaused = startPaused;
    isCompleted = false;
    if (startPaused) {
      audio.pause();
    } else {
      audio.unlock();
    }

    let lastReportedBeatIdx = -1;

    for (let idx = clampedStart; idx < flatSlices.length; idx++) {
      if (destroyed || myRun !== runSeq) return;

      const entry = flatSlices[idx];
      activeFlatIdx = idx;
      activeBeatIdx = entry.beatIndex;

      showOnlyBeat(entry.beatIndex);
      killManagedAnims();
      stageBg.set(resolveSliceDefaultBg(entry));
      entry.slice.snap();
      setInteractiveCue(false, true);
      resetSliceClock();

      if (isPaused) {
        const previewCaption = resolveSliceFirstCaption(entry);
        setCaption(previewCaption ?? '');
      }
      syncTransport();

      if (entry.beatIndex !== lastReportedBeatIdx) {
        lastReportedBeatIdx = entry.beatIndex;
        hostBridge.reportProgress({
          unitId: config.unitId,
          chapterId: config.chapterId,
          partId: config.partId,
          beatId: entry.beat.def.id,
          beatIndex: entry.beatIndex,
          totalBeats: mountedBeats.length,
          progress: idx / flatSlices.length,
        });
      }

      if (isPaused) {
        const resumed = await waitUntilResumed(myRun);
        if (!resumed || destroyed || myRun !== runSeq) return;
      }

      const markCurrentDone = () => {
        if (!completedSlices.has(idx)) {
          completedSlices.add(idx);
          syncTransport();
        }
      };

      const runHandle: BeatRunHandle = {
        runSeq: myRun,
        signal: abortCtrl.signal,
        isCurrent: () => !destroyed && myRun === runSeq,
        waitPauseable: (ms) => waitPauseable(ms, myRun),
        trackAnim,
        waitTimeline: (tl) => waitTimeline(tl, myRun),
        speakCue: async (cueId, cueOpts) => {
          if (destroyed || myRun !== runSeq) return false;
          isInteractiveAwaitingInput = false;
          syncTransport();

          const cue = cueMap.get(cueId) ?? { id: cueId, text: '' };
          const parsed = parseMarkedText(cue.text || '');
          if (parsed.displayText) {
            setCaption(parsed.displayText);
          }

          const result = await audio.playCue({
            cue,
            locale,
            signal: abortCtrl.signal,
            onMarker: (markerId, timeMs) => {
              if (destroyed || myRun !== runSeq) return;
              cueOpts?.onMarker?.[markerId]?.(timeMs);
              cueOpts?.onAnyMarker?.(markerId, timeMs);
            },
            onProgress: cueOpts?.onProgress
              ? (fraction, currentMs, durationMs) => {
                  if (destroyed || myRun !== runSeq) return;
                  cueOpts.onProgress?.(fraction, currentMs, durationMs);
                }
              : undefined,
          });

          if (!result.completed || destroyed || myRun !== runSeq) return false;
          const pauseMs = cueOpts?.pauseAfterMs ?? cue.pauseAfterMs ?? 300;
          if (pauseMs > 0) {
            const waited = await waitPauseable(pauseMs, myRun);
            if (!waited) return false;
          }

          if (isInteractive || (entry.isExplicitSlice && Boolean(entry.slice.interactive))) {
            isInteractiveAwaitingInput = true;
            if (entry.isExplicitSlice) {
              setCaption('');
            }
            syncTransport();
          }
          return true;
        },
        speakLive: async (text) => {
          if (destroyed || myRun !== runSeq) return false;
          const clean = parseMarkedText(text).displayText;
          if (clean) setCaption(clean);
          const result = await audio.speakLive(clean, {
            signal: abortCtrl.signal,
            locale,
            voice: script.ttsVoice,
          });
          return result.completed && !destroyed && myRun === runSeq;
        },
        setCaption: (text) => {
          if (!destroyed && myRun === runSeq) {
            setCaption(parseMarkedText(text).displayText);
          }
        },
        setInteractiveCue: (active, immediate) => {
          if (!destroyed && myRun === runSeq) setInteractiveCue(active, immediate);
        },
        setBackground: (bg, bgOpts) => {
          if (destroyed || myRun !== runSeq) return;
          const tween = stageBg.set(bg, bgOpts);
          if (tween) trackAnim(tween);
        },
        completeBeat: markCurrentDone,
      };

      await entry.slice.play(runHandle);
      if (destroyed || myRun !== runSeq) return;

      markCurrentDone();
      setInteractiveCue(false);
    }

    if (destroyed || myRun !== runSeq) return;
    isCompleted = true;
    pauseSliceClock();

    if (mountedBeats.length > 0) {
      hostBridge.reportProgress({
        unitId: config.unitId,
        chapterId: config.chapterId,
        partId: config.partId,
        beatId: mountedBeats[mountedBeats.length - 1].def.id,
        beatIndex: mountedBeats.length - 1,
        totalBeats: mountedBeats.length,
        progress: 1,
      });
    }
    hostBridge.reportComplete({
      unitId: config.unitId,
      chapterId: config.chapterId,
      partId: config.partId,
    });
    syncTransport();
  };

  const resolveInitialFlatIndex = (): number => {
    if (options.initialSliceId) {
      const idx = flatSlices.findIndex((s) => s.slice.id === options.initialSliceId);
      if (idx >= 0) return idx;
    }
    const targetBeat = options.soloBeatId || options.initialBeatId;
    if (targetBeat) {
      const idx = flatSlices.findIndex((s) => s.beat.def.id === targetBeat);
      if (idx >= 0) return idx;
    }
    return 0;
  };

  const startAtFlatIndex = (flatIdx = resolveInitialFlatIndex()) => {
    if (destroyed) return;
    started = true;
    startOverlay.hide();
    void runFromFlatSlice(flatIdx, false);
  };

  const replayPart = (showToast = false) => {
    if (destroyed) return;
    completedSlices.clear();
    started = true;
    startOverlay.hide();
    void runFromFlatSlice(0, false);
    if (showToast) {
      shell.showHud(getChromeText(locale, 'replay'), 'replay');
    }
  };

  const jumpToSlice = (flatIdx: number, showToast = false) => {
    if (destroyed || flatSlices.length === 0) return;
    const clamped = Math.max(0, Math.min(flatIdx, flatSlices.length - 1));
    if (!started) {
      startAtFlatIndex(clamped);
      return;
    }
    if (showToast) {
      const target = flatSlices[clamped];
      const title = target.slice.title ? ` · ${target.slice.title}` : '';
      shell.showHud(
        `${clamped + 1} / ${flatSlices.length}${title}`,
        clamped >= activeFlatIdx ? 'next' : 'prev'
      );
    }
    void runFromFlatSlice(clamped, isPaused);
  };

  const jumpToBeatIndex = (beatIdx: number) => {
    const found = flatSlices.find((s) => s.beatIndex === beatIdx);
    if (found) jumpToSlice(found.flatIndex);
  };

  const stepNextSlice = (showToast = false) => {
    if (!started) {
      startAtFlatIndex(0);
      return;
    }
    if (activeFlatIdx < flatSlices.length - 1) {
      jumpToSlice(activeFlatIdx + 1, showToast);
    }
  };

  const stepPrevSlice = (showToast = false, forcePrev = false) => {
    if (!started) {
      startAtFlatIndex(0);
      return;
    }
    if (!forcePrev && getSliceElapsedMs() > PREV_SLICE_RESTART_THRESHOLD_MS) {
      if (showToast) shell.showHud(getChromeText(locale, 'restartSlice'), 'prev');
      jumpToSlice(activeFlatIdx, false);
    } else {
      jumpToSlice(Math.max(0, activeFlatIdx - 1), showToast);
    }
  };

  const togglePlayPause = (showToast = false) => {
    if (destroyed || isInteractiveAwaitingInput) return;
    if (!started) {
      startAtFlatIndex();
      if (showToast) shell.showHud(getChromeText(locale, 'playingHud'), 'play');
      return;
    }
    if (isCompleted) {
      replayPart(showToast);
      return;
    }
    const nextPaused = !isPaused;
    setPausedState(nextPaused);
    if (showToast) {
      shell.showHud(
        getChromeText(locale, nextPaused ? 'pausedHud' : 'playingHud'),
        nextPaused ? 'pause' : 'play'
      );
    }
  };

  // Pre-start overlay
  const kickerTitle = options.soloBeatId
    ? `${getChromeText(locale, 'soloBeatBadge')} · ${mountedBeats[0]?.script.title ?? options.soloBeatId}`
    : `${config.code} · ${script.title}`;
  const startOverlay = createStartOverlay(overlayEl, {
    kicker: kickerTitle,
    buttonLabel: getChromeText(locale, 'startPart', { title: script.title }),
    subtitle: getChromeText(locale, 'startSubtitle', {
      minutes: config.estimatedMinutes ?? 2,
    }),
    onStart: () => startAtFlatIndex(),
  });

  // Single-click (play/pause) & double-click (fullscreen) on non-interactive stage background
  let stageClickTimer: number | null = null;
  const onStageClick = (e: MouseEvent) => {
    if (destroyed || !started || isInteractive || e.button !== 0) return;
    if (isClickableStageChild(e.target, svg)) return;

    if (e.detail === 1) {
      if (stageClickTimer !== null) window.clearTimeout(stageClickTimer);
      stageClickTimer = window.setTimeout(() => {
        stageClickTimer = null;
        if (!destroyed && started && !isInteractive) {
          togglePlayPause(true);
        }
      }, 190);
    } else if (e.detail >= 2) {
      if (stageClickTimer !== null) {
        window.clearTimeout(stageClickTimer);
        stageClickTimer = null;
      }
      toggleFullscreenWithHud();
    }
  };
  svg.addEventListener('click', onStageClick);

  // Auto-pause on tab hidden during non-interactive playback
  const onVisibilityChange = () => {
    if (
      document.hidden &&
      started &&
      !isPaused &&
      !isInteractiveAwaitingInput &&
      !isCompleted
    ) {
      setPausedState(true);
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Keyboard shortcuts
  const onKeyDown = (e: KeyboardEvent) => {
    if (destroyed || e.metaKey || e.ctrlKey || e.altKey) return;
    if (isInteractiveInputTarget(e.target)) return;
    if (shell.isShortcutsModalOpen()) return;

    if (e.code === 'Space' || (!e.shiftKey && e.code === 'KeyK')) {
      if (isInteractiveAwaitingInput) return;
      e.preventDefault();
      togglePlayPause(true);
    } else if (e.code === 'ArrowRight' || (!e.shiftKey && e.code === 'KeyL')) {
      e.preventDefault();
      stepNextSlice(true);
    } else if (e.code === 'ArrowLeft' || (!e.shiftKey && e.code === 'KeyJ')) {
      e.preventDefault();
      stepPrevSlice(true, e.shiftKey);
    } else if (!e.shiftKey && e.code === 'KeyM') {
      e.preventDefault();
      toggleMute(true);
    } else if (!e.shiftKey && e.code === 'KeyC') {
      e.preventDefault();
      toggleCaptionsWithHud();
    } else if (!e.shiftKey && e.code === 'KeyF') {
      e.preventDefault();
      toggleFullscreenWithHud();
    } else if (e.code === 'KeyR') {
      if (!started) return;
      e.preventDefault();
      replayPart(true);
    } else if (e.shiftKey && e.code === 'Comma') {
      e.preventDefault();
      stepPlaybackRate(-1);
    } else if (e.shiftKey && e.code === 'Period') {
      e.preventDefault();
      stepPlaybackRate(1);
    } else if (e.code === 'Home' || (!e.shiftKey && e.code === 'Digit0')) {
      e.preventDefault();
      jumpToSlice(0, true);
    } else if (e.code === 'End') {
      e.preventDefault();
      jumpToSlice(Math.max(0, flatSlices.length - 1), true);
    } else if (!e.shiftKey && /^Digit[1-9]$/.test(e.code)) {
      const digit = Number(e.code.slice(5));
      if (flatSlices.length > 0) {
        e.preventDefault();
        const targetIdx =
          flatSlices.length <= 9
            ? Math.min(flatSlices.length - 1, digit - 1)
            : Math.min(flatSlices.length - 1, Math.floor((digit / 10) * flatSlices.length));
        jumpToSlice(targetIdx, true);
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Initial sync
  syncTransport();
  if (options.autoStart) {
    startAtFlatIndex();
  } else {
    setCaption('');
  }

  return {
    replay: () => replayPart(false),
    jumpToBeat(beatId: string) {
      const idx = mountedBeats.findIndex((b) => b.def.id === beatId);
      if (idx >= 0) jumpToBeatIndex(idx);
    },
    jumpToSlice: (idx) => jumpToSlice(idx, false),
    stepNextSlice: () => stepNextSlice(false),
    stepPrevSlice: () => stepPrevSlice(false),
    togglePlayPause: () => togglePlayPause(false),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (stageClickTimer !== null) window.clearTimeout(stageClickTimer);
      cancelCurrentRun();
      svg.removeEventListener('click', onStageClick);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
      unsubSpeaking();
      unsubFs();
      unsubCaptions();
      for (const b of mountedBeats) b.instance.destroy();
      transport.destroy();
      startOverlay.destroy();
      auroraCue.destroy();
      audio.destroy();
      stageBg.destroy();
      container.replaceChildren();
    },
  };
}
