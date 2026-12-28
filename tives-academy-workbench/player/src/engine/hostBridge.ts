import type {
  HostBridge,
  HostCompletePayload,
  HostProgressPayload,
  HostScorePayload,
} from './types';

const STORAGE_PREFIX = 'tives-academy:state:';

function detectIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function postHostEvent(type: string, payload: unknown): void {
  if (!detectIframe()) return;
  try {
    window.parent.postMessage(
      {
        source: 'tives-academy',
        type,
        payload,
        timestamp: Date.now(),
      },
      '*'
    );
  } catch {
    // Ignore cross-origin postMessage restrictions
  }
}

/**
 * Open edX / LTI / iframe lifecycle bridge.
 * Emits structured `tives-academy:*` `postMessage` events when embedded in an iframe,
 * and falls back cleanly to local `sessionStorage` no-op persistence in standalone mode.
 */
export function createHostBridge(): HostBridge {
  const embedded = detectIframe();

  return {
    isEmbedded() {
      return embedded;
    },
    reportProgress(payload: HostProgressPayload) {
      postHostEvent('tives-academy:progress', payload);
    },
    reportComplete(payload: HostCompletePayload) {
      postHostEvent('tives-academy:complete', payload);
    },
    reportScore(payload: HostScorePayload) {
      postHostEvent('tives-academy:score', payload);
    },
    saveState(key: string, value: unknown) {
      try {
        window.sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(value));
      } catch {
        // Ignore storage quota / sandbox restrictions
      }
      postHostEvent('tives-academy:saveState', { key, value });
    },
    loadState<T = unknown>(key: string): T | null {
      try {
        const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
        if (!raw) return null;
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
  };
}
