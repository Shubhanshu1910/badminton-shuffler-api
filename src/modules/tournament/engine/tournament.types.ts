/**
 * Pure tournament generation types — no NestJS/Prisma. Generators produce a
 * plain description of matches/rounds that the service layer persists.
 */

export type TournamentFormat =
  | 'SINGLE_ELIMINATION'
  | 'ROUND_ROBIN';

/**
 * A participant in a tournament. For singles this wraps one player; for doubles
 * it wraps a fixed pair. The engine only needs an id + label.
 */
export interface TournamentEntrant {
  id: string;
  label: string;
}

/**
 * A generated match slot. participantA/B may be null for a BYE or a match whose
 * feeder matches haven't been decided yet.
 */
export interface GeneratedMatch {
  /** Stable key within the generated plan, e.g. "R1-M1". */
  key: string;
  /** 1-indexed round within the format. */
  round: number;
  /** Position within the round (1-indexed), used for bracket layout. */
  position: number;
  participantAId: string | null;
  participantBId: string | null;
  /**
   * For elimination: the key of the match the winner advances to (null for the
   * final). Round robin leaves this null.
   */
  nextMatchKey: string | null;
  /** Which slot (A or B) the winner fills in the next match. */
  nextSlot: 'A' | 'B' | null;
  /**
   * For a BYE, the participant that auto-advances (no match played). When set,
   * the service should immediately propagate this participant to nextMatch.
   */
  byeWinnerId: string | null;
  /** Round robin: which "round" of simultaneous matches this belongs to. */
  groupRound?: number;
}

export interface GeneratedTournament {
  format: TournamentFormat;
  rounds: number;
  matches: GeneratedMatch[];
}
