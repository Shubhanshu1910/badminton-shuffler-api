import { Injectable } from '@nestjs/common';
import {
  Prisma,
  Session,
} from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';


@Injectable()
export class SessionRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async create(
    data: Prisma.SessionCreateInput,
  ): Promise<Session> {
    return this.prisma.session.create({
      data,
    });
  }

  async findById(
    id: string,
  ): Promise<Session | null> {
    return this.prisma.session.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });
  }

  async findAll() {
    return this.prisma.session.findMany({
      where: {
        deletedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async update(
    id: string,
    data: Prisma.SessionUpdateInput,
  ) {
    return this.prisma.session.update({
      where: {
        id,
      },
      data,
    });
  }

  async delete(id: string) {
    return this.prisma.session.update({
      where: {
        id,
      },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async assignCourts(
    sessionId: string,
    courtIds: string[],
  ) {
    return this.prisma.sessionCourt.createMany({
      data: courtIds.map((courtId) => ({
        sessionId,
        courtId,
      })),
      skipDuplicates: true,
    });
  }

  async addPlayers(
    sessionId: string,
    playerIds: string[],
    pairs: [string, string][] = [],
  ) {
    const created = await this.prisma.sessionPlayer.createMany({
      data: playerIds.map((playerId) => ({
        sessionId,
        playerId,
      })),
      skipDuplicates: true,
    });

    // Persist locked doubles partners symmetrically. Done as updates (not in the
    // createMany above) so it works whether a SessionPlayer row is new or was
    // already present. Players not in any pair keep lockedPartnerId = null.
    const lockedIds = new Set(pairs.flat());
    await this.prisma.sessionPlayer.updateMany({
      where: {
        sessionId,
        playerId: { in: playerIds.filter((id) => !lockedIds.has(id)) },
      },
      data: { lockedPartnerId: null },
    });

    for (const [a, b] of pairs) {
      await this.prisma.sessionPlayer.updateMany({
        where: { sessionId, playerId: a },
        data: { lockedPartnerId: b },
      });
      await this.prisma.sessionPlayer.updateMany({
        where: { sessionId, playerId: b },
        data: { lockedPartnerId: a },
      });
    }

    return created;
  }

  async setPlayerAvailability(
    sessionId: string,
    playerId: string,
    availability: 'AVAILABLE' | 'RESTING' | 'LEFT',
  ) {
    return this.prisma.sessionPlayer.updateMany({
      where: { sessionId, playerId },
      data: { availability },
    });
  }

  /// Distinct player and court ids attached to any ACTIVE (in-progress) session.
  async getBusyResources() {
    const activeSessions = await this.prisma.session.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      select: {
        sessionPlayers: { select: { playerId: true } },
        sessionCourts: { select: { courtId: true } },
      },
    });

    const playerIds = new Set<string>();
    const courtIds = new Set<string>();
    for (const s of activeSessions) {
      for (const sp of s.sessionPlayers) playerIds.add(sp.playerId);
      for (const sc of s.sessionCourts) courtIds.add(sc.courtId);
    }

    return {
      playerIds: [...playerIds],
      courtIds: [...courtIds],
    };
  }

  async getSessionPlayer(sessionId: string, playerId: string) {
    return this.prisma.sessionPlayer.findFirst({
      where: { sessionId, playerId },
      include: { player: true },
    });
  }

  async getPlayerCount(sessionId: string): Promise<number> {
  return this.prisma.sessionPlayer.count({
    where: {
      sessionId,
    },
  });
}

async getCourtCount(sessionId: string): Promise<number> {
  return this.prisma.sessionCourt.count({
    where: {
      sessionId,
    },
  });
}

async startSession(id: string) {
  return this.prisma.session.update({
    where: {
      id,
    },
    data: {
      status: 'ACTIVE',
      startedAt: new Date(),
      currentRound: 1,
    },
  });
}
async endSession(id: string) {
  return this.prisma.session.update({
    where: {
      id,
    },
    data: {
      status: 'COMPLETED',
      endedAt: new Date(),
    },
  });
}
}