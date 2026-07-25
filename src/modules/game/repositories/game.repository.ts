import { Injectable } from '@nestjs/common';
import {
  Match,
  MatchStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';


@Injectable()
export class GameRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

async findById(id: string) {
  return this.prisma.match.findUnique({
    where: {
      id,
    },
    include: {
      round: {
        include: {
          session: true,
        },
      },
      court: true,
      players: {
        include: {
          player: true,
        },
      },
    },
  });
}

  async startMatch(id: string): Promise<Match> {
    return this.prisma.match.update({
      where: {
        id,
      },
      data: {
        status: MatchStatus.PLAYING,
        startedAt: new Date(),
      },
    });
  }

  async updateScore(
    id: string,
    teamAScore: number,
    teamBScore: number,
  ): Promise<Match> {
    return this.prisma.match.update({
      where: {
        id,
      },
      data: {
        teamAScore,
        teamBScore,
      },
    });
  }

  async finishMatch(
    id: string,
    winner: number,
    summary?: { teamAScore: number; teamBScore: number },
  ): Promise<Match> {
    return this.prisma.match.update({
      where: {
        id,
      },
      data: {
        status: MatchStatus.COMPLETED,
        winner,
        endedAt: new Date(),
        ...(summary
          ? {
              teamAScore: summary.teamAScore,
              teamBScore: summary.teamBScore,
            }
          : {}),
      },
    });
  }

  /**
   * Replace the per-game score rows for a match (DETAILED scoring). Called
   * inside finish() so game history is persisted atomically with the result.
   */
  async replaceMatchGames(
    matchId: string,
    games: { teamAScore: number; teamBScore: number; winner: number }[],
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.matchGame.deleteMany({ where: { matchId } }),
      this.prisma.matchGame.createMany({
        data: games.map((g, i) => ({
          matchId,
          gameNumber: i + 1,
          teamAScore: g.teamAScore,
          teamBScore: g.teamBScore,
          winner: g.winner,
        })),
      }),
    ]);
  }

  /**
   * Update both the Player's lifetime counters and the per-session
   * SessionPlayer statistics after a match completes.
   *
   * @param stats aggregate outcome for the match:
   *   - winner: winning team (1 or 2)
   *   - gamesWonByA / gamesWonByB: games won per team (best-of-N)
   *   - pointsA / pointsB: total points scored per team across all games
   */
  async updatePlayerStatistics(
    matchId: string,
    sessionId: string,
    stats: {
      winner: number;
      gamesWonByA: number;
      gamesWonByB: number;
      pointsA: number;
      pointsB: number;
    },
  ): Promise<void> {
    const players = await this.prisma.matchPlayer.findMany({
      where: { matchId },
    });

    const ops: Prisma.PrismaPromise<unknown>[] = [];

    for (const mp of players) {
      const isTeamA = mp.team === 1;
      const won = mp.team === stats.winner;
      const gamesFor = isTeamA ? stats.gamesWonByA : stats.gamesWonByB;
      const gamesAgainst = isTeamA ? stats.gamesWonByB : stats.gamesWonByA;
      const pointsFor = isTeamA ? stats.pointsA : stats.pointsB;
      const pointsAgainst = isTeamA ? stats.pointsB : stats.pointsA;

      // Lifetime counters on Player.
      ops.push(
        this.prisma.player.update({
          where: { id: mp.playerId },
          data: {
            gamesPlayed: { increment: 1 },
            gamesWon: won ? { increment: 1 } : undefined,
            gamesLost: !won ? { increment: 1 } : undefined,
          },
        }),
      );

      // Per-session stats on SessionPlayer.
      ops.push(
        this.prisma.sessionPlayer.updateMany({
          where: { sessionId, playerId: mp.playerId },
          data: {
            matchesPlayed: { increment: 1 },
            matchesWon: won ? { increment: 1 } : undefined,
            matchesLost: !won ? { increment: 1 } : undefined,
            gamesWon: { increment: gamesFor },
            gamesLost: { increment: gamesAgainst },
            pointsFor: { increment: pointsFor },
            pointsAgainst: { increment: pointsAgainst },
          },
        }),
      );
    }

    await this.prisma.$transaction(ops);

    // Streaks require read-then-write per player, done after the atomic bump.
    await this.updateStreaks(
      sessionId,
      players.map((p) => ({
        playerId: p.playerId,
        won: p.team === stats.winner,
      })),
    );
  }

  /**
   * Update current/longest win streaks per session player. A win increments the
   * current streak (and longest if exceeded); a loss resets current to 0.
   */
  private async updateStreaks(
    sessionId: string,
    outcomes: { playerId: string; won: boolean }[],
  ): Promise<void> {
    const rows = await this.prisma.sessionPlayer.findMany({
      where: {
        sessionId,
        playerId: { in: outcomes.map((o) => o.playerId) },
      },
      select: { playerId: true, currentStreak: true, longestStreak: true },
    });

    const byId = new Map(rows.map((r) => [r.playerId, r]));
    const ops: Prisma.PrismaPromise<unknown>[] = [];

    for (const o of outcomes) {
      const row = byId.get(o.playerId);
      if (!row) continue;
      const current = o.won ? row.currentStreak + 1 : 0;
      const longest = Math.max(row.longestStreak, current);
      ops.push(
        this.prisma.sessionPlayer.updateMany({
          where: { sessionId, playerId: o.playerId },
          data: { currentStreak: current, longestStreak: longest },
        }),
      );
    }

    if (ops.length > 0) {
      await this.prisma.$transaction(ops);
    }
  }

  async areAllMatchesCompleted(roundId: string): Promise<boolean> {
    const count = await this.prisma.match.count({
      where: {
        roundId,
        status: {
          not: MatchStatus.COMPLETED,
        },
      },
    });

    return count === 0;
  }

  async incrementWaitAfterMatch(
    sessionId: string,
    roundId: string,
  ): Promise<void> {
    const activeMatches = await this.prisma.match.findMany({
      where: {
        roundId,
        status: {
          in: [MatchStatus.PENDING, MatchStatus.PLAYING],
        },
      },
      include: {
        players: true,
      },
    });

    const activePlayerIds = new Set<string>();
    for (const m of activeMatches) {
      for (const p of m.players) {
        activePlayerIds.add(p.playerId);
      }
    }

    if (activePlayerIds.size === 0) {
      return;
    }

    const excluded = Array.from(activePlayerIds);

    await this.prisma.$transaction([
      this.prisma.player.updateMany({
        where: {
          sessionPlayers: {
            some: { sessionId },
          },
          id: {
            notIn: excluded,
          },
        },
        data: {
          gamesWaited: { increment: 1 },
        },
      }),
      this.prisma.sessionPlayer.updateMany({
        where: {
          sessionId,
          playerId: { notIn: excluded },
          availability: 'AVAILABLE',
        },
        data: {
          roundsRested: { increment: 1 },
        },
      }),
    ]);
  }
}