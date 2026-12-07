import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_TARGET, MAX_TARGET, MIN_TARGET, rules, type Team } from '../engine/match';
import { createMatch } from '../data/api';
import type { useParty } from '../data/hooks';
import { COLORS, COLOR_KEYS, queue, suggestion, type ColorKey, type Player } from '../data/model';
import { useT } from '../i18n';
import { back, go } from '../router';
import { Icon } from '../ui/Icon';
import { errText } from './common';

type Data = ReturnType<typeof useParty>;
type Kind = 'singles' | 'doubles';

const LAST = 'shuttle-party:setup';
interface Last { target: number; games: 1 | 3; colors: [ColorKey, ColorKey] }
function loadLast(): Last {
  try {
    const v = JSON.parse(localStorage.getItem(LAST) || 'null') as Partial<Last> | null;
    const target = typeof v?.target === 'number' && v.target >= MIN_TARGET && v.target <= MAX_TARGET ? v.target : DEFAULT_TARGET;
    const games = v?.games === 3 ? 3 : 1;
    const c = v?.colors;
    const colors: [ColorKey, ColorKey] = c && COLOR_KEYS.includes(c[0]) && COLOR_KEYS.includes(c[1]) && c[0] !== c[1] ? c : ['yellow', 'pink'];
    return { target, games, colors };
  } catch {
    return { target: DEFAULT_TARGET, games: 1, colors: ['yellow', 'pink'] };
  }
}

export function Setup({ code, court, data }: { code: string; court: 1 | 2; data: Data }) {
  const t = useT();
  const last = useMemo(loadLast, []);
  const q = useMemo(() => queue(data.players, data.matches), [data.players, data.matches]);
  const [kind, setKind] = useState<Kind>('doubles');
  const [teams, setTeams] = useState<[Player[], Player[]]>([[], []]);
  const [colors, setColors] = useState<[ColorKey, ColorKey]>(last.colors);
  const [target, setTarget] = useState(last.target);
  const [games, setGames] = useState<1 | 3>(last.games);
  const [first, setFirst] = useState<Team>(0);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  // Fill the teams from the fair queue once players have loaded.
  const filled = useRef(false);
  useEffect(() => {
    if (filled.current || data.players.length === 0) return;
    filled.current = true;
    const k: Kind = q.length >= 4 ? 'doubles' : 'singles';
    setKind(k);
    const s = suggestion(q, k);
    if (s) setTeams(s);
  }, [q, data.players.length]);

  const size = kind === 'doubles' ? 2 : 1;
  const picked = new Set([...teams[0], ...teams[1]].map((p) => p.id));
  const pool = q.map((e) => e).filter((e) => !picked.has(e.player.id));
  const full = teams[0].length === size && teams[1].length === size;
  const r = rules(target);
  const label = (tm: Team) => t.teamColor(t.colorName[colors[tm]]);

  const changeKind = (k: Kind) => {
    setKind(k);
    const n = k === 'doubles' ? 2 : 1;
    setTeams(([a, b]) => [a.slice(0, n), b.slice(0, n)]);
  };
  const addToTeam = (p: Player) =>
    setTeams(([a, b]) => (a.length < size ? [[...a, p], b] : b.length < size ? [a, [...b, p]] : [a, b]));
  const remove = (id: string) => setTeams(([a, b]) => [a.filter((p) => p.id !== id), b.filter((p) => p.id !== id)]);
  const useSuggested = () => {
    const s = suggestion(queue(data.players, data.matches), kind);
    if (s) setTeams(s);
  };

  const start = () => {
    if (!full || starting) return;
    setStarting(true);
    setError(null);
    try {
      localStorage.setItem(LAST, JSON.stringify({ target, games, colors } satisfies Last));
    } catch {
      /* ignore */
    }
    try {
      const { id, saved } = createMatch(code, { court, kind, target, games, firstServer: first, teams, colors });
      // Offline the save waits in the cache; open the scoreboard anyway. A refusal (rare) shows here first.
      let open = true;
      const timer = setTimeout(() => open && go({ name: 'match', code, matchId: id }, true), 1200);
      saved.then(
        () => {
          clearTimeout(timer);
          if (open) go({ name: 'match', code, matchId: id }, true);
          open = false;
        },
        (e: unknown) => {
          clearTimeout(timer);
          open = false;
          setStarting(false);
          setError(errText(e, t));
        },
      );
    } catch (e) {
      setStarting(false);
      setError(errText(e, t));
    }
  };

  return (
    <main className="page">
      <div className="body" style={{ gap: 18 }}>
        <div className="row">
          <button className="ib" type="button" aria-label="Back" onClick={() => back({ name: 'party', code, tab: 'courts' })}>
            <Icon name="back" />
          </button>
          <h1>{t.setupTitle(court)}</h1>
        </div>

        <div className="seg full" role="group">
          {(['singles', 'doubles'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => changeKind(k)}>
              {k === 'singles' ? t.singles : t.doubles}
            </button>
          ))}
        </div>

        {([0, 1] as const).map((tm) => (
          <div className="tm" key={tm}>
            <b>{label(tm)}</b>
            <div className="row">
              <div className="cols" role="group" aria-label={label(tm)}>
                {COLOR_KEYS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="cb"
                    style={{ '--c': COLORS[k] } as CSSProperties}
                    aria-label={t.colorName[k]}
                    aria-pressed={colors[tm] === k}
                    disabled={colors[tm === 0 ? 1 : 0] === k}
                    onClick={() => setColors((c) => (tm === 0 ? [k, c[1]] : [c[0], k]))}
                  >
                    <Icon name="check" />
                  </button>
                ))}
              </div>
            </div>
            <div className="slots" style={{ '--t': COLORS[colors[tm]] } as CSSProperties}>
              {Array.from({ length: size }, (_, i) => {
                const p = teams[tm][i];
                return p ? (
                  <button key={p.id} type="button" className="slot" onClick={() => remove(p.id)} aria-label={`${p.name} ×`}>
                    {p.name} <Icon name="x" />
                  </button>
                ) : (
                  <span key={`e${i}`} className="slot e">{t.empty}</span>
                );
              })}
            </div>
          </div>
        ))}

        <div className="tm">
          <div className="row">
            <h3 className="sp">{t.pickPlayers}</h3>
          </div>
          {pool.length > 0 ? (
            <div className="pick">
              {pool.map((e) => (
                <button key={e.player.id} type="button" disabled={full} onClick={() => addToTeam(e.player)}>
                  {e.player.name} <small>{e.played}</small>
                </button>
              ))}
            </div>
          ) : (
            !full && <p className="small">{t.needPlayers(size * 2)}</p>
          )}
          <button className="btn sec sm" type="button" onClick={useSuggested} disabled={q.length < size * 2}>
            {t.useSuggestion}
          </button>
        </div>

        <div className="tm">
          <h3>{t.target}</h3>
          <div className="row">
            <div className="step">
              <button type="button" aria-label="−1" disabled={target <= MIN_TARGET} onClick={() => setTarget((v) => Math.max(MIN_TARGET, v - 1))}>
                <Icon name="minus" />
              </button>
              <span className="num tv" aria-live="polite">{target}</span>
              <button type="button" aria-label="+1" disabled={target >= MAX_TARGET} onClick={() => setTarget((v) => Math.min(MAX_TARGET, v + 1))}>
                <Icon name="plus" />
              </button>
            </div>
            <span className="sp" />
            <div className="seg s" role="group">
              {[21, 15, 11].map((p) => (
                <button key={p} type="button" aria-pressed={target === p} onClick={() => setTarget(p)}>{p}</button>
              ))}
            </div>
          </div>
          <span className="small">{t.rule(r.cap, r.interval)}</span>
        </div>

        <div className="tm">
          <h3>{t.gamesL}</h3>
          <div className="seg full" role="group">
            <button type="button" aria-pressed={games === 1} onClick={() => setGames(1)}>{t.g1}</button>
            <button type="button" aria-pressed={games === 3} onClick={() => setGames(3)}>{t.g3}</button>
          </div>
        </div>

        <div className="tm">
          <h3>{t.firstServe}</h3>
          <div className="firsts" role="group">
            {([0, 1] as const).map((tm) => (
              <button key={tm} type="button" aria-pressed={first === tm} onClick={() => setFirst(tm)}>
                <span className="sw" style={{ background: COLORS[colors[tm]] }} />
                {label(tm)}
              </button>
            ))}
            <button type="button" style={{ flex: 'none' }} onClick={() => setFirst(Math.random() < 0.5 ? 0 : 1)} aria-label={t.toss}>
              <Icon name="coin" />
              {t.toss}
            </button>
          </div>
        </div>

        {error && <p className="err" role="alert">{error}</p>}
        <button className={`btn pri${starting ? ' wait' : ''}`} type="button" disabled={!full || starting} onClick={start}>
          {t.start}
        </button>
      </div>
    </main>
  );
}
