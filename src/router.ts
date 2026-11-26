import { useSyncExternalStore } from 'react';

const EVT = 'app:navigate';

const sub = (l: () => void) => {
  window.addEventListener('hashchange', l);
  window.addEventListener('popstate', l);
  window.addEventListener(EVT, l);
  return () => {
    window.removeEventListener('hashchange', l);
    window.removeEventListener('popstate', l);
    window.removeEventListener(EVT, l);
  };
};

export const useRoute = () =>
  useSyncExternalStore(sub, () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).join('/'));

const depth = () => (window.history.state as { depth?: number } | null)?.depth ?? 0;

/** Navigation innerhalb der App (eigener History-Eintrag). */
export function go(path: string, replace = false) {
  const url = '#/' + path;
  if (replace) window.history.replaceState({ depth: depth() }, '', url);
  else window.history.pushState({ depth: depth() + 1 }, '', url);
  window.dispatchEvent(new Event(EVT));
  window.scrollTo(0, 0);
}

/** Zurück: echte History, falls die App selbst navigiert hat – sonst zur Elternseite. */
export function back(fallback: string) {
  if (depth() > 0) window.history.back();
  else go(fallback, true);
}
