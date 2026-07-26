import {
  evaluateMatch,
  gameWinner,
  isGameComplete,
  totalPoints,
} from '../badminton-scoring';

describe('gameWinner', () => {
  it('needs at least 21 points', () => {
    expect(gameWinner(20, 15)).toBe(0);
    expect(gameWinner(21, 15)).toBe(1);
  });

  it('requires win by 2', () => {
    expect(gameWinner(21, 20)).toBe(0);
    expect(gameWinner(22, 20)).toBe(1);
    expect(gameWinner(20, 22)).toBe(2);
  });

  it('caps at 30 (win by 1 allowed at cap)', () => {
    expect(gameWinner(29, 29)).toBe(0);
    expect(gameWinner(30, 29)).toBe(1);
    expect(gameWinner(29, 30)).toBe(2);
  });

  it('rejects negatives', () => {
    expect(gameWinner(-1, 21)).toBe(0);
  });

  it('isGameComplete mirrors gameWinner', () => {
    expect(isGameComplete(21, 10)).toBe(true);
    expect(isGameComplete(21, 20)).toBe(false);
  });
});

describe('evaluateMatch (best of 3)', () => {
  it('team A wins 2-0', () => {
    const r = evaluateMatch([
      { teamAScore: 21, teamBScore: 10 },
      { teamAScore: 21, teamBScore: 18 },
    ]);
    expect(r.winner).toBe(1);
    expect(r.gamesWonByA).toBe(2);
    expect(r.complete).toBe(true);
  });

  it('team B wins 2-1', () => {
    const r = evaluateMatch([
      { teamAScore: 21, teamBScore: 15 },
      { teamAScore: 18, teamBScore: 21 },
      { teamAScore: 19, teamBScore: 21 },
    ]);
    expect(r.winner).toBe(2);
    expect(r.gamesWonByB).toBe(2);
  });

  it('not complete after a single game', () => {
    const r = evaluateMatch([{ teamAScore: 21, teamBScore: 15 }]);
    expect(r.winner).toBe(0);
    expect(r.complete).toBe(false);
  });

  it('ignores incomplete games', () => {
    const r = evaluateMatch([
      { teamAScore: 21, teamBScore: 15 },
      { teamAScore: 20, teamBScore: 19 }, // not finished
    ]);
    expect(r.gamesWonByA).toBe(1);
    expect(r.gamesWonByB).toBe(0);
    expect(r.complete).toBe(false);
  });

  it('supports best-of-1', () => {
    const r = evaluateMatch([{ teamAScore: 21, teamBScore: 15 }], 1);
    expect(r.winner).toBe(1);
    expect(r.complete).toBe(true);
  });
});

describe('totalPoints', () => {
  it('sums points per team', () => {
    const t = totalPoints([
      { teamAScore: 21, teamBScore: 10 },
      { teamAScore: 18, teamBScore: 21 },
    ]);
    expect(t.teamA).toBe(39);
    expect(t.teamB).toBe(31);
  });
});
