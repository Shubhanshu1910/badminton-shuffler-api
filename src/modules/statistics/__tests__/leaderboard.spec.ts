import { StatisticsService } from '../services/statistics.service';
import { StatisticsRepository } from '../repositories/statistics.repository';

/**
 * Test the leaderboard ranking + tie-breaking through the service, with a
 * hand-rolled fake repository (no Prisma / DB needed).
 */
function makeService(rows: any[]): StatisticsService {
  const repo = {
    getSession: async () => ({ id: 's1' }),
    getSessionPlayerStats: async () => rows,
  } as unknown as StatisticsRepository;
  return new StatisticsService(repo);
}

function sp(overrides: Partial<any>): any {
  return {
    playerId: overrides.playerId ?? 'p',
    matchesPlayed: 0,
    matchesWon: 0,
    matchesLost: 0,
    gamesWon: 0,
    gamesLost: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    roundsRested: 0,
    currentStreak: 0,
    longestStreak: 0,
    player: { name: overrides.playerId ?? 'p' },
    ...overrides,
    player_name: undefined,
  };
}

describe('leaderboard ranking', () => {
  it('ranks by wins descending by default', async () => {
    const service = makeService([
      sp({ playerId: 'A', matchesPlayed: 8, matchesWon: 6 }),
      sp({ playerId: 'B', matchesPlayed: 8, matchesWon: 5 }),
      sp({ playerId: 'C', matchesPlayed: 8, matchesWon: 7 }),
    ]);
    const board = await service.getLeaderboard('s1', 'wins', 'desc');
    expect(board.map((r) => r.playerId)).toEqual(['C', 'A', 'B']);
    expect(board[0].rank).toBe(1);
    expect(board[2].rank).toBe(3);
  });

  it('computes win percentage and ranks by it', async () => {
    const service = makeService([
      sp({ playerId: 'A', matchesPlayed: 10, matchesWon: 6 }), // 60%
      sp({ playerId: 'B', matchesPlayed: 4, matchesWon: 3 }), // 75%
    ]);
    const board = await service.getLeaderboard('s1', 'winPct', 'desc');
    expect(board[0].playerId).toBe('B');
    expect(board[0].winPct).toBe(75);
    expect(board[1].winPct).toBe(60);
  });

  it('breaks win ties by win percentage then point diff', async () => {
    const service = makeService([
      // same wins; A has better pct (fewer played), B has better point diff
      sp({
        playerId: 'A',
        matchesPlayed: 5,
        matchesWon: 4,
        pointsFor: 100,
        pointsAgainst: 90,
      }),
      sp({
        playerId: 'B',
        matchesPlayed: 8,
        matchesWon: 4,
        pointsFor: 200,
        pointsAgainst: 100,
      }),
    ]);
    const board = await service.getLeaderboard('s1', 'wins', 'desc');
    // A wins the tie on higher win pct (80% vs 50%).
    expect(board[0].playerId).toBe('A');
  });

  it('ranks by points scored', async () => {
    const service = makeService([
      sp({ playerId: 'A', pointsFor: 120 }),
      sp({ playerId: 'B', pointsFor: 200 }),
    ]);
    const board = await service.getLeaderboard('s1', 'points', 'desc');
    expect(board[0].playerId).toBe('B');
  });

  it('handles zero games without dividing by zero', async () => {
    const service = makeService([sp({ playerId: 'A' })]);
    const board = await service.getLeaderboard('s1', 'winPct', 'desc');
    expect(board[0].winPct).toBe(0);
  });
});
