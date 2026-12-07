import { effectivePoints, replay, type MatchConfig, type MatchEvent, type MatchState, type Team } from '../engine/match';

export const COLORS = {
  red: '#E5484D',
  orange: '#F28C28',
  yellow: '#F6C846',
  sky: '#3BA4F0',
  pink: '#EF5A8C',
  purple: '#9B6BF2',
} as const;
export type ColorKey = keyof typeof COLORS;
export const COLOR_KEYS = Object.keys(COLORS) as ColorKey[];

/** Firestore timestamps arrive as objects with toMillis(); pending server timestamps are null. */
export interface TimeLike {
  toMillis(): number;
}
export const ms = (t: TimeLike | null | undefined): number => (t ? t.toMillis() : Number.MAX_SAFE_INTEGER);

export interface Party {
  code: string;
  name: string;
  createdBy: string;
  createdAt?: TimeLike | null;
}
export interface Member {
  uid: string;
  nickname: string;
}
export interface Player {
  id: string;
  name: string;
  checkedIn: boolean;
  checkedInAt?: TimeLike | null;
  createdAt?: TimeLike | null;
}

/** Small summary the scoring phone writes after each rally, so the lobby can show the score without reading rallies. */
export interface LiveSummary {
  score: [number, number];
  games: [number, number];
  gameNumber: number;
  server: Team;
  serverCourt: 'right' | 'left';
  positions: { t0: [string, string]; t1: [string, string] };
  endsSwapped: boolean;
  gamePoint: number[];
  matchPoint: number[];
}
export interface MatchResult {
  winner: Team;
  games: [number, number];
  scores: { a: number; b: number }[];
}
export interface MatchDoc {
  id: string;
  court: 1 | 2;
  kind: 'singles' | 'doubles';
  target: number;
  games: 1 | 3;
  firstServer: Team;
  names: { t0: string[]; t1: string[] };
  playerIds: { t0: string[]; t1: string[] };
  colors: [ColorKey, ColorKey];
  status: 'live' | 'done' | 'abandoned';
  createdBy: string;
  createdAt?: TimeLike | null;
  endedAt?: TimeLike | null;
  live?: LiveSummary;
  result?: MatchResult;
}

export function configOf(m: Pick<MatchDoc, 'kind' | 'target' | 'games' | 'firstServer' | 'names'>): MatchConfig {
  return { kind: m.kind, target: m.target, games: m.games, firstServer: m.firstServer, players: [m.names.t0, m.names.t1] };
}

export function summarize(s: MatchState): LiveSummary {
  return {
    score: [s.score[0], s.score[1]],
    games: [s.games[0], s.games[1]],
    gameNumber: s.gameNumber,
    server: s.server.team,
    serverCourt: s.server.court,
    positions: { t0: s.positions[0], t1: s.positions[1] },
    endsSwapped: s.endsSwapped,
    gamePoint: s.gamePoint,
    matchPoint: s.matchPoint,
  };
}

export function resultOf(s: MatchState): MatchResult | null {
  if (s.winner === null) return null;
  return {
    winner: s.winner,
    games: [s.games[0], s.games[1]],
    scores: s.completed.map((g) => ({ a: g.score[0], b: g.score[1] })),
  };
}

const idsOf = (m: MatchDoc) => [...m.playerIds.t0, ...m.playerIds.t1];

export interface PlayerStats {
  played: number;
  won: number;
  lost: number;
  pointsFor: number;
  pointsAgainst: number;
  lastEndedAt: number;
}

/** Per-player record from finished matches. */
export function statsByPlayer(matches: readonly MatchDoc[]): Map<string, PlayerStats> {
  const out = new Map<string, PlayerStats>();
  const get = (id: string) => {
    let s = out.get(id);
    if (!s) out.set(id, (s = { played: 0, won: 0, lost: 0, pointsFor: 0, pointsAgainst: 0, lastEndedAt: 0 }));
    return s;
  };
  for (const m of matches) {
    if (m.status !== 'done' || !m.result) continue;
    const ended = m.endedAt ? m.endedAt.toMillis() : 0;
    const totals: [number, number] = [0, 0];
    for (const g of m.result.scores) {
      totals[0] += g.a;
      totals[1] += g.b;
    }
    ([0, 1] as const).forEach((t) => {
      for (const id of t === 0 ? m.playerIds.t0 : m.playerIds.t1) {
        const s = get(id);
        s.played++;
        if (m.result!.winner === t) s.won++;
        else s.lost++;
        s.pointsFor += totals[t];
        s.pointsAgainst += totals[t === 0 ? 1 : 0];
        s.lastEndedAt = Math.max(s.lastEndedAt, ended);
      }
    });
  }
  return out;
}

export interface QueueEntry {
  player: Player;
  played: number;
  /** When they last finished a match, or checked in if they haven't played (ms). */
  waitingSince: number;
}

/**
 * Who should play next: checked-in players not on court, fewest games first,
 * then whoever has been waiting longest.
 */
export function queue(players: readonly Player[], matches: readonly MatchDoc[]): QueueEntry[] {
  const busy = new Set(matches.filter((m) => m.status === 'live').flatMap(idsOf));
  const stats = statsByPlayer(matches);
  return players
    .filter((p) => p.checkedIn && !busy.has(p.id))
    .map((p) => {
      const s = stats.get(p.id);
      const since = s && s.lastEndedAt > 0 ? s.lastEndedAt : ms(p.checkedInAt);
      return { player: p, played: s?.played ?? 0, waitingSince: since };
    })
    .sort((a, b) => a.played - b.played || a.waitingSince - b.waitingSince || a.player.name.localeCompare(b.player.name));
}

/** Suggested next match from the front of the queue, or null if not enough players are waiting. */
export function suggestion(q: readonly QueueEntry[], kind: 'singles' | 'doubles'): [Player[], Player[]] | null {
  const n = kind === 'doubles' ? 4 : 2;
  if (q.length < n) return null;
  const p = q.slice(0, n).map((e) => e.player);
  return kind === 'doubles' ? [[p[0]!, p[3]!], [p[1]!, p[2]!]] : [[p[0]!], [p[1]!]];
}

export interface TableRow extends PlayerStats {
  player: Player;
  diff: number;
}
export function table(players: readonly Player[], matches: readonly MatchDoc[]): TableRow[] {
  const stats = statsByPlayer(matches);
  return players
    .map((p) => {
      const s = stats.get(p.id) ?? { played: 0, won: 0, lost: 0, pointsFor: 0, pointsAgainst: 0, lastEndedAt: 0 };
      return { player: p, ...s, diff: s.pointsFor - s.pointsAgainst };
    })
    .filter((r) => r.played > 0)
    .sort((a, b) => b.won - a.won || b.diff - a.diff || a.lost - b.lost || a.player.name.localeCompare(b.player.name));
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
export function newCode(rand: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)];
  return s;
}
export const isCode = (s: string) => /^[A-HJ-NP-Z2-9]{4}$/.test(s);

export interface RallyPoint {
  /** Score after this rally, in this game. */
  score: [number, number];
  /** Team 0's lead after this rally (negative = team 1 ahead). */
  lead: number;
  winner: Team;
  server: Team;
}
export interface MatchStory {
  games: { score: [number, number]; rallies: RallyPoint[] }[];
  /** Longest unbroken run of rallies won by one team. */
  longestRun: { team: Team; length: number } | null;
  /** Per team: rallies served and how many of them it won. */
  serve: [{ served: number; won: number }, { served: number; won: number }];
  rallies: number;
  /** First rally to last, when the rallies carry server times. */
  durationMs: number | null;
}

/** Rally-by-rally story of a match, for the summary screen. Pure; replays the log. */
export function matchStory(config: MatchConfig, events: readonly (MatchEvent & { at?: number | null })[]): MatchStory {
  const points = effectivePoints(events);
  const asEvents = (n: number): MatchEvent[] => points.slice(0, n).map((p) => ({ seq: p.seq, type: 'point', team: p.team }));
  const games: MatchStory['games'] = [];
  const serve: MatchStory['serve'] = [{ served: 0, won: 0 }, { served: 0, won: 0 }];
  let run: { team: Team; length: number } | null = null;
  let best: { team: Team; length: number } | null = null;
  let before = replay(config, []);
  for (let i = 0; i < points.length; i++) {
    if (before.status === 'done') break;
    const p = points[i]!;
    const after = replay(config, asEvents(i + 1));
    const ended = after.completed.length > before.completed.length;
    const score: [number, number] = ended ? [...after.completed.at(-1)!.score] : [after.score[0], after.score[1]];
    const g = before.gameNumber - 1;
    (games[g] ??= { score: [0, 0], rallies: [] }).rallies.push({ score, lead: score[0] - score[1], winner: p.team, server: before.server.team });
    games[g].score = score;
    serve[before.server.team].served++;
    if (before.server.team === p.team) serve[p.team].won++;
    run = run && run.team === p.team ? { team: p.team, length: run.length + 1 } : { team: p.team, length: 1 };
    if (!best || run.length > best.length) best = { ...run };
    before = after;
  }
  const used = new Set(points.map((p) => p.seq));
  const times = events.filter((e) => used.has(e.seq) && typeof e.at === 'number').map((e) => e.at as number);
  const rallies = games.reduce((n, g) => n + g.rallies.length, 0);
  return {
    games,
    longestRun: best,
    serve,
    rallies,
    durationMs: times.length >= 2 ? Math.max(...times) - Math.min(...times) : null,
  };
}
