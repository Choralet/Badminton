/**
 * Badminton match engine: a pure function from an append-only event log to the match state.
 *
 * Why an event log instead of a stored score: phones in a party append events and never
 * overwrite each other, so every phone that replays the same log shows the same score.
 * Undo is an event too, which targets the point it cancels; two phones undoing the same
 * rally at once therefore cancel it only once.
 *
 * Rules (BWF rally-point scoring, generalised to a custom target):
 * - A game is won by reaching `target` with a 2-point lead, or by reaching `cap` first.
 *   cap = target + 9, at most 30 (21 → 30, 15 → 24, 11 → 20).
 * - Interval when the leading score first reaches ceil(target / 2) (11 for 21).
 * - Ends change after every game, and at that midpoint in the deciding game.
 * - The winner of a game serves first in the next one.
 * - Serving court follows the serving side's score: even → right, odd → left.
 * - Doubles: if the serving side wins the rally, the server switches courts with the partner
 *   and serves again; if the receiving side wins, nobody moves and the receiving side's
 *   player standing in the court that matches their new score serves.
 */

export type Team = 0 | 1;
export type Court = 'right' | 'left';

export const MIN_TARGET = 7;
export const MAX_TARGET = 30;
export const DEFAULT_TARGET = 21;

export interface MatchConfig {
  kind: 'singles' | 'doubles';
  /** Points per game, MIN_TARGET..MAX_TARGET. */
  target: number;
  /** 1 game, or best of 3. */
  games: 1 | 3;
  firstServer: Team;
  /** Singles: one name per team. Doubles: two names; index 0 starts in the right service court. */
  players: [string[], string[]];
}

export type MatchEvent =
  | { seq: number; type: 'point'; team: Team }
  | { seq: number; type: 'undo'; target: number };

export interface Rules {
  target: number;
  cap: number;
  interval: number;
}

export interface Placement {
  team: Team;
  court: Court;
  player: string;
}

export interface LastRally {
  team: Team;
  /** The serve passed to the other side on this rally. */
  serviceOver: boolean;
  interval: boolean;
  changedEnds: boolean;
  gameEnded: boolean;
}

export interface MatchState {
  rules: Rules;
  /** Score of the current game, or of the final game once the match is done. */
  score: [number, number];
  games: [number, number];
  completed: { score: [number, number]; winner: Team }[];
  gameNumber: number;
  server: Placement;
  receiver: Placement;
  /** Who stands where, per team: [right court, left court]. Empty string = nobody (singles). */
  positions: [[string, string], [string, string]];
  /** True when team 0 is on the far end from where it started. */
  endsSwapped: boolean;
  status: 'live' | 'done';
  winner: Team | null;
  last: LastRally | null;
  /** Teams for which the next rally wins the game (both at 29–29 in a 21 game). */
  gamePoint: Team[];
  /** Teams for which the next rally wins the match. */
  matchPoint: Team[];
  deuce: boolean;
  /** Effective rallies played (undone points excluded). */
  rallies: number;
}

export function rules(target: number): Rules {
  if (!Number.isInteger(target) || target < MIN_TARGET || target > MAX_TARGET) {
    throw new RangeError(`target must be an integer from ${MIN_TARGET} to ${MAX_TARGET}, got ${target}`);
  }
  return {
    target,
    cap: Math.max(target, Math.min(target + 9, MAX_TARGET)),
    interval: Math.ceil(target / 2),
  };
}

function validate(config: MatchConfig): Rules {
  const r = rules(config.target);
  const size = config.kind === 'doubles' ? 2 : 1;
  for (const team of config.players) {
    if (team.length !== size) {
      throw new RangeError(`${config.kind} needs ${size} player(s) per team, got ${team.length}`);
    }
  }
  return r;
}

/** Points that still count, in seq order. An undo cancels the point it targets; repeats and unknown targets are ignored. */
export function effectivePoints(events: readonly MatchEvent[]): { seq: number; team: Team }[] {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  const points = new Map<number, Team>();
  for (const e of sorted) {
    if (e.type === 'point') points.set(e.seq, e.team);
    else points.delete(e.target);
  }
  return [...points].map(([seq, team]) => ({ seq, team }));
}

/** The point an Undo button should cancel now, or null if there is nothing to undo. */
export function undoTarget(events: readonly MatchEvent[]): number | null {
  const pts = effectivePoints(events);
  return pts.length ? pts[pts.length - 1]!.seq : null;
}

const courtOf = (score: number): Court => (score % 2 === 0 ? 'right' : 'left');
const other = (t: Team): Team => (t === 0 ? 1 : 0);

export function replay(config: MatchConfig, events: readonly MatchEvent[]): MatchState {
  const r = validate(config);
  const need = config.games === 1 ? 1 : 2;
  const deciding = config.games;

  const score: [number, number] = [0, 0];
  const games: [number, number] = [0, 0];
  const completed: MatchState['completed'] = [];
  // pos[t] = [player index in right court, player index in left court] (doubles only)
  const pos: [[number, number], [number, number]] = [[0, 1], [0, 1]];
  let gameNumber = 1;
  let server: Team = config.firstServer;
  let endsSwapped = false;
  let winner: Team | null = null;
  let last: LastRally | null = null;
  let rallies = 0;

  for (const { team: t } of effectivePoints(events)) {
    if (winner !== null) break; // the match is over; later points are ignored
    rallies++;
    const o = other(t);
    const serviceOver = server !== t;
    if (serviceOver) server = t;
    else pos[t].reverse();
    score[t]++;

    const a = score[t];
    const b = score[o];
    let interval = false;
    let changedEnds = false;
    let gameEnded = false;

    if ((a >= r.target && a - b >= 2) || a === r.cap) {
      gameEnded = true;
      games[t]++;
      completed.push({ score: [score[0], score[1]], winner: t });
      if (games[t] === need) {
        winner = t;
      } else {
        gameNumber++;
        score[0] = 0;
        score[1] = 0;
        server = t;
        endsSwapped = !endsSwapped;
        changedEnds = true;
      }
    } else if (a === r.interval && b < r.interval) {
      interval = true;
      if (gameNumber === deciding) {
        endsSwapped = !endsSwapped;
        changedEnds = true;
      }
    }
    last = { team: t, serviceOver, interval, changedEnds, gameEnded };
  }

  const courtIdx = score[server] % 2; // 0 = right, 1 = left
  const name = (t: Team, idx: number) => config.players[t][idx] ?? '';
  const standing = (t: Team): [string, string] => {
    if (config.kind === 'doubles') return [name(t, pos[t][0]), name(t, pos[t][1])];
    // singles: both players stand in the court that matches the server's score
    return courtIdx === 0 ? [name(t, 0), ''] : ['', name(t, 0)];
  };
  const positions: [[string, string], [string, string]] = [standing(0), standing(1)];
  const court = courtOf(score[server]);
  const recv = other(server);

  const live = winner === null;
  const gamePoint: Team[] = [];
  const matchPoint: Team[] = [];
  if (live) {
    for (const t of [0, 1] as const) {
      const next = score[t] + 1;
      if ((next >= r.target && next - score[other(t)] >= 2) || next === r.cap) {
        gamePoint.push(t);
        if (games[t] === need - 1) matchPoint.push(t);
      }
    }
  }

  return {
    rules: r,
    score,
    games,
    completed,
    gameNumber,
    server: { team: server, court, player: positions[server][courtIdx]! },
    receiver: { team: recv, court, player: positions[recv][courtIdx]! },
    positions,
    endsSwapped,
    status: live ? 'live' : 'done',
    winner,
    last,
    gamePoint,
    matchPoint,
    deuce: live && score[0] === score[1] && score[0] >= r.target - 1,
    rallies,
  };
}
