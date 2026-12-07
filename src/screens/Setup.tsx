import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { DEFAULT_TARGET, MAX_TARGET, MIN_TARGET, rules, type Team } from '../engine/match';
import { addPlayer, createMatch } from '../data/api';
import type { useParty } from '../data/hooks';
import { COLORS, COLOR_KEYS, DEFAULT_COLORS, playingIds, type ColorKey, type Player } from '../data/model';
import { useT } from '../i18n';
import { back, go } from '../router';
import { Icon } from '../ui/Icon';
import { errText } from './common';

type Data = ReturnType<typeof useParty>;

const LAST = 'shuttle-party:setup';
interface Last { target: number; games: 1 | 3; colors: [ColorKey, ColorKey] }
function loadLast(): Last {
  const d: Last = { target: DEFAULT_TARGET, games: 1, colors: DEFAULT_COLORS };
  try {
    const v = JSON.parse(localStorage.getItem(LAST) || 'null') as Partial<Last> | null;
    const target = typeof v?.target === 'number' && v.target >= MIN_TARGET && v.target <= MAX_TARGET ? v.target : d.target;
    const c = v?.colors;
    const colors: [ColorKey, ColorKey] = c && COLOR_KEYS.includes(c[0]) && COLOR_KEYS.includes(c[1]) && c[0] !== c[1] ? c : d.colors;
    return { target, games: v?.games === 3 ? 3 : 1, colors };
  } catch {
    return d;
  }
}

export function Setup({ code, court, data }: { code: string; court: 1 | 2; data: Data }) {
  const t = useT();
  const last = useMemo(loadLast, []);
  // Player ids per team, in the order picked: in doubles the first one starts in the right service court.
  const [teams, setTeams] = useState<[string[], string[]]>([[], []]);
  const [colors, setColors] = useState<[ColorKey, ColorKey]>(last.colors);
  const [target, setTarget] = useState(last.target);
  const [games, setGames] = useState<1 | 3>(last.games);
  const [first, setFirst] = useState<Team>(0);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const byId = useMemo(() => new Map(data.players.map((p) => [p.id, p])), [data.players]);
  const playing = useMemo(() => playingIds(data.matches), [data.matches]);
  const team = (tm: Team): Player[] => teams[tm].map((id) => byId.get(id)).filter((p): p is Player => !!p);
  const sizes = [teams[0].length, teams[1].length];
  const ready = sizes[0] === sizes[1] && (sizes[0] === 1 || sizes[0] === 2);
  const kind = sizes[0] === 2 ? 'doubles' : 'singles';
  const r = rules(target);
  const label = (tm: Team) => t.teamColor(t.colorName[colors[tm]]);

  const toggle = (id: string, tm: Team) =>
    setTeams((cur) => {
      const mine = cur[tm];
      const other = cur[tm === 0 ? 1 : 0].filter((x) => x !== id);
      const next = mine.includes(id) ? mine.filter((x) => x !== id) : mine.length < 2 ? [...mine, id] : mine;
      return tm === 0 ? [next, other] : [other, next];
    });

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = newName.trim();
    if (!n) return;
    setNewName('');
    addPlayer(code, n).catch((err: unknown) => setError(errText(err, t))); // appears at once from the local cache
  };

  const start = () => {
    if (!ready || starting) return;
    setStarting(true);
    setError(null);
    try {
      localStorage.setItem(LAST, JSON.stringify({ target, games, colors } satisfies Last));
    } catch {
      /* ignore */
    }
    try {
      const { id, saved } = createMatch(code, { court, kind, target, games, firstServer: first, teams: [team(0), team(1)], colors });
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

        <div className="teams">
          {([0, 1] as const).map((tm) => (
            <div className="team" key={tm} style={{ '--t': COLORS[colors[tm]] } as CSSProperties} aria-live="polite">
              <b>{label(tm)}</b>
              {team(tm).length ? team(tm).map((p) => <span key={p.id} className="nm">{p.name}</span>) : <span className="muted">{t.tapBelow}</span>}
            </div>
          ))}
        </div>
        <div className="row">
          <span className={`small sp${ready || (!sizes[0] && !sizes[1]) ? '' : ' hl'}`}>
            {ready ? t.kindOf(kind) : sizes[0] || sizes[1] ? t.teamsNeed : ''}
          </span>
          <button className="btn sec sm" type="button" disabled={!sizes[0] && !sizes[1]} onClick={() => setTeams(([a, b]) => [b, a])}>
            {t.swapTeams}
          </button>
          <button className="btn sec sm" type="button" disabled={!sizes[0] && !sizes[1]} onClick={() => setTeams([[], []])}>
            {t.clearTeams}
          </button>
        </div>

        <div className="tm">
          <h3>{t.assignHint}</h3>
          <div className="roster">
            {data.players.map((p) => (
              <div className="ro" key={p.id}>
                <span className="n">
                  {p.name}
                  {playing.has(p.id) && <small> · {t.playing}</small>}
                </span>
                {([0, 1] as const).map((tm) => {
                  const on = teams[tm].includes(p.id);
                  return (
                    <button
                      key={tm}
                      type="button"
                      className="as"
                      style={{ '--t': COLORS[colors[tm]] } as CSSProperties}
                      aria-pressed={on}
                      aria-label={`${p.name} → ${label(tm)}`}
                      disabled={!on && teams[tm].length >= 2}
                      onClick={() => toggle(p.id, tm)}
                    >
                      {on && <Icon name="check" />}
                      {t.colorName[colors[tm]]}
                    </button>
                  );
                })}
              </div>
            ))}
            <form className="ro" onSubmit={add}>
              <label className="sp">
                <span className="vh">{t.playerName}</span>
                <input className="in" value={newName} maxLength={24} placeholder={t.addPlayer} onChange={(e) => setNewName(e.target.value)} />
              </label>
              <button className="btn sec sm" type="submit" disabled={!newName.trim()} aria-label={t.add}>
                <Icon name="plus" />
              </button>
            </form>
          </div>
        </div>

        {([0, 1] as const).map((tm) => (
          <div className="row" key={tm}>
            <span className="cl">{t.teamN(tm + 1)}</span>
            <div className="cols" role="group" aria-label={`${t.teamN(tm + 1)}: ${label(tm)}`}>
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
        ))}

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
            <button type="button" style={{ flex: 'none' }} onClick={() => setFirst(Math.random() < 0.5 ? 0 : 1)}>
              <Icon name="coin" />
              {t.toss}
            </button>
          </div>
        </div>

        {error && <p className="err" role="alert">{error}</p>}
        <button className={`btn pri${starting ? ' wait' : ''}`} type="button" disabled={!ready || starting} onClick={start}>
          {t.start}
        </button>
      </div>
    </main>
  );
}
