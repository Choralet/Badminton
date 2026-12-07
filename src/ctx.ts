import { createContext, useContext } from 'react';
import type { usePrefs } from './prefs';

export const PrefsCtx = createContext<ReturnType<typeof usePrefs> | null>(null);
export function usePrefsCtx() {
  const v = useContext(PrefsCtx);
  if (!v) throw new Error('PrefsCtx missing');
  return v;
}
