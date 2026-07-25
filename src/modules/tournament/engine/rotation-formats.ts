import { TournamentEntrant } from './tournament.types';

/**
 * Rotating-partner formats (Americano, King of the Court).
 *
 * These differ fundamentally from bracket/round-robin formats: partnerships
 * change every round and scoring is per-individual. They therefore use their
 * own plain shape (not the FK-based TournamentMatch model). The generators here
 * are pure and fully unit-tested; the service layer persists them as a sequence
 * of ad-hoc doubles matches with individual point accumulation.
 */

export interface RotationTeam {
  /** Individual entrant ids forming this side (2 for doubles). */
  playerIds: string[];
}

export interface RotationMatch {
  round: number;
  court: number;
  teamA: RotationTeam;
  teamB: RotationTeam;
}

export interface RotationSchedule {
  format: 'AMERICANO' | 'KING_OF_THE_COURT';
  rounds: number;
  matches: RotationMatch[];
  /** Players resting each round (round -> entrant ids). */
  restingByRound: Record<number, string[]>;
}

/**
 * Americano (individual doubles). Uses the standard fixed-anchor rotation so
 * players cycle through a variety of partners and opponents. Full courts need a
 * multiple of 4; leftover players rest that round and are recorded.
 */
export function generateAmericano(
  entrants: TournamentEntrant[],
  maxRounds?: number,
): RotationSchedule {
  const n = entrants.length;
  const ids = entrants.map((e) => e.id);
  const restingByRound: Record<number, string[]> = {};

  if (n < 4) {
    return {
      format: 'AMERICANO',
      rounds: 0,
      matches: [],
      restingByRound,
    };
  }

  const rotationCount = maxRounds ?? n - 1;
  const arrangement = [...Array(n).keys()];
  const matches: RotationMatch[] = [];
  const playable = Math.floor(n / 4) * 4;

  let round = 0;
  for (let r = 0; r < rotationCount; r++) {
    round++;
    let court = 0;

    for (let i = 0; i < playable; i += 4) {
      court++;
      matches.push({
        round,
        court,
        teamA: {
          playerIds: [ids[arrangement[i]], ids[arrangement[i + 1]]],
        },
        teamB: {
          playerIds: [ids[arrangement[i + 2]], ids[arrangement[i + 3]]],
        },
      });
    }

    // Players beyond the playable count rest this round.
    if (playable < n) {
      restingByRound[round] = arrangement
        .slice(playable)
        .map((idx) => ids[idx]);
    }

    // Rotate all but the anchor (index 0).
    const last = arrangement.splice(n - 1, 1)[0];
    arrangement.splice(1, 0, last);
  }

  return {
    format: 'AMERICANO',
    rounds: round,
    matches,
    restingByRound,
  };
}

/**
 * King of the Court. Players/teams are ranked; each round the winners move "up"
 * a court and losers move "down". This generator produces the INITIAL round's
 * court assignments by seeding; subsequent rounds are computed from results by
 * the service (winners rotate up). Requires a multiple of the court capacity.
 *
 * For doubles KotC we seed pairs onto courts in seed order. The number of courts
 * is derived from the entrant count (4 players per court).
 */
export function generateKingOfTheCourtInitial(
  entrants: TournamentEntrant[],
): RotationSchedule {
  const n = entrants.length;
  const ids = entrants.map((e) => e.id);
  const restingByRound: Record<number, string[]> = {};

  if (n < 4) {
    return {
      format: 'KING_OF_THE_COURT',
      rounds: 0,
      matches: [],
      restingByRound,
    };
  }

  const courts = Math.floor(n / 4);
  const playable = courts * 4;
  const matches: RotationMatch[] = [];

  for (let c = 0; c < courts; c++) {
    const base = c * 4;
    matches.push({
      round: 1,
      court: c + 1,
      teamA: { playerIds: [ids[base], ids[base + 1]] },
      teamB: { playerIds: [ids[base + 2], ids[base + 3]] },
    });
  }

  if (playable < n) {
    restingByRound[1] = ids.slice(playable);
  }

  return {
    format: 'KING_OF_THE_COURT',
    rounds: 1,
    matches,
    restingByRound,
  };
}
