import { generateRound } from '../matchmaking.engine';
import { EngineMatch, ShuffleOptions } from '../engine.types';
import { seededRng } from '../rng';
import { makePlayers } from './helpers';

function opts(partial: Partial<ShuffleOptions> = {}): ShuffleOptions {
  return {
    gameMode: 'DOUBLES',
    teamMode: 'RANDOM',
    skillMode: 'NONE',
    rng: seededRng(42),
    ...partial,
  };
}

/**
 * Lock two players (by id, e.g. 'p1'/'p2') to each other as doubles partners.
 * Returns an override fn keyed by makePlayers' index i (id === `p${i + 1}`).
 */
function lock(a: string, b: string) {
  return (i: number): Record<string, unknown> => {
    const id = `p${i + 1}`;
    if (id === a) return { lockedPartnerId: b };
    if (id === b) return { lockedPartnerId: a };
    return {};
  };
}

/** The match (if any) containing a given player id. */
function matchOf(matches: EngineMatch[], id: string): EngineMatch | undefined {
  return matches.find((m) => m.players.includes(id));
}

/** True if both ids are on the same team of the same match. */
function sameTeam(matches: EngineMatch[], a: string, b: string): boolean {
  const m = matchOf(matches, a);
  if (!m) return false;
  return (
    (m.teamA.includes(a) && m.teamA.includes(b)) ||
    (m.teamB.includes(a) && m.teamB.includes(b))
  );
}

describe('generateRound — locked doubles partners', () => {
  it('keeps a locked pair on the same team', () => {
    // p1 & p2 are locked. Lock via overrides on a fresh 8-player pool.
    const players = makePlayers(8, lock('p1', 'p2'));
    const round = generateRound(players, 2, 1, opts());

    expect(sameTeam(round.matches, 'p1', 'p2')).toBe(true);
  });

  it('keeps multiple locked pairs together in the same round', () => {
    const players = makePlayers(8, (i) => {
      const withP1P2 = lock('p1', 'p2')(i);
      if (Object.keys(withP1P2).length) return withP1P2;
      return lock('p3', 'p4')(i);
    });
    const round = generateRound(players, 2, 1, opts());

    expect(sameTeam(round.matches, 'p1', 'p2')).toBe(true);
    expect(sameTeam(round.matches, 'p3', 'p4')).toBe(true);
  });

  it('never splits a pair across playing and waiting', () => {
    // 6 players, 2 courts but only 4 seats used -> 2 rest. A locked pair must
    // either both play or both rest, never one of each.
    const players = makePlayers(6, lock('p1', 'p2'));
    const round = generateRound(players, 2, 1, opts());

    const playing = new Set(round.matches.flatMap((m) => m.players));
    const p1Playing = playing.has('p1');
    const p2Playing = playing.has('p2');
    expect(p1Playing).toBe(p2Playing);
  });

  it('places a locked pair on the same court, together', () => {
    const players = makePlayers(8, lock('p1', 'p2'));
    const round = generateRound(players, 2, 1, opts());

    const m1 = matchOf(round.matches, 'p1');
    const m2 = matchOf(round.matches, 'p2');
    expect(m1).toBeDefined();
    expect(m1).toBe(m2); // same court/match
  });

  it('ignores a one-sided (non-mutual) lock without breaking the round', () => {
    // p1 points at p2 but p2 does not point back -> lock is ignored.
    const players = makePlayers(8, (i) =>
      i === 0 ? { lockedPartnerId: 'p2' } : {},
    );
    const round = generateRound(players, 2, 1, opts());

    // Still a valid full round; nobody is lost.
    const accounted =
      round.matches.flatMap((m) => m.players).length +
      round.waitingPlayers.length;
    expect(accounted).toBe(8);
    expect(round.matches).toHaveLength(2);
  });

  it('ignores a dangling lock whose partner is absent', () => {
    // p1 locked to a player not in the pool -> ignored.
    const players = makePlayers(4, (i) =>
      i === 0 ? { lockedPartnerId: 'ghost' } : {},
    );
    const round = generateRound(players, 1, 1, opts());
    expect(round.matches).toHaveLength(1);
    expect(round.matches[0].players).toHaveLength(4);
  });

  it('does not apply partner locks in SINGLES mode', () => {
    // Locks are meaningless in singles; generation must still work.
    const players = makePlayers(4, lock('p1', 'p2'));
    const round = generateRound(players, 2, 1, opts({ gameMode: 'SINGLES' }));
    expect(round.matches).toHaveLength(2);
    round.matches.forEach((m) => {
      expect(m.teamA).toHaveLength(1);
      expect(m.teamB).toHaveLength(1);
    });
  });

  it('respects locked pairs across many rounds (pair always together)', () => {
    let players = makePlayers(8, lock('p1', 'p2'));
    const rng = seededRng(7);

    for (let r = 1; r <= 15; r++) {
      const round = generateRound(players, 2, r, {
        gameMode: 'DOUBLES',
        teamMode: 'RANDOM',
        skillMode: 'NONE',
        rng,
      });

      // Whenever the pair plays, they must be on the same team.
      const playing = new Set(round.matches.flatMap((m) => m.players));
      if (playing.has('p1') || playing.has('p2')) {
        expect(sameTeam(round.matches, 'p1', 'p2')).toBe(true);
      }

      const played = new Set(round.matches.flatMap((m) => m.players));
      players = players.map((p) => {
        if (played.has(p.id)) {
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
  });
});
