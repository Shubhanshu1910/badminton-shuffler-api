import { Injectable } from '@nestjs/common';
import { Prisma, Player, ShotType } from '@prisma/client';

import { PlayerQueryDto } from '../dto/player-query.dto';
import { PrismaService } from '../../../../database/prisma.service';

@Injectable()
export class PlayerRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.PlayerCreateInput): Promise<Player> {
    return this.prisma.player.create({
      data,
    });
  }

  async findById(id: string): Promise<Player | null> {
    return this.prisma.player.findFirst({
      where: {
        id,
        deletedAt: null,
      },
    });
  }

  async findAll(query: PlayerQueryDto) {
    const { page, limit, search, isActive } = query;

    const where: Prisma.PlayerWhereInput = {
      deletedAt: null,
    };

    if (search) {
      where.name = {
        contains: search,
        mode: 'insensitive',
      };
    }

    if (typeof isActive === 'boolean') {
      where.isActive = isActive;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.player.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: {
          createdAt: 'desc',
        },
      }),
      this.prisma.player.count({ where }),
    ]);

    return {
      items,
      total,
    };
  }

  async update(
    id: string,
    data: Prisma.PlayerUpdateInput,
  ): Promise<Player> {
    return this.prisma.player.update({
      where: { id },
      data,
    });
  }

  async softDelete(id: string): Promise<Player> {
    return this.prisma.player.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async findByName(
    name: string,
  ): Promise<Player | null> {
    return this.prisma.player.findFirst({
      where: {
        name,
        deletedAt: null,
      },
    });
  }

  // ── Shot ratings ────────────────────────────────────────────────────────────

  /// Upsert a batch of shot ratings for a player (per session).
  async upsertShotRatings(
    playerId: string,
    sessionId: string | null,
    ratings: { shot: ShotType; rating: number }[],
  ) {
    await this.prisma.$transaction(
      ratings.map((r) =>
        this.prisma.playerShotRating.upsert({
          where: {
            playerId_sessionId_shot: {
              playerId,
              sessionId: sessionId ?? '',
              shot: r.shot,
            },
          },
          create: {
            playerId,
            sessionId: sessionId ?? '',
            shot: r.shot,
            rating: r.rating,
          },
          update: { rating: r.rating },
        }),
      ),
    );
  }

  /// All per-session stat rows for a player (career aggregation source).
  async getSessionStatsForPlayer(playerId: string) {
    return this.prisma.sessionPlayer.findMany({
      where: { playerId },
      include: {
        session: { select: { id: true, title: true, status: true } },
      },
    });
  }

  /// Every COMPLETED match the player featured in, with all participants —
  /// used to compute career best-partner / toughest-opponent across sessions.
  async getCompletedMatchesForPlayer(playerId: string) {
    return this.prisma.match.findMany({
      where: {
        status: 'COMPLETED',
        players: { some: { playerId } },
      },
      include: { players: { include: { player: true } } },
    });
  }

  /// Average rating per shot for a player (across all sessions, or one).
  async getShotAverages(playerId: string, sessionId?: string) {
    const grouped = await this.prisma.playerShotRating.groupBy({
      by: ['shot'],
      where: {
        playerId,
        ...(sessionId ? { sessionId } : {}),
      },
      _avg: { rating: true },
      _count: { rating: true },
    });
    return grouped.map((g) => ({
      shot: g.shot,
      avg: g._avg.rating ?? 0,
      count: g._count.rating,
    }));
  }
}