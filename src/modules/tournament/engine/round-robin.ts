import {
  GeneratedMatch,
  GeneratedTournament,
  TournamentEntrant,
} from './tournament.types';

/**
 * Generate a round-robin schedule using the circle method, where every entrant
 * plays every other entrant exactly once. For an odd number of entrants a
 * "bye" placeholder is added so each round has one entrant resting.
 *
 * Rounds are balanced: each entrant plays at most once per round, which lets the
 * scheduler spread matches across courts round by round.
 */
export function generateRoundRobin(
  entrants: TournamentEntrant[],
): GeneratedTournament {
  const n = entrants.length;
  if (n < 2) {
    return { format: 'ROUND_ROBIN', rounds: 0, matches: [] };
  }

  // Work with indices; add a phantom "bye" for odd counts.
  const ids: (string | null)[] = entrants.map((e) => e.id);
  if (ids.length % 2 === 1) {
    ids.push(null); // bye marker
  }

  const size = ids.length;
  const rounds = size - 1;
  const half = size / 2;

  // Circle method: fix index 0, rotate the rest each round.
  const arrangement = [...Array(size).keys()];

  const matches: GeneratedMatch[] = [];
  let matchCounter = 0;

  for (let r = 0; r < rounds; r++) {
    let posInRound = 0;
    for (let i = 0; i < half; i++) {
      const homeIdx = arrangement[i];
      const awayIdx = arrangement[size - 1 - i];
      const homeId = ids[homeIdx];
      const awayId = ids[awayIdx];

      // Skip pairings involving the bye placeholder.
      if (homeId === null || awayId === null) continue;

      posInRound++;
      matchCounter++;
      matches.push({
        key: `RR-R${r + 1}-M${posInRound}`,
        round: r + 1,
        position: posInRound,
        participantAId: homeId,
        participantBId: awayId,
        nextMatchKey: null,
        nextSlot: null,
        byeWinnerId: null,
        groupRound: r + 1,
      });
    }

    // Rotate: keep first fixed, move last into position 1, shift others right.
    const last = arrangement.splice(size - 1, 1)[0];
    arrangement.splice(1, 0, last);
  }

  return {
    format: 'ROUND_ROBIN',
    rounds,
    matches,
  };
}
