import themeJson from '../../../design/theme.json';

export const THEME_TOKENS = themeJson;

const DEFAULT_AURORA = {
  bgGradient: 'linear-gradient(158deg, #E5F5F4 0%, #EFFAF9 48%, #E8F5FA 100%)',
  cloudA: 'rgba(13, 148, 136, 0.165)',
  cloudB: 'rgba(6, 182, 212, 0.14)',
  clearingCenter: 'rgba(255, 255, 255, 0.90)',
  clearingMid: 'rgba(255, 255, 255, 0.60)',
  topbarBg: 'rgba(238, 250, 248, 0.80)',
  topbarBorder: 'rgba(13, 148, 136, 0.16)',
  captionBg: '#FFFFFF',
  captionBorder: '#7CE4D6',
  captionGlow: 'rgba(13, 148, 136, 0.09)',
  badgeBg: '#0D9488',
  badgeText: '#FFFFFF',
  rimPrimary: '#0D9488',
  rimSecondary: '#06B6D4',
  rimSoft: '#2DD4BF',
  rimHighlight: '#ECFEFF',
  rimMist: '#CCFBF1',
} as const;

export const THEME = {
  name: themeJson.name,
  mode: (themeJson.mode ?? 'light') as 'light' | 'dark',
  colors: {
    appBg: themeJson.colors.appBg,
    stageBg: themeJson.colors.stageBg,
    surface: themeJson.colors.surface,
    surfaceHover: themeJson.colors.surfaceHover,
    border: themeJson.colors.border,
    borderStrong: themeJson.colors.borderStrong,
    textPrimary: themeJson.colors.textPrimary,
    textMuted: themeJson.colors.textMuted,
    textSubtle: themeJson.colors.textSubtle,
    gridLine: themeJson.colors.gridLine,
    axisLine: themeJson.colors.axisLine,
    primaryAccent: themeJson.colors.primaryAccent,
    primaryAccentHover: themeJson.colors.primaryAccentHover ?? '#0052CC',
    primaryAccentText: themeJson.colors.primaryAccentText ?? '#FFFFFF',
    interactiveAccent: themeJson.colors.interactiveAccent ?? themeJson.colors.primaryAccent,
    startOverlayBg: themeJson.colors.startOverlayBg ?? 'rgba(255, 255, 255, 0.985)',
    hudPillBg: themeJson.colors.hudPillBg ?? 'rgba(17, 17, 20, 0.88)',
    hudPillText: themeJson.colors.hudPillText ?? '#FFFFFF',
    cobalt: themeJson.colors.primaryAccent,
    cobaltSoft: 'rgba(0, 102, 255, 0.075)',
    violet: themeJson.colors.series.accentSecondary,
    violetSoft: 'rgba(147, 51, 234, 0.085)',
    orange: themeJson.colors.statusWarning,
    orangeSoft: 'rgba(234, 88, 12, 0.08)',
    green: themeJson.colors.statusGood,
    greenSoft: themeJson.colors.series.positiveFill,
    rose: themeJson.colors.statusError,
    roseSoft: themeJson.colors.series.negativeFill,
    teal: themeJson.colors.tutorAccent,
    tealSoft: 'rgba(13, 148, 136, 0.11)',
    tutorSurface: themeJson.colors.tutorSurface,
    tutorBorder: themeJson.colors.tutorBorder,
    aurora: themeJson.colors.aurora ?? DEFAULT_AURORA,
  },
  fonts: {
    ui: themeJson.typography.ui,
    display: themeJson.typography.display,
    mono: themeJson.typography.mono,
    math: themeJson.typography.math,
  },
  radii: themeJson.radii,
  motion: themeJson.motion,
  stage: {
    width: 1920,
    height: 1080,
  },
} as const;

/** Applies `design/theme.json` tokens to `:root` CSS variables so chrome and stage stay token-driven. */
export function applyThemeCssVars(root: HTMLElement = document.documentElement): void {
  const c = THEME.colors;
  const f = THEME.fonts;
  const m = THEME.motion;
  root.dataset.themeMode = THEME.mode;
  root.style.setProperty('--bg', c.appBg);
  root.style.setProperty('--stage-bg', c.stageBg);
  root.style.setProperty('--surface', c.surface);
  root.style.setProperty('--surface-hover', c.surfaceHover);
  root.style.setProperty('--border', c.border);
  root.style.setProperty('--border-strong', c.borderStrong);
  root.style.setProperty('--ink', c.textPrimary);
  root.style.setProperty('--muted', c.textMuted);
  root.style.setProperty('--subtle', c.textSubtle);
  root.style.setProperty('--grid-line', c.gridLine);
  root.style.setProperty('--axis-line', c.axisLine);
  root.style.setProperty('--accent', c.primaryAccent);
  root.style.setProperty('--accent-hover', c.primaryAccentHover);
  root.style.setProperty('--accent-text', c.primaryAccentText);
  root.style.setProperty('--interactive', c.interactiveAccent);
  root.style.setProperty('--start-overlay-bg', c.startOverlayBg);
  root.style.setProperty('--hud-pill-bg', c.hudPillBg);
  root.style.setProperty('--hud-pill-text', c.hudPillText);
  root.style.setProperty('--green', c.green);
  root.style.setProperty('--orange', c.orange);
  root.style.setProperty('--rose', c.rose);
  root.style.setProperty('--cobalt', c.cobalt);
  root.style.setProperty('--violet', c.violet);
  root.style.setProperty('--teal', c.teal);
  root.style.setProperty('--font-ui', f.ui);
  root.style.setProperty('--font-display', f.display);
  root.style.setProperty('--font-mono', f.mono);
  root.style.setProperty('--font-math', f.math);
  root.style.setProperty('--ease-default', m.easeDefault);
}
