import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../database/prisma.service';

@Injectable()
export class StatisticsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getSessionPlayerStats(sessionId: string) {
    return this.prisma.sessionPlayer.findMany({
      where: { sessionId },
      include: { player: true },
    });
  }

  async getSessionPlayerStat(sessionId: string, playerId: string) {
    return this.prisma.sessionPlayer.findFirst({
      where: { sessionId, playerId },
      include: { player: true },
    });
  }

  async getSession(sessionId: string) {
    return this.prisma.session.findUnique({ where: { id: sessionId } });
  }

  /**
   * All completed matches of a session with their players — used to compute
   * head-to-head teammate / opponent records.
   */
  async getCompletedMatchesWithPlayers(sessionId: string) {
    return this.prisma.match.findMany({
      where: { round: { sessionId }, status: 'COMPLETED' },
      include: { players: { include: { player: true } } },
    });
  }

  async countPlayers(sessionId: string) {
    return this.prisma.sessionPlayer.count({ where: { sessionId } });
  }

  async countCourts(sessionId: string) {
    return this.prisma.sessionCourt.count({ where: { sessionId } });
  }

  async countRounds(sessionId: string) {
    return this.prisma.round.count({ where: { sessionId } });
  }

  async countCompletedMatches(sessionId: string) {
    return this.prisma.match.count({
      where: { round: { sessionId }, status: 'COMPLETED' },
    });
  }
}
