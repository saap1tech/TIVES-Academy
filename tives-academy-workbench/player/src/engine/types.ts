import type { NarratorAudioEngine } from './audio';
import type {
  BackgroundPresetInfo,
  BackgroundSetOptions,
  BackgroundSpec,
  BuiltinBackgroundId,
  CustomBackgroundSpec,
  StageBackgroundHandle,
} from './backgrounds';

export type {
  BackgroundPresetInfo,
  BackgroundSetOptions,
  BackgroundSpec,
  BuiltinBackgroundId,
  CustomBackgroundSpec,
  StageBackgroundHandle,
};

export type Locale = 'en' | 'fr';

export interface StageSurfaceTarget {
  id: string;
  description: string;
}

export interface StageSurfaceParam {
  id: string;
  type: 'number' | 'string' | 'boolean';
  range?: [number, number];
  values?: string[];
  description: string;
}

export interface StageSurfaceDemo {
  id: string;
  description: string;
}

export interface StageSurface {
  targets?: StageSurfaceTarget[];
  params?: StageSurfaceParam[];
  demos?: StageSurfaceDemo[];
}

export interface CueScript {
  id: string;
  /** Spoken text, optionally containing inline `[[markerId]]` tags. */
  text: string;
  /** Optional hand-curated marker timestamps in milliseconds, keyed by markerId. */
  markers?: Record<string, number>;
  /** Optional visual storyboard note for authoring. */
  visual?: string;
  /** Pause in ms after this cue completes (default 300ms). */
  pauseAfterMs?: number;
}

export interface SliceScript {
  id: string;
  title?: string;
  interactive?: boolean;
  /** Optional global background preset ID (e.g. `'default'`, `'grid'`, `'surface'`) applied on slice entry. */
  background?: BuiltinBackgroundId | (string & {});
  cues: CueScript[];
}

export interface BeatScript {
  id: string;
  code: string;
  title: string;
  enabled?: boolean;
  type: 'narrative' | 'interactive';
  /** Optional default global background preset ID for this Beat. */
  background?: BuiltinBackgroundId | (string & {});
  /** Optional: cues grouped by logical slice for granular scrubbing. */
  slices?: SliceScript[];
  /** Flat cues (supported alongside or instead of `slices`). */
  cues?: CueScript[];
  outroCues?: CueScript[];
  checkpoint?: {
    goalDescription?: string;
  };
  stageSurface?: StageSurface;
}

export interface PartScript {
  locale: Locale;
  ttsVoice?: string;
  chapterId: string;
  partId: string;
  title: string;
  strings: Record<string, string>;
  beats: BeatScript[];
}

export interface PartMeta {
  id: string;
  code: string;
  title: string;
  estimatedMinutes?: number;
  locales?: Locale[];
}

export interface ChapterMeta {
  id: string;
  order: number;
  title: string;
  description?: string;
  template?: boolean;
  parts: PartMeta[];
}

export interface UnitManifest {
  unitId: string;
  title: string;
  defaultLocale: Locale;
  supportedLocales: Locale[];
  defaultChapter: string;
  defaultPart: string;
  chapters: ChapterMeta[];
}

export type HudIconKind =
  | 'play'
  | 'pause'
  | 'prev'
  | 'next'
  | 'mute'
  | 'unmute'
  | 'speed'
  | 'captions'
  | 'fullscreen'
  | 'replay';

export interface ShellHooks {
  rootEl: HTMLElement;
  topbarEl: HTMLElement;
  viewportEl: HTMLElement;
  stageFrameEl: HTMLElement;
  captionDockEl: HTMLElement;
  captionBarEl: HTMLElement;
  topbarActionsEl: HTMLElement;
  embedMode: boolean;
  toggleFullscreen: () => void;
  isFullscreen: () => boolean;
  onFullscreenChange: (cb: (active: boolean) => void) => () => void;
  toggleCaptions: () => boolean;
  isCaptionsVisible: () => boolean;
  onCaptionsChange: (cb: (visible: boolean) => void) => () => void;
  showHud: (label: string, icon?: HudIconKind) => void;
  toggleShortcutsModal: () => void;
  isShortcutsModalOpen: () => boolean;
}

export interface HostProgressPayload {
  unitId: string;
  chapterId: string;
  partId: string;
  beatId: string;
  beatIndex: number;
  totalBeats: number;
  progress: number;
}

export interface HostCompletePayload {
  unitId: string;
  chapterId: string;
  partId: string;
  score?: number;
}

export interface HostScorePayload {
  unitId: string;
  chapterId: string;
  partId: string;
  score: number;
  maxScore?: number;
}

export interface HostBridge {
  isEmbedded(): boolean;
  reportProgress(payload: HostProgressPayload): void;
  reportComplete(payload: HostCompletePayload): void;
  reportScore(payload: HostScorePayload): void;
  saveState(key: string, value: unknown): void;
  loadState<T = unknown>(key: string): T | null;
}

export type MarkerHandlerMap = Record<string, (timeMs: number) => void>;

export interface SpeakCueOptions {
  pauseAfterMs?: number;
  /** Map of `markerId -> callback` fired strictly at `audio.currentTime` (or pauseable fallback clock). */
  onMarker?: MarkerHandlerMap;
  /** Optional catch-all listener invoked whenever any marker in the cue fires. */
  onAnyMarker?: (markerId: string, timeMs: number) => void;
  /** Optional continuous progress callback (`0..1`) driven off `audio.currentTime / audio.duration` (or fallback clock). */
  onProgress?: (fraction: number, currentMs: number, durationMs: number) => void;
}

export interface BeatRunHandle {
  readonly runSeq: number;
  readonly signal: AbortSignal;
  isCurrent(): boolean;
  waitPauseable(ms: number): Promise<boolean>;
  trackAnim<T extends gsap.core.Animation>(anim: T): T;
  waitTimeline(tl: gsap.core.Timeline): Promise<boolean>;
  speakCue(cueId: string, opts?: SpeakCueOptions): Promise<boolean>;
  speakLive(text: string): Promise<boolean>;
  setCaption(text: string): void;
  setInteractiveCue(active: boolean, immediate?: boolean): void;
  /** Switches stage background during playback (crossfades are automatically pause- & speed-tracked). */
  setBackground(bg: BackgroundSpec, opts?: BackgroundSetOptions): void;
  completeBeat(): void;
}

export type SliceRunHandle = BeatRunHandle;

export interface BeatSliceDefinition {
  id: string;
  title?: string;
  interactive?: boolean;
  /** Optional default background snapped before `snap()` runs (can still be overridden in `snap()`). */
  background?: BackgroundSpec;
  /**
   * Deterministically sets the SVG/DOM stage to the exact starting state of this slice.
   * Must kill any running tweens on Beat elements and leave zero leftover state from other slices.
   */
  snap(): void;
  /**
   * Plays forward from the snapped state. Must check `run.isCurrent()` after awaits
   * and register all GSAP animations with `run.trackAnim(...)`.
   */
  play(run: SliceRunHandle): Promise<void>;
}

export interface BeatMountContext {
  svg: SVGSVGElement;
  defs: SVGDefsElement;
  root: SVGGElement;
  overlayEl: HTMLElement;
  uid: string;
  locale: Locale;
  variant: string;
  script: PartScript;
  beatScript: BeatScript;
  audio: NarratorAudioEngine;
  shell: ShellHooks;
  /** Shared stage background controller layered beneath the SVG stage (`ctx.bg.set('grid')`). */
  bg: StageBackgroundHandle;
  hostBridge: HostBridge;
  t(key: string, fallback?: string): string;
  getCue(cueId: string): CueScript | undefined;
  resumeIfPaused(): void;
}

export interface BeatInstance {
  /** Ordered navigable slices within this Beat (`←` / `→` step through these). */
  slices?: readonly BeatSliceDefinition[];
  /** Legacy single-pass Beat runner (automatically wrapped as an implicit slice when `slices` is omitted). */
  play?(run: BeatRunHandle): Promise<void>;
  /** Restores this beat's visual state so it can be replayed or hidden cleanly. */
  reset(): void;
  /** Cleans up DOM/SVG/event listeners/tweens owned by this beat. */
  destroy(): void;
}

export interface BeatVariantMeta {
  id: string;
  label: string;
}

export interface BeatDefinition {
  id: string;
  code: string;
  title: string;
  type: 'narrative' | 'interactive';
  /** Optional A/B variants so beats can stay live and re-variantable without freezing. */
  variants?: readonly BeatVariantMeta[];
  defaultVariant?: string;
  mount(ctx: BeatMountContext): BeatInstance;
}

export interface PartMountOptions {
  locale: Locale;
  shell: ShellHooks;
  hostBridge: HostBridge;
  setCaption: (text: string) => void;
  autoStart?: boolean;
  initialBeatId?: string;
  initialSliceId?: string;
  soloBeatId?: string;
  variant?: string;
  onNextPart?: () => void;
}

export interface PartInstance {
  replay(): void;
  jumpToBeat(beatId: string): void;
  jumpToSlice(flatSliceIndex: number): void;
  stepNextSlice(): void;
  stepPrevSlice(): void;
  togglePlayPause(): void;
  destroy(): void;
}

export interface PartDefinition {
  unitId: string;
  chapterId: string;
  partId: string;
  code: string;
  title: string;
  estimatedMinutes?: number;
  locales: readonly Locale[];
  loadScript(locale: Locale): PartScript;
  mount(container: HTMLElement, options: PartMountOptions): PartInstance;
}

export interface DevSliceInstance {
  replay(): void;
  setVariant?(variantId: string): void;
  destroy(): void;
}

export interface DevSliceDefinition {
  id: string;
  title: string;
  variants?: readonly BeatVariantMeta[];
  defaultVariant?: string;
  mount(
    container: HTMLElement,
    opts: {
      locale: Locale;
      variant: string;
      shell: ShellHooks;
      setCaption: (text: string) => void;
    }
  ): DevSliceInstance;
}
