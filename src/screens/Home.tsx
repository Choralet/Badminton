import { useState, type FormEvent } from 'react';
import { createParty, joinParty } from '../data/api';
import { isCode } from '../data/model';
import { usePrefsCtx } from '../ctx';
import { useT } from '../i18n';
import { go } from '../router';
import { Icon } from '../ui/Icon';
import { Logo } from '../ui/Logo';
import { errText, SettingsButton } from './common';

export function Home() {
  const t = useT();
  const { prefs, update, remember } = usePrefsCtx();
  const [partyName, setPartyName] = useState(() => t.defaultPartyName(new Date()));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nick = prefs.nickname.trim();

  const create = async (e: FormEvent) => {
    e.preventDefault();
    if (!nick || !partyName.trim() || busy) return;
    setBusy('create');
    setError(null);
    try {
      const c = await createParty(partyName, nick);
      remember(c, partyName.trim());
      go({ name: 'party', code: c, tab: 'players' });
    } catch (err) {
      setError(errText(err, t));
    } finally {
      setBusy(null);
    }
  };
  const join = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.toUpperCase();
    if (!nick || !isCode(c) || busy) return;
    setBusy('join');
    setError(null);
    try {
      const r = await joinParty(c, nick);
      if (r === 'not-found') setError(t.notFound);
      else go({ name: 'party', code: c, tab: 'courts' });
    } catch (err) {
      setError(errText(err, t));
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="page">
      <div className="body">
        <div className="row">
          <div className="mark sp">
            <Logo />
            Shuttle Party
          </div>
          <SettingsButton />
        </div>
        <div className="hero">
          <h1>{t.homeTitle}</h1>
          <p>{t.homeLede}</p>
        </div>

        <label className="field">
          <span>{t.yourName}</span>
          <input
            className="in"
            value={prefs.nickname}
            maxLength={24}
            autoComplete="nickname"
            onChange={(e) => update({ nickname: e.target.value })}
          />
        </label>

        <form className="stack" onSubmit={create}>
          <label className="field">
            <span>{t.partyName}</span>
            <input className="in" value={partyName} maxLength={40} onChange={(e) => setPartyName(e.target.value)} />
          </label>
          <button className={`btn pri${busy === 'create' ? ' wait' : ''}`} type="submit" disabled={!nick || !partyName.trim() || busy !== null}>
            <Icon name="plus" />
            {t.create}
          </button>
        </form>

        <div className="rule-h">{t.joinLabel}</div>
        <form className="stack" onSubmit={join}>
          <label className="field">
            <span className="vh">{t.codePlaceholder}</span>
            <input
              className="in codein"
              value={code}
              placeholder="KX7P"
              maxLength={4}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="code-hint"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
          </label>
          <button className={`btn sec${busy === 'join' ? ' wait' : ''}`} type="submit" disabled={!nick || !isCode(code) || busy !== null}>
            {t.join}
          </button>
          <p className="small" id="code-hint">{t.scanHint}</p>
        </form>
        {!nick && <p className="small">↑ {t.yourName}</p>}
        {error && <p className="err" role="alert">{error}</p>}

        {prefs.recent.length > 0 && (
          <div>
            <h3>{t.past}</h3>
            <div className="list">
              {prefs.recent.map((r) => (
                <a key={r.code} className="it" href={`#/p/${r.code}`} style={{ color: 'inherit', textDecoration: 'none' }}>
                  <div className="sp">
                    <div className="t">{r.name}</div>
                    <div className="s">
                      {new Date(r.at).toLocaleDateString(prefs.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' })}
                    </div>
                  </div>
                  {r.ended && <span className="chip">{t.ended}</span>}
                  <span className="code-chip">{r.code}</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
