import './style.css';
import { mountPlayerShell } from './engine/shell';
import { DEV_SLICES, REGISTERED_PARTS, UNIT_MANIFEST } from './registry';

async function boot(): Promise<void> {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  let mountStudioFn: ((root: HTMLElement, onExit: () => void) => () => void) | undefined;

  if (import.meta.env.DEV) {
    // Dynamically import Dev Studio only in dev builds so production bundles stay lean
    const studioMod = await import('./studio');
    mountStudioFn = studioMod.mountDevStudio;
  }

  mountPlayerShell(appRoot, {
    unit: UNIT_MANIFEST,
    parts: REGISTERED_PARTS,
    devSlices: DEV_SLICES,
    mountStudio: mountStudioFn,
  });
}

void boot();
