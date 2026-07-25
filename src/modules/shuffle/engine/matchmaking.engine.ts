import { allocate } from './allocation';
import {
  DEFAULT_MATCHMAKING_CONFIG,
  EngineMatch,
  EnginePlayer,
  EngineRound,
  ShuffleOptions,
  playersPerTeam,
  slotsPerCourt,
} from './engine.types';
import { orderByPriority } from './priority';
import { formCourtTeams } from './team-formation';

/**
 * The pure matchmaking engine entry point.
 *
 * Given the full pool of session players (with availability + history),
 * the number of courts, the round number and options, it returns the matches
 * to create and the ordered waiting pool. It performs NO I/O and NEVER mutates
 * its inputs.
 *
 * Robustness contract: it must return a valid EngineRound for ANY player count
 * (0, 1, 2, 3, odd, or not divisible by the court size). Extra players simply
 * rest. It never throws on "bad" counts.
 */
export function generateRound(
  players: EnginePlayer[],
  totalCourts: number,
  roundNumber: number,
  options: ShuffleOptions,
): EngineRound {
  const config = options.config ?? DEFAULT_MATCHMAKING_CONFIG;
  const rng = options.rng ?? Math.random;
  const skillMode = options.skillMode ?? 'NONE';
  const teamMode = options.teamMode ?? 'RANDOM';
  const mode = options.gameMode;

  if (teamMode === 'MANUAL') {
    return generateManualRound(players, totalCourts, roundNumber, options);
  }

  // 1. Order available players by who should play soonest.
  const ordered = orderByPriority(players, config, rng);

  // 2. Decide how many courts / players actually play (never fails on odd).
  const { courtsUsed, playingCount } = allocate(
    ordered.length,
    totalCourts,
    mode,
  );

  const playing = ordered.slice(0, playingCount);
  const waiting = ordered.slice(playingCount);

  // 3. Split the playing pool into per-court groups and form teams.
  //    For SIMILAR skill, group the playing pool by skill first so that
  //    same-level players share a court; otherwise keep priority order.
  const perCourt = slotsPerCourt(mode);
  const grouped =
    skillMode === 'SIMILAR' ? groupBySkill(playing) : playing;
  const matches: EngineMatch[] = [];

  for (let c = 0; c < courtsUsed; c++) {
    const courtPlayers = grouped.slice(c * perCourt, c * perCourt + perCourt);
    const teams = formCourtTeams(courtPlayers, mode, skillMode, config, rng);

    matches.push({
      courtNumber: c + 1,
      players: courtPlayers.map((p) => p.id),
      teamA: teams.teamA.map((p) => p.id),
      teamB: teams.teamB.map((p) => p.id),
    });
  }

  return {
    roundNumber,
    matches,
    waitingPlayers: waiting.map((p) => p.id),
  };
}

/**
 * Order players by skill so similar levels sit adjacent (and thus land on the
 * same court once sliced into groups). Unrated players (null) sort to the end
 * as a neutral group. Stable within equal skill to keep results deterministic.
 */
function groupBySkill(players: EnginePlayer[]): EnginePlayer[] {
  return [...players].sort((a, b) => {
    const sa = a.skillLevel ?? Number.POSITIVE_INFINITY;
    const sb = b.skillLevel ?? Number.POSITIVE_INFINITY;
    if (sa !== sb) return sa - sb;
    return a.name.localeCompare(b.name);
  });
}

/**
 * MANUAL team mode: the caller supplies the teams; the engine validates them and
 * assigns court numbers. Everyone not placed on a court becomes a waiting player
 * (ordered by priority for the next round).
 */
function generateManualRound(
  players: EnginePlayer[],
  totalCourts: number,
  roundNumber: number,
  options: ShuffleOptions,
): EngineRound {
  const config = options.config ?? DEFAULT_MATCHMAKING_CONFIG;
  const rng = options.rng ?? Math.random;
  const mode = options.gameMode;
  const perTeam = playersPerTeam(mode);
  const manual = options.manualMatches ?? [];

  const byId = new Map(players.map((p) => [p.id, p]));
  const placed = new Set<string>();
  const matches: EngineMatch[] = [];

  let courtNumber = 1;
  for (const m of manual) {
    if (courtNumber > totalCourts) break;

    // Validate team sizes for the mode.
    if (m.teamA.length !== perTeam || m.teamB.length !== perTeam) {
      throw new Error(
        `Manual match for court ${courtNumber} must have ${perTeam} player(s) per team.`,
      );
    }

    const ids = [...m.teamA, ...m.teamB];

    // Validate: every player exists, is available, and appears at most once.
    for (const id of ids) {
      const player = byId.get(id);
      if (!player) throw new Error(`Unknown player in manual teams: ${id}`);
      if (player.availability !== 'AVAILABLE') {
        throw new Error(
          `Player ${player.name} is not available and cannot be selected.`,
        );
      }
      if (placed.has(id)) {
        throw new Error(`Player ${player.name} is selected more than once.`);
      }
      placed.add(id);
    }

    matches.push({
      courtNumber,
      players: ids,
      teamA: m.teamA,
      teamB: m.teamB,
    });
    courtNumber++;
  }

  // Remaining available players wait, ordered by next-round priority.
  const remaining = orderByPriority(
    players.filter((p) => !placed.has(p.id)),
    config,
    rng,
  );

  return {
    roundNumber,
    matches,
    waitingPlayers: remaining.map((p) => p.id),
  };
}
