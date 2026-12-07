import { useMemo, useState, type CSSProperties } from 'react';
import type { Team } from '../engine/match';
import { useEventsOnce, type useParty } from '../data/hooks';
import { configOf, matchStory, queue, suggestion, type MatchDoc } from '../data/model';
import { useT } from '../i18n';
import { back, go } from '../router';
import { Flip } from '../ui/Flip';
import { Icon } from '../ui/Icon';
import { LeadChart } from '../ui/LeadChart';
import { useToast } from '../ui/toast';
import { errText, Toast } from './common';
import { teamColor, teamLabel, teamNames } from './teams';

type Data = ReturnType<typeof useParty>;

export function Summary({ code, matchId, data }: { code: string; matchId: string; data: Data }) {
  const t = useT();
  const m = data.matches.find((x) => x.id === matchId);
  const toLobby = () => back({ name: 'party', code, tab: 'courts' });
  if (!m) return <p className="center">{data.error ? errText(data.error, t) : t.loading}</p>;
  if (m.status !== 'done' || !m.result)
    return (
      <div className="center stack">
        <p>{m.status === 'live' ? t.stillLive : t.abandoned}</p>
        {m.status === 'live' && (
          <button className="btn pri sm" type="button" onClick={() => go({ name: 'match', code, matchId }, true)}>{t.openScoreboard}</button>
        )}
        <button className="btn sec sm" type="button" onClick={toLobby}>{t.backToCourts}</button>
      </div>
    );
  return <Done code={code} m={m} data={data} onBack={toLobby} />;
}

function Done({ code, m, data, onBack }: { code: string; m: MatchDoc; data: Data; onBack: () => void }) {
  const t = useT();
  const toast = useToast();
  const { events, error } = useEventsOnce(code, m.id);
  const story = useMemo(() => (events ? matchStory(configOf(m), events) : null), [events, m]);
  const r = m.result!;
  const w: Team = r.winner;
  const l: Team = w === 0 ? 1 : 0;
  const [game, setGame] = useState<number | null>(null);
  const shownGame = game ?? (story ? story.games.length - 1 : 0);
  const colors: [string, string] = [teamColor(m, 0), teamColor(m, 1)];
  const labels: [string, string] = [teamLabel(m, 0, t), teamLabel(m, 1, t)];
  const scoreText = r.scores.map((g) => (w === 0 ? `${g.a}–${g.b}` : `${g.b}–${g.a}`)).join(', ');

  // Who plays next on this court: the fair queue, if the court is free.
  const busy = data.matches.some((x) => x.status === 'live' && x.court === m.court);
  const q = useMemo(() => queue(data.players, data.matches), [data.players, data.matches]);
  const next = suggestion(q, m.kind) ?? suggestion(q, 'singles');

  const share = async () => {
    const text = `${t.shareText(data.party?.name ?? 'Shuttle Party', m.court, teamNames(m, w), teamNames(m, l), scoreText)} · Shuttle Party`;
    try {
      if (typeof navigator.share === 'function') await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast.show(t.copied);
      }
    } catch {
      /* cancelled */
    }
  };

  const pct = (tm: Team) => {
    const s = story?.serve[tm];
    return s && s.served ? `${Math.round((s.won / s.served) * 100)}%` : '—';
  };
  const g = story?.games[shownGame];

  return (
    <main className="page">
      <div className="body" style={{ gap: 18 }}>
        <div className="row">
          <button className="ib" type="button" aria-label="Back" onClick={onBack}>
            <Icon name="back" />
          </button>
          <span className="small sp">{t.court} {m.court} · {t.final}</span>
        </div>

        <section className="res" style={{ '--t': colors[w] } as CSSProperties} aria-label={t.summary}>
          <span className="lab">{labels[w]} · {m.target} {t.pts}</span>
          <h1>{teamNames(m, w)}</h1>
          <p>{t.beat} {teamNames(m, l)}</p>
          <div className="games">
            {r.scores.map((s, i) => {
              const mine = w === 0 ? s.a : s.b;
              const theirs = w === 0 ? s.b : s.a;
              return (
                <div className="gm" key={i}>
                  <span className="sc"><Flip value={mine} big /><span>–</span><Flip value={theirs} big /></span>
                  <small>{m.games === 1 ? t.oneGame : `${t.game} ${i + 1}`}</small>
                </div>
              );
            })}
          </div>
        </section>

        <section className="stack" aria-label={t.leadChart}>
          <div className="row">
            <h3 className="sp">{t.leadChart}</h3>
            {story && story.games.length > 1 && (
              <div className="seg s" role="group" aria-label={t.game}>
                {story.games.map((_, i) => (
                  <button key={i} type="button" aria-pressed={shownGame === i} onClick={() => setGame(i)}>{i + 1}</button>
                ))}
              </div>
            )}
          </div>
          {error && <p className="err">{errText(error, t)}</p>}
          {!story && !error && <div className="lc-plot" aria-busy="true" />}
          {g && <LeadChart key={shownGame} rallies={g.rallies} colors={colors} labels={labels} />}
        </section>

        <div className="facts">
          <div>
            <b className="num">{story?.longestRun?.length ?? '—'}</b>
            <span>{t.longestRun}{story?.longestRun ? ` · ${labels[story.longestRun.team]}` : ''}</span>
          </div>
          <div>
            <span className="sv">
              {([0, 1] as const).map((tm) => (
                <b className="num" key={tm}><i style={{ background: colors[tm] }} aria-hidden="true" />{pct(tm)}</b>
              ))}
            </span>
            <span>{t.onServe} · {labels[0]} / {labels[1]}</span>
          </div>
          <div>
            <b className="num">{story?.rallies ?? '—'}</b>
            <span>{t.rallies}</span>
          </div>
          <div>
            <b className="num">{story?.durationMs != null ? Math.max(1, Math.round(story.durationMs / 60000)) : '—'}</b>
            <span>{t.minutes}</span>
          </div>
        </div>

        {story && (
          <details className="rl">
            <summary>{t.rallyList}</summary>
            {story.games.map((gm, i) => (
              <p key={i}>
                <b>{m.games === 1 ? t.oneGame : `${t.game} ${i + 1}`}:</b>{' '}
                <span className="num">{gm.rallies.map((x) => `${x.score[0]}–${x.score[1]}`).join(' · ')}</span>
              </p>
            ))}
          </details>
        )}

        <section className="nx stack" style={{ borderTop: '1px solid var(--hair)', paddingTop: 12 }}>
          <h3>{t.nextOnCourt(m.court)}</h3>
          {busy ? (
            <p className="small">{t.courtBusy(m.court)}</p>
          ) : next ? (
            <div className="vs">
              <div>{next[0].map((p) => p.name).join(' + ')}</div>
              <i>{t.vs}</i>
              <div>{next[1].map((p) => p.name).join(' + ')}</div>
            </div>
          ) : (
            <p className="small">{t.needPlayers(2)}</p>
          )}
        </section>

        <div className="row">
          <button className="btn sec sm" type="button" onClick={share}>
            <Icon name="share" />
            {t.share}
          </button>
          {!busy && (
            <button className="btn pri sm sp" type="button" onClick={() => go({ name: 'setup', code, court: m.court }, true)}>
              {t.startNext(m.court)}
            </button>
          )}
          {busy && (
            <button className="btn pri sm sp" type="button" onClick={onBack}>{t.backToCourts}</button>
          )}
        </div>
      </div>
      <Toast msg={toast.msg} />
    </main>
  );
}
