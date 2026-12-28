import gsap from 'gsap';

export type BuiltinBackgroundId = 'default' | 'grid' | 'surface';

export interface CustomBackgroundSpec {
  id?: string;
  label?: string;
  description?: string;
  /** CSS color or full `background` shorthand (e.g. `#F5F5F7` or `linear-gradient(...)`). */
  color?: string;
  /** Image URL (or raw CSS `url(...)` / gradient) applied as `backgroundImage`. */
  imageUrl?: string;
  /** Tile size in px (number) or CSS background-size string (e.g. `'48px 48px'`). */
  tileSize?: number | string;
  /** Optional extra CSS class applied to the layer element. */
  className?: string;
  /** Target opacity (`0..1`, default `1`). */
  opacity?: number;
  /** Optional custom callback to style or populate the layer element directly. */
  apply?: (layerEl: HTMLElement) => void;
}

export type BackgroundSpec = BuiltinBackgroundId | (string & {}) | CustomBackgroundSpec;

export interface BackgroundSetOptions {
  /** Crossfade duration in seconds (default `0` = instant deterministic snap). */
  duration?: number;
  /** GSAP easing (default `'power2.inOut'`). */
  ease?: string;
}

export interface BackgroundPresetInfo {
  id: string;
  label: string;
  description: string;
}

export interface StageBackgroundHandle {
  /**
   * Switches the stage background.
   * Default `duration: 0` is instant and deterministic (use in `snap()` / `reset()`).
   * Pass `{ duration: 0.4 }` for a crossfade (returns the GSAP tween).
   */
  set(bg: BackgroundSpec, opts?: BackgroundSetOptions): gsap.core.Tween | null;
  /** Resets the background to `'default'` (theme `--stage-bg`). */
  reset(opts?: BackgroundSetOptions): gsap.core.Tween | null;
  /** Returns the currently active background ID or spec. */
  getCurrent(): BackgroundSpec;
  /** Lists all globally registered background presets. */
  list(): readonly BackgroundPresetInfo[];
}

export interface StageBackgroundController extends StageBackgroundHandle {
  destroy(): void;
}

interface RegisteredBackgroundEntry {
  id: string;
  label: string;
  description: string;
  spec: CustomBackgroundSpec;
}

const registry = new Map<string, RegisteredBackgroundEntry>();

function seedBuiltins(): void {
  const builtins: RegisteredBackgroundEntry[] = [
    {
      id: 'default',
      label: 'Stage Default',
      description: 'Theme stage surface (--stage-bg)',
      spec: {
        id: 'default',
        color: 'transparent',
      },
    },
    {
      id: 'grid',
      label: 'Blueprint Grid',
      description: 'Subtle theme-aware technical coordinate grid (--grid-line)',
      spec: {
        id: 'grid',
        className: 'is-blueprint-grid',
      },
    },
    {
      id: 'surface',
      label: 'Soft Surface',
      description: 'Subtle tinted stage surface (--surface)',
      spec: {
        id: 'surface',
        color: 'var(--surface)',
      },
    },
  ];

  for (const entry of builtins) {
    registry.set(entry.id, entry);
  }
}

seedBuiltins();

/**
 * Registers (or overrides) a globally available stage background preset by ID.
 */
export function registerBackground(
  id: string,
  spec: CustomBackgroundSpec & { label: string; description?: string }
): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  registry.set(cleanId, {
    id: cleanId,
    label: spec.label,
    description: spec.description ?? '',
    spec: { ...spec, id: cleanId },
  });
}

/**
 * Lists all globally registered background presets.
 */
export function listBackgrounds(): readonly BackgroundPresetInfo[] {
  return Array.from(registry.values()).map(({ id, label, description }) => ({
    id,
    label,
    description,
  }));
}

function resolveSpec(bg: BackgroundSpec): CustomBackgroundSpec {
  if (typeof bg === 'string') {
    const found = registry.get(bg);
    if (found) return found.spec;
    // Allow passing raw CSS color/gradient strings directly as a shorthand
    if (
      bg.startsWith('#') ||
      bg.startsWith('rgb') ||
      bg.startsWith('hsl') ||
      bg.startsWith('var(') ||
      bg.includes('gradient(')
    ) {
      return { color: bg };
    }
    return registry.get('default')!.spec;
  }
  return bg;
}

function clearLayer(el: HTMLElement): void {
  el.className = 'ta-stage-bg-layer';
  el.removeAttribute('style');
  el.replaceChildren();
}

function applySpecToLayer(el: HTMLElement, spec: CustomBackgroundSpec): void {
  clearLayer(el);

  if (spec.className) {
    for (const cls of spec.className.split(/\s+/).filter(Boolean)) {
      el.classList.add(cls);
    }
  }

  if (spec.color) {
    if (spec.color.includes('gradient(')) {
      el.style.background = spec.color;
    } else {
      el.style.backgroundColor = spec.color;
    }
  }

  if (spec.imageUrl) {
    const raw = spec.imageUrl.trim();
    const isCssFunc = /^(url|linear-gradient|radial-gradient|conic-gradient)\(/i.test(raw);
    el.style.backgroundImage = isCssFunc ? raw : `url("${raw}")`;
    el.style.backgroundRepeat = 'repeat';
  }

  if (spec.tileSize !== undefined) {
    el.style.backgroundSize =
      typeof spec.tileSize === 'number'
        ? `${spec.tileSize}px ${spec.tileSize}px`
        : spec.tileSize;
  }

  if (spec.apply) {
    spec.apply(el);
  }
}

/**
 * Mounts a two-layer crossfadeable background host at `z-index: 0` inside `.stage-frame`
 * (underneath `<svg class="ta-svg-stage">`).
 */
export function createStageBackground(stageFrameEl: HTMLElement): StageBackgroundController {
  const host = document.createElement('div');
  host.className = 'ta-stage-bg';
  host.setAttribute('aria-hidden', 'true');

  const layerA = document.createElement('div');
  layerA.className = 'ta-stage-bg-layer';
  const layerB = document.createElement('div');
  layerB.className = 'ta-stage-bg-layer';

  host.append(layerA, layerB);
  stageFrameEl.prepend(host);

  let activeLayer = layerA;
  let backLayer = layerB;
  let currentBg: BackgroundSpec = 'default';
  let activeTween: gsap.core.Tween | null = null;
  let destroyed = false;

  gsap.set(activeLayer, { opacity: 1, zIndex: 1 });
  gsap.set(backLayer, { opacity: 0, zIndex: 0 });

  const stopTween = () => {
    if (activeTween) {
      activeTween.kill();
      activeTween = null;
    }
  };

  const set = (bg: BackgroundSpec, opts?: BackgroundSetOptions): gsap.core.Tween | null => {
    if (destroyed) return null;
    const spec = resolveSpec(bg);
    const targetOpacity = spec.opacity ?? 1;
    const duration = Math.max(0, opts?.duration ?? 0);

    stopTween();
    currentBg = bg;

    if (duration <= 0.001) {
      clearLayer(backLayer);
      gsap.set(backLayer, { opacity: 0, zIndex: 0 });
      applySpecToLayer(activeLayer, spec);
      gsap.set(activeLayer, { opacity: targetOpacity, zIndex: 1 });
      return null;
    }

    // Crossfade to transparent ('default') by fading out outgoing layer
    const isTransparentTarget =
      spec.color === 'transparent' && !spec.imageUrl && !spec.className && !spec.apply;

    if (isTransparentTarget) {
      clearLayer(backLayer);
      gsap.set(backLayer, { opacity: 0, zIndex: 0 });
      const outgoing = activeLayer;
      const incoming = backLayer;
      const tween = gsap.to(outgoing, {
        opacity: 0,
        duration,
        ease: opts?.ease ?? 'power2.inOut',
        onComplete: () => {
          if (destroyed) return;
          activeTween = null;
          clearLayer(outgoing);
          gsap.set(outgoing, { opacity: 0, zIndex: 0 });
          gsap.set(incoming, { opacity: 1, zIndex: 1 });
          activeLayer = incoming;
          backLayer = outgoing;
        },
      });
      activeTween = tween;
      return tween;
    }

    // Opaque crossfade: place incoming layer above active layer and fade it in
    applySpecToLayer(backLayer, spec);
    gsap.set(activeLayer, { zIndex: 0 });
    gsap.set(backLayer, { opacity: 0, zIndex: 1 });

    const incoming = backLayer;
    const outgoing = activeLayer;

    const tween = gsap.to(incoming, {
      opacity: targetOpacity,
      duration,
      ease: opts?.ease ?? 'power2.inOut',
      onComplete: () => {
        if (destroyed) return;
        activeTween = null;
        clearLayer(outgoing);
        gsap.set(outgoing, { opacity: 0, zIndex: 0 });
        activeLayer = incoming;
        backLayer = outgoing;
      },
    });
    activeTween = tween;
    return tween;
  };

  return {
    set,
    reset(opts) {
      return set('default', opts);
    },
    getCurrent() {
      return currentBg;
    },
    list: listBackgrounds,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopTween();
      host.remove();
    },
  };
}
