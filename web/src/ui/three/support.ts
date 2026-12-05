import { useSyncExternalStore } from 'react';

let webGlAvailable: boolean | undefined;

/** Exposing the API does not mean the browser can create a context (for example, --disable-webgl). */
export function hasWebGl(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined') return false;
  if (webGlAvailable === undefined) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('webgl2', {
        antialias: true,
        powerPreference: 'low-power',
      });
      webGlAvailable = context !== null;
      // Give back the probe's context slot before a scene creates its own.
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webGlAvailable = false;
    }
  }
  return webGlAvailable;
}

const REDUCED = '(prefers-reduced-motion: reduce)';

function subscribe(listener: () => void) {
  if (typeof matchMedia === 'undefined') return () => {};
  const list = matchMedia(REDUCED);
  list.addEventListener('change', listener);
  return () => list.removeEventListener('change', listener);
}

/** True when the player asked for reduced motion: scenes then hold still. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => typeof matchMedia !== 'undefined' && matchMedia(REDUCED).matches,
    () => false,
  );
}
