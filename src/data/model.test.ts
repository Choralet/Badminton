import { describe, expect, it } from 'vitest';
import { isCode, matchStory, newCode, queue, suggestion, table, type MatchDoc, type Player } from './model';

const at = (n: number) => ({ toMillis: () => n });
const P = (id: string, checkedInAt: number, checkedIn = true): Player => ({ id, name: id, checkedIn, checkedInAt: at(checkedInAt) });
const done = (id: string, t0: string[], t1: string[], winner: 0 | 1, scores: [number, number][], endedAt: number): MatchDoc => ({
  id, court: 1, kind: t0.length === 2 ? 'doubles' : 'singles', target: 21, games: 3, firstServer: 0,
  names: { t0, t1 }, playerIds: { t0, t1 }, colors: ['yellow', 'pink'], status: 'done', createdBy: 'u',
  endedAt: at(endedAt), result: { winner, games: [winner === 0 ? 2 : 0, winner === 1 ? 2 : 0], scores: scores.map(([a, b]) => ({ a, b })) },
});
const live = (t0: string[], t1: string[]): MatchDoc => ({ ...done('L', t0, t1, 0, [], 0), status: 'live', result: undefined });

describe('queue', () => {
  const players = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => P(id, 100 + i));
  it('puts fewest games first, then the longest wait', () => {
    const matches = [done('m1', ['a', 'b'], ['c', 'd'], 0, [[21, 10], [21, 12]], 500)];
    expect(queue(players, matches).map((e) => e.player.id)).toEqual(['e', 'f', 'a', 'b', 'c', 'd']);
  });
  it('leaves out players on court and players not checked in', () => {
    const ps = [...players.slice(0, 5), P('f', 105, false)];
    expect(queue(ps, [live(['a', 'b'], ['c', 'd'])]).map((e) => e.player.id)).toEqual(['e']);
  });
  it('among equal games, whoever finished earlier waits longer', () => {
    const matches = [done('m1', ['a'], ['b'], 0, [[21, 0], [21, 0]], 300), done('m2', ['c'], ['d'], 0, [[21, 0], [21, 0]], 200)];
    expect(queue(players.slice(0, 4), matches).map((e) => e.player.id)).toEqual(['c', 'd', 'a', 'b']);
  });
});

describe('suggestion', () => {
  const q = queue(['a', 'b', 'c', 'd', 'e'].map((id, i) => P(id, i)), []);
  it('pairs first with fourth and second with third for doubles', () => {
    expect(suggestion(q, 'doubles')?.map((t) => t.map((p) => p.id))).toEqual([['a', 'd'], ['b', 'c']]);
  });
  it('needs enough players', () => {
    expect(suggestion(q.slice(0, 3), 'doubles')).toBeNull();
    expect(suggestion(q.slice(0, 2), 'singles')?.map((t) => t[0]?.id)).toEqual(['a', 'b']);
  });
});

describe('table', () => {
  it('ranks by wins, then point difference', () => {
    const players = ['a', 'b', 'c', 'd'].map((id) => P(id, 0));
    const matches = [
      done('m1', ['a', 'b'], ['c', 'd'], 0, [[21, 19], [21, 19]], 1),
      done('m2', ['a', 'c'], ['b', 'd'], 1, [[10, 21], [10, 21]], 2),
    ];
    const rows = table(players, matches);
    // m1: a+b beat c+d 42–38 on points; m2: b+d beat a+c 42–20
    expect(rows.map((r) => [r.player.id, r.won, r.lost, r.diff])).toEqual([
      ['b', 2, 0, 26],
      ['d', 1, 1, 18],
      ['a', 1, 1, -18],
      ['c', 0, 2, -26],
    ]);
  });
});

describe('codes', () => {
  it('generates 4-character codes without look-alike letters', () => {
    for (let i = 0; i < 200; i++) expect(isCode(newCode())).toBe(true);
    expect(isCode('OO11')).toBe(false);
  });
});

describe('matchStory', () => {
  const cfg = { kind: 'singles' as const, target: 7, games: 3 as const, firstServer: 0 as const, players: [['A'], ['B']] as [string[], string[]] };
  const pts = (teams: (0 | 1)[], from = 1) => teams.map((team, i) => ({ seq: from + i, type: 'point' as const, team }));

  it('splits rallies into games with running lead and score', () => {
    // game 1: A wins 7-0; game 2: B wins 7-0, game 3: A wins 7-0
    const ev = pts([...Array(7).fill(0), ...Array(7).fill(1), ...Array(7).fill(0)]);
    const s = matchStory(cfg, ev);
    expect(s.games.map((g) => g.score)).toEqual([[7, 0], [0, 7], [7, 0]]);
    expect(s.games[1]!.rallies.map((r) => r.lead)).toEqual([-1, -2, -3, -4, -5, -6, -7]);
    expect(s.rallies).toBe(21);
    expect(s.longestRun).toEqual({ team: 0, length: 7 });
  });

  it('counts serve: who served each rally and whether they won it', () => {
    // A serves first. A wins (A served), B wins (A served), B wins (B served), A wins (B served)
    const s = matchStory(cfg, pts([0, 1, 1, 0]));
    expect(s.serve).toEqual([{ served: 2, won: 1 }, { served: 2, won: 1 }]);
    expect(s.games[0]!.rallies.map((r) => r.server)).toEqual([0, 0, 1, 1]);
  });

  it('skips undone points and ignores rallies after the match is over', () => {
    const ev = [...pts([0, 1]), { seq: 3, type: 'undo' as const, target: 2 }, ...pts([0, 0, 0, 0, 0, 0], 4)];
    const one = { ...cfg, games: 1 as const };
    const s = matchStory(one, [...ev, ...pts([1], 10)]);
    expect(s.games).toHaveLength(1);
    expect(s.games[0]!.score).toEqual([7, 0]);
    expect(s.rallies).toBe(7);
  });

  it('measures duration from the counted rallies only', () => {
    const ev = pts([0, 1, 0]).map((e, i) => ({ ...e, at: 1000 + i * 60_000 }));
    expect(matchStory(cfg, ev).durationMs).toBe(120_000);
    expect(matchStory(cfg, pts([0])).durationMs).toBeNull();
  });
});
