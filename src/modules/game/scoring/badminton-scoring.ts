/**
 * Pure badminton scoring rules — no NestJS/Prisma dependencies so they can be
 * unit-tested directly.
 *
 * Standard rules:
 *  - A game is played to 21 points.
 *  - A side must win by 2 points (e.g. 22-20).
 *  - Hard cap at 30: the first side to reach 30 wins (e.g. 30-29).
 *  - A match is best-of-3 games: first to win 2 games wins the match.
 */

export const GAME_TARGET = 21;
export const GAME_CAP = 30;
export const WIN_BY = 2;

export interface GameScore {
  teamAScore: number;
  teamBScore: number;
}

/**
 * Winner of a single game given its final scores.
 * Returns 1 (team A), 2 (team B), or 0 if the game is not yet validly finished.
 */
export function gameWinner(a: number, b: number): 0 | 1 | 2 {
  if (a < 0 || b < 0) return 0;

  const hi = Math.max(a, b);
  const lo = Math.min(a, b);

  // Reached the hard cap — the side on the cap wins by exactly 1 (30-29) or more.
  if (hi >= GAME_CAP && hi - lo >= 1) {
    return a > b ? 1 : 2;
  }

  // Normal finish: at least 21 and ahead by 2+.
  if (hi >= GAME_TARGET && hi - lo >= WIN_BY) {
    return a > b ? 1 : 2;
  }

  return 0;
}

/**
 * Is a single game's score a validly completed game?
 */
export function isGameComplete(a: number, b: number): boolean {
  return gameWinner(a, b) !== 0;
}

export interface MatchResult {
  /** 1 = team A wins the match, 2 = team B, 0 = not decided yet. */
  winner: 0 | 1 | 2;
  gamesWonByA: number;
  gamesWonByB: number;
  complete: boolean;
}

/**
 * Evaluate a best-of-N match (default best-of-3) from its per-game scores.
 * Games that are not yet validly complete are ignored for the win count.
 */
export function evaluateMatch(
  games: GameScore[],
  bestOf = 3,
): MatchResult {
  const gamesToWin = Math.floor(bestOf / 2) + 1;

  let gamesWonByA = 0;
  let gamesWonByB = 0;

  for (const g of games) {
    const w = gameWinner(g.teamAScore, g.teamBScore);
    if (w === 1) gamesWonByA++;
    else if (w === 2) gamesWonByB++;
  }

  let winner: 0 | 1 | 2 = 0;
  if (gamesWonByA >= gamesToWin) winner = 1;
  else if (gamesWonByB >= gamesToWin) winner = 2;

  return {
    winner,
    gamesWonByA,
    gamesWonByB,
    complete: winner !== 0,
  };
}

/**
 * Total points scored by each team across all games (for statistics).
 */
export function totalPoints(games: GameScore[]): {
  teamA: number;
  teamB: number;
} {
  return games.reduce(
    (acc, g) => ({
      teamA: acc.teamA + g.teamAScore,
      teamB: acc.teamB + g.teamBScore,
    }),
    { teamA: 0, teamB: 0 },
  );
}
