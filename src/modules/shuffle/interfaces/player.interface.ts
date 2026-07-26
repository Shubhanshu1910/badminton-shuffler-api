export interface ShufflePlayer {
  id: string;

  name: string;

  skillLevel: number;

  gamesPlayed: number;

  gamesWaited: number;

  lastRoundPlayed: number;

  partnerHistory: Record<string, number>;

  opponentHistory: Record<string, number>;

  /**
   * Consecutive rounds this player has rested. Optional for backward
   * compatibility; when omitted the shuffle service derives it from
   * gamesWaited (which this codebase resets to 0 on play).
   */
  consecutiveRests?: number;

  /**
   * Availability within the session. Optional for backward compatibility;
   * defaults to AVAILABLE.
   */
  availability?: 'AVAILABLE' | 'RESTING' | 'LEFT';

  /**
   * Locked doubles partner (playerId). When set symmetrically on both players,
   * the engine always keeps them on the same team. Optional; null = no lock.
   */
  lockedPartnerId?: string | null;
}
