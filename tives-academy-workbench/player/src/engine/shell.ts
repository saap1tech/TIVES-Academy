import gsap from 'gsap';
import { createHostBridge } from './hostBridge';
import { getChromeText, resolveLocale, SUPPORTED_LOCALES, type ChromeKey } from './i18n';
import { applyThemeCssVars } from './theme';
import type {
  DevSliceDefinition,
  DevSliceInstance,
  HudIconKind,
  Locale,
  PartDefinition,
  PartInstance,
  ShellHooks,
  UnitManifest,
} from './types';

export interface ShellMountConfig {
  unit: UnitManifest;
  parts: readonly PartDefinition[];
  devSlices?: readonly DevSliceDefinition[];
  mountStudio?: (root: HTMLElement, onExitStudio: () => void) => () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeStrokeIcon(paths: string[], viewBox = '0 0 24 24'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
  }
  return svg;
}

function makeHudIcon(kind: HudIconKind): SVGSVGElement {
  switch (kind) {
    case 'play':
      return makeStrokeIcon(['M7.5 5.2L18.8 12L7.5 18.8Z']);
    case 'pause':
      return makeStrokeIcon(['M7 5.5H10.5V18.5H7Z', 'M13.5 5.5H17V18.5H13.5Z']);
    case 'prev':
      return makeStrokeIcon(['M15 18l-6-6 6-6']);
    case 'next':
      return makeStrokeIcon(['M9 18l6-6-6-6']);
    case 'mute':
      return makeStrokeIcon(['M11 5L6 9H2v6h4l5 4V5z', 'M23 9l-6 6', 'M17 9l6 6']);
    case 'unmute':
      return makeStrokeIcon([
        'M11 5L6 9H2v6h4l5 4V5z',
        'M15.54 8.46a5 5 0 0 1 0 7.07',
        'M19.07 4.93a10 10 0 0 1 0 14.14',
      ]);
    case 'speed':
      return makeStrokeIcon(['M13 2L3 14h9l-1 8 10-12h-9l1-8z']);
    case 'captions':
      return makeStrokeIcon([
        'M3 5h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
        'M10 10a2 2 0 1 0 0 4',
        'M17 10a2 2 0 1 0 0 4',
      ]);
    case 'fullscreen':
      return makeStrokeIcon([
        'M8 3H5a2 2 0 0 0-2 2v3',
        'M21 8V5a2 2 0 0 0-2-2h-3',
        'M3 16v3a2 2 0 0 0 2 2h3',
        'M16 21h3a2 2 0 0 0 2-2v-3',
      ]);
    case 'replay':
      return makeStrokeIcon(['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5']);
  }
}

function createReplayIcon(): SVGSVGElement {
  return makeStrokeIcon(['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5']);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  return target.getAttribute('role') === 'slider';
}

const SHORTCUT_ITEMS: ReadonlyArray<{ keys: string[]; labelKey: ChromeKey }> = [
  { keys: ['Space', 'K'], labelKey: 'shortcutPlayPause' },
  { keys: ['←', 'J'], labelKey: 'shortcutPrevSlice' },
  { keys: ['Shift', '←'], labelKey: 'shortcutForcePrev' },
  { keys: ['→', 'L'], labelKey: 'shortcutNextSlice' },
  { keys: ['0', 'Home'], labelKey: 'shortcutFirstSlice' },
  { keys: ['1–9'], labelKey: 'shortcutJumpSlices' },
  { keys: ['End'], labelKey: 'shortcutLastSlice' },
  { keys: ['F'], labelKey: 'shortcutFullscreen' },
  { keys: ['M'], labelKey: 'shortcutMute' },
  { keys: ['C'], labelKey: 'shortcutCaptions' },
  { keys: ['<', '>'], labelKey: 'shortcutSpeed' },
  { keys: ['R'], labelKey: 'shortcutReplay' },
  { keys: ['?'], labelKey: 'shortcutHelp' },
];

interface ParsedRoute {
  mode: 'part' | 'studio' | 'dev-slice';
  chapterId?: string;
  partId?: string;
  beatId?: string;
  sliceId?: string;
  soloBeatId?: string;
  variant?: string;
  devSliceId?: string;
  embed: boolean;
  locale: Locale;
}

function parseRoute(unit: UnitManifest): ParsedRoute {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.replace(/^#/, '').trim();
  const embed = params.get('embed') === '1' || params.get('embed') === 'true';
  const locale = resolveLocale({ unitDefault: unit.defaultLocale });

  if (!embed && import.meta.env.DEV && hash === 'studio') {
    return { mode: 'studio', embed: false, locale };
  }

  if (hash.startsWith('dev/')) {
    const devSliceId = hash.slice('dev/'.length).trim();
    if (devSliceId) {
      return {
        mode: 'dev-slice',
        devSliceId,
        variant: params.get('variant') || undefined,
        embed,
        locale,
      };
    }
  }

  return {
    mode: 'part',
    chapterId: params.get('chapter') || undefined,
    partId: params.get('part') || undefined,
    beatId: params.get('beat') || undefined,
    sliceId: params.get('slice') || undefined,
    soloBeatId: params.get('soloBeat') || undefined,
    variant: params.get('variant') || undefined,
    embed,
    locale,
  };
}

/**
 * Mounts the Tives Academy Player Shell with:
 * - Responsive 16:9 stage + docked caption & segmented transport bar
 * - Unit-addressable URL params (`?chapter=&part=&beat=&slice=&lang=&soloBeat=&variant=`)
 * - Open edX iframe embed mode (`?embed=1`) hiding topbar chrome seamlessly
 * - Ephemeral HUD toast feedback, localized Keyboard Shortcuts modal (`?`), Fullscreen & Captions toggles
 * - Dev-only `#studio` route and `#dev/<slice>` sandbox route
 */
export function mountPlayerShell(root: HTMLElement, config: ShellMountConfig): void {
  applyThemeCssVars();

  const { unit, parts, devSlices = [], mountStudio } = config;
  const hostBridge = createHostBridge();

  let activePartInstance: PartInstance | null = null;
  let activeDevInstance: DevSliceInstance | null = null;
  let studioCleanup: (() => void) | null = null;
  let routeCleanup: (() => void) | null = null;
  let captionsVisible = true;

  const cleanupCurrent = () => {
    activePartInstance?.destroy();
    activePartInstance = null;
    activeDevInstance?.destroy();
    activeDevInstance = null;
    studioCleanup?.();
    studioCleanup = null;
    routeCleanup?.();
    routeCleanup = null;
    root.classList.remove(
      'is-prestart',
      'is-embed',
      'is-studio',
      'is-captions-hidden',
      'is-fullscreen'
    );
  };

  const resolvePart = (chapterId?: string, partId?: string): PartDefinition | null => {
    if (parts.length === 0) return null;
    if (chapterId && partId) {
      const exact = parts.find(
        (p) => p.chapterId === chapterId && p.partId === partId
      );
      if (exact) return exact;
    }
    if (partId) {
      const byPart = parts.find((p) => p.partId === partId);
      if (byPart) return byPart;
    }
    if (chapterId) {
      const byChapter = parts.find((p) => p.chapterId === chapterId);
      if (byChapter) return byChapter;
    }
    const defaultMatch = parts.find(
      (p) => p.chapterId === unit.defaultChapter && p.partId === unit.defaultPart
    );
    return defaultMatch ?? parts[0];
  };

  const updateUrlParams = (patch: Record<string, string | null>, clearHash = true) => {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === '') url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
    if (clearHash) url.hash = '';
    history.replaceState(null, '', url.toString());
  };

  const renderRoute = () => {
    cleanupCurrent();
    const route = parseRoute(unit);
    document.documentElement.lang = route.locale;

    // ── Dev Studio Mode (`#studio`, dev-only, excluded from ?embed=1)
    if (route.mode === 'studio' && import.meta.env.DEV && mountStudio) {
      root.classList.add('is-studio');
      studioCleanup = mountStudio(root, () => {
        window.location.hash = '';
      });
      return;
    }

    // ── Player / Dev-Slice Shell Layout
    root.innerHTML = '';
    root.classList.toggle('is-embed', route.embed);
    root.classList.toggle('is-captions-hidden', !captionsVisible);

    const topbar = document.createElement('header');
    topbar.className = 'topbar';
    topbar.hidden = route.embed;

    const left = document.createElement('div');
    left.className = 'topbar-left';

    const brand = document.createElement('button');
    brand.type = 'button';
    brand.className = 'brand-link';
    brand.title = getChromeText(route.locale, 'brandTitle');

    const dot = document.createElement('span');
    dot.className = 'brand-dot';

    const brandName = document.createElement('span');
    brandName.className = 'brand-name';
    brandName.textContent = getChromeText(route.locale, 'brandName');
    brand.append(dot, brandName);

    const divider = document.createElement('span');
    divider.className = 'topbar-divider';
    divider.setAttribute('aria-hidden', 'true');

    const contextTitle = document.createElement('span');
    contextTitle.className = 'context-title';

    left.append(brand, divider, contextTitle);

    const center = document.createElement('div');
    center.className = 'topbar-center';

    const partNav = document.createElement('nav');
    partNav.className = 'part-nav';
    partNav.setAttribute('aria-label', getChromeText(route.locale, 'partsNav'));

    const variantPills = document.createElement('div');
    variantPills.className = 'variant-pills';
    variantPills.setAttribute('role', 'tablist');
    variantPills.hidden = true;

    center.append(partNav, variantPills);

    const right = document.createElement('div');
    right.className = 'topbar-right';

    const topbarActions = document.createElement('div');
    topbarActions.className = 'topbar-actions';

    // Language toggle (EN / FR)
    const langSwitch = document.createElement('div');
    langSwitch.className = 'lang-switch';
    langSwitch.setAttribute('role', 'group');
    langSwitch.setAttribute('aria-label', getChromeText(route.locale, 'languageSwitch'));
    for (const loc of SUPPORTED_LOCALES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lang-btn';
      btn.classList.toggle('is-active', loc === route.locale);
      btn.textContent = loc;
      btn.addEventListener('click', () => {
        if (loc === route.locale) return;
        updateUrlParams({ lang: loc }, false);
        renderRoute();
      });
      langSwitch.appendChild(btn);
    }

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'replay-btn';
    replayBtn.title = getChromeText(route.locale, 'replayTooltip');
    replayBtn.append(
      createReplayIcon(),
      document.createTextNode(getChromeText(route.locale, 'replay'))
    );

    right.append(topbarActions, langSwitch);

    if (import.meta.env.DEV && mountStudio && !route.embed) {
      const studioBtn = document.createElement('button');
      studioBtn.type = 'button';
      studioBtn.className = 'studio-link-btn';
      studioBtn.textContent = getChromeText(route.locale, 'studio');
      studioBtn.title = getChromeText(route.locale, 'studioTooltip');
      studioBtn.addEventListener('click', () => {
        window.location.hash = '#studio';
      });
      right.appendChild(studioBtn);
    }

    right.appendChild(replayBtn);
    topbar.append(left, center, right);

    // 16:9 Stage Area
    const viewport = document.createElement('main');
    viewport.className = 'stage-viewport';

    const stageFrame = document.createElement('div');
    stageFrame.className = 'stage-frame';
    viewport.append(stageFrame);

    // Narrator Caption Dock
    const captionDock = document.createElement('footer');
    captionDock.className = 'caption-dock';

    const captionBar = document.createElement('div');
    captionBar.className = 'caption-bar';
    captionBar.setAttribute('aria-hidden', 'true');
    gsap.set(captionBar, { opacity: 0 });

    const captionText = document.createElement('span');
    captionText.className = 'caption-text';

    captionBar.append(captionText);
    captionDock.append(captionBar);

    // Ephemeral HUD Feedback Toast
    const hudToast = document.createElement('div');
    hudToast.className = 'ta-hud-toast';
    hudToast.setAttribute('aria-live', 'polite');
    hudToast.setAttribute('aria-atomic', 'true');

    // Keyboard Shortcuts Modal (?)
    const shortcutsBackdrop = document.createElement('div');
    shortcutsBackdrop.className = 'ta-shortcuts-backdrop';
    shortcutsBackdrop.hidden = true;

    const shortcutsCard = document.createElement('div');
    shortcutsCard.className = 'ta-shortcuts-card';
    shortcutsCard.setAttribute('role', 'dialog');
    shortcutsCard.setAttribute('aria-modal', 'true');
    shortcutsCard.setAttribute('aria-label', getChromeText(route.locale, 'shortcutsTitle'));

    const shortcutsHead = document.createElement('div');
    shortcutsHead.className = 'ta-shortcuts-head';
    const shortcutsTitle = document.createElement('strong');
    shortcutsTitle.textContent = getChromeText(route.locale, 'shortcutsTitle');
    const shortcutsClose = document.createElement('button');
    shortcutsClose.type = 'button';
    shortcutsClose.className = 'ta-shortcuts-close';
    shortcutsClose.textContent = 'Esc';
    shortcutsHead.append(shortcutsTitle, shortcutsClose);

    const shortcutsList = document.createElement('div');
    shortcutsList.className = 'ta-shortcuts-list';
    for (const item of SHORTCUT_ITEMS) {
      const row = document.createElement('div');
      row.className = 'ta-shortcuts-row';
      const labelEl = document.createElement('span');
      labelEl.className = 'ta-shortcuts-label';
      labelEl.textContent = getChromeText(route.locale, item.labelKey);
      const keysEl = document.createElement('span');
      keysEl.className = 'ta-shortcuts-keys';
      for (const k of item.keys) {
        const kbd = document.createElement('kbd');
        kbd.textContent = k;
        keysEl.appendChild(kbd);
      }
      row.append(labelEl, keysEl);
      shortcutsList.appendChild(row);
    }

    shortcutsCard.append(shortcutsHead, shortcutsList);
    shortcutsBackdrop.appendChild(shortcutsCard);

    if (route.embed) {
      root.append(viewport, captionDock, hudToast, shortcutsBackdrop);
    } else {
      root.append(topbar, viewport, captionDock, hudToast, shortcutsBackdrop);
    }

    // ── Fullscreen State & Listeners
    const fsListeners = new Set<(active: boolean) => void>();
    const isFullscreen = () => Boolean(document.fullscreenElement);

    const syncFullscreenUi = () => {
      const active = isFullscreen();
      root.classList.toggle('is-fullscreen', active);
      for (const cb of fsListeners) cb(active);
    };

    const toggleFullscreen = () => {
      if (isFullscreen()) {
        void document.exitFullscreen?.().catch(() => {});
      } else {
        const target = root as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (target.requestFullscreen) {
          void target.requestFullscreen().catch(() => {});
        } else if (target.webkitRequestFullscreen) {
          target.webkitRequestFullscreen();
        }
      }
    };

    document.addEventListener('fullscreenchange', syncFullscreenUi);
    syncFullscreenUi();

    // ── Captions Visibility Toggle
    const captionListeners = new Set<(visible: boolean) => void>();
    const toggleCaptions = () => {
      captionsVisible = !captionsVisible;
      root.classList.toggle('is-captions-hidden', !captionsVisible);
      for (const cb of captionListeners) cb(captionsVisible);
      return captionsVisible;
    };

    // ── Ephemeral HUD Flash
    let hudTimer: number | null = null;
    const showHud = (label: string, icon?: HudIconKind) => {
      if (hudTimer !== null) {
        window.clearTimeout(hudTimer);
        hudTimer = null;
      }
      hudToast.replaceChildren();
      if (icon) {
        const iconWrap = document.createElement('span');
        iconWrap.className = 'ta-hud-icon';
        if (icon === 'play' || icon === 'pause') iconWrap.classList.add('is-filled');
        iconWrap.appendChild(makeHudIcon(icon));
        hudToast.appendChild(iconWrap);
      }
      const textSpan = document.createElement('span');
      textSpan.textContent = label;
      hudToast.appendChild(textSpan);

      hudToast.classList.remove('is-visible');
      void hudToast.offsetWidth;
      hudToast.classList.add('is-visible');

      hudTimer = window.setTimeout(() => {
        hudTimer = null;
        hudToast.classList.remove('is-visible');
      }, 720);
    };

    // ── Shortcuts Modal
    let shortcutsOpen = false;
    const setShortcutsOpen = (open: boolean) => {
      shortcutsOpen = open;
      shortcutsBackdrop.hidden = !open;
    };
    const toggleShortcutsModal = () => setShortcutsOpen(!shortcutsOpen);

    shortcutsClose.addEventListener('click', () => setShortcutsOpen(false));
    shortcutsBackdrop.addEventListener('click', (e) => {
      if (e.target === shortcutsBackdrop) setShortcutsOpen(false);
    });

    const onShellKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      if (e.key === 'Escape' && shortcutsOpen) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) {
        e.preventDefault();
        toggleShortcutsModal();
      }
    };
    window.addEventListener('keydown', onShellKeyDown);

    routeCleanup = () => {
      if (hudTimer !== null) window.clearTimeout(hudTimer);
      window.removeEventListener('keydown', onShellKeyDown);
      document.removeEventListener('fullscreenchange', syncFullscreenUi);
    };

    const shell: ShellHooks = {
      rootEl: root,
      topbarEl: topbar,
      viewportEl: viewport,
      stageFrameEl: stageFrame,
      captionDockEl: captionDock,
      captionBarEl: captionBar,
      topbarActionsEl: topbarActions,
      embedMode: route.embed,
      toggleFullscreen,
      isFullscreen,
      onFullscreenChange: (cb) => {
        fsListeners.add(cb);
        cb(isFullscreen());
        return () => fsListeners.delete(cb);
      },
      toggleCaptions,
      isCaptionsVisible: () => captionsVisible,
      onCaptionsChange: (cb) => {
        captionListeners.add(cb);
        cb(captionsVisible);
        return () => captionListeners.delete(cb);
      },
      showHud,
      toggleShortcutsModal,
      isShortcutsModalOpen: () => shortcutsOpen,
    };

    // Smooth caption entrance
    let captionTween: gsap.core.Tween | null = null;
    let currentCaption = '';
    const setCaption = (text: string, forceAnimate = false) => {
      const trimmed = text.trim();
      if (trimmed === currentCaption && !forceAnimate) return;
      const wasEmpty = currentCaption === '';
      currentCaption = trimmed;
      captionTween?.kill();

      if (!trimmed) {
        captionBar.setAttribute('aria-hidden', 'true');
        captionTween = gsap.to(captionBar, {
          opacity: 0,
          y: 4,
          duration: 0.24,
          ease: 'power2.out',
        });
        return;
      }

      captionBar.removeAttribute('aria-hidden');
      captionText.textContent = trimmed;
      captionTween = gsap.fromTo(
        captionBar,
        { opacity: wasEmpty ? 0 : 0.45, y: 6 },
        { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' }
      );
    };

    // ── Dev Slice Sandbox Mode (`#dev/<slice>`)
    if (route.mode === 'dev-slice') {
      const slice = devSlices.find((s) => s.id === route.devSliceId);
      partNav.hidden = true;
      divider.hidden = false;
      contextTitle.hidden = false;

      if (!slice) {
        contextTitle.textContent = `dev/${route.devSliceId} (not found)`;
        setCaption(`Dev slice "${route.devSliceId}" is not registered.`);
        return;
      }

      contextTitle.textContent = `dev · ${slice.title}`;
      let activeVariant =
        route.variant || slice.defaultVariant || slice.variants?.[0]?.id || 'default';

      if (slice.variants && slice.variants.length > 1) {
        variantPills.hidden = false;
        const btns = new Map<string, HTMLButtonElement>();
        for (const v of slice.variants) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pill-btn';
          btn.textContent = v.label;
          btn.classList.toggle('is-active', v.id === activeVariant);
          btn.addEventListener('click', () => {
            activeVariant = v.id;
            for (const [id, b] of btns) b.classList.toggle('is-active', id === activeVariant);
            activeDevInstance?.setVariant?.(activeVariant);
          });
          btns.set(v.id, btn);
          variantPills.appendChild(btn);
        }
      }

      activeDevInstance = slice.mount(stageFrame, {
        locale: route.locale,
        variant: activeVariant,
        shell,
        setCaption: (txt) => setCaption(txt),
      });

      replayBtn.addEventListener('click', () => activeDevInstance?.replay());
      brand.addEventListener('click', () => {
        window.location.hash = '';
      });
      return;
    }

    // ── Standard Part Mode
    const activePart = resolvePart(route.chapterId, route.partId);
    if (!activePart) {
      partNav.hidden = true;
      contextTitle.textContent = unit.title;
      setCaption('No parts registered yet.');
      return;
    }

    const activeScript = activePart.loadScript(route.locale);
    divider.hidden = false;
    contextTitle.hidden = false;
    contextTitle.textContent = route.soloBeatId
      ? `${activeScript.title} · ${getChromeText(route.locale, 'soloBeatBadge')}`
      : activeScript.title;

    // Part Switcher Pills
    partNav.hidden = parts.length <= 1;
    for (const p of parts) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'part-tab';
      btn.classList.toggle(
        'is-active',
        p.chapterId === activePart.chapterId && p.partId === activePart.partId
      );

      const codeSpan = document.createElement('span');
      codeSpan.className = 'part-tab-code';
      codeSpan.textContent = p.code;

      const labelSpan = document.createElement('span');
      labelSpan.textContent = p.loadScript(route.locale).title || p.title;

      btn.append(codeSpan, labelSpan);
      btn.addEventListener('click', (event) => {
        if (event.detail > 0) btn.blur();
        if (p.chapterId === activePart.chapterId && p.partId === activePart.partId) {
          activePartInstance?.replay();
          return;
        }
        updateUrlParams(
          {
            chapter: p.chapterId,
            part: p.partId,
            beat: null,
            slice: null,
            soloBeat: null,
            variant: null,
          },
          true
        );
        renderRoute();
      });
      partNav.appendChild(btn);
    }

    brand.addEventListener('click', (event) => {
      if (event.detail > 0) brand.blur();
      updateUrlParams(
        {
          chapter: unit.defaultChapter,
          part: unit.defaultPart,
          beat: null,
          slice: null,
          soloBeat: null,
          variant: null,
        },
        true
      );
      renderRoute();
    });

    const activeIndex = parts.findIndex(
      (p) => p.chapterId === activePart.chapterId && p.partId === activePart.partId
    );
    const nextPart =
      activeIndex >= 0 && activeIndex < parts.length - 1 ? parts[activeIndex + 1] : null;

    activePartInstance = activePart.mount(stageFrame, {
      locale: route.locale,
      shell,
      hostBridge,
      setCaption: (txt) => setCaption(txt),
      autoStart: Boolean(route.beatId || route.sliceId || route.soloBeatId),
      initialBeatId: route.beatId,
      initialSliceId: route.sliceId,
      soloBeatId: route.soloBeatId,
      variant: route.variant,
      onNextPart: nextPart
        ? () => {
            updateUrlParams(
              {
                chapter: nextPart.chapterId,
                part: nextPart.partId,
                beat: null,
                slice: null,
                soloBeat: null,
                variant: null,
              },
              true
            );
            renderRoute();
          }
        : undefined,
    });

    replayBtn.addEventListener('click', (event) => {
      if (event.detail > 0) replayBtn.blur();
      activePartInstance?.replay();
      showHud(getChromeText(route.locale, 'replay'), 'replay');
    });
  };

  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('popstate', renderRoute);
  renderRoute();
}
