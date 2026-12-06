import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';

const STORAGE_KEY = 'theme';
const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

const readSaved = (): Theme => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'light';
  } catch {
    return 'light';
  }
};

const resolve = (theme: Theme): 'light' | 'dark' =>
  theme === 'system' ? (media?.matches ? 'dark' : 'light') : theme;

const apply = (theme: Theme) => {
  document.documentElement.setAttribute('data-theme', resolve(theme));
};

interface ThemeState {
  theme: Theme;
  resolved: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
}

/** App-wide light/dark theme, applied as data-theme on <html> so every page (including login and public pages) follows it. */
export const useThemeStore = create<ThemeState>((set) => {
  const initial = readSaved();
  apply(initial);
  return {
    theme: initial,
    resolved: resolve(initial),
    setTheme: (theme) => {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // Storage can be unavailable (private mode); the theme still applies for this visit.
      }
      apply(theme);
      set({ theme, resolved: resolve(theme) });
    },
  };
});

// Follow the OS setting live while "system" is selected.
media?.addEventListener('change', () => {
  const { theme } = useThemeStore.getState();
  if (theme === 'system') useThemeStore.getState().setTheme('system');
});
