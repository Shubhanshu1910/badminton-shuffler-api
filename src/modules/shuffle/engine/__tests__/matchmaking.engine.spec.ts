import { generateRound } from '../matchmaking.engine';
import {
  EnginePlayer,
  EngineRound,
  ShuffleOptions,
  slotsPerCourt,
} from '../engine.types';
import { seededRng } from '../rng';
import { makePlayers, playingIds } from './helpers';

function opts(partial: Partial<ShuffleOptions> = {}): ShuffleOptions {
  return {
    gameMode: 'DOUBLES',
    teamMode: 'RANDOM',
    skillMode: 'NONE',
    rng: seededRng(42),
    ...partial,
  };
}

/** Structural invariants every generated round must satisfy. */
function assertRoundValid(round: EngineRound, mode: 'SINGLES' | 'DOUBLES') {
  const perCourt = slotsPerCourt(mode);
  const perTeam = perCourt / 2;
  const seen = new Set<string>();

  for (const m of round.matches) {
    expect(m.teamA).toHaveLength(perTeam);
    expect(m.teamB).toHaveLength(perTeam);
    expect(m.players).toHaveLength(perCourt);

    // No player appears twice within a match.
    for (const id of m.players) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
    // teamA and teamB are disjoint and together equal players.
    expect(new Set([...m.teamA, ...m.teamB]).size).toBe(perCourt);
  }

  // No player is both playing and waiting.
  for (const id of round.waitingPlayers) {
    expect(seen.has(id)).toBe(false);
  }
}

describe('generateRound — game modes and player counts', () => {
  it('SINGLES with 5 players and 2 courts: 4 play (2 matches of 1v1), 1 rests', () => {
    const round = generateRound(makePlayers(5), 2, 1, opts({ gameMode: 'SINGLES' }));
    expect(round.matches).toHaveLength(2);
    expect(playingIds(round.matches)).toHaveLength(4);
    expect(round.waitingPlayers).toHaveLength(1);
    assertRoundValid(round, 'SINGLES');
  });

  it('DOUBLES with 5 players and 1 court: 4 play, 1 rests', () => {
    const round = generateRound(makePlayers(5), 1, 1, opts());
    expect(round.matches).toHaveLength(1);
    expect(round.waitingPlayers).toHaveLength(1);
    assertRoundValid(round, 'DOUBLES');
  });

  it('DOUBLES with 7 players and 2 courts: 4 play, 3 rest', () => {
    const round = generateRound(makePlayers(7), 2, 1, opts());
    expect(round.matches).toHaveLength(1);
    expect(round.waitingPlayers).toHaveLength(3);
    assertRoundValid(round, 'DOUBLES');
  });

  it('DOUBLES with 8 players and 2 courts: 8 play, 0 rest', () => {
    const round = generateRound(makePlayers(8), 2, 1, opts());
    expect(round.matches).toHaveLength(2);
    expect(round.waitingPlayers).toHaveLength(0);
    assertRoundValid(round, 'DOUBLES');
  });

  it('DOUBLES with 10 players and 2 courts: 8 play, 2 rest', () => {
    const round = generateRound(makePlayers(10), 2, 1, opts());
    expect(round.matches).toHaveLength(2);
    expect(round.waitingPlayers).toHaveLength(2);
    assertRoundValid(round, 'DOUBLES');
  });

  it('DOUBLES with 11 players and 3 courts: 8 play, 3 rest', () => {
    const round = generateRound(makePlayers(11), 3, 1, opts());
    expect(round.matches).toHaveLength(2);
    expect(round.waitingPlayers).toHaveLength(3);
    assertRoundValid(round, 'DOUBLES');
  });

  it('DOUBLES with 13 players and 3 courts: 12 play, 1 rest', () => {
    const round = generateRound(makePlayers(13), 3, 1, opts());
    expect(round.matches).toHaveLength(3);
    expect(round.waitingPlayers).toHaveLength(1);
    assertRoundValid(round, 'DOUBLES');
  });

  describe('edge cases never throw and lose nobody', () => {
    it.each([0, 1, 2, 3])('DOUBLES with %i players', (n) => {
      const round = generateRound(makePlayers(n), 2, 1, opts());
      const accounted =
        playingIds(round.matches).length + round.waitingPlayers.length;
      expect(accounted).toBe(n);
      assertRoundValid(round, 'DOUBLES');
    });

    it('1 singles player rests, no match', () => {
      const round = generateRound(makePlayers(1), 1, 1, opts({ gameMode: 'SINGLES' }));
      expect(round.matches).toHaveLength(0);
      expect(round.waitingPlayers).toHaveLength(1);
    });
  });
});

describe('generateRound — availability', () => {
  it('excludes RESTING and LEFT players from play', () => {
    const players = makePlayers(6, (i) => {
      if (i === 0) return { availability: 'RESTING' };
      if (i === 1) return { availability: 'LEFT' };
      return {};
    });
    const round = generateRound(players, 2, 1, opts());
    const all = [...playingIds(round.matches), ...round.waitingPlayers];
    expect(all).not.toContain('p1'); // resting
    expect(all).not.toContain('p2'); // left
    // 4 available players -> exactly one full doubles court.
    expect(round.matches).toHaveLength(1);
  });
});

describe('generateRound — fairness over many rounds', () => {
  /**
   * Simulate a full session: after each round, players who played get
   * gamesPlayed++ and consecutiveRests=0; resters get consecutiveRests++ and
   * gamesWaited++. Verify playing time stays balanced and benching rotates.
   */
  function simulate(
    playerCount: number,
    courts: number,
    rounds: number,
    mode: 'SINGLES' | 'DOUBLES',
  ) {
    let players = makePlayers(playerCount);
    const rng = seededRng(7);

    for (let r = 1; r <= rounds; r++) {
      const round = generateRound(players, courts, r, {
        gameMode: mode,
        teamMode: 'RANDOM',
        skillMode: 'NONE',
        rng,
      });

      const playing = new Set(playingIds(round.matches));

      players = players.map((p) => {
        if (playing.has(p.id)) {
          return {
            ...p,
            gamesPlayed: p.gamesPlayed + 1,
            consecutiveRests: 0,
            lastRoundPlayed: r,
          };
        }
        return {
          ...p,
          gamesWaited: p.gamesWaited + 1,
          consecutiveRests: p.consecutiveRests + 1,
        };
      });
    }

    return players;
  }

  it('keeps playing time within 1 game across 40 rounds (10 players, 2 courts)', () => {
    const players = simulate(10, 2, 40, 'DOUBLES');
    const games = players.map((p) => p.gamesPlayed);
    const spread = Math.max(...games) - Math.min(...games);
    expect(spread).toBeLessThanOrEqual(1);
  });

  it('never benches a player for many consecutive rounds (11 players, 3 courts)', () => {
    // Track the worst consecutive-rest streak seen at any point.
    let players = makePlayers(11);
    const rng = seededRng(99);
    let worstStreak = 0;

    for (let r = 1; r <= 60; r++) {
      const round = generateRound(players, 3, r, {
        gameMode: 'DOUBLES',
        teamMode: 'RANDOM',
        skillMode: 'NONE',
        rng,
      });
      const playing = new Set(playingIds(round.matches));
      players = players.map((p) => {
        if (playing.has(p.id)) {
          return { ...p, gamesPlayed: p.gamesPlayed + 1, consecutiveRests: 0, lastRoundPlayed: r };
        }
        const next = { ...p, gamesWaited: p.gamesWaited + 1, consecutiveRests: p.consecutiveRests + 1 };
        worstStreak = Math.max(worstStreak, next.consecutiveRests);
        return next;
      });
    }

    // With 11 players and 8 seats, ~3 rest each round; nobody should be stuck
    // resting for many rounds in a row.
    expect(worstStreak).toBeLessThanOrEqual(3);
  });

  it('repeatedly generating rounds reduces repeated partnerships vs naive', () => {
    // Track partner pairings over a session and assert variety: no pair should
    // partner an outsized number of times relative to a fair baseline.
    let players = makePlayers(8);
    const rng = seededRng(123);
    const partnerCounts: Record<string, number> = {};

    for (let r = 1; r <= 20; r++) {
      const round = generateRound(players, 2, r, {
        gameMode: 'DOUBLES',
        teamMode: 'RANDOM',
        skillMode: 'NONE',
        rng,
      });

      for (const m of round.matches) {
        for (const team of [m.teamA, m.teamB]) {
          const key = [...team].sort().join('-');
          partnerCounts[key] = (partnerCounts[key] ?? 0) + 1;
        }
      }

      // Feed partner history back so the engine can avoid repeats.
      players = players.map((p) => {
        const newPartners = { ...p.partnerHistory };
        for (const m of round.matches) {
          for (const team of [m.teamA, m.teamB]) {
            if (team.includes(p.id)) {
              for (const other of team) {
                if (other !== p.id) {
                  newPartners[other] = (newPartners[other] ?? 0) + 1;
                }
              }
            }
          }
        }
        const played = round.matches.some((m) => m.players.includes(p.id));
        return {
          ...p,
          partnerHistory: newPartners,
          gamesPlayed: played ? p.gamesPlayed + 1 : p.gamesPlayed,
          consecutiveRests: played ? 0 : p.consecutiveRests + 1,
          lastRoundPlayed: played ? r : p.lastRoundPlayed,
        };
      });
    }

    const maxRepeat = Math.max(...Object.values(partnerCounts));
    // 20 rounds x 2 courts = 40 partnerships across 28 possible pairs.
    // A fair spread keeps any single pair well below monopolising.
    expect(maxRepeat).toBeLessThanOrEqual(6);
  });
});

describe('generateRound — manual team mode', () => {
  it('places supplied teams on courts and rests the rest', () => {
    const players = makePlayers(6);
    const round = generateRound(players, 2, 1, {
      gameMode: 'DOUBLES',
      teamMode: 'MANUAL',
      manualMatches: [{ teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }],
    });
    expect(round.matches).toHaveLength(1);
    expect(round.matches[0].teamA).toEqual(['p1', 'p2']);
    expect(round.matches[0].teamB).toEqual(['p3', 'p4']);
    expect(round.waitingPlayers.sort()).toEqual(['p5', 'p6']);
  });

  it('rejects a player selected twice', () => {
    const players = makePlayers(6);
    expect(() =>
      generateRound(players, 2, 1, {
        gameMode: 'DOUBLES',
        teamMode: 'MANUAL',
        manualMatches: [{ teamA: ['p1', 'p1'], teamB: ['p3', 'p4'] }],
      }),
    ).toThrow(/more than once/);
  });

  it('rejects an unavailable player', () => {
    const players = makePlayers(6, (i) => (i === 0 ? { availability: 'RESTING' } : {}));
    expect(() =>
      generateRound(players, 2, 1, {
        gameMode: 'DOUBLES',
        teamMode: 'MANUAL',
        manualMatches: [{ teamA: ['p1', 'p2'], teamB: ['p3', 'p4'] }],
      }),
    ).toThrow(/not available/);
  });

  it('rejects wrong team size for the mode', () => {
    const players = makePlayers(6);
    expect(() =>
      generateRound(players, 2, 1, {
        gameMode: 'DOUBLES',
        teamMode: 'MANUAL',
        manualMatches: [{ teamA: ['p1'], teamB: ['p3', 'p4'] }],
      }),
    ).toThrow(/player\(s\) per team/);
  });
});

describe('generateRound — skill modes', () => {
  it('BALANCED tends to equalise team strength', () => {
    // 4 players: strengths 4,4,1,1. Balanced should pair a strong with a weak.
    const players = makePlayers(4, (i) => ({
      skillLevel: i < 2 ? 4 : 1,
    }));
    const round = generateRound(players, 1, 1, {
      gameMode: 'DOUBLES',
      teamMode: 'RANDOM',
      skillMode: 'BALANCED',
      rng: seededRng(1),
    });
    const strength = (ids: string[]) =>
      ids.reduce((s, id) => s + (players.find((p) => p.id === id)!.skillLevel ?? 0), 0);
    const m = round.matches[0];
    // Each team should sum to 5 (one 4 + one 1), not 8 vs 2.
    expect(strength(m.teamA)).toBe(5);
    expect(strength(m.teamB)).toBe(5);
  });

  it('NONE ignores skill entirely (no crash with mixed/null skills)', () => {
    const players = makePlayers(8, (i) => ({
      skillLevel: i % 2 === 0 ? 4 : null,
    }));
    const round = generateRound(players, 2, 1, {
      gameMode: 'DOUBLES',
      teamMode: 'RANDOM',
      skillMode: 'NONE',
      rng: seededRng(5),
    });
    expect(round.matches).toHaveLength(2);
    assertRoundValid(round, 'DOUBLES');
  });

  it('SIMILAR groups players of similar level onto the same court', () => {
    // 8 players: 4 experts (4) and 4 beginners (1). SIMILAR groups similar
    // levels onto the same court, so each court should be internally uniform.
    const players = makePlayers(8, (i) => ({
      skillLevel: i < 4 ? 4 : 1,
    }));
    const round = generateRound(players, 2, 1, {
      gameMode: 'DOUBLES',
      teamMode: 'RANDOM',
      skillMode: 'SIMILAR',
      rng: seededRng(11),
    });

    const spread = (ids: string[]) => {
      const lv = ids.map(
        (id) => players.find((p) => p.id === id)!.skillLevel as number,
      );
      return Math.max(...lv) - Math.min(...lv);
    };
    // Both courts should be perfectly uniform (all experts / all beginners).
    const spreads = round.matches.map((m) => spread(m.players));
    expect(Math.max(...spreads)).toBe(0);
  });
});
