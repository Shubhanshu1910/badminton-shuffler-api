import { EnginePlayer } from './engine.types';

/**
 * Locked-doubles-partner support for the matchmaking engine.
 *
 * A "locked pair" is two players who registered together and must always play
 * on the SAME TEAM. This module is pure (no I/O) and only concerns DOUBLES —
 * singles has no notion of a partner. It provides two things:
 *
 *   1. validLockedPairs()   — which locks are actually honourable this round.
 *   2. arrangeCourtsWithPairs() — pack AVAILABLE players (already ordered by
 *      priority) into full courts while keeping every locked pair intact and
 *      on the same court.
 *
 * A lock is only honoured when it is MUTUAL (both players point at each other)
 * and BOTH players are in the candidate pool. A dangling or one-sided lock is
 * silently ignored, so a bad/stale lock can never break round generation.
 */

/**
 * Build the set of honourable locked pairs from a candidate pool.
 * Returns a map playerId -> partnerId containing BOTH directions for every
 * valid pair (so a lookup by either id works).
 */
export function validLockedPairs(
  players: EnginePlayer[],
): Map<string, string> {
  const byId = new Map(players.map((p) => [p.id, p]));
  const pairs = new Map<string, string>();

  for (const p of players) {
    const partnerId = p.lockedPartnerId;
    if (!partnerId) continue;
    if (pairs.has(p.id)) continue; // already resolved from the other side

    const partner = byId.get(partnerId);
    // Honour only mutual locks where both players are present.
    if (!partner || partner.lockedPartnerId !== p.id) continue;

    pairs.set(p.id, partnerId);
    pairs.set(partnerId, p.id);
  }

  return pairs;
}

/** A unit that must stay together on a court: a locked pair (2) or a solo (1). */
interface Unit {
  players: EnginePlayer[];
  /** Priority index (lower = should play sooner). */
  order: number;
}

/**
 * Group an already priority-ordered player list into units. A player with a
 * valid locked partner (also present) becomes a size-2 unit positioned at the
 * earlier of the two players; everyone else is a size-1 unit.
 */
function toUnits(
  ordered: EnginePlayer[],
  pairs: Map<string, string>,
): Unit[] {
  const consumed = new Set<string>();
  const units: Unit[] = [];

  ordered.forEach((player, index) => {
    if (consumed.has(player.id)) return;

    const partnerId = pairs.get(player.id);
    if (partnerId && !consumed.has(partnerId)) {
      const partner = ordered.find((p) => p.id === partnerId);
      if (partner) {
        consumed.add(player.id);
        consumed.add(partnerId);
        units.push({ players: [player, partner], order: index });
        return;
      }
    }

    consumed.add(player.id);
    units.push({ players: [player], order: index });
  });

  return units;
}

export interface PairArrangement {
  /** Each court holds exactly `perCourt` players; locked pairs stay together. */
  courts: EnginePlayer[][];
  /** Players sitting out, kept in priority order. */
  waiting: EnginePlayer[];
}

/**
 * Pack priority-ordered AVAILABLE players into full doubles courts, keeping
 * every locked pair on the same court.
 *
 * Strategy: place pair-units first (highest priority first) into the first
 * court with room, then fill remaining seats with solo-units. Placing pairs
 * before solos guarantees a pair is never split and lets solos fill the gaps,
 * which maximises the number of completely-filled courts. Any court that does
 * not end up completely full is dropped and its players rest, so the engine's
 * "a court is either full or unused" guarantee is preserved.
 */
export function arrangeCourtsWithPairs(
  ordered: EnginePlayer[],
  totalCourts: number,
  perCourt: number,
  pairs: Map<string, string>,
): PairArrangement {
  const units = toUnits(ordered, pairs);
  const maxCourts = Math.min(
    Math.max(0, Math.floor(totalCourts)),
    Math.floor(ordered.length / perCourt),
  );

  const courts: EnginePlayer[][] = Array.from(
    { length: maxCourts },
    () => [],
  );

  const placed = new Set<string>();
  const place = (unit: Unit): boolean => {
    for (const court of courts) {
      if (court.length + unit.players.length <= perCourt) {
        court.push(...unit.players);
        unit.players.forEach((p) => placed.add(p.id));
        return true;
      }
    }
    return false;
  };

  const pairUnits = units.filter((u) => u.players.length === 2);
  const soloUnits = units.filter((u) => u.players.length === 1);

  for (const unit of pairUnits) place(unit);
  for (const unit of soloUnits) place(unit);

  // Keep only completely-filled courts; everyone else rests.
  const fullCourts = courts.filter((c) => c.length === perCourt);
  const playing = new Set(fullCourts.flat().map((p) => p.id));

  const waiting = ordered.filter((p) => !playing.has(p.id));

  return { courts: fullCourts, waiting };
}

/**
 * True if splitting these teams would break a locked pair (put two locked
 * partners on opposing teams). Used to filter out invalid team partitions.
 */
export function partitionKeepsPairs(
  teamA: EnginePlayer[],
  teamB: EnginePlayer[],
  pairs: Map<string, string>,
): boolean {
  if (pairs.size === 0) return true;
  const inB = new Set(teamB.map((p) => p.id));
  for (const a of teamA) {
    const partnerId = pairs.get(a.id);
    if (partnerId && inB.has(partnerId)) return false;
  }
  return true;
}
