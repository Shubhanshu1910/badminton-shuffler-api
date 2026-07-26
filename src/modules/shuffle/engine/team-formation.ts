import {
  EnginePlayer,
  GameMode,
  MatchmakingConfig,
  SkillMode,
  playersPerTeam,
} from './engine.types';
import { partitionKeepsPairs } from './pairing';

export interface FormedTeams {
  teamA: EnginePlayer[];
  teamB: EnginePlayer[];
}

/**
 * All ways to split a court's players into (teamA, teamB).
 *
 * SINGLES (2 players): a single pairing p0 vs p1.
 * DOUBLES (4 players): the 3 canonical partitions
 *   (01|23), (02|13), (03|12).
 */
export function courtPartitions(
  players: EnginePlayer[],
  mode: GameMode,
): FormedTeams[] {
  if (mode === 'SINGLES') {
    if (players.length < 2) return [];
    return [{ teamA: [players[0]], teamB: [players[1]] }];
  }

  if (players.length < 4) return [];

  const combos: [number[], number[]][] = [
    [
      [0, 1],
      [2, 3],
    ],
    [
      [0, 2],
      [1, 3],
    ],
    [
      [0, 3],
      [1, 2],
    ],
  ];

  return combos.map(([a, b]) => ({
    teamA: [players[a[0]], players[a[1]]],
    teamB: [players[b[0]], players[b[1]]],
  }));
}

function teammatePenalty(
  team: EnginePlayer[],
  config: MatchmakingConfig,
): number {
  if (team.length < 2) return 0;
  let penalty = 0;
  for (let i = 0; i < team.length; i++) {
    for (let j = i + 1; j < team.length; j++) {
      penalty +=
        (team[i].partnerHistory[team[j].id] ?? 0) *
        config.repeatedTeammatePenalty;
    }
  }
  return penalty;
}

function opponentPenalty(
  teamA: EnginePlayer[],
  teamB: EnginePlayer[],
  config: MatchmakingConfig,
): number {
  let penalty = 0;
  for (const a of teamA) {
    for (const b of teamB) {
      penalty +=
        (a.opponentHistory[b.id] ?? 0) * config.repeatedOpponentPenalty;
    }
  }
  return penalty;
}

/** Combined skill of a team, treating null (no skill) as a neutral midpoint. */
function teamStrength(team: EnginePlayer[]): number {
  return team.reduce((sum, p) => sum + (p.skillLevel ?? 2.5), 0);
}

function skillPenalty(
  teamA: EnginePlayer[],
  teamB: EnginePlayer[],
  skillMode: SkillMode,
  config: MatchmakingConfig,
): number {
  if (skillMode === 'NONE') return 0;

  const all = [...teamA, ...teamB];
  const rated = all.filter((p) => p.skillLevel !== null);
  // If nobody has a skill level, skill can't influence anything.
  if (rated.length === 0) return 0;

  if (skillMode === 'BALANCED') {
    return (
      Math.abs(teamStrength(teamA) - teamStrength(teamB)) *
      config.skillImbalancePenalty
    );
  }

  // SIMILAR: minimise the spread of skill across the whole court.
  const levels = rated.map((p) => p.skillLevel as number);
  const spread = Math.max(...levels) - Math.min(...levels);
  return spread * config.skillSpreadPenalty;
}

function recencyPenalty(
  players: EnginePlayer[],
  config: MatchmakingConfig,
): number {
  // Players who just played (high lastRoundPlayed) are slightly penalised so
  // fresh combinations are preferred. Uses relative recency within the court.
  const maxRound = players.reduce(
    (max, p) => Math.max(max, p.lastRoundPlayed),
    0,
  );
  if (maxRound === 0) return 0;
  const recentlyActive = players.filter(
    (p) => p.lastRoundPlayed === maxRound,
  ).length;
  return recentlyActive * config.recentlyPlayedPenalty;
}

function restedBonus(
  players: EnginePlayer[],
  config: MatchmakingConfig,
): number {
  const rested = players.filter((p) => p.consecutiveRests > 0).length;
  return rested * config.restedLastRoundBonus;
}

function fewerMatchesBonus(
  players: EnginePlayer[],
  config: MatchmakingConfig,
): number {
  const totalGames = players.reduce((sum, p) => sum + p.gamesPlayed, 0);
  // More games played -> smaller bonus. Invert so "fewer matches" scores better.
  return -(totalGames * config.fewerMatchesBonus);
}

/**
 * Lower score = better matchup. Penalties push the score up, bonuses pull it
 * down. This replaces nested if-statements with a transparent, testable sum.
 */
export function scorePartition(
  teams: FormedTeams,
  skillMode: SkillMode,
  config: MatchmakingConfig,
  rng: () => number,
): number {
  const { teamA, teamB } = teams;
  const all = [...teamA, ...teamB];

  const penalties =
    teammatePenalty(teamA, config) +
    teammatePenalty(teamB, config) +
    opponentPenalty(teamA, teamB, config) +
    skillPenalty(teamA, teamB, skillMode, config) +
    recencyPenalty(all, config);

  const bonuses = restedBonus(all, config) + fewerMatchesBonus(all, config);

  const jitter = rng() * config.jitter;

  return penalties - bonuses + jitter;
}

/**
 * Choose the best (lowest-scoring) way to split a court's players into teams.
 * For SINGLES there is only one partition. For DOUBLES the 3 partitions are
 * scored and the best is chosen; jitter in the scorer provides variety across
 * rounds without sacrificing fairness.
 */
export function formCourtTeams(
  players: EnginePlayer[],
  mode: GameMode,
  skillMode: SkillMode,
  config: MatchmakingConfig,
  rng: () => number,
  lockedPairs: Map<string, string> = new Map(),
): FormedTeams {
  const perTeam = playersPerTeam(mode);
  const allPartitions = courtPartitions(players, mode);

  // Drop any partition that would split a locked pair across the two teams.
  // If every partition would break a pair (should not happen when pairs share a
  // court), fall back to all partitions so we still return a valid matchup.
  const kept = allPartitions.filter((p) =>
    partitionKeepsPairs(p.teamA, p.teamB, lockedPairs),
  );
  const partitions = kept.length > 0 ? kept : allPartitions;

  if (partitions.length === 0) {
    // Should not happen — callers only pass full courts — but stay safe.
    return {
      teamA: players.slice(0, perTeam),
      teamB: players.slice(perTeam, perTeam * 2),
    };
  }

  let best = partitions[0];
  let bestScore = scorePartition(best, skillMode, config, rng);

  for (let i = 1; i < partitions.length; i++) {
    const score = scorePartition(partitions[i], skillMode, config, rng);
    if (score < bestScore) {
      bestScore = score;
      best = partitions[i];
    }
  }

  return best;
}
