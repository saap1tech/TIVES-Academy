import { apiUrl, audioUrl } from './api';
import { parseMarkedText, resolveCueMarkers, type ResolvedMarker } from './markers';
import type { CueScript, Locale } from './types';

export interface PlayResult {
  completed: boolean;
  usedAudio: boolean;
  durationMs?: number;
}

export interface PlayCueResult {
  completed: boolean;
  usedAudio: boolean;
  durationMs: number;
}

export interface PlayCueOptions {
  cue: CueScript;
  locale?: Locale;
  signal?: AbortSignal;
  onMarker?: (markerId: string, timeMs: number) => void;
  onProgress?: (fraction: number, currentMs: number, durationMs: number) => void;
}

type SpeakingListener = (speaking: boolean) => void;

const LIVE_TTS_TIMEOUT_MS = 12000;
const AUDIO_LOAD_TIMEOUT_MS = 8000;

/** Persists mute & speed preferences seamlessly across Part switches in the same session. */
let sharedMutedState = false;
let sharedPlaybackRate = 1;

export function estimateReadingMs(text: string): number {
  const clean = parseMarkedText(text).displayText;
  const words = clean.trim().split(/\s+/).filter(Boolean).length;
  // ~155 wpm conversational pacing, clamped comfortably
  return Math.max(1800, Math.min(11000, Math.round((words / 155) * 60_000) + 500));
}

export interface NarratorAudioOptions {
  locale?: Locale;
  voice?: string;
}

interface ActivePlaybackClock {
  kind: 'audio' | 'fallback';
  pause(): void;
  resume(): void;
  stop(): void;
}

/**
 * Pause-aware, locale-scoped narrator audio engine with strictly `audio.currentTime`-driven
 * visual marker scheduling, playback speed control, and live `/api/tts` support.
 */
export class NarratorAudioEngine {
  private activeClock: ActivePlaybackClock | null = null;
  private activeAudioEl: HTMLAudioElement | null = null;
  private activeFetchCtrl: AbortController | null = null;
  private currentObjectUrl: string | null = null;

  private locale: Locale;
  private voice?: string;
  private muted = sharedMutedState;
  private playbackRate = sharedPlaybackRate;
  private paused = false;
  private speaking = false;
  private destroyed = false;
  private playSeq = 0;

  private readonly speakingListeners = new Set<SpeakingListener>();

  constructor(opts: NarratorAudioOptions = {}) {
    this.locale = opts.locale ?? 'en';
    this.voice = opts.voice;
  }

  public setLocale(locale: Locale, voice?: string): void {
    this.locale = locale;
    if (voice !== undefined) this.voice = voice;
  }

  public getLocale(): Locale {
    return this.locale;
  }

  /** Call inside a user click gesture to prime browser audio playback. */
  public unlock(): void {
    if (this.paused) {
      this.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    sharedMutedState = muted;
    if (this.muted === muted) return;
    this.muted = muted;
    if (this.activeAudioEl) {
      this.activeAudioEl.muted = muted;
    }
    this.syncSpeaking();
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.75, Math.min(2.0, Number(rate.toFixed(2))));
    sharedPlaybackRate = clamped;
    this.playbackRate = clamped;
    if (this.activeAudioEl) {
      this.activeAudioEl.playbackRate = clamped;
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public isPlaying(): boolean {
    return Boolean(
      !this.destroyed &&
        this.activeClock &&
        this.activeClock.kind === 'audio' &&
        !this.paused
    );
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
    this.activeClock?.pause();
    this.syncSpeaking();
  }

  public resume(): void {
    if (this.destroyed || !this.paused) return;
    this.paused = false;
    this.activeClock?.resume();
    this.syncSpeaking();
  }

  public stop(): void {
    this.playSeq += 1;
    if (this.activeFetchCtrl) {
      this.activeFetchCtrl.abort();
      this.activeFetchCtrl = null;
    }
    const prev = this.activeClock;
    this.activeClock = null;
    this.activeAudioEl = null;
    prev?.stop();
    if (this.currentObjectUrl) {
      this.revokeObjectUrl(this.currentObjectUrl);
    }
    this.syncSpeaking();
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.speakingListeners.clear();
  }

  /**
   * Plays a Cue's locale-scoped baked MP3 with strictly `audio.currentTime`-driven
   * `[[markerId]]` scheduling and continuous progress callbacks, falling back to a
   * pauseable virtual clock if unbaked or unavailable.
   */
  public async playCue(opts: PlayCueOptions): Promise<PlayCueResult> {
    if (this.destroyed || opts.signal?.aborted) {
      return { completed: false, usedAudio: false, durationMs: 0 };
    }

    this.stop();
    const mySeq = this.playSeq;
    const { cue, signal, onMarker, onProgress } = opts;
    const loc = opts.locale ?? this.locale;

    const isStillActive = () =>
      !this.destroyed && mySeq === this.playSeq && !signal?.aborted;

    const fallbackDurationMs = estimateReadingMs(cue.text || cue.id);
    const audioResult = await this.tryPlayAudioEl(
      audioUrl(cue.id, loc),
      false,
      cue,
      signal,
      onMarker,
      onProgress,
      isStillActive
    );

    if (audioResult !== null) {
      return audioResult;
    }

    if (!isStillActive()) {
      return { completed: false, usedAudio: false, durationMs: 0 };
    }

    return this.playFallbackClock(
      cue,
      fallbackDurationMs,
      signal,
      onMarker,
      onProgress,
      isStillActive
    );
  }

  /**
   * Backwards-compatible wrapper that plays `${BASE_URL}audio/${locale}/${cueId}.mp3`.
   */
  public async playBaked(
    cueId: string,
    fallbackDurationMs = 3200,
    localeOverride?: Locale
  ): Promise<PlayResult> {
    if (this.destroyed) return { completed: false, usedAudio: false, durationMs: 0 };
    this.stop();
    const mySeq = this.playSeq;
    const loc = localeOverride ?? this.locale;
    const cue: CueScript = { id: cueId, text: '' };
    const isStillActive = () => !this.destroyed && mySeq === this.playSeq;

    const audioResult = await this.tryPlayAudioEl(
      audioUrl(cueId, loc),
      false,
      cue,
      undefined,
      undefined,
      undefined,
      isStillActive
    );
    if (audioResult !== null) return audioResult;
    if (!isStillActive()) return { completed: false, usedAudio: false, durationMs: 0 };

    return this.playFallbackClock(
      cue,
      Math.max(400, fallbackDurationMs),
      undefined,
      undefined,
      undefined,
      isStillActive
    );
  }

  /**
   * Synthesizes and plays dynamic speech via `POST /api/tts` (`{ text, locale, voice }`).
   * Strips any `[[marker]]` tags, revokes the Blob object URL on cleanup, and falls back
   * cleanly to a pauseable virtual clock if offline or failed.
   */
  public async speakLive(
    text: string,
    opts?: { signal?: AbortSignal; locale?: Locale; voice?: string }
  ): Promise<PlayResult> {
    const clean = parseMarkedText(text).displayText;
    const signal = opts?.signal;
    if (this.destroyed || !clean) {
      return { completed: !this.destroyed, usedAudio: false, durationMs: 0 };
    }
    if (signal?.aborted) {
      return { completed: false, usedAudio: false, durationMs: 0 };
    }

    this.stop();
    const mySeq = this.playSeq;
    const isStillActive = () =>
      !this.destroyed && mySeq === this.playSeq && !signal?.aborted;

    const fallbackMs = estimateReadingMs(clean);
    const liveCue: CueScript = { id: 'live', text: clean };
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
      const payload: Record<string, string> = {
        text: clean,
        locale: opts?.locale ?? this.locale,
      };
      const voice = opts?.voice ?? this.voice;
      if (voice) payload.voice = voice;

      const res = await fetch(apiUrl('/api/tts'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });

      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (this.activeFetchCtrl === ctrl) {
        this.activeFetchCtrl = null;
      }

      if (!isStillActive()) {
        return { completed: false, usedAudio: false, durationMs: 0 };
      }

      if (!res.ok) {
        console.warn(`[audio] /api/tts returned HTTP ${res.status}; using timed fallback`);
        return this.playFallbackClock(liveCue, fallbackMs, signal, undefined, undefined, isStillActive);
      }

      const blob = await res.blob();
      if (!isStillActive()) {
        return { completed: false, usedAudio: false, durationMs: 0 };
      }

      if (!blob || blob.size === 0) {
        return this.playFallbackClock(liveCue, fallbackMs, signal, undefined, undefined, isStillActive);
      }

      const objectUrl = URL.createObjectURL(blob);
      this.currentObjectUrl = objectUrl;
      const audioResult = await this.tryPlayAudioEl(
        objectUrl,
        true,
        liveCue,
        signal,
        undefined,
        undefined,
        isStillActive
      );
      if (audioResult !== null) return audioResult;
      if (!isStillActive()) return { completed: false, usedAudio: false, durationMs: 0 };
      return this.playFallbackClock(liveCue, fallbackMs, signal, undefined, undefined, isStillActive);
    } catch (err) {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener('abort', onExternalAbort);
      if (this.activeFetchCtrl === ctrl) {
        this.activeFetchCtrl = null;
      }

      if (!isStillActive()) {
        return { completed: false, usedAudio: false, durationMs: 0 };
      }

      if (timedOut) {
        console.warn('[audio] /api/tts timed out; using timed fallback');
      } else {
        console.warn('[audio] /api/tts unavailable; using timed fallback:', err);
      }
      return this.playFallbackClock(liveCue, fallbackMs, signal, undefined, undefined, isStillActive);
    }
  }

  private tryPlayAudioEl(
    srcUrl: string,
    isObjectUrl: boolean,
    cue: CueScript,
    signal: AbortSignal | undefined,
    onMarker: ((id: string, timeMs: number) => void) | undefined,
    onProgress: ((fraction: number, currentMs: number, durationMs: number) => void) | undefined,
    isStillActive: () => boolean
  ): Promise<PlayCueResult | null> {
    return new Promise<PlayCueResult | null>((resolve) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.muted = this.muted;
      audio.playbackRate = this.playbackRate;
      audio.src = srcUrl;

      let settled = false;
      let startedPlayback = false;
      let buffering = false;
      let rafId: number | null = null;
      let loadTimer: number | null = null;
      let markers: ResolvedMarker[] = [];
      let nextMarkerIdx = 0;
      let resolvedDurationMs = 0;

      const cancelRaf = () => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const fireDueMarkers = (currentMs: number, flushRemaining = false) => {
        if (!onMarker || !isStillActive()) return;
        while (nextMarkerIdx < markers.length) {
          const m = markers[nextMarkerIdx];
          if (!flushRemaining && currentMs < m.timeMs) break;
          nextMarkerIdx += 1;
          try {
            onMarker(m.id, currentMs);
          } catch (err) {
            console.error(`[audio] Marker "${m.id}" callback threw:`, err);
          }
          if (!isStillActive()) break;
        }
      };

      const emitProgress = (currentMs: number, durationMs: number) => {
        if (!onProgress || !isStillActive()) return;
        const fraction =
          durationMs > 0 ? Math.max(0, Math.min(1, currentMs / durationMs)) : 0;
        try {
          onProgress(fraction, currentMs, durationMs);
        } catch (err) {
          console.error('[audio] onProgress callback threw:', err);
        }
      };

      const tick = () => {
        rafId = null;
        if (settled || !isStillActive()) return;
        if (!this.paused && !buffering && !audio.paused && audio.readyState >= 2) {
          const currentMs = audio.currentTime * 1000;
          const durMs =
            Number.isFinite(audio.duration) && audio.duration > 0
              ? audio.duration * 1000
              : resolvedDurationMs;
          fireDueMarkers(currentMs, false);
          emitProgress(currentMs, durMs);
        }
        if (!settled && isStillActive() && !this.paused) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const scheduleTick = () => {
        if (rafId === null && !settled && isStillActive() && !this.paused) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const cleanup = () => {
        cancelRaf();
        if (loadTimer !== null) {
          window.clearTimeout(loadTimer);
          loadTimer = null;
        }
        signal?.removeEventListener('abort', onAbort);
        audio.removeEventListener('loadedmetadata', onLoadedMetadata);
        audio.removeEventListener('canplay', onCanPlay);
        audio.removeEventListener('waiting', onWaiting);
        audio.removeEventListener('stalled', onWaiting);
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        } catch {
          // ignore
        }
        if (this.activeAudioEl === audio) {
          this.activeAudioEl = null;
        }
        if (this.activeClock === clock) {
          this.activeClock = null;
        }
        if (isObjectUrl) {
          this.revokeObjectUrl(srcUrl);
        }
        this.syncSpeaking();
      };

      const finish = (result: PlayCueResult | null) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      const onAbort = () =>
        finish({ completed: false, usedAudio: startedPlayback, durationMs: resolvedDurationMs });

      const initMarkersFromDuration = () => {
        const durMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.round(audio.duration * 1000)
            : estimateReadingMs(cue.text || cue.id);
        resolvedDurationMs = durMs;
        markers = resolveCueMarkers(cue, durMs);
      };

      const startAudioPlayback = () => {
        if (startedPlayback || settled || !isStillActive()) return;
        startedPlayback = true;
        if (loadTimer !== null) {
          window.clearTimeout(loadTimer);
          loadTimer = null;
        }
        initMarkersFromDuration();

        if (this.paused) {
          this.syncSpeaking();
          return;
        }

        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!settled && isStillActive()) {
              this.syncSpeaking();
              scheduleTick();
            }
          }).catch(() => {
            finish(null);
          });
        } else {
          this.syncSpeaking();
          scheduleTick();
        }
      };

      const onLoadedMetadata = () => {
        if (!isStillActive()) return;
        initMarkersFromDuration();
      };

      const onCanPlay = () => {
        if (!isStillActive()) return;
        startAudioPlayback();
      };

      const onWaiting = () => {
        buffering = true;
      };

      const onPlaying = () => {
        buffering = false;
        this.syncSpeaking();
        scheduleTick();
      };

      const onEnded = () => {
        if (!isStillActive()) {
          finish({ completed: false, usedAudio: true, durationMs: resolvedDurationMs });
          return;
        }
        const finalMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : resolvedDurationMs;
        fireDueMarkers(finalMs, true);
        emitProgress(finalMs, finalMs);
        finish({ completed: true, usedAudio: true, durationMs: Math.round(finalMs) });
      };

      const onError = () => {
        if (!startedPlayback) {
          finish(null);
        } else {
          finish({ completed: false, usedAudio: true, durationMs: resolvedDurationMs });
        }
      };

      const clock: ActivePlaybackClock = {
        kind: 'audio',
        pause() {
          cancelRaf();
          if (startedPlayback && !audio.paused) {
            try {
              audio.pause();
            } catch {
              // ignore
            }
          }
        },
        resume() {
          if (settled || !isStillActive()) return;
          if (!startedPlayback) {
            startAudioPlayback();
            return;
          }
          const p = audio.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              // ignore resume race
            });
          }
          scheduleTick();
        },
        stop() {
          finish({ completed: false, usedAudio: startedPlayback, durationMs: resolvedDurationMs });
        },
      };

      this.activeClock = clock;
      this.activeAudioEl = audio;

      signal?.addEventListener('abort', onAbort, { once: true });
      audio.addEventListener('loadedmetadata', onLoadedMetadata);
      audio.addEventListener('canplay', onCanPlay);
      audio.addEventListener('waiting', onWaiting);
      audio.addEventListener('stalled', onWaiting);
      audio.addEventListener('playing', onPlaying);
      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);

      loadTimer = window.setTimeout(() => {
        if (!startedPlayback && !settled) {
          finish(null);
        }
      }, AUDIO_LOAD_TIMEOUT_MS);

      audio.load();
    });
  }

  private playFallbackClock(
    cue: CueScript,
    durationMs: number,
    signal: AbortSignal | undefined,
    onMarker: ((id: string, timeMs: number) => void) | undefined,
    onProgress: ((fraction: number, currentMs: number, durationMs: number) => void) | undefined,
    isStillActive: () => boolean
  ): Promise<PlayCueResult> {
    return new Promise<PlayCueResult>((resolve) => {
      const markers = resolveCueMarkers(cue, durationMs);
      let nextMarkerIdx = 0;
      let elapsedMs = 0;
      let lastFrameAt = performance.now();
      let rafId: number | null = null;
      let settled = false;

      const cancelRaf = () => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
          rafId = null;
        }
      };

      const fireDue = (nowMs: number, flush = false) => {
        if (!onMarker || !isStillActive()) return;
        while (nextMarkerIdx < markers.length) {
          const m = markers[nextMarkerIdx];
          if (!flush && nowMs < m.timeMs) break;
          nextMarkerIdx += 1;
          try {
            onMarker(m.id, nowMs);
          } catch (err) {
            console.error(`[audio] Fallback marker "${m.id}" callback threw:`, err);
          }
          if (!isStillActive()) break;
        }
      };

      const finish = (completed: boolean) => {
        if (settled) return;
        settled = true;
        cancelRaf();
        signal?.removeEventListener('abort', onAbort);
        if (this.activeClock === clock) {
          this.activeClock = null;
        }
        this.syncSpeaking();
        resolve({ completed, usedAudio: false, durationMs });
      };

      const onAbort = () => finish(false);

      const emitProgress = (nowMs: number) => {
        if (!onProgress || !isStillActive()) return;
        const fraction = durationMs > 0 ? Math.max(0, Math.min(1, nowMs / durationMs)) : 1;
        try {
          onProgress(fraction, Math.min(nowMs, durationMs), durationMs);
        } catch (err) {
          console.error('[audio] Fallback onProgress callback threw:', err);
        }
      };

      const tick = (now: number) => {
        rafId = null;
        if (settled || !isStillActive()) return;
        if (!this.paused) {
          const dt = Math.max(0, Math.min(250, now - lastFrameAt));
          lastFrameAt = now;
          elapsedMs += dt * this.playbackRate;
          fireDue(elapsedMs, false);
          emitProgress(elapsedMs);
          if (elapsedMs >= durationMs) {
            fireDue(durationMs, true);
            emitProgress(durationMs);
            finish(true);
            return;
          }
        }
        if (!settled && isStillActive() && !this.paused) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const startLoop = () => {
        if (rafId === null && !settled && isStillActive() && !this.paused) {
          lastFrameAt = performance.now();
          rafId = window.requestAnimationFrame(tick);
        }
      };

      const clock: ActivePlaybackClock = {
        kind: 'fallback',
        pause() {
          cancelRaf();
        },
        resume() {
          startLoop();
        },
        stop() {
          finish(false);
        },
      };

      this.activeClock = clock;
      signal?.addEventListener('abort', onAbort, { once: true });
      this.syncSpeaking();
      startLoop();
    });
  }

  private revokeObjectUrl(url: string): void {
    if (this.currentObjectUrl === url) {
      this.currentObjectUrl = null;
    }
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }

  private syncSpeaking(): void {
    const next = Boolean(
      !this.destroyed &&
        this.activeClock &&
        this.activeClock.kind === 'audio' &&
        !this.paused &&
        !this.muted
    );
    if (next === this.speaking) return;
    this.speaking = next;
    for (const cb of this.speakingListeners) {
      cb(this.speaking);
    }
  }
}
