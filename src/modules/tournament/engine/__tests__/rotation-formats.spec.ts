import {
  generateAmericano,
  generateKingOfTheCourtInitial,
} from '../rotation-formats';
import { TournamentEntrant } from '../tournament.types';

function entrants(n: number): TournamentEntrant[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    label: `Player ${i + 1}`,
  }));
}

describe('generateAmericano', () => {
  it('produces 2v2 matches with 4 distinct players each', () => {
    const s = generateAmericano(entrants(4), 3);
    expect(s.rounds).toBe(3);
    for (const m of s.matches) {
      const all = [...m.teamA.playerIds, ...m.teamB.playerIds];
      expect(all).toHaveLength(4);
      expect(new Set(all).size).toBe(4);
    }
  });

  it('8 players -> 2 courts per round, nobody rests', () => {
    const s = generateAmericano(entrants(8), 5);
    const round1 = s.matches.filter((m) => m.round === 1);
    expect(round1).toHaveLength(2);
    expect(s.restingByRound[1] ?? []).toHaveLength(0);
  });

  it('rotates partners across rounds (variety)', () => {
    const s = generateAmericano(entrants(8), 4);
    // Collect partner pairs for player p2 across rounds.
    const partners = new Set<string>();
    for (const m of s.matches) {
      for (const team of [m.teamA, m.teamB]) {
        if (team.playerIds.includes('p2')) {
          for (const id of team.playerIds) {
            if (id !== 'p2') partners.add(id);
          }
        }
      }
    }
    // Over 4 rounds p2 should partner with more than one other player.
    expect(partners.size).toBeGreaterThan(1);
  });

  it('6 players -> 1 court plays, 2 rest each round', () => {
    const s = generateAmericano(entrants(6), 3);
    const r1 = s.matches.filter((m) => m.round === 1);
    expect(r1).toHaveLength(1); // floor(6/4) = 1 court
    expect(s.restingByRound[1]).toHaveLength(2);
  });

  it('fewer than 4 players yields no matches', () => {
    expect(generateAmericano(entrants(3)).matches).toHaveLength(0);
  });
});

describe('generateKingOfTheCourtInitial', () => {
  it('seeds pairs onto courts (4 players per court)', () => {
    const s = generateKingOfTheCourtInitial(entrants(8));
    expect(s.matches).toHaveLength(2);
    expect(s.matches[0].teamA.playerIds).toEqual(['p1', 'p2']);
    expect(s.matches[0].teamB.playerIds).toEqual(['p3', 'p4']);
    expect(s.matches[1].teamA.playerIds).toEqual(['p5', 'p6']);
  });

  it('records resting players when not a multiple of 4', () => {
    const s = generateKingOfTheCourtInitial(entrants(10));
    expect(s.matches).toHaveLength(2); // 8 play
    expect(s.restingByRound[1]).toEqual(['p9', 'p10']);
  });

  it('fewer than 4 players yields no matches', () => {
    expect(generateKingOfTheCourtInitial(entrants(2)).matches).toHaveLength(0);
  });
});
