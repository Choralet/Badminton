import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Team } from '../engine/match';
import { addPlayer, endParty, reopenParty, setRemoved } from '../data/api';
import { usePrefsCtx } from '../ctx';
import type { useParty } from '../data/hooks';
import { playingIds, statsByPlayer, table, type MatchDoc } from '../data/model';
import { useT } from '../i18n';
import { go, inviteUrl } from '../router';
import { Flip } from '../ui/Flip';
import { Icon } from '../ui/Icon';
import { QR } from '../ui/QR';
import { Sheet } from '../ui/Sheet';
import { Strip } from '../ui/Strip';
import { useToast } from '../ui/toast';
import { errText, SettingsButton, Toast } from './common';
import { teamColor, teamNames } from './teams';

type Data = ReturnType<typeof useParty>;
type Tab = 'courts' | 'players' | 'table';

export function Lobby({ code, tab, data }: { code: string; tab: Tab; data: Data }) {
  const t = useT();
  const [invite, setInvite] = useState(false);
  const toast = useToast();
  const { party, members, players, matches, error } = data;
  const ended = party?.ended === true;
  const [confirmEnd, setConfirmEnd] = useState(false);
  const live = matches.filter((m) => m.status === 'live');
  const end = () => {
    setConfirmEnd(false);
    endParty(code, live.map((m) => m.id)).catch((e: unknown) => toast.show(errText(e, t)));
  };

  return (
    <main className="page tabbed">
      <div className="body" style={{ gap: 16 }}>
        <div className="ph">
          <div className="sp">
            <h1>{party?.name ?? t.loading}</h1>
            <div className="small">{t.members(members.length)}</div>
          </div>
          <button className="ib" type="button" onClick={() => setInvite(true)} aria-label={`${t.invite} ${code}`}>
            <span className="code-chip">{code}</span>
            <Icon name="qr" />
          </button>
          <SettingsButton />
        </div>
        {error && <p className="err" role="alert">{errText(error, t)}</p>}
        {tab === 'courts' && (
          <Courts code={code} matches={matches} ended={ended} endedAt={party?.endedAt?.toMillis()} onEnd={() => setConfirmEnd(true)}
            onReopen={() => reopenParty(code).catch((e: unknown) => toast.show(errText(e, t)))} />
        )}
        {tab === 'players' && <Players code={code} data={data} readOnly={ended} onError={(e) => toast.show(errText(e, t))} />}
        {tab === 'table' && <Table players={players} matches={matches} />}
      </div>

      <nav className="tabs" aria-label="Shuttle Party">
        <div>
          {(['courts', 'players', 'table'] as const).map((k, i) => (
            <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => go({ name: 'party', code, tab: k }, true)}>
              <Icon name={k === 'courts' ? 'court' : k === 'players' ? 'users' : 'chart'} />
              {t.tabs[i]}
            </button>
          ))}
        </div>
      </nav>

      <Sheet open={invite} onClose={() => setInvite(false)} label={t.invite}>
        <InviteBody code={code} name={party?.name ?? ''} onClose={() => setInvite(false)} onCopied={() => toast.show(t.copied)} />
      </Sheet>
      <Sheet open={confirmEnd} onClose={() => setConfirmEnd(false)} label={t.endPartyQ}>
        <h2>{t.endPartyQ}</h2>
        <p className="muted">{t.endPartyLede}</p>
        {live.length > 0 && (
          <p className="warn">{t.endStopsLive(live.map((m) => `${t.court} ${m.court}`).join(' + '))}</p>
        )}
        <div className="row">
          <button className="btn sec sm sp" type="button" onClick={() => setConfirmEnd(false)}>{t.keepPlaying}</button>
          <button className="btn pri sm sp" type="button" onClick={end}>{t.endParty}</button>
        </div>
      </Sheet>
      <Toast msg={toast.msg} />
    </main>
  );
}

function InviteBody({ code, name, onClose, onCopied }: { code: string; name: string; onClose: () => void; onCopied: () => void }) {
  const t = useT();
  const url = inviteUrl(code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      onCopied();
    } catch {
      /* clipboard blocked: the link is still visible */
    }
  };
  const canShare = typeof navigator.share === 'function';
  return (
    <>
      <div className="row">
        <h2 className="sp">{t.invite}</h2>
        <button className="ib" type="button" aria-label={t.close} onClick={onClose}>
          <Icon name="x" />
        </button>
      </div>
      <p className="muted">{t.inviteLede}</p>
      <QR text={url} label={url} />
      <div className="bigcode">{code}</div>
      <p className="small" style={{ textAlign: 'center', wordBreak: 'break-all' }}>{url}</p>
      <div className="row">
        <button className="btn sec sm sp" type="button" onClick={copy}>
          <Icon name="copy" />
          {t.copyLink}
        </button>
        {canShare && (
          <button className="btn pri sm sp" type="button" onClick={() => navigator.share({ title: name, text: `Shuttle Party · ${name} · ${code}`, url }).catch(() => {})}>
            <Icon name="share" />
            {t.share}
          </button>
        )}
      </div>
    </>
  );
}

function liveOn(matches: readonly MatchDoc[], court: 1 | 2): MatchDoc | undefined {
  return matches.filter((m) => m.status === 'live' && m.court === court).at(-1);
}

function Courts({ code, matches, ended, endedAt, onEnd, onReopen }: {
  code: string; matches: MatchDoc[]; ended: boolean; endedAt?: number; onEnd: () => void; onReopen: () => void;
}) {
  const t = useT();
  const { prefs } = usePrefsCtx();
  const recent = matches
    .filter((m) => m.status === 'done' && m.result)
    .sort((a, b) => (b.endedAt?.toMillis() ?? 0) - (a.endedAt?.toMillis() ?? 0))
    .slice(0, ended ? undefined : 8); // an ended party shows every result

  if (ended) {
    const day = new Date(endedAt ?? Date.now()).toLocaleDateString(prefs.lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' });
    return (
      <>
        <section className="ended" aria-label={t.ended}>
          <h2>{t.partyEnded(day)}</h2>
          <p className="muted">{t.partyEndedLede}</p>
          <div className="row">
            <button className="btn pri sm sp" type="button" onClick={() => go({ name: 'party', code, tab: 'table' }, true)}>
              <Icon name="chart" />
              {t.seeTable}
            </button>
            <button className="btn sec sm sp" type="button" onClick={onReopen}>{t.reopen}</button>
          </div>
        </section>
        {recent.length > 0 && (
          <section>
            <h3>{t.recent}</h3>
            {recent.map((m) => <ResultRow key={m.id} code={code} m={m} />)}
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <section aria-label={t.court}>
        {([1, 2] as const).map((c) => {
          const m = liveOn(matches, c);
          return m ? <CourtCard key={c} code={code} m={m} /> : (
            <div className="free" key={c}>
              <b>{t.court} {c}</b>
              <span className="small sp">{t.free}</span>
              <button className="btn pri sm" type="button" aria-label={t.startOnCourt(c)} onClick={() => go({ name: 'setup', code, court: c })}>
                <Icon name="plus" />
                {t.newMatch}
              </button>
            </div>
          );
        })}
      </section>

      {recent.length > 0 && (
        <section>
          <h3>{t.recent}</h3>
          {recent.map((m) => <ResultRow key={m.id} code={code} m={m} />)}
        </section>
      )}
      <button className="btn sec sm end-party" type="button" onClick={onEnd}>{t.endParty}</button>
    </>
  );
}

function CourtCard({ code, m }: { code: string; m: MatchDoc }) {
  const t = useT();
  const L = m.live;
  const order: [Team, Team] = L?.endsSwapped ? [1, 0] : [0, 1];
  const state = L?.matchPoint.length ? t.matchPoint : L?.gamePoint.length ? t.gamePoint : '';
  const meta = m.games === 1 ? t.oneGame : `${t.game} ${L?.gameNumber ?? 1} · ${L?.games[0] ?? 0}–${L?.games[1] ?? 0}`;
  return (
    <button type="button" className="ct" onClick={() => go({ name: 'match', code, matchId: m.id })}>
      <div className="row">
        <div className="sp">
          <div className="row" style={{ gap: 8 }}>
            <b>{t.court} {m.court}</b>
            <span className="live" aria-label={t.live}><span className="dot" /></span>
          </div>
          <div className="small">
            {meta} · {m.target} {t.pts}
            {state && <> · <b className="hl">{state}</b></>}
          </div>
        </div>
        <span className="sc"><Flip value={L?.score[order[0]] ?? 0} /></span>
        <span className="muted">–</span>
        <span className="sc"><Flip value={L?.score[order[1]] ?? 0} /></span>
      </div>
      {L && (
        <Strip
          order={order}
          positions={[L.positions.t0, L.positions.t1]}
          server={L.server}
          serverCourt={L.serverCourt === 'left' ? 1 : 0}
          colors={[teamColor(m, 0), teamColor(m, 1)]}
        />
      )}
    </button>
  );
}

function ResultRow({ code, m }: { code: string; m: MatchDoc }) {
  const t = useT();
  const r = m.result!;
  const w = r.winner;
  const l: Team = w === 0 ? 1 : 0;
  return (
    <a className="res-row" href={`#/p/${code}/r/${m.id}`}>
      <span className="sw" style={{ background: teamColor(m, w) }} />
      <span className="sp">
        <span className="w">{teamNames(m, w)}</span> <span className="muted">{t.vs} {teamNames(m, l)}</span>
      </span>
      <span className="num" style={{ fontSize: 17 }}>
        {r.scores.map((g) => (w === 0 ? `${g.a}–${g.b}` : `${g.b}–${g.a}`)).join(' · ')}
      </span>
    </a>
  );
}

function Players({ code, data, readOnly, onError }: { code: string; data: Data; readOnly: boolean; onError: (e: unknown) => void }) {
  const t = useT();
  const [name, setName] = useState('');
  const { players, removedPlayers, matches } = data;
  const busy = useMemo(() => playingIds(matches), [matches]);
  const stats = useMemo(() => statsByPlayer(matches), [matches]);
  // The last player removed, offered back for a few seconds. Removing only hides them, so Undo is exact.
  const [gone, setGone] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 6000);
    return () => clearTimeout(timer);
  }, [gone]);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    setName('');
    addPlayer(code, n, removedPlayers).catch(onError); // shows at once from the local cache
  };
  const remove = (id: string, n: string) => {
    setGone({ id, name: n });
    setRemoved(code, id, true).catch(onError);
  };
  const undo = () => {
    if (!gone) return;
    setRemoved(code, gone.id, false).catch(onError);
    setGone(null);
  };
  return (
    <>
      {!readOnly && <form className="row" onSubmit={add}>
        <label className="sp">
          <span className="vh">{t.playerName}</span>
          <input className="in" value={name} maxLength={24} placeholder={t.addPlayer} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="btn pri" type="submit" disabled={!name.trim()} aria-label={t.add}>
          <Icon name="plus" />
        </button>
      </form>}
      {players.length === 0 ? (
        <p className="muted">{t.noPlayers}</p>
      ) : (
        <div>
          {players.map((p) => (
            <div className="pl-row" key={p.id}>
              <span className="n">{p.name}</span>
              <span className="small">{t.played(stats.get(p.id)?.played ?? 0)}</span>
              {busy.has(p.id) ? (
                <span className="chip live"><span className="dot" />{t.onCourt}</span>
              ) : readOnly ? null : (
                <button className="ib rm" type="button" aria-label={t.removePlayer(p.name)} onClick={() => remove(p.id, p.name)}>
                  <Icon name="trash" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {gone && (
        <div className="undo-bar" role="status">
          <span>{t.removed(gone.name)}</span>
          <button className="btn sec sm" type="button" onClick={undo}>
            <Icon name="undo" />{t.undo}
          </button>
        </div>
      )}
    </>
  );
}

function Table({ players, matches }: { players: Data['players']; matches: MatchDoc[] }) {
  const t = useT();
  const rows = useMemo(() => table(players, matches), [players, matches]);
  if (rows.length === 0) return <><h2>{t.table}</h2><p className="muted">{t.noTable}</p></>;
  return (
    <>
      <h2>{t.table}</h2>
      <table>
        <thead>
          <tr><th>#</th><th>{t.cPlayer}</th><th>{t.cWL}</th><th>+/−</th><th>{t.cPlayed}</th></tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.player.id}>
              <td className="rk">{i + 1}</td>
              <td>{r.player.name}</td>
              <td className="n">{r.won}–{r.lost}</td>
              <td className={`n ${r.diff > 0 ? 'pos' : r.diff < 0 ? 'neg' : ''}`}>{r.diff > 0 ? `+${r.diff}` : r.diff < 0 ? `−${-r.diff}` : '0'}</td>
              <td className="n">{r.played}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
