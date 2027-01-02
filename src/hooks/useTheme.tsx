import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { PaperAppearance, ThemePreference } from '../types/notebook';

const THEME_STORAGE_KEY = 'copybook_theme';
const PAPER_STORAGE_KEY = 'copybook_paper_appearance';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: 'light' | 'dark';
  setTheme: (next: ThemePreference) => void;
  hydrateThemeFromProfile: (theme?: ThemePreference | null, paper?: PaperAppearance | null) => void;
  paperAppearance: PaperAppearance;
  resolvedPaperMode: 'white' | 'dark';
  setPaperAppearance: (next: PaperAppearance) => void;
  registerProfileSync: (
    fn: ((updates: { theme?: ThemePreference; paperAppearance?: PaperAppearance }) => void) | null
  ) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  } catch {
    // Ignore storage access errors
  }
  return 'system';
}

function readStoredPaper(): PaperAppearance {
  try {
    const raw = localStorage.getItem(PAPER_STORAGE_KEY);
    if (raw === 'white' || raw === 'dark' || raw === 'follow') return raw;
  } catch {
    // Ignore
  }
  return 'white';
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(theme: ThemePreference): 'light' | 'dark' {
  const isDark = theme === 'dark' || (theme === 'system' && getSystemDark());
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0D1117' : '#1E3A5F');
    }
    const body = document.body;
    if (body) {
      body.style.colorScheme = isDark ? 'dark' : 'light';
    }
  }
  return isDark ? 'dark' : 'light';
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemePreference>(() => readStoredTheme());
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    applyThemeToDom(readStoredTheme())
  );
  const [paperAppearance, setPaperState] = useState<PaperAppearance>(() => readStoredPaper());
  const syncRef = React.useRef<
    ((updates: { theme?: ThemePreference; paperAppearance?: PaperAppearance }) => void) | null
  >(null);

  useEffect(() => {
    setResolvedTheme(applyThemeToDom(theme));
  }, [theme]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (theme === 'system') {
        setResolvedTheme(applyThemeToDom('system'));
      }
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [theme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
    setResolvedTheme(applyThemeToDom(next));
    syncRef.current?.({ theme: next });
  }, []);

  const setPaperAppearance = useCallback((next: PaperAppearance) => {
    setPaperState(next);
    try {
      localStorage.setItem(PAPER_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
    syncRef.current?.({ paperAppearance: next });
  }, []);

  const hydrateThemeFromProfile = useCallback(
    (profileTheme?: ThemePreference | null, profilePaper?: PaperAppearance | null) => {
      if (profileTheme === 'light' || profileTheme === 'dark' || profileTheme === 'system') {
        setThemeState(profileTheme);
        try {
          localStorage.setItem(THEME_STORAGE_KEY, profileTheme);
        } catch {
          // Ignore
        }
        setResolvedTheme(applyThemeToDom(profileTheme));
      }
      if (profilePaper === 'white' || profilePaper === 'dark' || profilePaper === 'follow') {
        setPaperState(profilePaper);
        try {
          localStorage.setItem(PAPER_STORAGE_KEY, profilePaper);
        } catch {
          // Ignore
        }
      }
    },
    []
  );

  const registerProfileSync = useCallback(
    (
      fn: ((updates: { theme?: ThemePreference; paperAppearance?: PaperAppearance }) => void) | null
    ) => {
      syncRef.current = fn;
    },
    []
  );

  const resolvedPaperMode: 'white' | 'dark' =
    paperAppearance === 'follow' ? (resolvedTheme === 'dark' ? 'dark' : 'white') : paperAppearance;

  const value = useMemo(
    () => ({
      theme,
      resolvedTheme,
      setTheme,
      hydrateThemeFromProfile,
      paperAppearance,
      resolvedPaperMode,
      setPaperAppearance,
      registerProfileSync,
    }),
    [
      theme,
      resolvedTheme,
      setTheme,
      hydrateThemeFromProfile,
      paperAppearance,
      resolvedPaperMode,
      setPaperAppearance,
      registerProfileSync,
    ]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
