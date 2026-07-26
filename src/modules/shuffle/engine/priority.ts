import { EnginePlayer, MatchmakingConfig } from './engine.types';

/**
 * Priority score for court selection. HIGHER means "should play sooner".
 *
 * Combines, via configurable weights:
 *  - rested last round (consecutiveRests > 0) -> boost
 *  - fewer games played than the busiest player -> boost (equal playing time)
 *  - consecutive rests -> boost (never bench the same people repeatedly)
 *  - small jitter -> variety across otherwise-tied players
 */
export function priorityScore(
  player: EnginePlayer,
  maxGamesPlayed: number,
  config: MatchmakingConfig,
  rng: () => number,
): number {
  const restedBoost =
    player.consecutiveRests > 0 ? config.priorityRestedWeight : 0;

  const gamesDeficit = maxGamesPlayed - player.gamesPlayed;
  const fewerGamesBoost = gamesDeficit * config.priorityFewerGamesWeight;

  const consecutiveRestBoost =
    player.consecutiveRests * config.priorityConsecutiveRestWeight;

  const jitter = rng() * config.priorityJitter;

  return restedBoost + fewerGamesBoost + consecutiveRestBoost + jitter;
}

/**
 * Order AVAILABLE players by descending priority. Players filtered here are the
 * candidates for this round; the top `playingCount` play, the rest wait (and,
 * being ordered, the waiting list is already in next-round priority order).
 */
export function orderByPriority(
  players: EnginePlayer[],
  config: MatchmakingConfig,
  rng: () => number,
): EnginePlayer[] {
  const available = players.filter((p) => p.availability === 'AVAILABLE');

  const maxGamesPlayed = available.reduce(
    (max, p) => Math.max(max, p.gamesPlayed),
    0,
  );

  return [...available]
    .map((player) => ({
      player,
      score: priorityScore(player, maxGamesPlayed, config, rng),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Deterministic tie-break so the same inputs are reproducible.
      return a.player.name.localeCompare(b.player.name);
    })
    .map((entry) => entry.player);
}
