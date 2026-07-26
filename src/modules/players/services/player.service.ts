import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { buildPagination } from '../../../common/utils/pagination.util';
import { Messages } from '../../../common/constants/messages.constants';

import { ShotType } from '@prisma/client';

import { CreatePlayerDto } from '../dto/create-player.dto';
import { PlayerQueryDto } from '../dto/player-query.dto';
import { UpdatePlayerDto } from '../dto/update-player.dto';
import { SaveShotRatingsDto } from '../dto/shot-rating.dto';
import { PlayerRepository } from '../repositories/player.repository';
import { PlayerMapper } from '../mapper/player.mapper';

@Injectable()
export class PlayerService {
  constructor(
    private readonly repository: PlayerRepository,
  ) {}

  async create(dto: CreatePlayerDto) {
  const existingPlayer =
    await this.repository.findByName(dto.name);

  if (existingPlayer) {
    throw new ConflictException(
      'Player already exists.',
    );
  }

  const player = await this.repository.create(dto);

  return PlayerMapper.toResponse(player);
}

  async findAll(query: PlayerQueryDto) {
    const result = await this.repository.findAll(query);

    return buildPagination(
      PlayerMapper.toResponseList(result.items),
      result.total,
      query.page,
      query.limit,
    );
  }

  async findOne(id: string) {
    const player = await this.repository.findById(id);

    if (!player) {
      throw new NotFoundException(Messages.ERROR.NOT_FOUND);
    }

    return PlayerMapper.toResponse(player);
  }

  async update(
    id: string,
    dto: UpdatePlayerDto,
  ) {
    await this.findOne(id);

    const player =
  await this.repository.update(id, dto);

return PlayerMapper.toResponse(player);
  }

  async remove(id: string) {
    await this.findOne(id);

    const player =
  await this.repository.softDelete(id);
    return PlayerMapper.toResponse(player);
  }

  // ── Career (player-wise, across all sessions) ───────────────────────────────

  async getCareer(id: string) {
    const player = await this.repository.findById(id);
    if (!player) throw new NotFoundException(Messages.ERROR.NOT_FOUND);

    const sessionStats = await this.repository.getSessionStatsForPlayer(id);
    const matches = await this.repository.getCompletedMatchesForPlayer(id);

    // Aggregate per-session counters into a career total.
    const totals = sessionStats.reduce(
      (acc, sp) => {
        acc.matchesPlayed += sp.matchesPlayed;
        acc.matchesWon += sp.matchesWon;
        acc.matchesLost += sp.matchesLost;
        acc.pointsFor += sp.pointsFor;
        acc.pointsAgainst += sp.pointsAgainst;
        acc.longestStreak = Math.max(acc.longestStreak, sp.longestStreak);
        return acc;
      },
      {
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        pointsFor: 0,
        pointsAgainst: 0,
        longestStreak: 0,
      },
    );

    const winPct =
      totals.matchesPlayed > 0
        ? Math.round((totals.matchesWon / totals.matchesPlayed) * 1000) / 10
        : 0;

    // Best partner / toughest opponent across every session.
    const partners: Record<string, { name: string; wins: number; games: number }> = {};
    const opponents: Record<string, { name: string; losses: number; games: number }> = {};

    for (const m of matches) {
      const me = m.players.find((p) => p.playerId === id);
      if (!me || m.winner == null) continue;
      const won = me.team === m.winner;
      for (const p of m.players) {
        if (p.playerId === id) continue;
        if (p.team === me.team) {
          const e = (partners[p.playerId] ??= {
            name: p.player.name,
            wins: 0,
            games: 0,
          });
          e.games++;
          if (won) e.wins++;
        } else {
          const e = (opponents[p.playerId] ??= {
            name: p.player.name,
            losses: 0,
            games: 0,
          });
          e.games++;
          if (!won) e.losses++;
        }
      }
    }

    const bestPartner = Object.values(partners)
      .filter((p) => p.games >= 1)
      .sort((a, b) => b.wins - a.wins || b.games - a.games)[0];
    const toughestOpponent = Object.values(opponents)
      .filter((p) => p.games >= 1)
      .sort((a, b) => b.losses - a.losses || b.games - a.games)[0];

    // Career shot profile (all sessions) reuses the same aggregation.
    const shotProfile = await this.getShotProfile(id);

    return {
      playerId: id,
      name: player.name,
      sessionsPlayed: sessionStats.filter((s) => s.matchesPlayed > 0).length,
      ...totals,
      winPct,
      pointsDiff: totals.pointsFor - totals.pointsAgainst,
      bestPartner: bestPartner ?? null,
      toughestOpponent: toughestOpponent ?? null,
      shotProfile,
    };
  }

  // ── Shot ratings & coaching ─────────────────────────────────────────────────

  async saveShotRatings(id: string, dto: SaveShotRatingsDto) {
    await this.findOne(id);
    await this.repository.upsertShotRatings(
      id,
      dto.sessionId ?? null,
      dto.ratings.map((r) => ({ shot: r.shot as ShotType, rating: r.rating })),
    );
    return this.getShotProfile(id, dto.sessionId);
  }

  /// A player's shot profile: per-shot averages, the weakest shot, and a
  /// concrete coaching tip when that shot is below a healthy threshold.
  async getShotProfile(id: string, sessionId?: string) {
    await this.findOne(id);
    const averages = await this.repository.getShotAverages(id, sessionId);

    const rated = averages.filter((a) => a.count > 0);
    if (rated.length === 0) {
      return { shots: [], weakest: null, tip: null, hasData: false };
    }

    const weakest = rated.reduce((lo, a) => (a.avg < lo.avg ? a : lo), rated[0]);
    const strongest =
      rated.reduce((hi, a) => (a.avg > hi.avg ? a : hi), rated[0]);

    return {
      shots: averages.map((a) => ({
        shot: a.shot,
        avg: Number(a.avg.toFixed(1)),
        rated: a.count > 0,
      })),
      strongest: { shot: strongest.shot, avg: Number(strongest.avg.toFixed(1)) },
      weakest: { shot: weakest.shot, avg: Number(weakest.avg.toFixed(1)) },
      // Only nudge if the weakest shot is genuinely weak (< 3 / 5).
      tip: weakest.avg < 3 ? this.coachingTip(weakest.shot) : null,
      hasData: true,
    };
  }

  private coachingTip(shot: ShotType): string {
    const tips: Record<ShotType, string> = {
      SERVE:
        'Practise low, tight serves: aim just over the net and vary short/flick to keep opponents guessing.',
      CLEAR:
        'Work on defensive clears — hit deep to the back tramlines to reset rallies and buy recovery time.',
      DROP:
        'Refine your drop shots: contact early and steep, disguise it like a clear until the last moment.',
      SMASH:
        'Build your smash: rotate the hips, snap the wrist, and steepen the angle rather than just hitting harder.',
      NET:
        'Sharpen net play: get the racket up early, take the shuttle high, and practise tight spinning net shots.',
      BACKHAND:
        'Strengthen the backhand: shorten the grip, use forearm rotation, and drill backhand clears from the rear court.',
    };
    return tips[shot];
  }
}