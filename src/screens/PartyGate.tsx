import { useEffect, useState, type FormEvent } from 'react';
import { getDoc } from 'firebase/firestore';
import { ensureUser, joinParty, partyRef } from '../data/api';
import { useMembership, useParty } from '../data/hooks';
import { usePrefsCtx } from '../ctx';
import { useT } from '../i18n';
import { go, type Route } from '../router';
import { Logo } from '../ui/Logo';
import { errText, SettingsButton } from './common';
import { Lobby } from './Lobby';
import { Setup } from './Setup';
import { Scoreboard } from './Scoreboard';
import { Summary } from './Summary';

type PartyRoute = Exclude<Route, { name: 'home' }>;

/** Everything under #/p/CODE: join first if this phone isn't a member yet. */
export function PartyGate({ route }: { route: PartyRoute }) {
  const t = useT();
  const m = useMembership(route.code);
  if (m.status === 'loading') return <p className="center">{t.loading}</p>;
  if (m.status === 'error')
    return (
      <div className="center stack">
        <p className="err">{errText(m.error, t)}</p>
        <button className="btn sec sm" type="button" onClick={m.recheck}>↻</button>
        <a href="#/" className="muted">Shuttle Party</a>
      </div>
    );
  if (!m.data) return <JoinGate code={route.code} onJoined={m.recheck} />;
  if (route.name === 'match') return <Scoreboard code={route.code} matchId={route.matchId} />;
  return <PartyData route={route} />;
}

/** Lobby and setup share one set of listeners, so moving between them costs no extra reads. */
function PartyData({ route }: { route: Exclude<PartyRoute, { name: 'match' }> }) {
  const data = useParty(route.code, true);
  const { remember } = usePrefsCtx();
  const name = data.party?.name;
  const ended = data.party?.ended === true;
  useEffect(() => {
    if (name) remember(route.code, name, ended);
  }, [name, ended, route.code, remember]);
  // An ended party has no setup: send anyone still there (or following an old link) to the lobby.
  useEffect(() => {
    if (ended && route.name === 'setup') go({ name: 'party', code: route.code, tab: 'courts' }, true);
  }, [ended, route]);
  if (route.name === 'setup' && !ended) return <Setup code={route.code} court={route.court} data={data} />;
  if (route.name === 'summary') return <Summary code={route.code} matchId={route.matchId} data={data} />;
  return <Lobby code={route.code} tab={route.name === 'party' ? route.tab : 'courts'} data={data} />;
}

function JoinGate({ code, onJoined }: { code: string; onJoined: () => void }) {
  const t = useT();
  const { prefs, update, remember } = usePrefsCtx();
  const [name, setName] = useState<string | null | undefined>(undefined); // undefined = loading, null = no such party
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    ensureUser()
      .then(() => getDoc(partyRef(code)))
      .then((s) => live && setName(s.exists() ? (s.data().name as string) : null))
      .catch((e: unknown) => live && setError(errText(e, t)));
    return () => {
      live = false;
    };
  }, [code, t]);
  const nick = prefs.nickname.trim();
  const join = async (e: FormEvent) => {
    e.preventDefault();
    if (!nick || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await joinParty(code, nick);
      if (r === 'not-found') setName(null);
      else {
        if (name) remember(code, name);
        onJoined();
      }
    } catch (err) {
      setError(errText(err, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="page">
      <div className="body">
        <div className="row">
          <a className="mark sp" href="#/" style={{ color: 'inherit', textDecoration: 'none' }}>
            <Logo />
            Shuttle Party
          </a>
          <SettingsButton />
        </div>
        {name === null ? (
          <>
            <p className="err" role="alert">{t.notFound}</p>
            <a className="btn sec" href="#/">← Shuttle Party</a>
          </>
        ) : (
          <form className="stack" onSubmit={join} style={{ gap: 16 }}>
            <div className="hero">
              <h1>{name === undefined ? t.loading : t.joinTitle(name)}</h1>
              <p>
                <span className="code-chip">{code}</span>
              </p>
            </div>
            <label className="field">
              <span>{t.yourName}</span>
              <input className="in" value={prefs.nickname} maxLength={24} autoComplete="nickname" autoFocus onChange={(e) => update({ nickname: e.target.value })} />
            </label>
            <button className={`btn pri${busy ? ' wait' : ''}`} type="submit" disabled={!nick || busy || name === undefined}>
              {t.join}
            </button>
          </form>
        )}
        {error && <p className="err" role="alert">{error}</p>}
      </div>
    </main>
  );
}
