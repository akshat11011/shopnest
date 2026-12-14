import { useSyncExternalStore } from 'react';

const KEY = 'shopnest.theme';

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/** The theme is the `dark` class on <html> (set before first paint by index.html). */
export function useTheme() {
  const dark = useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem(KEY, next ? 'dark' : 'light');
    } catch {
      // private mode: theme just won't be remembered
    }
  };
  return { dark, toggle };
}
