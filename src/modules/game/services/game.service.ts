import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MatchStatus, RotationType } from '@prisma/client';

import { GameRepository } from '../repositories/game.repository';
import { StartGameDto } from '../dto/start-game.dto';
import { UpdateScoreDto } from '../dto/update-score.dto';
import { FinishGameDto } from '../dto/finish-game.dto';
import { SocketService } from '../../socket/services/socket.service';
import { RoundService } from '../../round/services/round.service';
import {
  evaluateMatch,
  gameWinner,
  totalPoints,
} from '../scoring/badminton-scoring';

@Injectable()
export class GameService {
  constructor(
    private readonly repository: GameRepository,
    private readonly roundService: RoundService,
    private readonly socketService: SocketService,
  ) {}

  async start(dto: StartGameDto) {
    const match = await this.repository.findById(dto.matchId);

    if (!match) {
      throw new NotFoundException('Match not found.');
    }

    if (match.status !== MatchStatus.PENDING) {
      throw new BadRequestException('Match has already started.');
    }

    const startedMatch = await this.repository.startMatch(dto.matchId);

    this.socketService.emitToSession(
      match.round.sessionId,
      'match-started',
      startedMatch,
    );

    return startedMatch;
  }

  async updateScore(id: string, dto: UpdateScoreDto) {
    const match = await this.repository.findById(id);

    if (!match) {
      throw new NotFoundException('Match not found.');
    }

    if (match.status !== MatchStatus.PLAYING) {
      throw new BadRequestException('Match is not in progress.');
    }

    const updatedMatch = await this.repository.updateScore(
      id,
      dto.teamAScore,
      dto.teamBScore,
    );

    this.socketService.emitToSession(
      match.round.sessionId,
      'score-updated',
      updatedMatch,
    );

    return updatedMatch;
  }

  async finish(id: string, dto: FinishGameDto) {
    const match = await this.repository.findById(id);

    if (!match) {
      throw new NotFoundException('Match not found.');
    }

    if (match.status !== MatchStatus.PLAYING) {
      throw new BadRequestException('Match is not currently playing.');
    }

    const sessionId = match.round.sessionId;
    const rotationType =
      match.round.session?.rotationType ?? RotationType.ROUND_ROBIN;

    // Derive the outcome. DETAILED scoring passes per-game scores; SIMPLE
    // scoring passes just the winning team.
    let winner: number;
    let gamesWonByA = 0;
    let gamesWonByB = 0;
    let pointsA = 0;
    let pointsB = 0;
    let summary: { teamAScore: number; teamBScore: number } | undefined;

    if (dto.games && dto.games.length > 0) {
      const result = evaluateMatch(dto.games);
      if (!result.complete) {
        throw new BadRequestException(
          'Game scores do not decide a best-of-3 match yet.',
        );
      }
      winner = result.winner;
      gamesWonByA = result.gamesWonByA;
      gamesWonByB = result.gamesWonByB;
      const pts = totalPoints(dto.games);
      pointsA = pts.teamA;
      pointsB = pts.teamB;
      // Match-level summary score = games won per side.
      summary = { teamAScore: gamesWonByA, teamBScore: gamesWonByB };

      await this.repository.replaceMatchGames(
        id,
        dto.games.map((g) => ({
          teamAScore: g.teamAScore,
          teamBScore: g.teamBScore,
          winner: gameWinner(g.teamAScore, g.teamBScore),
        })),
      );
    } else {
      if (dto.winner !== 1 && dto.winner !== 2) {
        throw new BadRequestException(
          'winner (1 or 2) is required for simple scoring.',
        );
      }
      winner = dto.winner;
      // Simple mode: attribute a single "game" to the winner for stats.
      gamesWonByA = winner === 1 ? 1 : 0;
      gamesWonByB = winner === 2 ? 1 : 0;
      // If a real score was recorded (via updateScore before finishing), carry
      // it into points so the margin shows up in stats/head-to-head. A nominal
      // 1–0 (swipe-only) contributes a +1 margin, which is harmless.
      pointsA = match.teamAScore ?? 0;
      pointsB = match.teamBScore ?? 0;
      summary = { teamAScore: pointsA, teamBScore: pointsB };
    }

    const completed = await this.repository.finishMatch(id, winner, summary);

    await this.repository.updatePlayerStatistics(id, sessionId, {
      winner,
      gamesWonByA,
      gamesWonByB,
      pointsA,
      pointsB,
    });

    await this.repository.incrementWaitAfterMatch(
      sessionId,
      completed.roundId,
    );

    const roundCompleted =
      await this.repository.areAllMatchesCompleted(completed.roundId);

    const currentRound =
      await this.roundService.getCurrentRound(sessionId);

    const finishPayload = {
      match: completed,
      roundCompleted,
      waitingPlayers: currentRound.waitingPlayers,
      waitingCount: currentRound.waitingCount,
    };

    this.socketService.emitToSession(
      sessionId,
      'match-finished',
      finishPayload,
    );

    if (rotationType === RotationType.FCFS) {
      const rematch = await this.roundService.rematchCourt(
        sessionId,
        match.courtId,
        completed.roundId,
      );

      if (rematch.courtRematch) {
        await this.repository.startMatch(rematch.courtRematch.matchId);

        this.socketService.emitToSession(
          sessionId,
          'court-rematch',
          rematch,
        );
      } else {
        this.socketService.emitToSession(
          sessionId,
          'court-rematch',
          rematch,
        );
      }

      const refreshed =
        await this.roundService.getCurrentRound(sessionId);

      return {
        ...finishPayload,
        courtRematch: rematch.courtRematch,
        waitingPlayers: refreshed.waitingPlayers,
        waitingCount: refreshed.waitingCount,
        rotationType,
      };
    }

    if (roundCompleted) {
      const nextRound =
        await this.roundService.generate(sessionId);

      this.socketService.emitToSession(
        sessionId,
        'next-round',
        nextRound,
      );

      return {
        ...finishPayload,
        nextRound,
        rotationType,
      };
    }

    return {
      ...finishPayload,
      rotationType,
    };
  }
}
