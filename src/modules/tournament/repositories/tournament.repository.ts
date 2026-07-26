import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../database/prisma.service';

@Injectable()
export class TournamentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.TournamentCreateInput) {
    return this.prisma.tournament.create({ data });
  }

  async findById(id: string) {
    return this.prisma.tournament.findFirst({
      where: { id, deletedAt: null },
    });
  }

  async findAll() {
    return this.prisma.tournament.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getParticipants(tournamentId: string) {
    return this.prisma.tournamentParticipant.findMany({
      where: { tournamentId },
      orderBy: { seed: 'asc' },
    });
  }

  async getMatches(tournamentId: string) {
    return this.prisma.tournamentMatch.findMany({
      where: { tournamentId },
      orderBy: [{ round: 'asc' }, { position: 'asc' }],
    });
  }

  async getMatch(id: string) {
    return this.prisma.tournamentMatch.findUnique({ where: { id } });
  }

  async getMatchByKey(tournamentId: string, matchKey: string) {
    return this.prisma.tournamentMatch.findFirst({
      where: { tournamentId, matchKey },
    });
  }

  async addParticipants(
    rows: Prisma.TournamentParticipantCreateManyInput[],
  ) {
    await this.prisma.tournamentParticipant.createMany({ data: rows });
  }

  async createMatches(
    rows: Prisma.TournamentMatchCreateManyInput[],
  ) {
    await this.prisma.tournamentMatch.createMany({ data: rows });
  }

  async updateTournament(
    id: string,
    data: Prisma.TournamentUpdateInput,
  ) {
    return this.prisma.tournament.update({ where: { id }, data });
  }

  async updateMatch(
    id: string,
    data: Prisma.TournamentMatchUpdateInput,
  ) {
    return this.prisma.tournamentMatch.update({ where: { id }, data });
  }

  async updateMatchByKey(
    tournamentId: string,
    matchKey: string,
    data: Prisma.TournamentMatchUpdateManyMutationInput,
  ) {
    await this.prisma.tournamentMatch.updateMany({
      where: { tournamentId, matchKey },
      data,
    });
  }

  async updateParticipant(
    id: string,
    data: Prisma.TournamentParticipantUpdateInput,
  ) {
    return this.prisma.tournamentParticipant.update({
      where: { id },
      data,
    });
  }

  async deleteMatches(tournamentId: string) {
    await this.prisma.tournamentMatch.deleteMany({ where: { tournamentId } });
  }

  async softDelete(id: string) {
    return this.prisma.tournament.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
