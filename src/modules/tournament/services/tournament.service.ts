import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { TournamentRepository } from '../repositories/tournament.repository';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { ReportResultDto } from '../dto/report-result.dto';
import { generateSingleElimination } from '../engine/single-elimination';
import { generateRoundRobin } from '../engine/round-robin';
import {
  generateAmericano,
  generateKingOfTheCourtInitial,
} from '../engine/rotation-formats';
import {
  GeneratedTournament,
  TournamentEntrant,
} from '../engine/tournament.types';

@Injectable()
export class TournamentService {
  constructor(private readonly repository: TournamentRepository) {}

  async create(dto: CreateTournamentDto) {
    const tournament = await this.repository.create({
      name: dto.name,
      format: dto.format,
      gameMode: dto.gameMode ?? 'SINGLES',
      totalCourts: dto.totalCourts,
    });

    // Persist participants in seed order.
    const participantRows = dto.entrants.map((e, i) => ({
      tournamentId: tournament.id,
      playerAId: e.playerAId,
      playerBId: e.playerBId ?? null,
      label: e.label ?? `Seed ${i + 1}`,
      seed: i + 1,
    }));
    await this.repository.addParticipants(participantRows);

    return this.getDetail(tournament.id);
  }

  async findAll() {
    return this.repository.findAll();
  }

  async getDetail(id: string) {
    const tournament = await this.repository.findById(id);
    if (!tournament) throw new NotFoundException('Tournament not found.');

    const participants = await this.repository.getParticipants(id);
    const matches = await this.repository.getMatches(id);

    return { tournament, participants, matches };
  }

  /**
   * Generate the bracket / schedule. Participants become engine entrants; the
   * chosen generator produces the match plan, which is persisted with
   * participant ids resolved from seed order. BYEs are auto-advanced.
   */
  async generate(id: string) {
    const tournament = await this.repository.findById(id);
    if (!tournament) throw new NotFoundException('Tournament not found.');

    const participants = await this.repository.getParticipants(id);
    if (participants.length < 2) {
      throw new BadRequestException('At least 2 participants are required.');
    }

    // Clear any previously generated matches (regeneration before start).
    await this.repository.deleteMatches(id);

    const entrants: TournamentEntrant[] = participants.map((p) => ({
      id: p.id,
      label: p.label,
    }));

    let plan: GeneratedTournament;
    if (tournament.format === 'ROUND_ROBIN') {
      plan = generateRoundRobin(entrants);
    } else if (tournament.format === 'SINGLE_ELIMINATION') {
      plan = generateSingleElimination(entrants);
    } else {
      throw new BadRequestException(
        `Format ${tournament.format} is not supported yet.`,
      );
    }

    // Assign courts round-robin across matches within the same round.
    const rows = plan.matches.map((m) => ({
      tournamentId: id,
      matchKey: m.key,
      round: m.round,
      position: m.position,
      participantAId: m.participantAId,
      participantBId: m.participantBId,
      nextMatchKey: m.nextMatchKey,
      nextSlot: m.nextSlot,
      status: (m.byeWinnerId ? 'BYE' : 'PENDING') as
        | 'BYE'
        | 'PENDING',
    }));
    await this.repository.createMatches(rows);

    await this.repository.updateTournament(id, {
      status: 'ACTIVE',
      rounds: plan.rounds,
      startedAt: new Date(),
    });

    // Auto-advance BYEs so the next round is populated immediately.
    for (const m of plan.matches) {
      if (m.byeWinnerId) {
        await this.propagateWinner(
          id,
          m.nextMatchKey,
          m.nextSlot,
          m.byeWinnerId,
        );
      }
    }

    return this.getDetail(id);
  }

  /**
   * Fill the winner into the slot of its next match (elimination progression).
   */
  private async propagateWinner(
    tournamentId: string,
    nextMatchKey: string | null,
    nextSlot: string | null,
    winnerParticipantId: string,
  ) {
    if (!nextMatchKey || !nextSlot) return;

    const field =
      nextSlot === 'A' ? 'participantAId' : 'participantBId';
    await this.repository.updateMatchByKey(tournamentId, nextMatchKey, {
      [field]: winnerParticipantId,
    } as Record<string, string>);
  }

  async reportResult(matchId: string, dto: ReportResultDto) {
    const match = await this.repository.getMatch(matchId);
    if (!match) throw new NotFoundException('Match not found.');

    if (match.status === 'COMPLETED') {
      throw new BadRequestException('Match already completed.');
    }

    const winnerId = dto.winnerParticipantId;
    if (
      winnerId !== match.participantAId &&
      winnerId !== match.participantBId
    ) {
      throw new BadRequestException(
        'Winner must be one of the two match participants.',
      );
    }

    const teamAScore = dto.teamAScore ?? 0;
    const teamBScore = dto.teamBScore ?? 0;

    await this.repository.updateMatch(matchId, {
      status: 'COMPLETED',
      winnerParticipantId: winnerId,
      teamAScore,
      teamBScore,
    });

    // Update standings for both participants (round robin / groups).
    const loserId =
      winnerId === match.participantAId
        ? match.participantBId
        : match.participantAId;

    await this.bumpStandings(
      match.participantAId,
      match.participantBId,
      winnerId,
      teamAScore,
      teamBScore,
    );

    // Elimination progression.
    if (match.nextMatchKey) {
      await this.propagateWinner(
        match.tournamentId,
        match.nextMatchKey,
        match.nextSlot,
        winnerId,
      );
      if (loserId) {
        await this.repository.updateParticipant(loserId, {
          eliminated: true,
        });
      }
    }

    // Complete the tournament if no matches remain.
    const remaining = (
      await this.repository.getMatches(match.tournamentId)
    ).filter((m) => m.status === 'PENDING' || m.status === 'PLAYING');
    if (remaining.length === 0) {
      await this.repository.updateTournament(match.tournamentId, {
        status: 'COMPLETED',
        endedAt: new Date(),
      });
    }

    return this.getDetail(match.tournamentId);
  }

  private async bumpStandings(
    participantAId: string | null,
    participantBId: string | null,
    winnerId: string,
    teamAScore: number,
    teamBScore: number,
  ) {
    const apply = async (
      pid: string | null,
      forPts: number,
      againstPts: number,
    ) => {
      if (!pid) return;
      await this.repository.updateParticipant(pid, {
        played: { increment: 1 },
        wins: pid === winnerId ? { increment: 1 } : undefined,
        losses: pid !== winnerId ? { increment: 1 } : undefined,
        pointsFor: { increment: forPts },
        pointsAgainst: { increment: againstPts },
      });
    };

    await apply(participantAId, teamAScore, teamBScore);
    await apply(participantBId, teamBScore, teamAScore);
  }

  /**
   * Standings sorted by wins, then point differential. Useful for round-robin
   * and group stages.
   */
  async getStandings(id: string) {
    const tournament = await this.repository.findById(id);
    if (!tournament) throw new NotFoundException('Tournament not found.');

    const participants = await this.repository.getParticipants(id);

    const sorted = [...participants].sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      const diffA = a.pointsFor - a.pointsAgainst;
      const diffB = b.pointsFor - b.pointsAgainst;
      if (diffB !== diffA) return diffB - diffA;
      return a.seed - b.seed;
    });

    return sorted.map((p, i) => ({
      rank: i + 1,
      participantId: p.id,
      label: p.label,
      played: p.played,
      wins: p.wins,
      losses: p.losses,
      pointsFor: p.pointsFor,
      pointsAgainst: p.pointsAgainst,
      pointsDiff: p.pointsFor - p.pointsAgainst,
    }));
  }

  async remove(id: string) {
    const tournament = await this.repository.findById(id);
    if (!tournament) throw new NotFoundException('Tournament not found.');
    return this.repository.softDelete(id);
  }

  /**
   * Stateless preview of a rotating-partner format (Americano / King of the
   * Court). These formats use ad-hoc per-round pairings that don't fit the
   * fixed 2-participant bracket model, so they are computed on demand and the
   * client drives scoring. Returns the generated schedule directly.
   */
  previewRotation(
    format: 'AMERICANO' | 'KING_OF_THE_COURT',
    playerIds: string[],
    maxRounds?: number,
  ) {
    const entrants: TournamentEntrant[] = playerIds.map((id, i) => ({
      id,
      label: `Player ${i + 1}`,
    }));

    if (format === 'AMERICANO') {
      return generateAmericano(entrants, maxRounds);
    }
    return generateKingOfTheCourtInitial(entrants);
  }
}
