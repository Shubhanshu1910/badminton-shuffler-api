import { GameMode, slotsPerCourt } from './engine.types';

/**
 * Given the number of AVAILABLE players, the number of courts, and the game
 * mode, decide how many players actually play this round and how many rest.
 *
 * Core guarantee: this NEVER throws for odd / non-divisible player counts. Any
 * player who cannot be seated in a full court is placed in the resting pool.
 *
 * A court is only used if it can be FULLY filled (2 for singles, 4 for doubles),
 * because a badminton match needs complete sides. Leftover players wait.
 *
 * Examples (doubles, slotsPerCourt = 4):
 *   8 players, 2 courts  -> 8 play (2 matches), 0 rest
 *   10 players, 2 courts -> 8 play (2 matches), 2 rest
 *   11 players, 3 courts -> 8 play (2 matches), 3 rest
 *   13 players, 3 courts -> 12 play (3 matches), 1 rest
 * Examples (singles, slotsPerCourt = 2):
 *   5 players, 2 courts  -> 4 play (2 matches), 1 rest
 */
export interface AllocationResult {
  /** Number of full courts that will be used this round. */
  courtsUsed: number;
  /** Number of players who will play this round. */
  playingCount: number;
  /** Number of players who will rest this round. */
  restingCount: number;
  slotsPerCourt: number;
}

export function allocate(
  availablePlayers: number,
  totalCourts: number,
  mode: GameMode,
): AllocationResult {
  const slots = slotsPerCourt(mode);

  // Defensive clamps — negative or zero inputs simply mean "nobody plays".
  const safeCourts = Math.max(0, Math.floor(totalCourts));
  const safeAvailable = Math.max(0, Math.floor(availablePlayers));

  // How many full courts could the available players fill?
  const courtsPlayersAllow = Math.floor(safeAvailable / slots);

  // Limited by the number of physical courts.
  const courtsUsed = Math.min(courtsPlayersAllow, safeCourts);

  const playingCount = courtsUsed * slots;
  const restingCount = safeAvailable - playingCount;

  return {
    courtsUsed,
    playingCount,
    restingCount,
    slotsPerCourt: slots,
  };
}
