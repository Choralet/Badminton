import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { replay, undoTarget, type MatchEvent, type MatchState, type Team } from '../engine/match';
import { abandonMatch, appendEvent, isDenied, publishState, type AppendOutcome } from '../data/api';
import { useMatch } from '../data/hooks';
import { configOf, type MatchDoc } from '../data/model';
import { useT, type T } from '../i18n';
import { back, go } from '../router';
import { Flip } from '../ui/Flip';
import { Icon } from '../ui/Icon';
import { Sheet } from '../ui/Sheet';
import { Strip } from '../ui/Strip';
import { swapEnds } from '../ui/motion';
import { useToast } from '../ui/toast';
import { errText, Toast } from './common';
import { teamColor, teamLabel, teamNames } from './teams';

const DOUBLE_TAP_MS = 650;
const PUBLISH_DELAY_MS = 700;

export function Scoreboard({ code, matchId }: { code: string; matchId: string }) {
  const t = useT();
  const { match, events, error, refresh } = useMatch(code, matchId);
  const toLobby = () => back({ name: 'party', code, tab: 'courts' });
  if (error)
    return (
      <div className="center stack">
        <p className="err">{error === 'not-found' ? t.notFoundMatch : errText(error, t)}</p>
        <button className="btn sec sm" type="button" onClick={toLobby}>{t.backToCourts}</button>
      </div>
    );
  if (!match) return <p className="center">{t.loading}</p>;
  if (match.status === 'abandoned')
    return (
      <div className="center stack">
        <p>{t.abandoned}</p>
        <button className="btn sec sm" type="button" onClick={toLobby}>{t.backToCourts}</button>
      </div>
    );
  return <Board code={code} match={match} events={events} onBack={toLobby} onStopped={refresh} />;
}

/** The umpire's call for the top bar. */
function call(s: MatchState, m: MatchDoc, t: T): string {
  if (s.status === 'done') return t.matchOver;
  if (s.last?.changedEnds) return t.changeEnds;
  if (s.last?.interval) return t.intervalShort;
  if (s.matchPoint.length === 1) return `${t.matchPoint} · ${teamLabel(m, s.matchPoint[0]!, t)}`;
  if (s.gamePoint.length === 1) return `${t.gamePoint} · ${teamLabel(m, s.gamePoint[0]!, t)}`;
  if (s.deuce) return s.matchPoint.length ? `${t.deuce} · ${t.matchPoint}` : s.gamePoint.length ? `${t.deuce} · ${t.gamePoint}` : t.deuce;
  const serve = t.serveFrom(s.server.player, s.server.court === 'left', s.receiver.player);
  return s.last?.serviceOver ? `${t.serviceOver} · ${serve}` : serve;
}

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let live = true;
    const get = () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then((l) => {
        if (live) lock = l;
        else void l.release();
      }, () => {});
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', get);
      void lock?.release();
    };
  }, []);
}

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

function Board({ code, match, events, onBack, onStopped }: {
  code: string; match: MatchDoc; events: MatchEvent[]; onBack: () => void; onStopped: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const online = useOnline();
  useWakeLock();
  const s = useMemo(() => replay(configOf(match), events), [match, events]);
  const [conflict, setConflict] = useState<{ seq: number; theirs: Team; mine: Team } | null>(null);
  const [more, setMore] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  // Latest events for async callbacks; next rally number never goes backwards on this phone.
  const eventsRef = useRef(events);
  eventsRef.current = events;
  const lastSeq = useRef(0);
  const nextSeq = () => {
    const max = eventsRef.current.reduce((m, e) => Math.max(m, e.seq), 0);
    lastSeq.current = Math.max(max, lastSeq.current) + 1;
    return lastSeq.current;
  };

  // The lobby summary: one small write shortly after this phone's taps settle.
  const pubTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dirty = useRef(false);
  const flush = useCallback(() => {
    clearTimeout(pubTimer.current);
    if (!dirty.current) return;
    dirty.current = false;
    // Refused = someone stopped this match (or ended the party): re-read it to show that.
    publishState(code, match, eventsRef.current).catch((e: unknown) => isDenied(e) && onStopped());
  }, [code, match, onStopped]);
  const publishSoon = useCallback(() => {
    dirty.current = true;
    clearTimeout(pubTimer.current);
    pubTimer.current = setTimeout(flush, PUBLISH_DELAY_MS);
  }, [flush]);
  useEffect(() => flush, [flush]); // leaving the screen publishes anything pending

  const settle = useCallback(
    (p: Promise<AppendOutcome>, mine?: Team) => {
      publishSoon(); // also covers offline: the summary queues behind the rally
      p.then(
        (out) => {
          if (out.kind === 'duplicate') toast.show(t.duplicate);
          else if (out.kind === 'conflict' && mine !== undefined) setConflict({ seq: out.seq, theirs: out.team, mine });
          publishSoon();
        },
        (e: unknown) => {
          console.warn('[shuttle-party] rally not saved', e);
          toast.show(errText(e, t));
        },
      );
    },
    [publishSoon, toast, t],
  );

  const lastTap = useRef<{ team: Team | -1; at: number }>({ team: -1, at: 0 });
  const tap = (team: Team) => {
    if (s.status === 'done') return;
    const now = performance.now();
    if (lastTap.current.team === team && now - lastTap.current.at < DOUBLE_TAP_MS) {
      lastTap.current.at = now;
      toast.show(t.doubleTap);
      return;
    }
    lastTap.current = { team, at: now };
    try {
      navigator.vibrate?.(15);
    } catch {
      /* not supported */
    }
    settle(appendEvent(code, match.id, { seq: nextSeq(), type: 'point', team }), team);
  };
  const undo = () => {
    const target = undoTarget(eventsRef.current);
    if (target === null) return;
    lastTap.current = { team: -1, at: 0 };
    settle(appendEvent(code, match.id, { seq: nextSeq(), type: 'undo', target }));
  };
  const resolve = (keepTheirs: boolean) => {
    const c = conflict;
    setConflict(null);
    if (!c || keepTheirs) return;
    settle(appendEvent(code, match.id, { seq: nextSeq(), type: 'undo', target: c.seq }));
    settle(appendEvent(code, match.id, { seq: nextSeq(), type: 'point', team: c.mine }));
  };
  const end = () => {
    setConfirmEnd(false);
    setMore(false);
    clearTimeout(pubTimer.current);
    dirty.current = false;
    abandonMatch(code, match.id).catch(() => {});
    go({ name: 'party', code, tab: 'courts' }, true);
  };

  const order: [Team, Team] = s.endsSwapped ? [1, 0] : [0, 1];
  const colors: [string, string] = [teamColor(match, 0), teamColor(match, 1)];
  const need = match.games === 1 ? 1 : 2;
  const canUndo = undoTarget(events) !== null;
  const lastTeam = s.last?.team;

  // Change of ends: the two colour halves trade places by sliding past each other, not by jumping.
  const halves = useRef<HTMLDivElement>(null);
  const wasSwapped = useRef(s.endsSwapped);
  useLayoutEffect(() => {
    if (wasSwapped.current === s.endsSwapped) return;
    wasSwapped.current = s.endsSwapped;
    if (halves.current) swapEnds([...halves.current.querySelectorAll<HTMLElement>('.tap')]);
  }, [s.endsSwapped]);

  return (
    <div className="sb">
      <div className="bar">
        <button className="ib" type="button" aria-label="Back" onClick={() => { flush(); onBack(); }}>
          <Icon name="back" />
        </button>
        <span className="meta">
          <b>{t.court} {match.court}</b>{' '}
          <span className="muted">· {match.games === 1 ? t.oneGame : `${t.game} ${s.gameNumber}`} · {match.target} {t.pts}</span>
        </span>
        <span className="state" aria-live="polite">{call(s, match, t)}</span>
        <button className="ib" type="button" onClick={undo} disabled={!canUndo}>
          <Icon name="undo" />
          {t.undo}
        </button>
        <button className="ib" type="button" aria-label={t.more} onClick={() => setMore(true)}>
          <Icon name="more" />
        </button>
      </div>
      {!online && <div className="offline">{t.offlineBadge}</div>}

      <div className="halves" ref={halves}>
        {order.map((team) => (
          <button
            key={team}
            type="button"
            className="tap"
            data-team={team}
            style={{ '--t': colors[team], '--ti': '#1E1704' } as CSSProperties}
            aria-label={`${teamLabel(match, team, t)} +1 (${s.score[team]})`}
            onClick={() => tap(team)}
            disabled={s.status === 'done'}
          >
            <span className="who">
              <span className="nm" style={{ '--len': teamNames(match, team).length } as CSSProperties}>{teamNames(match, team)}</span>
              {need > 1 && (
                <span className="g" aria-label={`${s.games[team]}`}>
                  {Array.from({ length: need }, (_, i) => <i key={i} className={s.games[team] > i ? 'w' : ''} />)}
                </span>
              )}
            </span>
            <Flip value={s.score[team]} big className={lastTeam === team ? 'fl' : ''} />
            {s.rallies === 0 && <span className="hint">{t.tapHint}</span>}
          </button>
        ))}
        {s.status === 'done' && s.winner !== null && (
          <div className="done" role="dialog" aria-label={t.matchOver}>
            <h2>{teamLabel(match, s.winner, t)} {t.wins} {s.games[s.winner]}–{s.games[s.winner === 0 ? 1 : 0]}</h2>
            <p className="muted">{teamNames(match, s.winner)}</p>
            <div className="games num">
              {s.completed.map((g, i) => (
                <div className="gm" key={i}>
                  <span>{g.score[0]}–{g.score[1]}</span>
                  <small>{t.game} {i + 1}</small>
                </div>
              ))}
            </div>
            <div className="row">
              <button className="btn sec sm" type="button" onClick={undo}>
                <Icon name="undo" />
                {t.undoLast}
              </button>
              <button className="btn sec sm" type="button" onClick={() => { flush(); onBack(); }}>
                {t.backToCourts}
              </button>
              <button className="btn pri sm" type="button" onClick={() => { flush(); go({ name: 'summary', code, matchId: match.id }, true); }}>
                {t.seeSummary}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="court-row">
        <Strip order={order} positions={s.positions} server={s.server.team} serverCourt={s.server.court === 'left' ? 1 : 0} colors={colors} />
      </div>

      <Toast msg={toast.msg} />

      <Sheet open={conflict !== null} onClose={() => resolve(true)} label={t.conflictTitle}>
        {conflict && (
          <>
            <h2>{t.conflictTitle}</h2>
            <p>{t.conflictBody(teamLabel(match, conflict.theirs, t))}</p>
            <button className="btn pri" type="button" onClick={() => resolve(true)}>
              {t.keep(teamLabel(match, conflict.theirs, t))}
            </button>
            <button className="btn sec" type="button" onClick={() => resolve(false)}>
              {t.change(teamLabel(match, conflict.mine, t))}
            </button>
          </>
        )}
      </Sheet>

      <Sheet open={more} onClose={() => { setMore(false); setConfirmEnd(false); }} label={t.more}>
        {confirmEnd ? (
          <>
            <h2>{t.endMatchConfirm}</h2>
            <button className="btn pri" type="button" onClick={end}>{t.yes}</button>
            <button className="btn sec" type="button" onClick={() => setConfirmEnd(false)}>{t.no}</button>
          </>
        ) : (
          <>
            <div className="row">
              <h2 className="sp">{t.court} {match.court}</h2>
              <button className="ib" type="button" aria-label={t.close} onClick={() => setMore(false)}>
                <Icon name="x" />
              </button>
            </div>
            <p className="muted">{teamNames(match, 0)} {t.vs} {teamNames(match, 1)}</p>
            <button className="btn sec" type="button" onClick={() => setConfirmEnd(true)}>{t.endMatch}</button>
          </>
        )}
      </Sheet>
    </div>
  );
}
