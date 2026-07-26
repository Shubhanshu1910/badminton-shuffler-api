import { generateRoundRobin } from '../round-robin';
import { TournamentEntrant } from '../tournament.types';

function entrants(n: number): TournamentEntrant[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `e${i + 1}`,
    label: `Entrant ${i + 1}`,
  }));
}

function pairKey(a: string, b: string): string {
  return [a, b].sort().join('|');
}

describe('generateRoundRobin', () => {
  it('4 entrants -> everyone plays everyone once (6 matches, 3 rounds)', () => {
    const t = generateRoundRobin(entrants(4));
    expect(t.rounds).toBe(3);
    expect(t.matches).toHaveLength(6); // C(4,2)

    const pairs = new Set(
      t.matches.map((m) => pairKey(m.participantAId!, m.participantBId!)),
    );
    expect(pairs.size).toBe(6);
  });

  it('every pair appears exactly once for 6 entrants', () => {
    const n = 6;
    const t = generateRoundRobin(entrants(n));
    const expected = (n * (n - 1)) / 2;
    expect(t.matches).toHaveLength(expected);

    const seen = new Map<string, number>();
    for (const m of t.matches) {
      const k = pairKey(m.participantAId!, m.participantBId!);
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    expect(seen.size).toBe(expected);
    expect([...seen.values()].every((c) => c === 1)).toBe(true);
  });

  it('no entrant plays twice in the same round (5 entrants, odd)', () => {
    const t = generateRoundRobin(entrants(5));
    // C(5,2) = 10 matches, 5 rounds (odd -> one rests each round).
    expect(t.matches).toHaveLength(10);
    expect(t.rounds).toBe(5);

    const byRound = new Map<number, string[]>();
    for (const m of t.matches) {
      const list = byRound.get(m.round) ?? [];
      list.push(m.participantAId!, m.participantBId!);
      byRound.set(m.round, list);
    }
    for (const [, players] of byRound) {
      expect(new Set(players).size).toBe(players.length); // no dup in round
    }
  });

  it('does not create matches against the bye placeholder', () => {
    const t = generateRoundRobin(entrants(5));
    for (const m of t.matches) {
      expect(m.participantAId).not.toBeNull();
      expect(m.participantBId).not.toBeNull();
    }
  });

  it('handles fewer than 2 entrants gracefully', () => {
    expect(generateRoundRobin(entrants(1)).matches).toHaveLength(0);
    expect(generateRoundRobin([]).matches).toHaveLength(0);
  });
});
