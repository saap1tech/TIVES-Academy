import gsap from 'gsap';
import { svgEl } from '../svg';
import type { WorkbenchShellHooks } from './types';

export interface BoldCueController {
  setInteractive: (interactive: boolean, immediate?: boolean) => void;
  destroy: () => void;
}

export interface BoldCueVariant {
  id: string;
  label: string;
  create: (
    underlay: SVGGElement,
    overlay: SVGGElement,
    shell: WorkbenchShellHooks
  ) => BoldCueController;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Shared Mineral Seafoam / Aquamarine Palette (Tidal Wash DNA)
 * ──────────────────────────────────────────────────────────────────────────── */

const TIDAL = {
  tealDeep: '#0F766E',
  teal: '#0D9488',
  tealBright: '#14B8A6',
  seafoam: '#2DD4BF',
  seafoamSoft: '#5EEAD4',
  seafoamTint: '#99F6E4',
  seafoamMist: '#CCFBF1',
  seafoamPaper: '#F0FDFA',
  aquaDeep: '#0891B2',
  aqua: '#06B6D4',
  aquaSoft: '#38BDF8',
  glacierWhite: '#ECFEFF',
} as const;

/* ────────────────────────────────────────────────────────────────────────────
 * Shared Full-Viewport & Shell Hygiene Helpers
 * ──────────────────────────────────────────────────────────────────────────── */

interface SavedInlineProp {
  el: HTMLElement;
  prop: string;
  prev: string;
}

class StyleGuard {
  private saved: SavedInlineProp[] = [];
  private seen = new Set<string>();
  private elIds = new WeakMap<HTMLElement, number>();
  private nextId = 1;

  set(el: HTMLElement | null | undefined, prop: string, value: string) {
    if (!el) return;
    const key = `${this.idFor(el)}::${prop}`;
    if (!this.seen.has(key)) {
      this.seen.add(key);
      this.saved.push({
        el,
        prop,
        prev: el.style.getPropertyValue(prop),
      });
    }
    el.style.setProperty(prop, value);
  }

  restore() {
    for (let i = this.saved.length - 1; i >= 0; i--) {
      const { el, prop, prev } = this.saved[i];
      if (prev) {
        el.style.setProperty(prop, prev);
      } else {
        el.style.removeProperty(prop);
      }
    }
    this.saved = [];
    this.seen.clear();
  }

  private idFor(el: HTMLElement): number {
    let id = this.elIds.get(el);
    if (!id) {
      id = this.nextId++;
      this.elIds.set(el, id);
    }
    return id;
  }
}

interface ShellRefs {
  appEl: HTMLElement | null;
  topbarEl: HTMLElement | null;
  viewportEl: HTMLElement;
  stageFrameEl: HTMLElement;
  captionDockEl: HTMLElement;
  captionBarEl: HTMLElement;
  captionBadgeEl: HTMLElement;
}

function resolveShellRefs(shell: WorkbenchShellHooks): ShellRefs {
  const appEl = shell.viewportEl.parentElement ?? document.getElementById('app');
  const topbarEl = appEl?.querySelector<HTMLElement>('.topbar') ?? null;
  return {
    appEl,
    topbarEl,
    viewportEl: shell.viewportEl,
    stageFrameEl: shell.stageFrameEl,
    captionDockEl: shell.captionDockEl,
    captionBarEl: shell.captionBarEl,
    captionBadgeEl: shell.captionBadgeEl,
  };
}

/**
 * Prepares the workbench shell so a full-viewport (`position: fixed; inset: 0; z-index: 0`)
 * backdrop shines seamlessly edge-to-edge behind the 16:9 stage and caption dock,
 * while keeping interactive SVG data dots (z: 2), caption bar (z: 6), and topbar (z: 10) crisp.
 */
function prepareTransparentShell(refs: ShellRefs, guard: StyleGuard) {
  guard.set(refs.appEl, 'background-color', 'transparent');
  guard.set(refs.viewportEl, 'background', 'transparent');
  guard.set(refs.viewportEl, 'background-color', 'transparent');
  guard.set(refs.viewportEl, 'position', 'relative');
  guard.set(refs.viewportEl, 'z-index', '2');
  guard.set(refs.stageFrameEl, 'background-color', 'transparent');
  guard.set(refs.captionDockEl, 'background-color', 'transparent');
  guard.set(refs.captionDockEl, 'position', 'relative');
  guard.set(refs.captionDockEl, 'z-index', '6');
  guard.set(
    refs.topbarEl,
    'transition',
    'background-color 520ms cubic-bezier(0.22, 1, 0.36, 1), border-color 520ms cubic-bezier(0.22, 1, 0.36, 1)'
  );
}

function mountScopedStyle(id: string, css: string): () => void {
  const existing = document.querySelector<HTMLStyleElement>(`style[data-rock-bold-cue="${id}"]`);
  existing?.remove();
  const style = document.createElement('style');
  style.setAttribute('data-rock-bold-cue', id);
  style.textContent = css;
  document.head.appendChild(style);
  return () => style.remove();
}

function createFixedViewportLayer(
  className: string,
  zIndex: number,
  prepend = false
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  el.style.position = 'fixed';
  el.style.inset = '0';
  el.style.width = '100vw';
  el.style.height = '100vh';
  el.style.pointerEvents = 'none';
  el.style.zIndex = String(zIndex);
  el.style.overflow = 'hidden';
  if (prepend) {
    document.body.prepend(el);
  } else {
    document.body.appendChild(el);
  }
  return el;
}

function toggleShellClassesImmediateAware(
  elements: (HTMLElement | null)[],
  immediate: boolean,
  apply: () => void
) {
  if (!immediate) {
    apply();
    return;
  }
  const prevs = elements.map((el) => el?.style.transition ?? '');
  elements.forEach((el) => {
    if (el) el.style.transition = 'none';
  });
  apply();
  elements.forEach((el) => {
    if (el) void el.offsetHeight;
  });
  elements.forEach((el, idx) => {
    if (el) el.style.transition = prevs[idx];
  });
}

/* ────────────────────────────────────────────────────────────────────────────
 * Pixel-Accurate Rounded Perimeter SVG Geometry Helpers
 * ──────────────────────────────────────────────────────────────────────────── */

interface WorkspaceBounds {
  vw: number;
  vh: number;
  topY: number;
}

function readWorkspaceBounds(topbarEl: HTMLElement | null): WorkspaceBounds {
  const vw = Math.max(320, window.innerWidth);
  const vh = Math.max(240, window.innerHeight);
  const topY = topbarEl ? Math.max(0, Math.round(topbarEl.getBoundingClientRect().bottom)) : 0;
  return { vw, vh, topY };
}

function observeWorkspaceBounds(
  topbarEl: HTMLElement | null,
  onChange: (bounds: WorkspaceBounds) => void
): () => void {
  const notify = () => onChange(readWorkspaceBounds(topbarEl));
  notify();
  window.addEventListener('resize', notify);

  let ro: ResizeObserver | null = null;
  if (topbarEl && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(notify);
    ro.observe(topbarEl);
  }

  return () => {
    window.removeEventListener('resize', notify);
    ro?.disconnect();
  };
}

/** Closed clockwise rounded-rect path starting at top-center (x + w/2, y). */
function buildRoundedFramePath(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): string {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  const cx = x + w / 2;
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M ${cx.toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x2 - cr).toFixed(2)} ${y.toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${(y + cr).toFixed(2)}`,
    `L ${x2.toFixed(2)} ${(y2 - cr).toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${(x2 - cr).toFixed(2)} ${y2.toFixed(2)}`,
    `L ${(x + cr).toFixed(2)} ${y2.toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${(y2 - cr).toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y + cr).toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${(x + cr).toFixed(2)} ${y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/** Symmetric left & right open halves from top-center to bottom-center for poised draw-in. */
function buildSymmetricFrameHalves(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): { rightD: string; leftD: string; halfLen: number } {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  const cx = x + w / 2;
  const x2 = x + w;
  const y2 = y + h;

  const rightD = [
    `M ${cx.toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x2 - cr).toFixed(2)} ${y.toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${x2.toFixed(2)} ${(y + cr).toFixed(2)}`,
    `L ${x2.toFixed(2)} ${(y2 - cr).toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 1 ${(x2 - cr).toFixed(2)} ${y2.toFixed(2)}`,
    `L ${cx.toFixed(2)} ${y2.toFixed(2)}`,
  ].join(' ');

  const leftD = [
    `M ${cx.toFixed(2)} ${y.toFixed(2)}`,
    `L ${(x + cr).toFixed(2)} ${y.toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 0 ${x.toFixed(2)} ${(y + cr).toFixed(2)}`,
    `L ${x.toFixed(2)} ${(y2 - cr).toFixed(2)}`,
    `A ${cr.toFixed(2)} ${cr.toFixed(2)} 0 0 0 ${(x + cr).toFixed(2)} ${y2.toFixed(2)}`,
    `L ${cx.toFixed(2)} ${y2.toFixed(2)}`,
  ].join(' ');

  const halfLen = (w - 2 * cr) + (h - 2 * cr) + Math.PI * cr;
  return { rightD, leftD, halfLen };
}

function roundedFramePerimeter(w: number, h: number, r: number): number {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  return 2 * (w - 2 * cr) + 2 * (h - 2 * cr) + 2 * Math.PI * cr;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Shared Tidal Wash × Cobalt Dusk Atmosphere + Chrome + Presence Pill
 * ──────────────────────────────────────────────────────────────────────────── */

interface TidalAtmosphereOptions {
  styleId: string;
  extraCss?: string;
  baseGradient?: string;
  clearingStrength?: number;
}

interface TidalAtmosphere {
  refs: ShellRefs;
  bgLayer: HTMLDivElement;
  fgLayer: HTMLDivElement;
  over: SVGGElement;
  setActive: (interactive: boolean, immediate: boolean) => void;
  destroy: () => void;
}

function createTidalAtmosphere(
  overlay: SVGGElement,
  shell: WorkbenchShellHooks,
  options: TidalAtmosphereOptions
): TidalAtmosphere {
  const refs = resolveShellRefs(shell);
  const guard = new StyleGuard();
  prepareTransparentShell(refs, guard);

  const clsPrefix = `rock-tidal-${options.styleId}`;
  const bgGradient =
    options.baseGradient ??
    'linear-gradient(155deg, #E7F6F4 0%, #F1FAF9 48%, #EAF6FA 100%)';
  const clearCenter = options.clearingStrength ?? 0.9;

  const removeStyle = mountScopedStyle(
    options.styleId,
    `
      .${clsPrefix}-bg {
        background: ${bgGradient};
      }
      .${clsPrefix}-cloud-a {
        position: absolute;
        width: 76vw;
        height: 76vw;
        left: -24vw;
        top: -28vw;
        border-radius: 999px;
        background: radial-gradient(
          circle at center,
          rgba(13, 148, 136, 0.165) 0%,
          rgba(20, 184, 166, 0.068) 42%,
          rgba(13, 148, 136, 0) 72%
        );
        will-change: transform, opacity;
      }
      .${clsPrefix}-cloud-b {
        position: absolute;
        width: 78vw;
        height: 78vw;
        right: -25vw;
        bottom: -30vw;
        border-radius: 999px;
        background: radial-gradient(
          circle at center,
          rgba(6, 182, 212, 0.14) 0%,
          rgba(14, 165, 233, 0.052) 45%,
          rgba(6, 182, 212, 0) 72%
        );
        will-change: transform, opacity;
      }
      .${clsPrefix}-clearing {
        position: absolute;
        inset: 0;
        background: radial-gradient(
          ellipse 55% 57% at 50% 48%,
          rgba(255, 255, 255, ${clearCenter.toFixed(2)}) 0%,
          rgba(255, 255, 255, ${(clearCenter * 0.67).toFixed(2)}) 50%,
          rgba(255, 255, 255, 0) 86%
        );
      }
      .${clsPrefix}-topbar {
        background-color: rgba(238, 250, 248, 0.80) !important;
        border-bottom-color: rgba(13, 148, 136, 0.16) !important;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }
      .${clsPrefix}-caption {
        background-color: #FFFFFF !important;
        border-color: #7CE4D6 !important;
        box-shadow:
          0 0 0 3.5px rgba(13, 148, 136, 0.09),
          0 10px 26px -14px rgba(15, 118, 110, 0.20) !important;
      }
      .${clsPrefix}-badge {
        background-color: ${TIDAL.teal} !important;
        color: #FFFFFF !important;
      }
      ${options.extraCss ?? ''}
    `
  );

  // Full-viewport serene seafoam-aqua atmospheric backdrop (z-index: 0)
  const bgLayer = createFixedViewportLayer(`${clsPrefix}-bg`, 0, true);
  const cloudA = document.createElement('div');
  cloudA.className = `${clsPrefix}-cloud-a`;
  const cloudB = document.createElement('div');
  cloudB.className = `${clsPrefix}-cloud-b`;
  const clearing = document.createElement('div');
  clearing.className = `${clsPrefix}-clearing`;
  bgLayer.append(cloudA, cloudB, clearing);

  // Full-viewport foreground perimeter frame layer (z-index: 4, pointer-events: none)
  const fgLayer = createFixedViewportLayer(`${clsPrefix}-fg`, 4, false);

  // Empty overlay group (no floating "Your turn" pill — full-viewport Aurora Rim carries the cue cleanly)
  const over = svgEl('g', { class: `cue-${options.styleId}-overlay`, 'pointer-events': 'none' }, overlay);

  // Initial passive state
  gsap.set([bgLayer, fgLayer], { opacity: 0 });

  let transitionTl: gsap.core.Timeline | null = null;
  let cloudTweenA: gsap.core.Tween | null = null;
  let cloudTweenB: gsap.core.Tween | null = null;

  const applyShellClasses = (active: boolean, immediate: boolean) => {
    toggleShellClassesImmediateAware(
      [refs.topbarEl, refs.captionBarEl, refs.captionBadgeEl],
      immediate,
      () => {
        refs.topbarEl?.classList.toggle(`${clsPrefix}-topbar`, active);
        refs.captionBarEl.classList.toggle(`${clsPrefix}-caption`, active);
        refs.captionBadgeEl.classList.toggle(`${clsPrefix}-badge`, active);
      }
    );
  };

  return {
    refs,
    bgLayer,
    fgLayer,
    over,

    setActive(interactive: boolean, immediate: boolean) {
      transitionTl?.kill();
      cloudTweenA?.kill();
      cloudTweenB?.kill();
      gsap.killTweensOf([bgLayer, fgLayer, cloudA, cloudB]);

      applyShellClasses(interactive, immediate);

      if (!interactive) {
        if (immediate) {
          gsap.set([bgLayer, fgLayer], { opacity: 0 });
        } else {
          transitionTl = gsap.timeline();
          transitionTl.to([bgLayer, fgLayer], { opacity: 0, duration: 0.46, ease: 'power2.inOut' }, 0);
        }
        return;
      }

      if (immediate) {
        gsap.set([bgLayer, fgLayer], { opacity: 1 });
      } else {
        transitionTl = gsap.timeline();
        transitionTl
          .to(bgLayer, { opacity: 1, duration: 0.62, ease: 'power2.out' }, 0)
          .to(fgLayer, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.04);
      }

      // Serene mineral seafoam & aquamarine atmospheric drift
      cloudTweenA = gsap.fromTo(
        cloudA,
        { x: 0, y: 0 },
        { x: '11vw', y: '7vh', duration: 13, repeat: -1, yoyo: true, ease: 'sine.inOut' }
      );
      cloudTweenB = gsap.fromTo(
        cloudB,
        { x: 0, y: 0 },
        { x: '-10vw', y: '-8vh', duration: 15, repeat: -1, yoyo: true, ease: 'sine.inOut' }
      );
    },

    destroy() {
      transitionTl?.kill();
      cloudTweenA?.kill();
      cloudTweenB?.kill();
      gsap.killTweensOf([bgLayer, fgLayer, cloudA, cloudB]);
      applyShellClasses(false, true);
      bgLayer.remove();
      fgLayer.remove();
      over.remove();
      removeStyle();
      guard.restore();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT 4 — Silk Contour
 * Crisp inset rounded SVG hairline floating cleanly inside the viewport,
 * unfolding symmetrically from top-center, orbited by two opposing tapered
 * liquid-silk specular light filaments with a whisper-soft inner bloom.
 * ──────────────────────────────────────────────────────────────────────────── */

function createSilkContourCue(
  _underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const atmo = createTidalAtmosphere(overlay, shell, {
    styleId: 'silk-contour',
    extraCss: `
      .rock-silk-edge-mist {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        top: var(--rock-silk-top, 56px);
        box-shadow: inset 0 0 72px rgba(13, 148, 136, 0.068);
      }
      .rock-silk-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
    `,
  });

  const edgeMist = document.createElement('div');
  edgeMist.className = 'rock-silk-edge-mist';

  const frameSvg = svgEl('svg', { class: 'rock-silk-svg', 'aria-hidden': 'true' });
  const defs = svgEl('defs', {}, frameSvg);

  const bloomFilter = svgEl(
    'filter',
    { id: 'rock-silk-bloom-blur', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 4.5 }, bloomFilter);

  const sheenFilter = svgEl(
    'filter',
    { id: 'rock-silk-sheen-blur', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 2.2 }, sheenFilter);

  const baseGrad = svgEl(
    'linearGradient',
    { id: 'rock-silk-base-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.teal, 'stop-opacity': 0.56 }, baseGrad);
  svgEl('stop', { offset: '50%', 'stop-color': TIDAL.aqua, 'stop-opacity': 0.44 }, baseGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.tealBright, 'stop-opacity': 0.56 }, baseGrad);

  // Whisper-soft outer bloom hugging the rounded contour
  const bloomPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-silk-base-grad)',
      'stroke-width': 5.5,
      'stroke-opacity': 0.22,
      filter: 'url(#rock-silk-bloom-blur)',
    },
    frameSvg
  );

  // Precision 1.35px hairline split symmetrically from top-center for graceful draw-in
  const hairlineRight = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-silk-base-grad)',
      'stroke-width': 1.35,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.85,
    },
    frameSvg
  );
  const hairlineLeft = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-silk-base-grad)',
      'stroke-width': 1.35,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.85,
    },
    frameSvg
  );

  // Opposing silk specular light filaments orbiting continuously around the closed contour
  const tracersGroup = svgEl('g', { opacity: 0 }, frameSvg);
  const tracerASheath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: TIDAL.seafoam,
      'stroke-width': 3.6,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.36,
      filter: 'url(#rock-silk-sheen-blur)',
    },
    tracersGroup
  );
  const tracerACore = svgEl(
    'path',
    {
      fill: 'none',
      stroke: TIDAL.seafoamMist,
      'stroke-width': 1.65,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.94,
    },
    tracersGroup
  );
  const tracerBSheath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: TIDAL.aquaSoft,
      'stroke-width': 3.4,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.30,
      filter: 'url(#rock-silk-sheen-blur)',
    },
    tracersGroup
  );
  const tracerBCore = svgEl(
    'path',
    {
      fill: 'none',
      stroke: TIDAL.glacierWhite,
      'stroke-width': 1.55,
      'stroke-linecap': 'round',
      'stroke-opacity': 0.90,
    },
    tracersGroup
  );

  atmo.fgLayer.append(edgeMist, frameSvg);

  let perimeterLen = 3600;
  let halfLen = 1800;
  let isActive = false;
  const drawState = { progress: 0 };
  const orbitState = { t: 0.08 };

  const applyDrawDash = () => {
    const offset = halfLen * (1 - drawState.progress);
    hairlineRight.style.strokeDasharray = `${halfLen.toFixed(1)}`;
    hairlineRight.style.strokeDashoffset = `${offset.toFixed(1)}`;
    hairlineLeft.style.strokeDasharray = `${halfLen.toFixed(1)}`;
    hairlineLeft.style.strokeDashoffset = `${offset.toFixed(1)}`;
  };

  const applyOrbitDash = () => {
    const L = perimeterLen;
    const sheathLen = Math.max(170, Math.min(310, L * 0.105));
    const coreLen = sheathLen * 0.50;

    const centerA = (orbitState.t % 1) * L;
    const centerB = ((orbitState.t + 0.5) % 1) * L;

    tracerASheath.style.strokeDasharray = `${sheathLen.toFixed(1)} ${(L - sheathLen).toFixed(1)}`;
    tracerASheath.style.strokeDashoffset = `${(-(centerA - sheathLen / 2)).toFixed(1)}`;

    tracerACore.style.strokeDasharray = `${coreLen.toFixed(1)} ${(L - coreLen).toFixed(1)}`;
    tracerACore.style.strokeDashoffset = `${(-(centerA - coreLen / 2)).toFixed(1)}`;

    tracerBSheath.style.strokeDasharray = `${sheathLen.toFixed(1)} ${(L - sheathLen).toFixed(1)}`;
    tracerBSheath.style.strokeDashoffset = `${(-(centerB - sheathLen / 2)).toFixed(1)}`;

    tracerBCore.style.strokeDasharray = `${coreLen.toFixed(1)} ${(L - coreLen).toFixed(1)}`;
    tracerBCore.style.strokeDashoffset = `${(-(centerB - coreLen / 2)).toFixed(1)}`;
  };

  const stopObserving = observeWorkspaceBounds(atmo.refs.topbarEl, ({ vw, vh, topY }) => {
    atmo.fgLayer.style.setProperty('--rock-silk-top', `${topY}px`);
    frameSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    bloomFilter.setAttribute('width', String(vw));
    bloomFilter.setAttribute('height', String(vh));
    sheenFilter.setAttribute('width', String(vw));
    sheenFilter.setAttribute('height', String(vh));

    const pad = 11;
    const x = pad;
    const y = topY + pad;
    const w = Math.max(80, vw - pad * 2);
    const h = Math.max(80, vh - topY - pad * 2);
    const r = Math.min(20, w * 0.08, h * 0.08);

    const closedD = buildRoundedFramePath(x, y, w, h, r);
    const halves = buildSymmetricFrameHalves(x, y, w, h, r);
    perimeterLen = roundedFramePerimeter(w, h, r);
    halfLen = halves.halfLen;

    bloomPath.setAttribute('d', closedD);
    hairlineRight.setAttribute('d', halves.rightD);
    hairlineLeft.setAttribute('d', halves.leftD);
    tracerASheath.setAttribute('d', closedD);
    tracerACore.setAttribute('d', closedD);
    tracerBSheath.setAttribute('d', closedD);
    tracerBCore.setAttribute('d', closedD);

    applyDrawDash();
    applyOrbitDash();
  });

  let outlineTl: gsap.core.Timeline | null = null;
  let orbitTween: gsap.core.Tween | null = null;
  let bloomBreath: gsap.core.Tween | null = null;

  gsap.set(bloomPath, { opacity: 0 });
  gsap.set(tracersGroup, { opacity: 0 });

  return {
    setInteractive(interactive, immediate = false) {
      isActive = interactive;
      outlineTl?.kill();
      orbitTween?.kill();
      bloomBreath?.kill();
      gsap.killTweensOf([drawState, orbitState, bloomPath, tracersGroup]);

      atmo.setActive(interactive, immediate);

      if (!interactive) {
        if (immediate) {
          drawState.progress = 0;
          applyDrawDash();
          gsap.set([bloomPath, tracersGroup], { opacity: 0 });
        } else {
          outlineTl = gsap.timeline();
          outlineTl
            .to(tracersGroup, { opacity: 0, duration: 0.26, ease: 'power2.in' }, 0)
            .to(bloomPath, { opacity: 0, duration: 0.36, ease: 'power2.in' }, 0)
            .to(
              drawState,
              {
                progress: 0,
                duration: 0.42,
                ease: 'power2.in',
                onUpdate: applyDrawDash,
              },
              0.04
            );
        }
        return;
      }

      if (immediate) {
        drawState.progress = 1;
        applyDrawDash();
        gsap.set(bloomPath, { opacity: 0.85 });
        gsap.set(tracersGroup, { opacity: 1 });
      } else {
        drawState.progress = 0;
        applyDrawDash();
        outlineTl = gsap.timeline();
        outlineTl
          .to(
            drawState,
            {
              progress: 1,
              duration: 0.78,
              ease: 'power3.out',
              onUpdate: applyDrawDash,
            },
            0.05
          )
          .to(bloomPath, { opacity: 0.85, duration: 0.65, ease: 'power2.out' }, 0.14)
          .to(tracersGroup, { opacity: 1, duration: 0.55, ease: 'power2.out' }, 0.38);
      }

      // Ultra-calm continuous specular silk orbit around the entire rounded contour
      orbitTween = gsap.to(orbitState, {
        t: '+=1',
        duration: 18,
        repeat: -1,
        ease: 'none',
        onUpdate: () => {
          if (isActive) applyOrbitDash();
        },
      });

      // Whisper-soft breathing optical bloom along the contour
      bloomBreath = gsap.fromTo(
        bloomPath,
        { opacity: 0.72 },
        {
          opacity: 1,
          duration: 3.6,
          delay: immediate ? 0 : 0.78,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        }
      );
    },

    destroy() {
      outlineTl?.kill();
      orbitTween?.kill();
      bloomBreath?.kill();
      gsap.killTweensOf([drawState, orbitState, bloomPath, tracersGroup]);
      stopObserving();
      atmo.destroy();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT 5 — Glass Bezel
 * Architectural concentric double-hairline frame with a translucent frosted
 * sea-glass rim channel, overhead optical bevel sheen, and 4 glowing curved
 * corner jewel arcs with precision registration beads.
 * ──────────────────────────────────────────────────────────────────────────── */

function createGlassBezelCue(
  _underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const atmo = createTidalAtmosphere(overlay, shell, {
    styleId: 'glass-bezel',
    baseGradient: 'linear-gradient(150deg, #E8F6F4 0%, #F2FAF9 50%, #EBF6F9 100%)',
    extraCss: `
      .rock-bezel-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
    `,
  });

  const frameSvg = svgEl('svg', { class: 'rock-bezel-svg', 'aria-hidden': 'true' });
  const defs = svgEl('defs', {}, frameSvg);

  const cornerGlowFilter = svgEl(
    'filter',
    { id: 'rock-bezel-corner-blur', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 3.2 }, cornerGlowFilter);

  const channelGrad = svgEl(
    'linearGradient',
    { id: 'rock-bezel-channel-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.tealBright, 'stop-opacity': 0.085 }, channelGrad);
  svgEl('stop', { offset: '48%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.28 }, channelGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.aqua, 'stop-opacity': 0.085 }, channelGrad);

  const outerStrokeGrad = svgEl(
    'linearGradient',
    { id: 'rock-bezel-outer-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.teal, 'stop-opacity': 0.44 }, outerStrokeGrad);
  svgEl('stop', { offset: '50%', 'stop-color': TIDAL.aquaDeep, 'stop-opacity': 0.34 }, outerStrokeGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.teal, 'stop-opacity': 0.44 }, outerStrokeGrad);

  const innerStrokeGrad = svgEl(
    'linearGradient',
    { id: 'rock-bezel-inner-grad', x1: '100%', y1: '0%', x2: '0%', y2: '100%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.aqua, 'stop-opacity': 0.26 }, innerStrokeGrad);
  svgEl('stop', { offset: '50%', 'stop-color': TIDAL.tealBright, 'stop-opacity': 0.22 }, innerStrokeGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.teal, 'stop-opacity': 0.26 }, innerStrokeGrad);

  const topSpecGrad = svgEl(
    'linearGradient',
    { id: 'rock-bezel-top-spec', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, topSpecGrad);
  svgEl('stop', { offset: '22%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.85 }, topSpecGrad);
  svgEl('stop', { offset: '50%', 'stop-color': TIDAL.seafoamMist, 'stop-opacity': 0.95 }, topSpecGrad);
  svgEl('stop', { offset: '78%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.85 }, topSpecGrad);
  svgEl('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, topSpecGrad);

  const glintGrad = svgEl(
    'linearGradient',
    { id: 'rock-bezel-glint-grad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, glintGrad);
  svgEl('stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.92 }, glintGrad);
  svgEl('stop', { offset: '100%', 'stop-color': '#FFFFFF', 'stop-opacity': 0 }, glintGrad);

  const bezelGroup = svgEl('g', { class: 'bezel-structure' }, frameSvg);

  // Translucent frosted sea-glass channel between concentric outer & inner hairlines
  const channelPath = svgEl(
    'path',
    { fill: 'url(#rock-bezel-channel-grad)', 'fill-rule': 'evenodd' },
    bezelGroup
  );
  const outerHairline = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-bezel-outer-grad)',
      'stroke-width': 1.15,
    },
    bezelGroup
  );
  const innerHairline = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-bezel-inner-grad)',
      'stroke-width': 0.95,
    },
    bezelGroup
  );

  // Crisp top optical specular highlight along the inner top edge
  const topBevelHighlight = svgEl(
    'line',
    {
      stroke: 'url(#rock-bezel-top-spec)',
      'stroke-width': 1.1,
      'stroke-linecap': 'round',
      opacity: 0.78,
    },
    bezelGroup
  );

  // Quiet gliding glass reflection along top bevel
  const topGlintClip = svgEl('clipPath', { id: 'rock-bezel-top-clip' }, defs);
  const topGlintClipRect = svgEl('rect', { x: 0, y: 0, width: 100, height: 10 }, topGlintClip);
  const topGlintWrap = svgEl('g', { 'clip-path': 'url(#rock-bezel-top-clip)' }, bezelGroup);
  const topGlint = svgEl(
    'rect',
    {
      x: 0,
      y: 0,
      width: 240,
      height: 2,
      rx: 1,
      fill: 'url(#rock-bezel-glint-grad)',
      opacity: 0.85,
    },
    topGlintWrap
  );

  // 4 Curved optical corner jewel arcs + recessed registration beads
  interface CornerRef {
    group: SVGGElement;
    glow: SVGPathElement;
    arc: SVGPathElement;
    bead: SVGCircleElement;
    dx: number;
    dy: number;
    diagPair: 'a' | 'b';
  }

  const cornerMeta: Array<{ dx: number; dy: number; color: string; diagPair: 'a' | 'b' }> = [
    { dx: -9, dy: -9, color: TIDAL.teal, diagPair: 'a' },
    { dx: 9, dy: -9, color: TIDAL.aquaDeep, diagPair: 'b' },
    { dx: 9, dy: 9, color: TIDAL.teal, diagPair: 'a' },
    { dx: -9, dy: 9, color: TIDAL.aquaDeep, diagPair: 'b' },
  ];

  const corners: CornerRef[] = cornerMeta.map(({ dx, dy, color, diagPair }) => {
    const group = svgEl('g', {}, frameSvg);
    const glow = svgEl(
      'path',
      {
        fill: 'none',
        stroke: diagPair === 'a' ? TIDAL.seafoam : TIDAL.aqua,
        'stroke-width': 5,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.28,
        filter: 'url(#rock-bezel-corner-blur)',
      },
      group
    );
    const arc = svgEl(
      'path',
      {
        fill: 'none',
        stroke: color,
        'stroke-width': 2.05,
        'stroke-linecap': 'round',
        'stroke-opacity': 0.86,
      },
      group
    );
    const bead = svgEl(
      'circle',
      {
        r: 2.1,
        fill: color,
        opacity: 0.56,
      },
      group
    );
    return { group, glow, arc, bead, dx, dy, diagPair };
  });

  atmo.fgLayer.append(frameSvg);

  let topTrackLeft = 24;
  let topTrackWidth = 1000;

  const stopObserving = observeWorkspaceBounds(atmo.refs.topbarEl, ({ vw, vh, topY }) => {
    frameSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    cornerGlowFilter.setAttribute('width', String(vw));
    cornerGlowFilter.setAttribute('height', String(vh));

    const padOut = 8;
    const channelW = 6;
    const padIn = padOut + channelW; // 14px (< 16px caption dock min padding)

    const xo = padOut;
    const yo = topY + padOut;
    const wo = Math.max(96, vw - padOut * 2);
    const ho = Math.max(96, vh - topY - padOut * 2);
    const ro = Math.min(18, wo * 0.07, ho * 0.07);

    const xi = padIn;
    const yi = topY + padIn;
    const wi = Math.max(84, vw - padIn * 2);
    const hi = Math.max(84, vh - topY - padIn * 2);
    const ri = Math.max(4, ro - channelW);

    const outerD = buildRoundedFramePath(xo, yo, wo, ho, ro);
    const innerD = buildRoundedFramePath(xi, yi, wi, hi, ri);

    channelPath.setAttribute('d', `${outerD} ${innerD}`);
    outerHairline.setAttribute('d', outerD);
    innerHairline.setAttribute('d', innerD);

    // Top optical bevel highlight & glint clip track
    topTrackLeft = xi + ri + 12;
    topTrackWidth = Math.max(60, wi - (ri + 12) * 2);
    topBevelHighlight.setAttribute('x1', topTrackLeft.toFixed(1));
    topBevelHighlight.setAttribute('x2', (topTrackLeft + topTrackWidth).toFixed(1));
    topBevelHighlight.setAttribute('y1', (yi + 0.5).toFixed(1));
    topBevelHighlight.setAttribute('y2', (yi + 0.5).toFixed(1));

    topGlintClipRect.setAttribute('x', topTrackLeft.toFixed(1));
    topGlintClipRect.setAttribute('y', (yo - 2).toFixed(1));
    topGlintClipRect.setAttribute('width', topTrackWidth.toFixed(1));
    topGlintClipRect.setAttribute('height', '10');
    topGlint.setAttribute('y', (yo - 0.5).toFixed(1));

    // Curved corner jewel arcs hugging the outer rounded fillet
    const arm = Math.max(30, Math.min(54, wo * 0.055, ho * 0.07));
    const xo2 = xo + wo;
    const yo2 = yo + ho;
    const xi2 = xi + wi;
    const yi2 = yi + hi;
    const beadInset = 10.5;

    const cornerPaths = [
      // TL
      {
        d: `M ${xo.toFixed(2)} ${(yo + ro + arm).toFixed(2)} L ${xo.toFixed(2)} ${(yo + ro).toFixed(2)} A ${ro.toFixed(2)} ${ro.toFixed(2)} 0 0 1 ${(xo + ro).toFixed(2)} ${yo.toFixed(2)} L ${(xo + ro + arm).toFixed(2)} ${yo.toFixed(2)}`,
        bx: xi + beadInset,
        by: yi + beadInset,
      },
      // TR
      {
        d: `M ${(xo2 - ro - arm).toFixed(2)} ${yo.toFixed(2)} L ${(xo2 - ro).toFixed(2)} ${yo.toFixed(2)} A ${ro.toFixed(2)} ${ro.toFixed(2)} 0 0 1 ${xo2.toFixed(2)} ${(yo + ro).toFixed(2)} L ${xo2.toFixed(2)} ${(yo + ro + arm).toFixed(2)}`,
        bx: xi2 - beadInset,
        by: yi + beadInset,
      },
      // BR
      {
        d: `M ${xo2.toFixed(2)} ${(yo2 - ro - arm).toFixed(2)} L ${xo2.toFixed(2)} ${(yo2 - ro).toFixed(2)} A ${ro.toFixed(2)} ${ro.toFixed(2)} 0 0 1 ${(xo2 - ro).toFixed(2)} ${yo2.toFixed(2)} L ${(xo2 - ro - arm).toFixed(2)} ${yo2.toFixed(2)}`,
        bx: xi2 - beadInset,
        by: yi2 - beadInset,
      },
      // BL
      {
        d: `M ${(xo + ro + arm).toFixed(2)} ${yo2.toFixed(2)} L ${(xo + ro).toFixed(2)} ${yo2.toFixed(2)} A ${ro.toFixed(2)} ${ro.toFixed(2)} 0 0 1 ${xo.toFixed(2)} ${(yo2 - ro).toFixed(2)} L ${xo.toFixed(2)} ${(yo2 - ro - arm).toFixed(2)}`,
        bx: xi + beadInset,
        by: yi2 - beadInset,
      },
    ];

    corners.forEach((c, idx) => {
      c.glow.setAttribute('d', cornerPaths[idx].d);
      c.arc.setAttribute('d', cornerPaths[idx].d);
      c.bead.setAttribute('cx', cornerPaths[idx].bx.toFixed(1));
      c.bead.setAttribute('cy', cornerPaths[idx].by.toFixed(1));
    });
  });

  // Initial passive state
  gsap.set(bezelGroup, { opacity: 0 });
  corners.forEach(({ group, dx, dy }) => {
    gsap.set(group, { opacity: 0, x: dx, y: dy });
  });

  let enterTl: gsap.core.Timeline | null = null;
  let breathA: gsap.core.Tween | null = null;
  let breathB: gsap.core.Tween | null = null;
  let glintTween: gsap.core.Tween | null = null;

  const diagAGroups = corners.filter((c) => c.diagPair === 'a').map((c) => c.group);
  const diagBGroups = corners.filter((c) => c.diagPair === 'b').map((c) => c.group);

  return {
    setInteractive(interactive, immediate = false) {
      enterTl?.kill();
      breathA?.kill();
      breathB?.kill();
      glintTween?.kill();
      gsap.killTweensOf([bezelGroup, topGlint, ...corners.map((c) => c.group)]);

      atmo.setActive(interactive, immediate);

      if (!interactive) {
        if (immediate) {
          gsap.set(bezelGroup, { opacity: 0 });
          corners.forEach(({ group, dx, dy }) => gsap.set(group, { opacity: 0, x: dx, y: dy }));
        } else {
          enterTl = gsap.timeline();
          enterTl.to(bezelGroup, { opacity: 0, duration: 0.36, ease: 'power2.in' }, 0);
          corners.forEach(({ group, dx, dy }) => {
            enterTl!.to(group, { opacity: 0, x: dx, y: dy, duration: 0.34, ease: 'power2.in' }, 0);
          });
        }
        return;
      }

      if (immediate) {
        gsap.set(bezelGroup, { opacity: 1 });
        corners.forEach(({ group }) => gsap.set(group, { opacity: 1, x: 0, y: 0 }));
      } else {
        enterTl = gsap.timeline();
        enterTl.to(bezelGroup, { opacity: 1, duration: 0.58, ease: 'power2.out' }, 0.04);
        corners.forEach(({ group }) => {
          enterTl!.to(group, { opacity: 1, x: 0, y: 0, duration: 0.56, ease: 'power3.out' }, 0.08);
        });
      }

      // Gentle opposing-diagonal optical corner luminance breathing
      breathA = gsap.fromTo(
        diagAGroups,
        { opacity: 0.72 },
        {
          opacity: 1,
          duration: 3.8,
          delay: immediate ? 0 : 0.62,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        }
      );
      breathB = gsap.fromTo(
        diagBGroups,
        { opacity: 1 },
        {
          opacity: 0.72,
          duration: 3.8,
          delay: immediate ? 0 : 0.62,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        }
      );

      // Whisper-quiet specular reflection gliding across the top bezel edge
      glintTween = gsap.fromTo(
        topGlint,
        { attr: { x: topTrackLeft - 260 } },
        {
          attr: { x: topTrackLeft + topTrackWidth + 40 },
          duration: 7.5,
          delay: immediate ? 0.4 : 1.0,
          repeat: -1,
          repeatDelay: 2.2,
          ease: 'sine.inOut',
        }
      );
    },

    destroy() {
      enterTl?.kill();
      breathA?.kill();
      breathB?.kill();
      glintTween?.kill();
      gsap.killTweensOf([bezelGroup, topGlint, ...corners.map((c) => c.group)]);
      stopObserving();
      atmo.destroy();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * VARIANT 6 — Aurora Rim
 * Continuous fluid optical rim-light hugging the rounded viewport perimeter.
 * Multi-layer feathered halo + refracted mid-ribbon + razor-crisp core driven
 * by smoothly revolving tapered seafoam-to-aquamarine gradients and a delicate
 * counter-drifting pearlescent crest (zero blocky shadows or flat straight bars).
 * ──────────────────────────────────────────────────────────────────────────── */

function createAuroraRimCue(
  _underlay: SVGGElement,
  overlay: SVGGElement,
  shell: WorkbenchShellHooks
): BoldCueController {
  const atmo = createTidalAtmosphere(overlay, shell, {
    styleId: 'aurora-rim',
    baseGradient: 'linear-gradient(158deg, #E5F5F4 0%, #EFFAF9 48%, #E8F5FA 100%)',
    extraCss: `
      .rock-aurora-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
    `,
  });

  const frameSvg = svgEl('svg', { class: 'rock-aurora-svg', 'aria-hidden': 'true' });
  const defs = svgEl('defs', {}, frameSvg);

  const wideGlowFilter = svgEl(
    'filter',
    { id: 'rock-aurora-wide-blur', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 10.5 }, wideGlowFilter);

  const midGlowFilter = svgEl(
    'filter',
    { id: 'rock-aurora-mid-blur', filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1920, height: 1080 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 2.6 }, midGlowFilter);

  // Primary revolving seafoam <-> aquamarine tapered-luminance gradient
  const auroraGrad = svgEl(
    'linearGradient',
    { id: 'rock-aurora-rim-grad', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 1920, y2: 1080 },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.teal, 'stop-opacity': 0.94 }, auroraGrad);
  svgEl('stop', { offset: '24%', 'stop-color': TIDAL.seafoam, 'stop-opacity': 0.64 }, auroraGrad);
  svgEl('stop', { offset: '50%', 'stop-color': TIDAL.seafoamSoft, 'stop-opacity': 0.14 }, auroraGrad);
  svgEl('stop', { offset: '76%', 'stop-color': TIDAL.aqua, 'stop-opacity': 0.72 }, auroraGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.tealBright, 'stop-opacity': 0.92 }, auroraGrad);

  // Counter-revolving pearlescent glacier-white crest for optical sea-glass sheen
  const crestGrad = svgEl(
    'linearGradient',
    { id: 'rock-aurora-crest-grad', gradientUnits: 'userSpaceOnUse', x1: 1920, y1: 0, x2: 0, y2: 1080 },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.glacierWhite, 'stop-opacity': 0 }, crestGrad);
  svgEl('stop', { offset: '16%', 'stop-color': TIDAL.glacierWhite, 'stop-opacity': 0.92 }, crestGrad);
  svgEl('stop', { offset: '34%', 'stop-color': TIDAL.seafoamMist, 'stop-opacity': 0 }, crestGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.glacierWhite, 'stop-opacity': 0 }, crestGrad);

  // Tapered center symmetry micro-flare gradient for top & bottom rim midpoints
  const centerFlareGrad = svgEl(
    'linearGradient',
    { id: 'rock-aurora-center-flare', x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': TIDAL.seafoamMist, 'stop-opacity': 0 }, centerFlareGrad);
  svgEl('stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.92 }, centerFlareGrad);
  svgEl('stop', { offset: '100%', 'stop-color': TIDAL.seafoamMist, 'stop-opacity': 0 }, centerFlareGrad);

  const rimGroup = svgEl('g', { class: 'aurora-rim-group' }, frameSvg);

  // Layer 1: Airy feathered atmospheric halo hugging the rounded rim
  const haloPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-aurora-rim-grad)',
      'stroke-width': 15,
      'stroke-opacity': 0.30,
      filter: 'url(#rock-aurora-wide-blur)',
    },
    rimGroup
  );

  // Layer 2: Soft refracted mid-ribbon for silky optical depth
  const midPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-aurora-rim-grad)',
      'stroke-width': 3.6,
      'stroke-opacity': 0.44,
      filter: 'url(#rock-aurora-mid-blur)',
    },
    rimGroup
  );

  // Layer 3: Razor-crisp tapered prismatic core hairline
  const corePath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-aurora-rim-grad)',
      'stroke-width': 1.5,
      'stroke-opacity': 0.94,
    },
    rimGroup
  );

  // Layer 4: Delicate counter-revolving pearlescent highlight crest
  const crestPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: 'url(#rock-aurora-crest-grad)',
      'stroke-width': 1.35,
      'stroke-opacity': 0.85,
    },
    rimGroup
  );

  // Subtle symmetric top & bottom midpoint micro-flares
  const topFlare = svgEl(
    'rect',
    { height: 1.5, rx: 0.75, fill: 'url(#rock-aurora-center-flare)', opacity: 0.72 },
    rimGroup
  );
  const botFlare = svgEl(
    'rect',
    { height: 1.5, rx: 0.75, fill: 'url(#rock-aurora-center-flare)', opacity: 0.62 },
    rimGroup
  );

  atmo.fgLayer.append(frameSvg);

  let cx = 960;
  let cy = 540;
  let gradRadius = 1000;
  const phase = { a: 0.4, b: 3.6 };

  const syncGradientVectors = () => {
    const ax1 = cx - Math.cos(phase.a) * gradRadius;
    const ay1 = cy - Math.sin(phase.a) * gradRadius;
    const ax2 = cx + Math.cos(phase.a) * gradRadius;
    const ay2 = cy + Math.sin(phase.a) * gradRadius;
    auroraGrad.setAttribute('x1', ax1.toFixed(1));
    auroraGrad.setAttribute('y1', ay1.toFixed(1));
    auroraGrad.setAttribute('x2', ax2.toFixed(1));
    auroraGrad.setAttribute('y2', ay2.toFixed(1));

    const bx1 = cx - Math.cos(phase.b) * gradRadius;
    const by1 = cy - Math.sin(phase.b) * gradRadius;
    const bx2 = cx + Math.cos(phase.b) * gradRadius;
    const by2 = cy + Math.sin(phase.b) * gradRadius;
    crestGrad.setAttribute('x1', bx1.toFixed(1));
    crestGrad.setAttribute('y1', by1.toFixed(1));
    crestGrad.setAttribute('x2', bx2.toFixed(1));
    crestGrad.setAttribute('y2', by2.toFixed(1));
  };

  const stopObserving = observeWorkspaceBounds(atmo.refs.topbarEl, ({ vw, vh, topY }) => {
    frameSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    wideGlowFilter.setAttribute('width', String(vw));
    wideGlowFilter.setAttribute('height', String(vh));
    midGlowFilter.setAttribute('width', String(vw));
    midGlowFilter.setAttribute('height', String(vh));

    const pad = 9;
    const x = pad;
    const y = topY + pad;
    const w = Math.max(88, vw - pad * 2);
    const h = Math.max(88, vh - topY - pad * 2);
    const r = Math.min(22, w * 0.08, h * 0.08);

    cx = x + w / 2;
    cy = y + h / 2;
    gradRadius = Math.hypot(w, h) * 0.52;

    const rimD = buildRoundedFramePath(x, y, w, h, r);
    haloPath.setAttribute('d', rimD);
    midPath.setAttribute('d', rimD);
    corePath.setAttribute('d', rimD);
    crestPath.setAttribute('d', rimD);

    const flareW = Math.min(340, w * 0.28);
    topFlare.setAttribute('x', (cx - flareW / 2).toFixed(1));
    topFlare.setAttribute('y', (y - 0.75).toFixed(1));
    topFlare.setAttribute('width', flareW.toFixed(1));

    botFlare.setAttribute('x', (cx - flareW / 2).toFixed(1));
    botFlare.setAttribute('y', (y + h - 0.75).toFixed(1));
    botFlare.setAttribute('width', flareW.toFixed(1));

    syncGradientVectors();
  });

  gsap.set(rimGroup, { opacity: 0 });

  let enterTl: gsap.core.Timeline | null = null;
  let revolveTween: gsap.core.Tween | null = null;
  let breathTween: gsap.core.Tween | null = null;

  return {
    setInteractive(interactive, immediate = false) {
      enterTl?.kill();
      revolveTween?.kill();
      breathTween?.kill();
      gsap.killTweensOf([rimGroup, haloPath, phase]);

      atmo.setActive(interactive, immediate);

      if (!interactive) {
        if (immediate) {
          gsap.set(rimGroup, { opacity: 0 });
        } else {
          enterTl = gsap.timeline();
          enterTl.to(rimGroup, { opacity: 0, duration: 0.42, ease: 'power2.inOut' }, 0);
        }
        return;
      }

      if (immediate) {
        gsap.set(rimGroup, { opacity: 1 });
        gsap.set(haloPath, { opacity: 0.92 });
      } else {
        gsap.set(haloPath, { opacity: 0.92 });
        enterTl = gsap.timeline();
        enterTl.to(rimGroup, { opacity: 1, duration: 0.68, ease: 'power2.out' }, 0.04);
      }

      // Smooth revolving aurora color & tapered luminance waves around the viewport rim
      revolveTween = gsap.to(phase, {
        a: `+=${Math.PI * 2}`,
        b: `-=${Math.PI * 2}`,
        duration: 20,
        repeat: -1,
        ease: 'none',
        onUpdate: syncGradientVectors,
      });

      // Serene organic breathing of the feathered atmospheric halo
      breathTween = gsap.fromTo(
        haloPath,
        { opacity: 0.72 },
        {
          opacity: 1,
          duration: 3.8,
          delay: immediate ? 0 : 0.68,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        }
      );
    },

    destroy() {
      enterTl?.kill();
      revolveTween?.kill();
      breathTween?.kill();
      gsap.killTweensOf([rimGroup, haloPath, phase]);
      stopObserving();
      atmo.destroy();
    },
  };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Exported Bold Cue Variants Registry (Consumed by s1_2_cue.ts)
 * ──────────────────────────────────────────────────────────────────────────── */

export const BOLD_CUE_VARIANTS: BoldCueVariant[] = [
  {
    id: 'tidal-silk-contour',
    label: 'A: Silk Contour',
    create: createSilkContourCue,
  },
  {
    id: 'tidal-glass-bezel',
    label: 'B: Glass Bezel',
    create: createGlassBezelCue,
  },
  {
    id: 'tidal-aurora-rim',
    label: 'C: Aurora Rim',
    create: createAuroraRimCue,
  },
];
