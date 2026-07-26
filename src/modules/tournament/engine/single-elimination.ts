import {
  GeneratedMatch,
  GeneratedTournament,
  TournamentEntrant,
} from './tournament.types';

/** Smallest power of two >= n. */
function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/**
 * Standard seeding order for a bracket of `size` (power of two). Returns 1-based
 * seed positions arranged so that seed 1 and seed 2 can only meet in the final,
 * top seeds meet lowest seeds first, etc. e.g. size 4 -> [1,4,3,2].
 */
function seedOrder(size: number): number[] {
  let rounds = [1, 2];
  while (rounds.length < size) {
    const next: number[] = [];
    const sum = rounds.length * 2 + 1;
    for (const r of rounds) {
      next.push(r);
      next.push(sum - r);
    }
    rounds = next;
  }
  return rounds;
}

/**
 * Generate a single-elimination bracket. Handles any entrant count by padding
 * to the next power of two with BYEs. Entrants are assumed to be in seed order
 * (index 0 = top seed); a BYE is given to the strongest seeds first, so seed 1
 * auto-advances when the field isn't a power of two.
 *
 * Example: 5 entrants -> 8-slot bracket. 3 first-round matches involve BYEs
 * (seeds 1,2,3 advance automatically), so round 1 has: [1 vs BYE], [4 vs 5],
 * [3 vs BYE], [2 vs BYE] laid out by standard seeding.
 */
export function generateSingleElimination(
  entrants: TournamentEntrant[],
): GeneratedTournament {
  const n = entrants.length;
  if (n < 2) {
    return { format: 'SINGLE_ELIMINATION', rounds: 0, matches: [] };
  }

  const size = nextPowerOfTwo(n);
  const totalRounds = Math.log2(size);
  const order = seedOrder(size); // 1-based seed at each bracket slot

  // Map slot -> entrant (or null for BYE) using seed order.
  const slots: (TournamentEntrant | null)[] = order.map((seed) =>
    seed <= n ? entrants[seed - 1] : null,
  );

  const matches: GeneratedMatch[] = [];

  // Build round 1 from adjacent slot pairs.
  const round1Count = size / 2;
  // Track, per round, the list of match keys so we can wire nextMatchKey.
  const roundKeys: string[][] = [];

  const r1keys: string[] = [];
  for (let i = 0; i < round1Count; i++) {
    const a = slots[i * 2];
    const b = slots[i * 2 + 1];
    const key = `R1-M${i + 1}`;
    r1keys.push(key);

    // Determine BYE: exactly one side present -> auto-advance.
    let byeWinnerId: string | null = null;
    if (a && !b) byeWinnerId = a.id;
    else if (b && !a) byeWinnerId = b.id;

    matches.push({
      key,
      round: 1,
      position: i + 1,
      participantAId: a?.id ?? null,
      participantBId: b?.id ?? null,
      nextMatchKey: null,
      nextSlot: null,
      byeWinnerId,
    });
  }
  roundKeys.push(r1keys);

  // Build subsequent rounds.
  for (let r = 2; r <= totalRounds; r++) {
    const count = size / Math.pow(2, r);
    const keys: string[] = [];
    for (let i = 0; i < count; i++) {
      const key = `R${r}-M${i + 1}`;
      keys.push(key);
      matches.push({
        key,
        round: r,
        position: i + 1,
        participantAId: null,
        participantBId: null,
        nextMatchKey: null,
        nextSlot: null,
        byeWinnerId: null,
      });
    }
    roundKeys.push(keys);
  }

  // Wire each match to its parent (next round). Match i in round r feeds
  // match floor(i/2) in round r+1, filling slot A (even i) or B (odd i).
  for (let r = 0; r < roundKeys.length - 1; r++) {
    const cur = roundKeys[r];
    const next = roundKeys[r + 1];
    for (let i = 0; i < cur.length; i++) {
      const match = matches.find((m) => m.key === cur[i])!;
      match.nextMatchKey = next[Math.floor(i / 2)];
      match.nextSlot = i % 2 === 0 ? 'A' : 'B';
    }
  }

  return {
    format: 'SINGLE_ELIMINATION',
    rounds: totalRounds,
    matches,
  };
}
