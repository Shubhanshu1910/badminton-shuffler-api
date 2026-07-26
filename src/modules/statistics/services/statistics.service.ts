import { Injectable, NotFoundException } from '@nestjs/common';

import { StatisticsRepository } from '../repositories/statistics.repository';

export type LeaderboardSort =
  | 'wins'
  | 'winPct'
  | 'points'
  | 'played';

export interface PlayerStatsView {
  playerId: string;
  name: string;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  gamesWon: number;
  gamesLost: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsDiff: number;
  roundsRested: number;
  currentStreak: number;
  longestStreak: number;
  winPct: number;
}

@Injectable()
export class StatisticsService {
  constructor(private readonly repository: StatisticsRepository) {}

  private toView(sp: {
    playerId: string;
    matchesPlayed: number;
    matchesWon: number;
    matchesLost: number;
    gamesWon: number;
    gamesLost: number;
    pointsFor: number;
    pointsAgainst: number;
    roundsRested: number;
    currentStreak: number;
    longestStreak: number;
    player: { name: string };
  }): PlayerStatsView {
    const winPct =
      sp.matchesPlayed > 0
        ? Math.round((sp.matchesWon / sp.matchesPlayed) * 1000) / 10
        : 0;

    return {
      playerId: sp.playerId,
      name: sp.player.name,
      matchesPlayed: sp.matchesPlayed,
      matchesWon: sp.matchesWon,
      matchesLost: sp.matchesLost,
      gamesWon: sp.gamesWon,
      gamesLost: sp.gamesLost,
      pointsFor: sp.pointsFor,
      pointsAgainst: sp.pointsAgainst,
      pointsDiff: sp.pointsFor - sp.pointsAgainst,
      roundsRested: sp.roundsRested,
      currentStreak: sp.currentStreak,
      longestStreak: sp.longestStreak,
      winPct,
    };
  }

  private comparator(sortBy: LeaderboardSort) {
    // Returns a comparator with sensible tie-breaks. Primary key first, then a
    // stable chain so ties resolve deterministically and fairly.
    return (a: PlayerStatsView, b: PlayerStatsView): number => {
      const byWins = b.matchesWon - a.matchesWon;
      const byPct = b.winPct - a.winPct;
      const byDiff = b.pointsDiff - a.pointsDiff;
      const byPlayed = b.matchesPlayed - a.matchesPlayed;
      const byName = a.name.localeCompare(b.name);

      switch (sortBy) {
        case 'winPct':
          return byPct || byWins || byDiff || byName;
        case 'points':
          return b.pointsFor - a.pointsFor || byDiff || byWins || byName;
        case 'played':
          return byPlayed || byWins || byPct || byName;
        case 'wins':
        default:
          return byWins || byPct || byDiff || byName;
      }
    };
  }

  async getLeaderboard(
    sessionId: string,
    sortBy: LeaderboardSort = 'wins',
    order: 'asc' | 'desc' = 'desc',
  ) {
    const session = await this.repository.getSession(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found.');
    }

    const rows = await this.repository.getSessionPlayerStats(sessionId);
    const views = rows.map((r) => this.toView(r));

    views.sort(this.comparator(sortBy));
    if (order === 'asc') views.reverse();

    return views.map((v, i) => ({ rank: i + 1, ...v }));
  }

  async getSessionStatistics(sessionId: string) {
    const session = await this.repository.getSession(sessionId);
    if (!session) {
      throw new NotFoundException('Session not found.');
    }
    const rows = await this.repository.getSessionPlayerStats(sessionId);
    return rows.map((r) => this.toView(r));
  }

  /**
   * Detailed per-player stats including doubles head-to-head:
   *  - most common teammate + win/loss record with each teammate
   *  - record against each opponent
   */
  async getPlayerStatistics(sessionId: string, playerId: string) {
    const sp = await this.repository.getSessionPlayerStat(sessionId, playerId);
    if (!sp) {
      throw new NotFoundException('Player is not part of this session.');
    }

    const base = this.toView(sp);

    const matches =
      await this.repository.getCompletedMatchesWithPlayers(sessionId);

    // teammateId -> {name, wins, losses}, opponentId -> {name, wins, losses}
    const teammates: Record<
      string,
      { name: string; wins: number; losses: number; games: number }
    > = {};
    const opponents: Record<
      string,
      { name: string; wins: number; losses: number; games: number }
    > = {};

    for (const match of matches) {
      const me = match.players.find((p) => p.playerId === playerId);
      if (!me || match.winner == null) continue;
      const won = me.team === match.winner;

      for (const p of match.players) {
        if (p.playerId === playerId) continue;
        const bucket = p.team === me.team ? teammates : opponents;
        const entry =
          bucket[p.playerId] ??
          (bucket[p.playerId] = {
            name: p.player.name,
            wins: 0,
            losses: 0,
            games: 0,
          });
        entry.games++;
        if (won) entry.wins++;
        else entry.losses++;
      }
    }

    // Per-match performance timeline (chronological) for the graph: each entry
    // has the result and the player's running win-rate after that match.
    const mine = matches
      .filter(
        (m) =>
          m.winner != null && m.players.some((p) => p.playerId === playerId),
      )
      .sort((a, b) => {
        const ta = a.endedAt?.getTime() ?? a.createdAt.getTime();
        const tb = b.endedAt?.getTime() ?? b.createdAt.getTime();
        return ta - tb;
      });

    let running = 0;
    const matchTimeline = mine.map((m, i) => {
      const me = m.players.find((p) => p.playerId === playerId)!;
      const won = me.team === m.winner;
      if (won) running++;
      const forScore = me.team === 1 ? m.teamAScore : m.teamBScore;
      const againstScore = me.team === 1 ? m.teamBScore : m.teamAScore;
      return {
        index: i + 1,
        won,
        cumulativeWinPct: Math.round((running / (i + 1)) * 1000) / 10,
        pointsFor: forScore ?? 0,
        pointsAgainst: againstScore ?? 0,
      };
    });

    // A simple 0–100 "form rating": win-rate weighted with average point margin.
    const winPct = base.winPct; // already 0–100
    const avgMargin =
      matchTimeline.length === 0
        ? 0
        : matchTimeline.reduce(
            (s, t) => s + (t.pointsFor - t.pointsAgainst),
            0,
          ) / matchTimeline.length;
    // Margin contributes ±20 pts, clamped; win-rate is the backbone.
    const performanceRating = Math.max(
      0,
      Math.min(100, Math.round(winPct * 0.8 + (avgMargin + 10) * 1.0)),
    );

    const teammateList = Object.entries(teammates).map(([id, v]) => ({
      playerId: id,
      ...v,
    }));
    const opponentList = Object.entries(opponents).map(([id, v]) => ({
      playerId: id,
      ...v,
    }));

    const mostCommonTeammate = teammateList
      .slice()
      .sort((a, b) => b.games - a.games)[0];

    return {
      ...base,
      mostCommonTeammate: mostCommonTeammate ?? null,
      teammateRecords: teammateList.sort((a, b) => b.games - a.games),
      opponentRecords: opponentList.sort((a, b) => b.games - a.games),
      matchTimeline,
      performanceRating,
    };
  }

  /**
   * A clean, shareable session summary — both structured fields and a
   * pre-formatted text block for the device share sheet.
   */
  async getShareableSummary(sessionId: string) {
    const session = await this.repository.getSession(sessionId);
    if (!session) throw new NotFoundException('Session not found.');

    const [playerCount, courtCount, roundCount, matchCount] =
      await Promise.all([
        this.repository.countPlayers(sessionId),
        this.repository.countCourts(sessionId),
        this.repository.countRounds(sessionId),
        this.repository.countCompletedMatches(sessionId),
      ]);

    const rows = await this.repository.getSessionPlayerStats(sessionId);
    const leaders = rows
      .map((r) => this.toView(r))
      .sort(this.comparator('wins'))
      .slice(0, 3);

    const durationMs =
      session.endedAt && session.startedAt
        ? new Date(session.endedAt).getTime() -
          new Date(session.startedAt).getTime()
        : null;
    const durationMin =
      durationMs != null ? Math.round(durationMs / 60000) : null;

    const medals = ['🥇', '🥈', '🥉'];
    const podium = leaders
      .map(
        (p, i) =>
          `${medals[i] ?? `${i + 1}.`} ${p.name} — ${p.matchesWon} Win${
            p.matchesWon === 1 ? '' : 's'
          }`,
      )
      .join('\n');

    const lines = [
      `🏸 ${session.title}`,
      `${playerCount} Players · ${courtCount} Courts · ${roundCount} Rounds · ${matchCount} Matches`,
      durationMin != null ? `⏱ ${durationMin} min` : null,
      '',
      podium,
    ].filter((l): l is string => l !== null);

    return {
      title: session.title,
      players: playerCount,
      courts: courtCount,
      rounds: roundCount,
      matches: matchCount,
      durationMinutes: durationMin,
      leaders: leaders.map((p, i) => ({
        rank: i + 1,
        name: p.name,
        wins: p.matchesWon,
      })),
      shareText: lines.join('\n'),
    };
  }
}
