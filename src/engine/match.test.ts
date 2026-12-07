import { describe, expect, it } from 'vitest';
import { effectivePoints, replay, rules, undoTarget, type MatchConfig, type MatchEvent } from './match';

const doubles: MatchConfig = {
  kind: 'doubles',
  target: 21,
  games: 3,
  firstServer: 0,
  players: [['A', 'B'], ['C', 'D']],
};
const singles: MatchConfig = { ...doubles, kind: 'singles', players: [['X'], ['Y']] };

/** 'A' = rally to team 0, 'B' = rally to team 1. */
function rallies(s: string, start = 1): MatchEvent[] {
  return [...s].map((c, i) => ({ seq: start + i, type: 'point', team: c === 'A' ? 0 : 1 }));
}
const play = (cfg: MatchConfig, s: string) => replay(cfg, rallies(s));

describe('rules', () => {
  it('derives cap and interval from the target', () => {
    expect(rules(21)).toEqual({ target: 21, cap: 30, interval: 11 });
    expect(rules(15)).toEqual({ target: 15, cap: 24, interval: 8 });
    expect(rules(11)).toEqual({ target: 11, cap: 20, interval: 6 });
    expect(rules(25).cap).toBe(30);
    expect(rules(30).cap).toBe(30);
  });
  it('rejects targets outside 7..30', () => {
    expect(() => rules(6)).toThrow(RangeError);
    expect(() => rules(31)).toThrow(RangeError);
    expect(() => rules(20.5)).toThrow(RangeError);
  });
  it('rejects the wrong number of players', () => {
    expect(() => replay({ ...doubles, players: [['A'], ['C', 'D']] }, [])).toThrow(RangeError);
  });
});

describe('winning a game', () => {
  it('ends at 21–19', () => {
    const s = play(doubles, 'AB'.repeat(19) + 'AA');
    expect(s.completed).toEqual([{ score: [21, 19], winner: 0 }]);
    expect(s.gameNumber).toBe(2);
    expect(s.score).toEqual([0, 0]);
  });
  it('needs a 2-point lead: 21–20 continues, 22–20 ends', () => {
    expect(play(doubles, 'AB'.repeat(20) + 'A').completed).toEqual([]);
    expect(play(doubles, 'AB'.repeat(20) + 'AA').completed[0]?.score).toEqual([22, 20]);
  });
  it('caps at 30: 30–29 ends the game', () => {
    const s = play(doubles, 'AB'.repeat(29) + 'A');
    expect(s.completed[0]).toEqual({ score: [30, 29], winner: 0 });
  });
  it('uses the custom target and its cap (15 → 24)', () => {
    const cfg = { ...doubles, target: 15 };
    expect(play(cfg, 'A'.repeat(15)).completed[0]?.score).toEqual([15, 0]);
    expect(play(cfg, 'AB'.repeat(23) + 'B').completed[0]).toEqual({ score: [23, 24], winner: 1 });
  });
  it('gives the next game’s first serve to the game winner', () => {
    const s = play({ ...doubles, firstServer: 0 }, 'B'.repeat(21));
    expect(s.server.team).toBe(1);
    expect(s.server.court).toBe('right');
  });
});

describe('interval and change of ends', () => {
  it('flags the interval at 11 without changing ends in game 1', () => {
    const s = play(doubles, 'A'.repeat(11));
    expect(s.last).toMatchObject({ interval: true, changedEnds: false });
    expect(s.endsSwapped).toBe(false);
  });
  it('changes ends after each game and at 11 in game 3, then finishes the match', () => {
    let s = play(doubles, 'A'.repeat(21));
    expect(s.endsSwapped).toBe(true);
    s = play(doubles, 'A'.repeat(21) + 'B'.repeat(21));
    expect(s.endsSwapped).toBe(false);
    s = play(doubles, 'A'.repeat(21) + 'B'.repeat(21) + 'A'.repeat(11));
    expect(s.last).toMatchObject({ interval: true, changedEnds: true });
    expect(s.endsSwapped).toBe(true);
    s = play(doubles, 'A'.repeat(21) + 'B'.repeat(21) + 'A'.repeat(21));
    expect(s.status).toBe('done');
    expect(s.winner).toBe(0);
    expect(s.games).toEqual([2, 1]);
    expect(s.score).toEqual([21, 0]);
  });
  it('a one-game match changes ends at the midpoint', () => {
    const s = play({ ...doubles, games: 1, target: 15 }, 'A'.repeat(8));
    expect(s.last).toMatchObject({ interval: true, changedEnds: true });
    expect(play({ ...doubles, games: 1, target: 15 }, 'A'.repeat(15)).status).toBe('done');
  });
  it('the interval needs the leader to reach it first (11–10 then 11–11 is not an interval)', () => {
    const s = play(doubles, 'AB'.repeat(10) + 'B' + 'A');
    expect(s.score).toEqual([11, 11]);
    expect(s.last?.interval).toBe(false);
  });
});

describe('doubles serving (BWF rules, worked sequence)', () => {
  const steps: [string, string, 'right' | 'left', string][] = [
    // rally, server, server's court, receiver
    ['', 'A', 'right', 'C'],
    ['A', 'A', 'left', 'D'], // serving side wins: A and B switch, A serves again
    ['B', 'D', 'left', 'A'], // receiving side wins: nobody moves, D (in left at 1) serves
    ['B', 'D', 'right', 'B'], // D and C switch, D serves from right
    ['A', 'B', 'right', 'D'], // service over to A/B at 2: B is in the right court
    ['A', 'B', 'left', 'C'],
  ];
  it.each(steps.map((s, i) => [i, ...s] as const))('step %i', (i) => {
    const seq = steps.slice(0, i + 1).map((s) => s[0]).join('');
    const s = play(doubles, seq);
    const [, server, court, receiver] = steps[i]!;
    expect(s.server).toMatchObject({ player: server, court });
    expect(s.receiver).toMatchObject({ player: receiver, court });
  });
  it('flags service over', () => {
    expect(play(doubles, 'AB').last?.serviceOver).toBe(true);
    expect(play(doubles, 'AA').last?.serviceOver).toBe(false);
  });
});

describe('singles serving', () => {
  it('both players stand in the court matching the server’s score', () => {
    let s = play(singles, '');
    expect(s.server).toMatchObject({ player: 'X', court: 'right' });
    expect(s.positions).toEqual([['X', ''], ['Y', '']]);
    s = play(singles, 'A');
    expect(s.server).toMatchObject({ player: 'X', court: 'left' });
    expect(s.positions).toEqual([['', 'X'], ['', 'Y']]);
    s = play(singles, 'AB');
    expect(s.server).toMatchObject({ player: 'Y', court: 'left' });
    s = play(singles, 'ABB');
    expect(s.server).toMatchObject({ player: 'Y', court: 'right' });
    expect(s.receiver).toMatchObject({ player: 'X', court: 'right' });
  });
});

describe('undo', () => {
  it('cancels the targeted point', () => {
    const ev: MatchEvent[] = [...rallies('AA'), { seq: 3, type: 'undo', target: 2 }];
    const s = replay(doubles, ev);
    expect(s.score).toEqual([1, 0]);
    expect(s.server).toMatchObject({ player: 'A', court: 'left' });
  });
  it('is idempotent when two phones undo the same rally', () => {
    const ev: MatchEvent[] = [
      ...rallies('AAA'),
      { seq: 4, type: 'undo', target: 3 },
      { seq: 5, type: 'undo', target: 3 },
    ];
    expect(replay(doubles, ev).score).toEqual([2, 0]);
  });
  it('reopens a finished game', () => {
    const ev: MatchEvent[] = [...rallies('A'.repeat(21)), { seq: 22, type: 'undo', target: 21 }];
    const s = replay(doubles, ev);
    expect(s.gameNumber).toBe(1);
    expect(s.score).toEqual([20, 0]);
    expect(s.games).toEqual([0, 0]);
    expect(s.endsSwapped).toBe(false);
  });
  it('ignores undo of an unknown seq', () => {
    const ev: MatchEvent[] = [...rallies('A'), { seq: 2, type: 'undo', target: 99 }];
    expect(replay(doubles, ev).score).toEqual([1, 0]);
  });
  it('undoTarget names the last point still counting', () => {
    const ev: MatchEvent[] = [...rallies('AB'), { seq: 3, type: 'undo', target: 2 }];
    expect(undoTarget(ev)).toBe(1);
    expect(undoTarget([])).toBeNull();
  });
});

describe('state flags', () => {
  it('game point, match point and deuce', () => {
    expect(play(doubles, 'AB'.repeat(19) + 'A').gamePoint).toEqual([0]);
    expect(play(doubles, 'AB'.repeat(19) + 'A').matchPoint).toEqual([]);
    const at2929 = play(doubles, 'AB'.repeat(29));
    expect(at2929.gamePoint).toEqual([0, 1]);
    expect(at2929.deuce).toBe(true);
    expect(play(doubles, 'A'.repeat(21) + 'A'.repeat(20)).matchPoint).toEqual([0]);
  });
});

describe('robustness', () => {
  it('replays events in seq order whatever order they arrive in', () => {
    const ev = rallies('AABBA');
    expect(replay(doubles, [...ev].reverse())).toEqual(replay(doubles, ev));
  });
  it('ignores points after the match is over', () => {
    const s = play({ ...doubles, games: 1 }, 'A'.repeat(21) + 'BBB');
    expect(s.status).toBe('done');
    expect(s.score).toEqual([21, 0]);
    expect(s.rallies).toBe(21);
  });
  it('effectivePoints drops undone points', () => {
    expect(effectivePoints([...rallies('AB'), { seq: 3, type: 'undo', target: 1 }])).toEqual([{ seq: 2, team: 1 }]);
  });
});
