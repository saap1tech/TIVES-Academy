/**
 * Resolves a backend API path against optional `VITE_API_BASE`, or falls back
 * to `import.meta.env.BASE_URL` so subpath deployments (e.g. `/academy/`) call
 * `/academy/api/...` automatically while root deployments call `/api/...`.
 */
const RAW_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.trim() ?? '';
const API_BASE = RAW_BASE.replace(/\/+$/, '');
const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (API_BASE) return `${API_BASE}${normalized}`;
  return APP_BASE ? `${APP_BASE}${normalized}` : normalized;
}

export function audioUrl(cueId: string, locale = 'en'): string {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}audio/${encodeURIComponent(locale)}/${encodeURIComponent(cueId)}.mp3`;
}
