import { apiUrl, playerLocale } from '../api';
import chapterOne from '../../../rock-content/chapter-01.json';
import chapterTwo from '../../../rock-content/chapter-02.json';
import chapterThree from '../../../rock-content/chapter-03.json';

export interface PlayResult {
  completed: boolean;
  usedAudio: boolean;
}

type SpeakingListener = (speaking: boolean) => void;

const LIVE_TTS_TIMEOUT_MS = 12000;
const AUDIO_LOAD_TIMEOUT_MS = 8000;

/** Persists mute preference seamlessly across chapter switches in the same session. */
let sharedMutedState = false;

const liveCueText = new Map<string, string>(
  [chapterOne, chapterTwo, chapterThree].flatMap(chapter =>
    chapter.beats.flatMap(beat => beat.cues.map(cue => [cue.id, cue.text] as [string, string]))
  )
);

function estimateReadingMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // ~155 wpm conversational pacing, clamped comfortably
  return Math.max(2000, Math.min(7000, Math.round((words / 155) * 60_000) + 500));
}

export class NarratorAudioEngine {
  private currentAudio: HTMLAudioElement | null = null;
  private currentObjectUrl: string | null = null;
  private activeFetchCtrl: AbortController | null = null;
  private activeCleanup: (() => void) | null = null;
  private pendingStartHook: (() => void) | null = null;

  private fallbackTimer: {
    remainingMs: number;
    startedAt: number;
    timeoutId: number | null;
    onDone: () => void;
    onCancel: () => void;
  } | null = null;

  private muted = sharedMutedState;
  private paused = false;
  private activeAudioPlaying = false;
  private speaking = false;
  private destroyed = false;
  private playSeq = 0;

  private readonly speakingListeners = new Set<SpeakingListener>();

  /** Call inside a user click gesture to prime browser audio playback. */
  public unlock(): void {
    // Nothing invasive needed; playback calls right after click run within gesture window.
    if (this.paused) {
      this.paused = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    sharedMutedState = muted;
    if (this.muted === muted) return;
    this.muted = muted;
    if (this.currentAudio) {
      this.currentAudio.muted = muted;
    }
    this.syncSpeaking();
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isPlaying(): boolean {
    return this.activeAudioPlaying && !this.paused;
  }

  public onSpeakingChange(cb: SpeakingListener): () => void {
    this.speakingListeners.add(cb);
    cb(this.speaking);
    return () => {
      this.speakingListeners.delete(cb);
    };
  }

  public pause(): void {
    if (this.destroyed || this.paused) return;
    this.paused = true;

    if (this.currentAudio && !this.currentAudio.paused) {
      try {
        this.currentAudio.pause();
      } catch {
        // Ignore pause race errors
      }
    }

    if (this.fallbackTimer && this.fallbackTimer.timeoutId !== null) {
      window.clearTimeout(this.fallbackTimer.timeoutId);
      this.fallbackTimer.timeoutId = null;
      const elapsed = performance.now() - this.fallbackTimer.startedAt;
      this.fallbackTimer.remainingMs = Math.max(0, this.fallbackTimer.remainingMs - elapsed);
    }

    this.syncSpeaking();
  }

  public resume(): void {
    if (this.destroyed || !this.paused) return;
    this.paused = false;

    if (this.pendingStartHook) {
      const hook = this.pendingStartHook;
      this.pendingStartHook = null;
      hook();
      this.syncSpeaking();
      return;
    }

    if (this.currentAudio && this.currentAudio.paused && !this.currentAudio.ended) {
      this.currentAudio.play().catch(() => {
        // Handled by audio error/fallback path if unrecoverable
      });
    }

    if (this.fallbackTimer && this.fallbackTimer.timeoutId === null) {
      this.fallbackTimer.startedAt = performance.now();
      const timerRef = this.fallbackTimer;
      timerRef.timeoutId = window.setTimeout(() => {
        if (this.fallbackTimer !== timerRef) return;
        this.fallbackTimer = null;
        timerRef.onDone();
      }, Math.max(16, timerRef.remainingMs));
    }

    this.syncSpeaking();
  }

  public stop(): void {
    this.playSeq += 1;
    this.stopInternal();
  }

  public destroy(): void {
    this.destroyed = true;
    this.stop();
    this.speakingListeners.clear();
  }

  /**
   * Loads and plays `/audio/${cueId}.mp3`.
   * Resolves cleanly when playback ends, or falls back gracefully to a pause-aware
   * timer if the clip is missing or blocked — never hangs.
   */
  public async playBaked(
    cueId: string,
    fallbackDurationMs = 3200
  ): Promise<PlayResult> {
    if (this.destroyed) return { completed: false, usedAudio: false };
    const narration = liveCueText.get(cueId)?.trim();
    if (narration) return this.speakLive(narration);
    const seq = ++this.playSeq;
    this.stopInternal();

    const base = import.meta.env.BASE_URL || '/';
    const url = `${base}audio/${encodeURIComponent(cueId)}.mp3`;
    return this.playAudioUrl(seq, url, fallbackDurationMs, false);
  }

  /**
   * Synthesizes and plays dynamic narrator speech via `POST /api/tts` (`{ text }`).
   * Revokes the Blob object URL on cleanup, and falls back gracefully if offline/failed.
   */
  public async speakLive(
    text: string,
    signal?: AbortSignal
  ): Promise<PlayResult> {
    const trimmed = text.trim();
    if (this.destroyed || !trimmed) {
      return { completed: !this.destroyed, usedAudio: false };
    }
    if (signal?.aborted) {
      return { completed: false, usedAudio: false };
    }

    const seq = ++this.playSeq;
    this.stopInternal();

    const fallbackMs = estimateReadingMs(trimmed);
    const ctrl = new AbortController();
    this.activeFetchCtrl = ctrl;

    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      ctrl.abort();
    }, LIVE_TTS_TIMEOUT_MS);

    const onExternalAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch(apiUrl('/api/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed, locale: playerLocale(), voice: 'narrator' }),
        signal: ctrl.signal,
      });

      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (this.activeFetchCtrl === ctrl) {
        this.activeFetchCtrl = null;
      }

      if (this.destroyed || seq !== this.playSeq || signal?.aborted) {
        return { completed: false, usedAudio: false };
      }

      if (!res.ok) {
        console.warn(`[narratorAudio] /api/tts returned HTTP ${res.status}; using timed fallback`);
        return this.runFallbackTimer(seq, fallbackMs);
      }

      const blob = await res.blob();
      if (this.destroyed || seq !== this.playSeq || signal?.aborted) {
        return { completed: false, usedAudio: false };
      }

      if (!blob || blob.size === 0) {
        return this.runFallbackTimer(seq, fallbackMs);
      }

      const objectUrl = URL.createObjectURL(blob);
      this.currentObjectUrl = objectUrl;
      return this.playAudioUrl(seq, objectUrl, fallbackMs, true);
    } catch (err) {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (this.activeFetchCtrl === ctrl) {
        this.activeFetchCtrl = null;
      }

      if (this.destroyed || seq !== this.playSeq || signal?.aborted) {
        return { completed: false, usedAudio: false };
      }

      if (timedOut) {
        console.warn('[narratorAudio] /api/tts timed out; using timed fallback');
      } else {
        console.warn('[narratorAudio] /api/tts unavailable; using timed fallback:', err);
      }
      return this.runFallbackTimer(seq, fallbackMs);
    }
  }

  private playAudioUrl(
    seq: number,
    url: string,
    fallbackDurationMs: number,
    isObjectUrl: boolean
  ): Promise<PlayResult> {
    return new Promise<PlayResult>((resolve) => {
      if (this.destroyed || seq !== this.playSeq) {
        if (isObjectUrl) this.revokeObjectUrl(url);
        resolve({ completed: false, usedAudio: false });
        return;
      }

      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.muted = this.muted;
      this.currentAudio = audio;

      let settled = false;
      let loadTimeoutId: number | null = null;

      const clearLoadTimeout = () => {
        if (loadTimeoutId !== null) {
          window.clearTimeout(loadTimeoutId);
          loadTimeoutId = null;
        }
      };

      const detachListeners = () => {
        clearLoadTimeout();
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
      };

      const cleanupAudio = () => {
        detachListeners();
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // Ignore teardown errors
        }
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        if (isObjectUrl) {
          this.revokeObjectUrl(url);
        }
        this.activeAudioPlaying = false;
        this.syncSpeaking();
      };

      const finish = (result: PlayResult) => {
        if (settled) return;
        settled = true;
        if (this.activeCleanup === cancelHandler) {
          this.activeCleanup = null;
        }
        this.pendingStartHook = null;
        cleanupAudio();
        resolve(result);
      };

      const fallbackToTimer = () => {
        if (settled) return;
        settled = true;
        if (this.activeCleanup === cancelHandler) {
          this.activeCleanup = null;
        }
        this.pendingStartHook = null;
        cleanupAudio();
        if (this.destroyed || seq !== this.playSeq) {
          resolve({ completed: false, usedAudio: false });
          return;
        }
        void this.runFallbackTimer(seq, fallbackDurationMs).then(resolve);
      };

      const cancelHandler = () => {
        finish({ completed: false, usedAudio: false });
      };

      const onPlaying = () => {
        if (settled || seq !== this.playSeq) return;
        clearLoadTimeout();
        this.activeAudioPlaying = true;
        this.syncSpeaking();
      };

      const onEnded = () => {
        finish({ completed: true, usedAudio: true });
      };

      const onError = () => {
        fallbackToTimer();
      };

      this.activeCleanup = cancelHandler;
      audio.addEventListener('playing', onPlaying);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);

      const startPlayback = () => {
        if (settled || this.destroyed || seq !== this.playSeq) return;
        clearLoadTimeout();
        loadTimeoutId = window.setTimeout(() => {
          if (!settled && !this.activeAudioPlaying && !this.paused) {
            fallbackToTimer();
          }
        }, AUDIO_LOAD_TIMEOUT_MS);

        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (settled || this.destroyed || seq !== this.playSeq) return;
            if (this.paused) {
              // Interrupted by immediate pause() — resume() will restart it cleanly
              return;
            }
            fallbackToTimer();
          });
        }
      };

      if (this.paused) {
        this.pendingStartHook = startPlayback;
      } else {
        startPlayback();
      }
    });
  }

  private runFallbackTimer(seq: number, durationMs: number): Promise<PlayResult> {
    return new Promise<PlayResult>((resolve) => {
      if (this.destroyed || seq !== this.playSeq) {
        resolve({ completed: false, usedAudio: false });
        return;
      }

      const safeMs = Math.max(400, durationMs);
      const timerEntry: NonNullable<NarratorAudioEngine['fallbackTimer']> = {
        remainingMs: safeMs,
        startedAt: performance.now(),
        timeoutId: null,
        onDone: () => {
          resolve({ completed: true, usedAudio: false });
        },
        onCancel: () => {
          resolve({ completed: false, usedAudio: false });
        },
      };

      this.fallbackTimer = timerEntry;

      if (!this.paused) {
        timerEntry.timeoutId = window.setTimeout(() => {
          if (this.fallbackTimer !== timerEntry) return;
          this.fallbackTimer = null;
          timerEntry.onDone();
        }, safeMs);
      }
    });
  }

  private stopInternal(): void {
    this.pendingStartHook = null;

    if (this.activeFetchCtrl) {
      this.activeFetchCtrl.abort();
      this.activeFetchCtrl = null;
    }

    if (this.fallbackTimer) {
      const t = this.fallbackTimer;
      this.fallbackTimer = null;
      if (t.timeoutId !== null) {
        window.clearTimeout(t.timeoutId);
      }
      t.onCancel();
    }

    if (this.activeCleanup) {
      const fn = this.activeCleanup;
      this.activeCleanup = null;
      fn();
    }

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.removeAttribute('src');
        this.currentAudio.load();
      } catch {
        // Ignore
      }
      this.currentAudio = null;
    }

    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }

    this.activeAudioPlaying = false;
    this.syncSpeaking();
  }

  private revokeObjectUrl(url: string): void {
    if (this.currentObjectUrl === url) {
      this.currentObjectUrl = null;
    }
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  }

  private syncSpeaking(): void {
    const next = this.activeAudioPlaying && !this.paused && !this.muted;
    if (next === this.speaking) return;
    this.speaking = next;
    for (const cb of this.speakingListeners) {
      cb(this.speaking);
    }
  }
}
