import {
    BadRequestException,
    ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { Messages } from '../../../common/constants/messages.constants';

import { AddCourtDto } from '../dto/add-court.dto';
import { AddPlayerDto } from '../dto/add-player.dto';
import { CreateSessionDto } from '../dto/create-session.dto';
import { UpdateSessionDto } from '../dto/update-session.dto';

import { SessionMapper } from '../mappers/session.mapper';
import { SessionRepository } from '../repositories/session.repository';
import { SessionStatus } from '../../../common/enums/session.enum';
import { RoundService } from '../../round/services/round.service';
import { SocketService } from '../../socket/services/socket.service';

@Injectable()
export class SessionService {
  constructor(
    private readonly repository: SessionRepository,
    private readonly roundService: RoundService,
    private readonly socketService: SocketService,
  ) {
     console.log('SessionGateway Created');
  }

  async create(dto: CreateSessionDto) {
    const session =
      await this.repository.create(dto);

    return SessionMapper.toResponse(session);
  }

  async findAll() {
    const sessions =
      await this.repository.findAll();

    return sessions.map(
      SessionMapper.toResponse,
    );
  }

  async findOne(id: string) {
    const session =
      await this.repository.findById(id);

    if (!session) {
      throw new NotFoundException(
        Messages.ERROR.NOT_FOUND,
      );
    }

    return SessionMapper.toResponse(session);
  }

  async update(
    id: string,
    dto: UpdateSessionDto,
  ) {
    await this.findOne(id);

    const session =
      await this.repository.update(id, dto);

    return SessionMapper.toResponse(session);
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.repository.delete(id);
  }

  /// Player + court ids that are already committed to an ACTIVE session, so the
  /// UI can stop the coordinator picking someone who is playing elsewhere.
  async busyResources() {
    return this.repository.getBusyResources();
  }

  async addPlayers(
    id: string,
    dto: AddPlayerDto,
  ) {
    await this.findOne(id);

    const pairs = this.normalisePairs(dto.playerIds, dto.pairs);

    return this.repository.addPlayers(
      id,
      dto.playerIds,
      pairs,
    );
  }

  /**
   * Validate locked doubles pairs against the players being added. Each pair
   * must be two DISTINCT ids, both present in `playerIds`, and no player may
   * appear in more than one pair. Throws a 400 on any violation.
   */
  private normalisePairs(
    playerIds: string[],
    pairs?: string[][],
  ): [string, string][] {
    if (!pairs || pairs.length === 0) return [];

    const known = new Set(playerIds);
    const used = new Set<string>();
    const result: [string, string][] = [];

    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2) {
        throw new BadRequestException(
          'Each pair must contain exactly two player ids.',
        );
      }

      const [a, b] = pair;
      if (a === b) {
        throw new BadRequestException(
          'A player cannot be paired with themselves.',
        );
      }
      if (!known.has(a) || !known.has(b)) {
        throw new BadRequestException(
          'Paired players must also be selected for the session.',
        );
      }
      if (used.has(a) || used.has(b)) {
        throw new BadRequestException(
          'A player can only be in one locked pair.',
        );
      }

      used.add(a);
      used.add(b);
      result.push([a, b]);
    }

    return result;
  }

  async assignCourts(
    id: string,
    dto: AddCourtDto,
  ) {
    await this.findOne(id);

    return this.repository.assignCourts(
      id,
      dto.courtIds,
    );
  }

  async start(id: string) {
  const session = await this.repository.findById(id);

  if (!session) {
    throw new NotFoundException(Messages.ERROR.NOT_FOUND);
  }

  if (session.status === SessionStatus.ACTIVE) {
    throw new ConflictException(
      'Session is already active.',
    );
  }

  const playerCount =
    await this.repository.getPlayerCount(id);

  const minPlayers = session.gameMode === 'SINGLES' ? 2 : 4;

  if (playerCount < minPlayers) {
    throw new BadRequestException(
      `At least ${minPlayers} players are required.`,
    );
  }

  const courtCount =
    await this.repository.getCourtCount(id);

  if (courtCount === 0) {
    throw new BadRequestException(
      'Assign at least one court.',
    );
  }

  
  await this.repository.startSession(id);
  const round =
    await this.roundService.generate(id);

this.socketService.emitToSession(
    id,
    'session-started',
    round,
);

return round;

}
async end(id: string) {
  await this.findOne(id);

  const updated =
    await this.repository.endSession(id);

  return SessionMapper.toResponse(updated);
}

async setAvailability(
  sessionId: string,
  playerId: string,
  availability: 'AVAILABLE' | 'RESTING' | 'LEFT',
) {
  await this.findOne(sessionId);

  const sessionPlayer = await this.repository.getSessionPlayer(
    sessionId,
    playerId,
  );

  if (!sessionPlayer) {
    throw new NotFoundException('Player is not part of this session.');
  }

  await this.repository.setPlayerAvailability(
    sessionId,
    playerId,
    availability,
  );

  const payload = {
    sessionId,
    playerId,
    playerName: sessionPlayer.player.name,
    availability,
  };

  this.socketService.emitToSession(
    sessionId,
    'player-availability-changed',
    payload,
  );

  return payload;
}
}