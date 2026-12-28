import type { Locale, PartScript } from './types';

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'fr'];

const CHROME_DICT = {
  en: {
    brandName: 'Tives Academy',
    brandTitle: 'Tives Academy — Interactive AI Learning',
    narratorBadge: 'NARRATOR',
    tutorBadge: 'AI TUTOR',
    interactiveBadge: 'INTERACTIVE',
    replay: 'Replay',
    replayTooltip: 'Replay part (R)',
    studio: 'Studio',
    studioTooltip: 'Open Dev Studio (#studio)',
    backToPlayer: 'Back to Player',
    startPart: 'Start {title}',
    startSubtitle: '~{minutes} min · interactive with audio',
    play: 'Play',
    pause: 'Pause',
    resume: 'Resume',
    playingHud: 'Playing',
    pausedHud: 'Paused',
    pauseShortcut: 'Play / Pause (Space or K)',
    resumeShortcut: 'Resume (Space or K)',
    pauseDisabledInteractive: 'Interactive mode — complete step or press →',
    replayPart: 'Replay part',
    prevSlice: 'Previous slice (← or J)',
    nextSlice: 'Next slice (→ or L)',
    restartSlice: 'Restart slice',
    muteNarration: 'Mute narration (M)',
    unmuteNarration: 'Unmute narration (M)',
    mutedHud: 'Muted',
    unmutedHud: 'Unmuted',
    speedTooltip: 'Playback speed (< / >)',
    speedLabel: 'Change playback speed',
    speedHud: 'Speed {rate}',
    captionsShow: 'Show captions (C)',
    captionsHide: 'Hide captions (C)',
    captionsOnHud: 'Captions On',
    captionsOffHud: 'Captions Off',
    fullscreenEnter: 'Fullscreen (F)',
    fullscreenExit: 'Exit fullscreen (F)',
    fullscreenHud: 'Fullscreen',
    exitFullscreenHud: 'Exit Fullscreen',
    shortcutsTitle: 'Player Shortcuts',
    shortcutsTooltip: 'Keyboard shortcuts (?)',
    shortcutPlayPause: 'Play / Pause',
    shortcutPrevSlice: 'Previous slice (or restart > 1.5s)',
    shortcutForcePrev: 'Force previous slice',
    shortcutNextSlice: 'Next slice',
    shortcutFirstSlice: 'Jump to first slice',
    shortcutJumpSlices: 'Jump across slices',
    shortcutLastSlice: 'Jump to last slice',
    shortcutFullscreen: 'Toggle fullscreen (or double-click stage)',
    shortcutMute: 'Mute / Unmute narration',
    shortcutCaptions: 'Toggle captions',
    shortcutSpeed: 'Decrease / Increase playback speed',
    shortcutReplay: 'Replay part from start',
    shortcutHelp: 'Toggle this shortcuts panel',
    playbackControls: 'Playback controls',
    beatsNav: 'Part beats',
    partsNav: 'Parts',
    jumpToBeat: 'Jump to {code} {title}',
    languageSwitch: 'Language',
    soloBeatBadge: 'Solo Beat',
  },
  fr: {
    brandName: 'Tives Academy',
    brandTitle: 'Tives Academy — Apprentissage interactif de l’IA',
    narratorBadge: 'NARRATEUR',
    tutorBadge: 'TUTEUR IA',
    interactiveBadge: 'INTERACTIF',
    replay: 'Rejouer',
    replayTooltip: 'Rejouer la partie (R)',
    studio: 'Studio',
    studioTooltip: 'Ouvrir le Dev Studio (#studio)',
    backToPlayer: 'Retour au lecteur',
    startPart: 'Démarrer {title}',
    startSubtitle: '~{minutes} min · interactif avec audio',
    play: 'Lire',
    pause: 'Pause',
    resume: 'Reprendre',
    playingHud: 'Lecture',
    pausedHud: 'En pause',
    pauseShortcut: 'Lecture / Pause (Espace ou K)',
    resumeShortcut: 'Reprendre (Espace ou K)',
    pauseDisabledInteractive: 'Mode interactif — terminez l’étape ou appuyez sur →',
    replayPart: 'Rejouer la partie',
    prevSlice: 'Séquence précédente (← ou J)',
    nextSlice: 'Séquence suivante (→ ou L)',
    restartSlice: 'Recommencer la séquence',
    muteNarration: 'Couper la narration (M)',
    unmuteNarration: 'Activer la narration (M)',
    mutedHud: 'Son coupé',
    unmutedHud: 'Son activé',
    speedTooltip: 'Vitesse de lecture (< / >)',
    speedLabel: 'Changer la vitesse de lecture',
    speedHud: 'Vitesse {rate}',
    captionsShow: 'Afficher les sous-titres (C)',
    captionsHide: 'Masquer les sous-titres (C)',
    captionsOnHud: 'Sous-titres activés',
    captionsOffHud: 'Sous-titres masqués',
    fullscreenEnter: 'Plein écran (F)',
    fullscreenExit: 'Quitter le plein écran (F)',
    fullscreenHud: 'Plein écran',
    exitFullscreenHud: 'Quitter le plein écran',
    shortcutsTitle: 'Raccourcis clavier',
    shortcutsTooltip: 'Raccourcis clavier (?)',
    shortcutPlayPause: 'Lecture / Pause',
    shortcutPrevSlice: 'Séquence précédente (ou redémarrer > 1,5 s)',
    shortcutForcePrev: 'Forcer la séquence précédente',
    shortcutNextSlice: 'Séquence suivante',
    shortcutFirstSlice: 'Aller au début',
    shortcutJumpSlices: 'Naviguer entre les séquences',
    shortcutLastSlice: 'Aller à la fin',
    shortcutFullscreen: 'Plein écran (ou double-clic sur la scène)',
    shortcutMute: 'Couper / Activer la narration',
    shortcutCaptions: 'Afficher / Masquer les sous-titres',
    shortcutSpeed: 'Ralentir / Accélérer la lecture',
    shortcutReplay: 'Rejouer la partie depuis le début',
    shortcutHelp: 'Afficher / Masquer cette fenêtre',
    playbackControls: 'Contrôles de lecture',
    beatsNav: 'Temps de la partie',
    partsNav: 'Parties',
    jumpToBeat: 'Aller à {code} {title}',
    languageSwitch: 'Langue',
    soloBeatBadge: 'Temps isolé',
  },
} as const;

export type ChromeKey = keyof (typeof CHROME_DICT)['en'];

export function normalizeLocale(raw: string | null | undefined): Locale | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'en' || base === 'fr') return base;
  return null;
}

/**
 * Resolves the active locale with priority:
 * 1. Explicit URL param `?lang=en|fr` (or `?locale=...`)
 * 2. Part or Unit default locale
 * 3. Fallback `'en'`
 */
export function resolveLocale(opts?: {
  search?: string;
  partDefault?: Locale;
  unitDefault?: Locale;
}): Locale {
  const searchStr =
    opts?.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const params = new URLSearchParams(searchStr);
  const fromQuery = normalizeLocale(params.get('lang') ?? params.get('locale'));
  if (fromQuery) return fromQuery;
  if (opts?.partDefault) return opts.partDefault;
  if (opts?.unitDefault) return opts.unitDefault;
  return 'en';
}

export function getChromeText(
  locale: Locale,
  key: ChromeKey,
  vars?: Record<string, string | number>
): string {
  const table = CHROME_DICT[locale] ?? CHROME_DICT.en;
  let value: string = table[key] ?? CHROME_DICT.en[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      value = value.replaceAll(`{${k}}`, String(v));
    }
  }
  return value;
}

/**
 * Creates the `ctx.t(key, fallback?)` helper for localized on-screen stage text
 * sourced from `PartScript.strings`.
 */
export function createStringTranslator(
  script: PartScript
): (key: string, fallback?: string) => string {
  const strings = script.strings ?? {};
  return (key: string, fallback?: string): string => {
    const val = strings[key];
    if (typeof val === 'string' && val.length > 0) return val;
    return fallback ?? key;
  };
}
