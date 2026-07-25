import { generateSingleElimination } from '../single-elimination';
import { TournamentEntrant } from '../tournament.types';

function entrants(n: number): TournamentEntrant[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `e${i + 1}`,
    label: `Entrant ${i + 1}`,
  }));
}

describe('generateSingleElimination', () => {
  it('8 entrants -> 3 rounds, 7 matches, no BYEs', () => {
    const t = generateSingleElimination(entrants(8));
    expect(t.rounds).toBe(3);
    expect(t.matches).toHaveLength(7);
    const r1 = t.matches.filter((m) => m.round === 1);
    expect(r1).toHaveLength(4);
    expect(r1.every((m) => m.byeWinnerId === null)).toBe(true);
  });

  it('5 entrants -> 8-slot bracket with 3 BYEs', () => {
    const t = generateSingleElimination(entrants(5));
    expect(t.rounds).toBe(3);
    // 8-slot bracket total matches = 7.
    expect(t.matches).toHaveLength(7);
    const r1 = t.matches.filter((m) => m.round === 1);
    expect(r1).toHaveLength(4);
    // 8 - 5 = 3 byes in round 1.
    const byes = r1.filter((m) => m.byeWinnerId !== null);
    expect(byes).toHaveLength(3);
    // Exactly one real first-round match (both sides present).
    const real = r1.filter(
      (m) => m.participantAId && m.participantBId,
    );
    expect(real).toHaveLength(1);
  });

  it('7 entrants -> 8-slot bracket with 1 BYE (top seed)', () => {
    const t = generateSingleElimination(entrants(7));
    const r1 = t.matches.filter((m) => m.round === 1);
    const byes = r1.filter((m) => m.byeWinnerId !== null);
    expect(byes).toHaveLength(1);
    // The BYE should go to the top seed (e1).
    expect(byes[0].byeWinnerId).toBe('e1');
  });

  it('10 entrants -> 16-slot bracket, 4 rounds, 6 BYEs', () => {
    const t = generateSingleElimination(entrants(10));
    expect(t.rounds).toBe(4);
    expect(t.matches).toHaveLength(15);
    const r1 = t.matches.filter((m) => m.round === 1);
    expect(r1).toHaveLength(8);
    const byes = r1.filter((m) => m.byeWinnerId !== null);
    expect(byes).toHaveLength(6); // 16 - 10
  });

  it('wires winners forward to the correct parent + slot', () => {
    const t = generateSingleElimination(entrants(8));
    const r1 = t.matches.filter((m) => m.round === 1);
    const r2 = t.matches.filter((m) => m.round === 2);
    // Every round-1 match points at a round-2 match.
    for (const m of r1) {
      expect(m.nextMatchKey).not.toBeNull();
      expect(r2.some((x) => x.key === m.nextMatchKey)).toBe(true);
      expect(['A', 'B']).toContain(m.nextSlot);
    }
    // Two round-1 matches feed each round-2 match (one A, one B).
    for (const parent of r2) {
      const feeders = r1.filter((m) => m.nextMatchKey === parent.key);
      expect(feeders).toHaveLength(2);
      expect(feeders.map((f) => f.nextSlot).sort()).toEqual(['A', 'B']);
    }
    // The final has no next match.
    const final = t.matches.find((m) => m.round === 3)!;
    expect(final.nextMatchKey).toBeNull();
  });

  it('top and second seed are placed to meet only in the final', () => {
    const t = generateSingleElimination(entrants(8));
    const r1 = t.matches.filter((m) => m.round === 1).sort((a, b) => a.position - b.position);
    // Standard seeding: seed 1 is in the very first match.
    expect(r1[0].participantAId).toBe('e1');

    // Trace which final-half each seed's match feeds into. Seeds 1 and 2 must
    // land in opposite halves so they can only meet in the final.
    const find = (key: string | null) =>
      t.matches.find((m) => m.key === key) ?? null;
    const halfOf = (seedId: string): string => {
      let m = r1.find(
        (x) => x.participantAId === seedId || x.participantBId === seedId,
      )!;
      // Walk up to the semifinal (round = t.rounds - 1); its key = the half.
      while (m.round < t.rounds - 1 && m.nextMatchKey) {
        m = find(m.nextMatchKey)!;
      }
      return m.key;
    };
    expect(halfOf('e1')).not.toBe(halfOf('e2'));
  });

  it('handles fewer than 2 entrants gracefully', () => {
    expect(generateSingleElimination(entrants(1)).matches).toHaveLength(0);
    expect(generateSingleElimination([]).matches).toHaveLength(0);
  });
});
