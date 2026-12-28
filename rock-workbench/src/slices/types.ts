export interface SliceVariant {
  id: string;
  label: string;
}

export interface WorkbenchShellHooks {
  viewportEl: HTMLElement;
  stageFrameEl: HTMLElement;
  captionDockEl: HTMLElement;
  captionBarEl: HTMLElement;
  captionBadgeEl: HTMLElement;
  topbarActionsEl: HTMLElement;
}

export interface SliceMountOptions {
  variantId: string;
  setCaption: (text: string) => void;
  shell: WorkbenchShellHooks;
  /** When true, skip the chapter start screen and begin playing immediately (used on chapter-to-chapter handoffs). */
  autoStart?: boolean;
  /** Invoked when the learner clicks the end-of-chapter "Continue" button to advance to the next chapter. */
  onNextChapter?: () => void;
}

export interface SliceInstance {
  replay(): void;
  setVariant(variantId: string): void;
  destroy(): void;
}

export interface SliceDefinition {
  id: string;
  code: string;
  title: string;
  narration: string;
  variants: SliceVariant[];
  defaultVariant: string;
  mount(container: HTMLElement, options: SliceMountOptions): SliceInstance;
}
