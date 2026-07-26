/**
 * Pure matchmaking engine types.
 *
 * This module has ZERO dependencies on NestJS or Prisma so the algorithm can be
 * unit-tested in complete isolation. The NestJS layer (RoundService) is
 * responsible for loading data from Prisma, mapping it into these plain shapes,
 * calling the engine, then persisting the result.
 */

export type GameMode = 'SINGLES' | 'DOUBLES';

/**
 * How teams are formed for a court.
 * - RANDOM: the engine forms teams using the penalty/bonus scorer.
 * - MANUAL: teams are supplied by the caller; the engine only validates + places.
 */
export type TeamMode = 'RANDOM' | 'MANUAL';

/**
 * How skill influences team formation.
 * - NONE: skill ignored.
 * - BALANCED: the two teams on a court should have ~equal combined strength.
 * - SIMILAR: all four players on a court should be of a similar level.
 */
export type SkillMode = 'NONE' | 'BALANCED' | 'SIMILAR';

/** Availability of a player within a session. */
export type Availability = 'AVAILABLE' | 'RESTING' | 'LEFT';

/**
 * A player as the engine sees it. All history/counters are read-only inputs;
 * the engine never mutates them (persistence is the caller's job).
 */
export interface EnginePlayer {
  id: string;
  name: string;
  /** null means "no skill level set". */
  skillLevel: number | null;
  gamesPlayed: number;
  gamesWaited: number;
  /** Round number this player last played (0 if never). */
  lastRoundPlayed: number;
  /** Consecutive rounds this player has rested (0 if they played last round). */
  consecutiveRests: number;
  availability: Availability;
  /** partnerId -> times partnered this session. */
  partnerHistory: Record<string, number>;
  /** opponentId -> times opposed this session. */
  opponentHistory: Record<string, number>;
  /**
   * A locked doubles partner (playerId). When set — and set symmetrically on
   * the partner — the engine always keeps the two on the same team, on the same
   * court. Ignored in SINGLES. null/undefined means no lock.
   */
  lockedPartnerId?: string | null;
}

export interface EngineTeam {
  playerIds: string[];
}

export interface EngineMatch {
  courtNumber: number;
  players: string[];
  teamA: string[];
  teamB: string[];
}

export interface EngineRound {
  roundNumber: number;
  matches: EngineMatch[];
  /** Players sitting out this round, ordered by next-round priority (highest first). */
  waitingPlayers: string[];
}

/**
 * Weights for the penalty/bonus scoring system. Lower final score = better
 * candidate. Penalties add to the score; bonuses subtract from it. Every tunable
 * lives here so the algorithm stays free of magic numbers and nested if-forests.
 */
export interface MatchmakingConfig {
  /** Penalty per prior time two teammates have partnered. */
  repeatedTeammatePenalty: number;
  /** Penalty per prior time two opponents have faced each other. */
  repeatedOpponentPenalty: number;
  /** Penalty multiplied by |teamA strength - teamB strength| (BALANCED skill). */
  skillImbalancePenalty: number;
  /** Penalty multiplied by the skill spread across all players (SIMILAR skill). */
  skillSpreadPenalty: number;
  /** Penalty if the pairing was played very recently (recency of lastRoundPlayed). */
  recentlyPlayedPenalty: number;
  /** Bonus (subtracted) for players who rested the previous round. */
  restedLastRoundBonus: number;
  /** Bonus (subtracted) scaled by how few total matches a player has played. */
  fewerMatchesBonus: number;
  /** Random jitter magnitude added to each candidate for variety. */
  jitter: number;
  /** Priority weight: rested last round. */
  priorityRestedWeight: number;
  /** Priority weight: fewer games played (times deficit vs max). */
  priorityFewerGamesWeight: number;
  /** Priority weight: consecutive rests (avoid repeat benching). */
  priorityConsecutiveRestWeight: number;
  /** Priority random jitter. */
  priorityJitter: number;
}

export const DEFAULT_MATCHMAKING_CONFIG: MatchmakingConfig = {
  repeatedTeammatePenalty: 10,
  repeatedOpponentPenalty: 8,
  skillImbalancePenalty: 4,
  skillSpreadPenalty: 3,
  recentlyPlayedPenalty: 2,
  restedLastRoundBonus: 6,
  fewerMatchesBonus: 2,
  jitter: 1.5,
  priorityRestedWeight: 100,
  priorityFewerGamesWeight: 40,
  priorityConsecutiveRestWeight: 25,
  priorityJitter: 5,
};

export interface ShuffleOptions {
  gameMode: GameMode;
  teamMode?: TeamMode;
  skillMode?: SkillMode;
  config?: MatchmakingConfig;
  /**
   * Deterministic RNG in [0, 1). Injectable so tests are reproducible.
   * Defaults to Math.random.
   */
  rng?: () => number;
  /**
   * For MANUAL team mode: the pre-built matches (as arrays of player ids per
   * team). The engine validates and places these on courts.
   */
  manualMatches?: { teamA: string[]; teamB: string[] }[];
}

/** Number of players on a single court for a given game mode. */
export function slotsPerCourt(mode: GameMode): number {
  return mode === 'SINGLES' ? 2 : 4;
}

/** Number of players per team for a given game mode. */
export function playersPerTeam(mode: GameMode): number {
  return mode === 'SINGLES' ? 1 : 2;
}
