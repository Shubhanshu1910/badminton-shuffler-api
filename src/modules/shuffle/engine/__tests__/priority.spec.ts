import { orderByPriority } from '../priority';
import { DEFAULT_MATCHMAKING_CONFIG } from '../engine.types';
import { seededRng } from '../rng';
import { makePlayers } from './helpers';

const config = DEFAULT_MATCHMAKING_CONFIG;

describe('orderByPriority — fair resting', () => {
  it('prioritises players who rested last round', () => {
    // p1 rested (consecutiveRests=1), everyone else just played.
    const players = makePlayers(4, (i) =>
      i === 0
        ? { consecutiveRests: 1, gamesPlayed: 2 }
        : { consecutiveRests: 0, gamesPlayed: 3 },
    );
    const ordered = orderByPriority(players, config, seededRng(1));
    expect(ordered[0].id).toBe('p1');
  });

  it('prioritises players with fewer games played', () => {
    const players = makePlayers(4, (i) => ({ gamesPlayed: i }));
    // p1 has 0 games, p4 has 3 games -> p1 first, p4 last.
    const ordered = orderByPriority(players, config, seededRng(2));
    expect(ordered[0].id).toBe('p1');
    expect(ordered[ordered.length - 1].id).toBe('p4');
  });

  it('escalates priority with consecutive rests to avoid repeat benching', () => {
    // p1 has rested 3 rounds straight; must outrank a 1-round rester even with
    // more games played.
    const players = makePlayers(3, (i) => {
      if (i === 0) return { consecutiveRests: 3, gamesPlayed: 5 };
      if (i === 1) return { consecutiveRests: 1, gamesPlayed: 4 };
      return { consecutiveRests: 0, gamesPlayed: 6 };
    });
    const ordered = orderByPriority(players, config, seededRng(3));
    expect(ordered[0].id).toBe('p1');
  });

  it('excludes RESTING and LEFT players entirely', () => {
    const players = makePlayers(4, (i) => {
      if (i === 0) return { availability: 'RESTING' };
      if (i === 1) return { availability: 'LEFT' };
      return {};
    });
    const ordered = orderByPriority(players, config, seededRng(4));
    const ids = ordered.map((p) => p.id);
    expect(ids).not.toContain('p1');
    expect(ids).not.toContain('p2');
    expect(ids).toHaveLength(2);
  });
});
