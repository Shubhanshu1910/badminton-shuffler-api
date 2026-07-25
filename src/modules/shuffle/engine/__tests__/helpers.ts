import { EnginePlayer } from '../engine.types';

/** Build a fresh, "clean history" player pool of the given size. */
export function makePlayers(
  count: number,
  overrides: (i: number) => Partial<EnginePlayer> = () => ({}),
): EnginePlayer[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${String(i + 1).padStart(2, '0')}`,
    skillLevel: null,
    gamesPlayed: 0,
    gamesWaited: 0,
    lastRoundPlayed: 0,
    consecutiveRests: 0,
    availability: 'AVAILABLE' as const,
    partnerHistory: {},
    opponentHistory: {},
    ...overrides(i),
  }));
}

/** All player ids that appear in matches (flattened). */
export function playingIds(matches: { players: string[] }[]): string[] {
  return matches.flatMap((m) => m.players);
}
