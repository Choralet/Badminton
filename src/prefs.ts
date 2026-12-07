import { useCallback, useEffect, useState } from 'react';

export type Lang = 'th' | 'en';
export type ThemeName = 'green' | 'light' | 'dark';
export const THEMES: ThemeName[] = ['green', 'light', 'dark'];

export interface Prefs {
  lang: Lang;
  theme: ThemeName;
  /** False until the first-launch screen is completed. */
  chosen: boolean;
  nickname: string;
  /** Parties this phone has joined, newest first. */
  recent: { code: string; name: string; at: number; ended?: boolean }[];
}

const KEY = 'shuttle-party:prefs';
/** Browser bar colour per theme (each theme's --court). */
const BAR: Record<ThemeName, string> = { green: '#0F4B3A', light: '#F4F5F1', dark: '#15171A' };

/** First launch pre-selects from the phone: its language, and its system dark mode. */
export function defaults(): Prefs {
  const lang: Lang = /^th\b/i.test(navigator.language || '') ? 'th' : 'en';
  const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
  return { lang, theme: dark ? 'dark' : 'light', chosen: false, nickname: '', recent: [] };
}

function load(): Prefs {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Prefs> | null;
    if (!raw) return d;
    return {
      lang: raw.lang === 'en' || raw.lang === 'th' ? raw.lang : d.lang,
      theme: raw.theme && THEMES.includes(raw.theme) ? raw.theme : d.theme,
      chosen: raw.chosen === true,
      nickname: typeof raw.nickname === 'string' ? raw.nickname : '',
      recent: Array.isArray(raw.recent) ? raw.recent.slice(0, 12) : [],
    };
  } catch {
    return d;
  }
}

/** Device-only preferences (never synced, so they cost nothing against the Firebase quota). */
export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      /* private mode: keep in memory */
    }
    document.documentElement.lang = prefs.lang;
    document.documentElement.dataset.theme = prefs.theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', BAR[prefs.theme]);
  }, [prefs]);
  const update = useCallback((p: Partial<Prefs>) => setPrefs((old) => ({ ...old, ...p })), []);
  const remember = useCallback(
    (code: string, name: string, ended = false) =>
      setPrefs((old) => ({
        ...old,
        recent: [{ code, name, at: Date.now(), ended }, ...old.recent.filter((r) => r.code !== code)].slice(0, 12),
      })),
    [],
  );
  return { prefs, update, remember };
}
