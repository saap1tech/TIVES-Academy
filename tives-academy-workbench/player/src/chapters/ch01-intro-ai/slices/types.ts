export interface SliceVariantMeta {
  id: string;
  label: string;
  summary: string;
}

export interface SliceMountContext {
  svg: SVGSVGElement;
  defs: SVGDefsElement;
  root: SVGGElement;
  uid: string;
  variant: string;
  t(key: string, fallback?: string): string;
  getCueText(cueId: string): string;
  setCaption(text: string): void;
  /** Optional GSAP animation tracker from director (pauses/kills on pause/reset). */
  trackAnim?: <T extends gsap.core.Animation>(anim: T) => T;
  /** True when mounted inside the live Part player (hides dev-only preview chrome). */
  isLivePlayer?: boolean;
  /** Optional initial branch/state hint (e.g., 'fp' | 'fn' in Beat 1.2 Act 3). */
  initialBranch?: string;
}

export interface SliceInstance {
  /** Start or restart the slice animation/state cleanly (used in Dev Board preview). */
  replay(): void;
  /**
   * Deterministically snap the slice to its clean opening visual state with zero animation,
   * killing any in-flight tweens on owned elements (used by live Part player `BeatSliceDefinition.snap`).
   */
  snap?(): void;
  /**
   * Optional cue-synced phase trigger for multi-cue / marker-driven slices in live playback.
   * May return a GSAP animation so the Beat can track and await it if needed.
   */
  enterPhase?(phase: string): gsap.core.Animation | void;
  /** Clean up all GSAP tweens, listeners, and SVG nodes owned by this slice. */
  destroy(): void;
}

export interface SlicePrototype {
  id: string;
  beatCode: string;
  order: number;
  title: string;
  subtitle: string;
  cueIds: readonly string[];
  variants: readonly SliceVariantMeta[];
  defaultVariant: string;
  mount(ctx: SliceMountContext): SliceInstance;
}
