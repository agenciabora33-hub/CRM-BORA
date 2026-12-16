export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'bora_crm_theme';
export const DEFAULT_THEME_MODE: ThemeMode = 'dark';

export function normalizeThemeMode(raw: unknown): ThemeMode {
  return String(raw ?? '').trim().toLowerCase() === 'light' ? 'light' : 'dark';
}

export function getNextThemeMode(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}

export interface ThemeToggleMeta {
  nextTheme: ThemeMode;
  tooltip: string;
  ariaLabel: string;
}

export function getThemeToggleMeta(theme: ThemeMode): ThemeToggleMeta {
  if (theme === 'dark') {
    return {
      nextTheme: 'light',
      tooltip: 'Alternar para Tema Claro',
      ariaLabel: 'Alternar para Tema Claro',
    };
  }
  return {
    nextTheme: 'dark',
    tooltip: 'Alternar para Tema Escuro',
    ariaLabel: 'Alternar para Tema Escuro',
  };
}

export function loadThemePreference(
  storage?: Pick<Storage, 'getItem'> | null
): ThemeMode {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!store) return DEFAULT_THEME_MODE;
    const saved = store.getItem(THEME_STORAGE_KEY);
    if (!saved) return DEFAULT_THEME_MODE;
    return normalizeThemeMode(saved);
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function saveThemePreference(
  theme: ThemeMode,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined'
          ? window.localStorage
          : null;
    if (!store) return;
    store.setItem(THEME_STORAGE_KEY, normalizeThemeMode(theme));
  } catch {
    // Ignore storage write errors in restricted browsing contexts
  }
}

export interface ThemeRootLike {
  classList: {
    toggle: (token: string, force?: boolean) => boolean | void;
  };
  setAttribute: (name: string, value: string) => void;
}

export function applyThemeToElement(
  theme: ThemeMode,
  rootEl?: ThemeRootLike | null
): void {
  const normalized = normalizeThemeMode(theme);
  const target =
    rootEl !== undefined
      ? rootEl
      : typeof document !== 'undefined'
        ? document.documentElement
        : null;
  if (!target) return;
  target.classList.toggle('dark', normalized === 'dark');
  target.setAttribute('data-theme', normalized);
}
