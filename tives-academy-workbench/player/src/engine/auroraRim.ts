import gsap from 'gsap';
import { svgEl } from './svg';
import { THEME } from './theme';
import type { ShellHooks } from './types';

export interface AuroraRimController {
  setInteractive(interactive: boolean, immediate?: boolean): void;
  destroy(): void;
}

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

interface WorkspaceBounds {
  vw: number;
  vh: number;
  topY: number;
}

function readWorkspaceBounds(
  hostEl: HTMLElement | null,
  topbarEl: HTMLElement | null
): WorkspaceBounds {
  const vw = Math.max(320, hostEl?.clientWidth || window.innerWidth);
  const vh = Math.max(240, hostEl?.clientHeight || window.innerHeight);
  let topY = 0;
  if (topbarEl && !topbarEl.hidden) {
    if (hostEl) {
      const hostTop = hostEl.getBoundingClientRect().top;
      const barBottom = topbarEl.getBoundingClientRect().bottom;
      topY = Math.max(0, Math.round(barBottom - hostTop));
    } else {
      topY = Math.max(0, Math.round(topbarEl.getBoundingClientRect().bottom));
    }
  }
  return { vw, vh, topY };
}

function observeWorkspaceBounds(
  hostEl: HTMLElement | null,
  topbarEl: HTMLElement | null,
  onChange: (bounds: WorkspaceBounds) => void
): () => void {
  const notify = () => onChange(readWorkspaceBounds(hostEl, topbarEl));
  notify();
  window.addEventListener('resize', notify);
  document.addEventListener('fullscreenchange', notify);

  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(notify);
    if (hostEl) ro.observe(hostEl);
    if (topbarEl) ro.observe(topbarEl);
  }

  return () => {
    window.removeEventListener('resize', notify);
    document.removeEventListener('fullscreenchange', notify);
    ro?.disconnect();
  };
}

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

function createViewportLayer(
  hostEl: HTMLElement | null,
  className: string,
  zIndex: number,
  prepend = false
): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  el.style.position = hostEl ? 'absolute' : 'fixed';
  el.style.inset = '0';
  el.style.width = '100%';
  el.style.height = '100%';
  el.style.pointerEvents = 'none';
  el.style.zIndex = String(zIndex);
  el.style.overflow = 'hidden';
  const target = hostEl ?? document.body;
  if (prepend) {
    target.prepend(el);
  } else {
    target.appendChild(el);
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

/**
 * Container-relative, token-driven Tidal Aurora Rim interactive waiting cue.
 * Lights up around the workspace perimeter whenever a Beat waits for learner input,
 * while keeping the central 16:9 stage clean and working seamlessly in `?embed=1` and fullscreen.
 */
export function createAuroraRim(shell: ShellHooks): AuroraRimController {
  const a = THEME.colors.aurora;
  const hostEl = shell.rootEl ?? shell.viewportEl.parentElement ?? document.getElementById('app');
  const topbarEl = shell.topbarEl ?? hostEl?.querySelector<HTMLElement>('.topbar') ?? null;

  const guard = new StyleGuard();
  guard.set(shell.viewportEl, 'background', 'transparent');
  guard.set(shell.viewportEl, 'background-color', 'transparent');
  guard.set(shell.viewportEl, 'position', 'relative');
  guard.set(shell.viewportEl, 'z-index', '2');
  guard.set(shell.stageFrameEl, 'background-color', 'transparent');
  guard.set(shell.captionDockEl, 'background-color', 'transparent');
  guard.set(shell.captionDockEl, 'position', 'relative');
  guard.set(shell.captionDockEl, 'z-index', '6');
  guard.set(
    topbarEl,
    'transition',
    'background-color 520ms var(--ease-default), border-color 520ms var(--ease-default)'
  );

  const cls = 'ta-aurora';
  const existing = document.querySelector<HTMLStyleElement>('style[data-ta-aurora="true"]');
  existing?.remove();

  const style = document.createElement('style');
  style.setAttribute('data-ta-aurora', 'true');
  style.textContent = `
    .${cls}-bg {
      background: ${a.bgGradient};
    }
    .${cls}-cloud-a {
      position: absolute;
      width: 76%;
      aspect-ratio: 1 / 1;
      left: -24%;
      top: -28%;
      border-radius: 999px;
      background: radial-gradient(circle at center, ${a.cloudA} 0%, transparent 72%);
      will-change: transform, opacity;
    }
    .${cls}-cloud-b {
      position: absolute;
      width: 78%;
      aspect-ratio: 1 / 1;
      right: -25%;
      bottom: -30%;
      border-radius: 999px;
      background: radial-gradient(circle at center, ${a.cloudB} 0%, transparent 72%);
      will-change: transform, opacity;
    }
    .${cls}-clearing {
      position: absolute;
      inset: 0;
      background: radial-gradient(
        ellipse 55% 57% at 50% 48%,
        ${a.clearingCenter} 0%,
        ${a.clearingMid} 50%,
        transparent 86%
      );
    }
    .${cls}-topbar {
      background-color: ${a.topbarBg} !important;
      border-bottom-color: ${a.topbarBorder} !important;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }
    .${cls}-caption {
      background-color: ${a.captionBg} !important;
      border-color: ${a.captionBorder} !important;
      box-shadow:
        0 0 0 3.5px ${a.captionGlow},
        0 10px 26px -14px rgba(15, 118, 110, 0.20) !important;
    }
    .${cls}-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
  `;
  document.head.appendChild(style);

  // Mount inside hostEl (`#app`) so both layers stay container-relative in `?embed=1` and Fullscreen API mode
  const bgLayer = createViewportLayer(hostEl, `${cls}-bg`, 0, true);
  const cloudA = document.createElement('div');
  cloudA.className = `${cls}-cloud-a`;
  const cloudB = document.createElement('div');
  cloudB.className = `${cls}-cloud-b`;
  const clearing = document.createElement('div');
  clearing.className = `${cls}-clearing`;
  bgLayer.append(cloudA, cloudB, clearing);

  const fgLayer = createViewportLayer(hostEl, `${cls}-fg`, 4, false);

  const frameSvg = svgEl('svg', {
    class: `${cls}-svg`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  const defs = svgEl('defs', {}, frameSvg);
  const uid = Math.random().toString(36).slice(2, 7);

  const wideGlowId = `ta-aurora-wide-${uid}`;
  const midGlowId = `ta-aurora-mid-${uid}`;
  const rimGradId = `ta-aurora-rim-${uid}`;
  const crestGradId = `ta-aurora-crest-${uid}`;
  const flareGradId = `ta-aurora-flare-${uid}`;

  const wideGlowFilter = svgEl(
    'filter',
    { id: wideGlowId, filterUnits: 'userSpaceOnUse', x: -48, y: -48, width: 2016, height: 1176 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 10.5 }, wideGlowFilter);

  const midGlowFilter = svgEl(
    'filter',
    { id: midGlowId, filterUnits: 'userSpaceOnUse', x: -24, y: -24, width: 1968, height: 1128 },
    defs
  );
  svgEl('feGaussianBlur', { stdDeviation: 2.6 }, midGlowFilter);

  const auroraGrad = svgEl(
    'linearGradient',
    { id: rimGradId, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 1920, y2: 1080 },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': a.rimPrimary, 'stop-opacity': 0.94 }, auroraGrad);
  svgEl('stop', { offset: '24%', 'stop-color': a.rimSoft, 'stop-opacity': 0.64 }, auroraGrad);
  svgEl('stop', { offset: '50%', 'stop-color': a.rimSoft, 'stop-opacity': 0.14 }, auroraGrad);
  svgEl('stop', { offset: '76%', 'stop-color': a.rimSecondary, 'stop-opacity': 0.72 }, auroraGrad);
  svgEl('stop', { offset: '100%', 'stop-color': a.rimPrimary, 'stop-opacity': 0.92 }, auroraGrad);

  const crestGrad = svgEl(
    'linearGradient',
    { id: crestGradId, gradientUnits: 'userSpaceOnUse', x1: 1920, y1: 0, x2: 0, y2: 1080 },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': a.rimHighlight, 'stop-opacity': 0 }, crestGrad);
  svgEl('stop', { offset: '16%', 'stop-color': a.rimHighlight, 'stop-opacity': 0.92 }, crestGrad);
  svgEl('stop', { offset: '34%', 'stop-color': a.rimMist, 'stop-opacity': 0 }, crestGrad);
  svgEl('stop', { offset: '100%', 'stop-color': a.rimHighlight, 'stop-opacity': 0 }, crestGrad);

  const centerFlareGrad = svgEl(
    'linearGradient',
    { id: flareGradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
    defs
  );
  svgEl('stop', { offset: '0%', 'stop-color': a.rimMist, 'stop-opacity': 0 }, centerFlareGrad);
  svgEl('stop', { offset: '50%', 'stop-color': '#FFFFFF', 'stop-opacity': 0.92 }, centerFlareGrad);
  svgEl('stop', { offset: '100%', 'stop-color': a.rimMist, 'stop-opacity': 0 }, centerFlareGrad);

  const rimGroup = svgEl('g', { class: 'aurora-rim-group' }, frameSvg);
  const haloPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: `url(#${rimGradId})`,
      'stroke-width': 15,
      'stroke-opacity': 0.30,
      filter: `url(#${wideGlowId})`,
    },
    rimGroup
  );
  const midPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: `url(#${rimGradId})`,
      'stroke-width': 3.6,
      'stroke-opacity': 0.44,
      filter: `url(#${midGlowId})`,
    },
    rimGroup
  );
  const corePath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: `url(#${rimGradId})`,
      'stroke-width': 1.5,
      'stroke-opacity': 0.94,
    },
    rimGroup
  );
  const crestPath = svgEl(
    'path',
    {
      fill: 'none',
      stroke: `url(#${crestGradId})`,
      'stroke-width': 1.35,
      'stroke-opacity': 0.85,
    },
    rimGroup
  );
  const topFlare = svgEl(
    'rect',
    { height: 1.5, rx: 0.75, fill: `url(#${flareGradId})`, opacity: 0.72 },
    rimGroup
  );
  const botFlare = svgEl(
    'rect',
    { height: 1.5, rx: 0.75, fill: `url(#${flareGradId})`, opacity: 0.62 },
    rimGroup
  );

  fgLayer.append(frameSvg);

  let cx = 960;
  let cy = 540;
  let gradRadius = 1000;
  const phase = { a: 0.4, b: 3.6 };

  const syncGradientVectors = () => {
    auroraGrad.setAttribute('x1', (cx - Math.cos(phase.a) * gradRadius).toFixed(1));
    auroraGrad.setAttribute('y1', (cy - Math.sin(phase.a) * gradRadius).toFixed(1));
    auroraGrad.setAttribute('x2', (cx + Math.cos(phase.a) * gradRadius).toFixed(1));
    auroraGrad.setAttribute('y2', (cy + Math.sin(phase.a) * gradRadius).toFixed(1));

    crestGrad.setAttribute('x1', (cx - Math.cos(phase.b) * gradRadius).toFixed(1));
    crestGrad.setAttribute('y1', (cy - Math.sin(phase.b) * gradRadius).toFixed(1));
    crestGrad.setAttribute('x2', (cx + Math.cos(phase.b) * gradRadius).toFixed(1));
    crestGrad.setAttribute('y2', (cy + Math.sin(phase.b) * gradRadius).toFixed(1));
  };

  const stopObserving = observeWorkspaceBounds(hostEl, topbarEl, ({ vw, vh, topY }) => {
    frameSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    wideGlowFilter.setAttribute('x', '-48');
    wideGlowFilter.setAttribute('y', '-48');
    wideGlowFilter.setAttribute('width', String(vw + 96));
    wideGlowFilter.setAttribute('height', String(vh + 96));
    midGlowFilter.setAttribute('x', '-24');
    midGlowFilter.setAttribute('y', '-24');
    midGlowFilter.setAttribute('width', String(vw + 48));
    midGlowFilter.setAttribute('height', String(vh + 48));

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

  gsap.set([bgLayer, fgLayer, rimGroup], { opacity: 0 });

  let transitionTl: gsap.core.Timeline | null = null;
  let cloudTweenA: gsap.core.Tween | null = null;
  let cloudTweenB: gsap.core.Tween | null = null;
  let revolveTween: gsap.core.Tween | null = null;
  let breathTween: gsap.core.Tween | null = null;

  const applyShellClasses = (active: boolean, immediate: boolean) => {
    toggleShellClassesImmediateAware(
      [topbarEl, shell.captionBarEl],
      immediate,
      () => {
        topbarEl?.classList.toggle(`${cls}-topbar`, active);
        shell.captionBarEl.classList.toggle(`${cls}-caption`, active);
      }
    );
  };

  return {
    setInteractive(interactive: boolean, immediate = false) {
      transitionTl?.kill();
      cloudTweenA?.kill();
      cloudTweenB?.kill();
      revolveTween?.kill();
      breathTween?.kill();
      gsap.killTweensOf([bgLayer, fgLayer, cloudA, cloudB, rimGroup, haloPath, phase]);

      applyShellClasses(interactive, immediate);

      if (!interactive) {
        if (immediate) {
          gsap.set([bgLayer, fgLayer, rimGroup], { opacity: 0 });
        } else {
          transitionTl = gsap.timeline();
          transitionTl
            .to(rimGroup, { opacity: 0, duration: 0.42, ease: 'power2.inOut' }, 0)
            .to([bgLayer, fgLayer], { opacity: 0, duration: 0.46, ease: 'power2.inOut' }, 0);
        }
        return;
      }

      if (immediate) {
        gsap.set([bgLayer, fgLayer, rimGroup], { opacity: 1 });
        gsap.set(haloPath, { opacity: 0.92 });
      } else {
        gsap.set(haloPath, { opacity: 0.92 });
        transitionTl = gsap.timeline();
        transitionTl
          .to(bgLayer, { opacity: 1, duration: 0.62, ease: 'power2.out' }, 0)
          .to(fgLayer, { opacity: 1, duration: 0.52, ease: 'power2.out' }, 0.04)
          .to(rimGroup, { opacity: 1, duration: 0.68, ease: 'power2.out' }, 0.04);
      }

      cloudTweenA = gsap.fromTo(
        cloudA,
        { x: 0, y: 0 },
        { x: '11%', y: '7%', duration: 13, repeat: -1, yoyo: true, ease: 'sine.inOut' }
      );
      cloudTweenB = gsap.fromTo(
        cloudB,
        { x: 0, y: 0 },
        { x: '-10%', y: '-8%', duration: 15, repeat: -1, yoyo: true, ease: 'sine.inOut' }
      );
      revolveTween = gsap.to(phase, {
        a: `+=${Math.PI * 2}`,
        b: `-=${Math.PI * 2}`,
        duration: 20,
        repeat: -1,
        ease: 'none',
        onUpdate: syncGradientVectors,
      });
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
          immediateRender: false,
        }
      );
    },

    destroy() {
      transitionTl?.kill();
      cloudTweenA?.kill();
      cloudTweenB?.kill();
      revolveTween?.kill();
      breathTween?.kill();
      gsap.killTweensOf([bgLayer, fgLayer, cloudA, cloudB, rimGroup, haloPath, phase]);
      stopObserving();
      applyShellClasses(false, true);
      bgLayer.remove();
      fgLayer.remove();
      style.remove();
      guard.restore();
    },
  };
}
