import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'party'; code: string; tab: 'courts' | 'players' | 'table' }
  | { name: 'setup'; code: string; court: 1 | 2 }
  | { name: 'match'; code: string; matchId: string }
  | { name: 'summary'; code: string; matchId: string };

/** Hash routes, so any static host works and a QR link opens straight into a party: #/p/KX7P */
export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'p' && parts[1]) {
    const code = parts[1].toUpperCase();
    if (parts[2] === 'setup') return { name: 'setup', code, court: parts[3] === '2' ? 2 : 1 };
    if (parts[2] === 'm' && parts[3]) return { name: 'match', code, matchId: parts[3] };
    if (parts[2] === 'r' && parts[3]) return { name: 'summary', code, matchId: parts[3] };
    const tab = parts[2] === 'players' || parts[2] === 'table' ? parts[2] : 'courts';
    return { name: 'party', code, tab };
  }
  return { name: 'home' };
}

export function href(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/';
    case 'party':
      return r.tab === 'courts' ? `#/p/${r.code}` : `#/p/${r.code}/${r.tab}`;
    case 'setup':
      return `#/p/${r.code}/setup/${r.court}`;
    case 'match':
      return `#/p/${r.code}/m/${r.matchId}`;
    case 'summary':
      return `#/p/${r.code}/r/${r.matchId}`;
  }
}

export function go(r: Route, replace = false) {
  const h = href(r);
  // In-app entries are marked, so a back button knows it can use history.back().
  if (replace) history.replaceState(history.state, '', h);
  else history.pushState({ sp: 1 }, '', h);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Back if we came from inside the app, else to the given route. */
export function back(fallback: Route) {
  if ((history.state as { sp?: number } | null)?.sp) history.back();
  else go(fallback, true);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(location.hash));
    window.addEventListener('hashchange', on);
    window.addEventListener('popstate', on);
    return () => {
      window.removeEventListener('hashchange', on);
      window.removeEventListener('popstate', on);
    };
  }, []);
  return route;
}

export const inviteUrl = (code: string) => `${location.origin}${location.pathname}#/p/${code}`;
