const configuredBase = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
const assetBase = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

/** Resolve backend endpoints for same-origin installs or a configured API host. */
export function apiUrl(path: string): string {
  const endpoint = path.startsWith('/') ? path : `/${path}`;
  return configuredBase ? `${configuredBase}${endpoint}` : `${assetBase}${endpoint}`;
}

export function playerLocale(): 'en' | 'fr' {
  const value = new URLSearchParams(window.location.search).get('lang')?.toLowerCase().split('-')[0];
  return value === 'fr' ? 'fr' : 'en';
}

export function emitAcademyEvent(
  type: 'progress' | 'complete' | 'score' | 'saveState',
  detail: Record<string, unknown>
): void {
  if (window.parent === window) return;
  window.parent.postMessage({ type: `tives-academy:${type}`, ...detail }, '*');
}
