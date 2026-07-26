import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MatchStatus } from '@prisma/client';

import { RoundRepository } from '../repositories/round.repository';
import { ShuffleService } from '../../shuffle/services/shuffle.service';
import { ShufflePlayer } from '../../shuffle/interfaces/player.interface';
import { RotationUtil } from '../../shuffle/utils/rotation.util';
import { TeamUtil } from '../../shuffle/utils/team.util';
import { GameMode, SkillMode, slotsPerCourt } from '../../shuffle/engine';
import { skillToNumber } from '../../shuffle/skill.util';
import { SocketService } from '../../socket/services/socket.service';

@Injectable()
export class RoundService {
  constructor(
    private readonly repository: RoundRepository,
    private readonly shuffleService: ShuffleService,
    private readonly socketService: SocketService,
  ) {}

  private async buildShufflePlayers(
    sessionId: string,
  ): Promise<ShufflePlayer[]> {
    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);

    const { partnerHistory, opponentHistory } =
      await this.repository.buildPartnerHistories(sessionId);

    return sessionPlayers.map((sp) => {
      // Prefer the named SkillLevel enum; fall back to the legacy Int column.
      const named = skillToNumber(sp.player.skill);
      const skillLevel = named ?? sp.player.skillLevel;
      return {
        id: sp.player.id,
        name: sp.player.name,
        skillLevel,
        gamesPlayed: sp.player.gamesPlayed,
        gamesWaited: sp.player.gamesWaited,
        lastRoundPlayed: 0,
        availability: sp.availability,
        partnerHistory: partnerHistory[sp.player.id] ?? {},
        opponentHistory: opponentHistory[sp.player.id] ?? {},
        lockedPartnerId: sp.lockedPartnerId ?? null,
      };
    });
  }

  /**
   * Pick exactly `seats` players from an ordered available pool for a FCFS
   * court rematch, keeping locked doubles pairs together. A pair is taken as a
   * unit; if adding a pair would overflow the court it is skipped in favour of
   * solos. Returns fewer than `seats` players only if the court cannot be
   * filled without splitting a pair (caller then rests them).
   */
  private pickCourtPlayersWithPairs(
    available: ShufflePlayer[],
    seats: number,
  ): ShufflePlayer[] {
    const byId = new Map(available.map((p) => [p.id, p]));
    const chosen: ShufflePlayer[] = [];
    const consumed = new Set<string>();

    const isValidPair = (p: ShufflePlayer) => {
      const partnerId = p.lockedPartnerId;
      if (!partnerId) return null;
      const partner = byId.get(partnerId);
      // Only honour mutual locks whose partner is also available.
      if (!partner || partner.lockedPartnerId !== p.id) return null;
      return partner;
    };

    for (const p of available) {
      if (chosen.length >= seats) break;
      if (consumed.has(p.id)) continue;

      const partner = isValidPair(p);
      if (partner && !consumed.has(partner.id)) {
        // Take the pair only if both fit on the court together.
        if (chosen.length + 2 <= seats) {
          chosen.push(p, partner);
          consumed.add(p.id);
          consumed.add(partner.id);
        }
        // Otherwise skip this pair; a later solo may fill the last seat.
        continue;
      }

      if (!partner) {
        chosen.push(p);
        consumed.add(p.id);
      }
    }

    return chosen.slice(0, seats);
  }

  /**
   * Form teams for a FCFS rematch court, keeping any locked pair on the same
   * team. Falls back to the balanced TeamUtil pairing when no lock applies.
   */
  private formRematchTeams(
    courtPlayers: ShufflePlayer[],
    courtIndex: number,
    roundNumber: number,
  ) {
    // Find a locked pair among the four; if present, force them onto team A and
    // the other two onto team B so the pair always plays together.
    for (let i = 0; i < courtPlayers.length; i++) {
      const partnerId = courtPlayers[i].lockedPartnerId;
      if (!partnerId) continue;
      const j = courtPlayers.findIndex(
        (p) => p.id === partnerId && p.lockedPartnerId === courtPlayers[i].id,
      );
      if (j > -1 && j !== i) {
        const pair = [courtPlayers[i], courtPlayers[j]];
        const rest = courtPlayers.filter((_, idx) => idx !== i && idx !== j);
        return { teamA: pair, teamB: rest };
      }
    }

    return TeamUtil.createTeams(courtPlayers, courtIndex, roundNumber);
  }

  private mapMatchPlayers(
    match: any,
    sessionPlayers: Awaited<
      ReturnType<RoundRepository['getSessionPlayers']>
    >,
  ) {
    const teamA = match.players
      .filter((p: any) => p.team === 1)
      .map((p: any) => ({
        id: p.player.id,
        name: p.player.name,
        skillLevel: p.player.skillLevel,
        team: 1,
        position: p.position,
      }));

    const teamB = match.players
      .filter((p: any) => p.team === 2)
      .map((p: any) => ({
        id: p.player.id,
        name: p.player.name,
        skillLevel: p.player.skillLevel,
        team: 2,
        position: p.position,
      }));

    return {
      matchId: match.id,
      courtId: match.courtId,
      courtNumber: match.court?.courtNumber ?? 0,
      status: match.status,
      teamA,
      teamB,
      players: match.players.map((p: any) => ({
        id: p.player.id,
        name: p.player.name,
        skillLevel: p.player.skillLevel,
        team: p.team,
        position: p.position,
      })),
    };
  }

  private async computeWaitingPlayers(
    sessionId: string,
    roundId: string,
  ) {
    const shufflePlayers =
      await this.buildShufflePlayers(sessionId);

    const activeIds =
      await this.repository.getActivePlayerIdsInRound(roundId);

    const sorted = RotationUtil.sortPlayers(shufflePlayers);

    return sorted
      .filter((p) => !activeIds.has(p.id))
      .filter((p) => (p.availability ?? 'AVAILABLE') === 'AVAILABLE')
      .map((p) => ({
        id: p.id,
        name: p.name,
        skillLevel: p.skillLevel,
      }));
  }

  private pickDisplayMatches(matches: any[]) {
    const byCourt = new Map<string, any[]>();

    for (const match of matches) {
      const list = byCourt.get(match.courtId) ?? [];
      list.push(match);
      byCourt.set(match.courtId, list);
    }

    const display: any[] = [];

    for (const courtMatches of byCourt.values()) {
      courtMatches.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime(),
      );

      const active = courtMatches.find(
        (m) => m.status !== MatchStatus.COMPLETED,
      );

      display.push(active ?? courtMatches[0]);
    }

    return display.sort(
      (a, b) =>
        (a.court?.courtNumber ?? 0) -
        (b.court?.courtNumber ?? 0),
    );
  }

  private async formatRoundView(sessionId: string, round: any) {
    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);

    const displayMatches = this.pickDisplayMatches(round.matches);

    const matches = displayMatches.map((match: any) =>
      this.mapMatchPlayers(match, sessionPlayers),
    );

    const waitingPlayers = await this.computeWaitingPlayers(
      sessionId,
      round.id,
    );

    const activeMatches = displayMatches.filter(
      (m: any) => m.status !== MatchStatus.COMPLETED,
    ).length;

    return {
      id: round.id,
      roundNumber: round.roundNumber,
      status: round.status,
      matches,
      activeMatches,
      waitingPlayers,
      waitingCount: waitingPlayers.length,
    };
  }

  /**
   * Run the shuffle for a session and persist the resulting matches onto the
   * given round. Shared by generate() (new round) and reshuffle()/manual()
   * (rebuild of an un-started round). Returns the client-facing payload.
   */
  private async persistShuffleResult(
    sessionId: string,
    round: { id: string; roundNumber: number },
    result: {
      matches: { courtNumber: number; players: string[]; teamA: string[]; teamB: string[] }[];
      waitingPlayers: string[];
    },
    sessionCourts: Awaited<ReturnType<RoundRepository['getSessionCourts']>>,
    sessionPlayers: Awaited<ReturnType<RoundRepository['getSessionPlayers']>>,
  ) {
    const playingIds: string[] = [];
    const generatedMatches: any[] = [];

    const lookup = (id: string) =>
      sessionPlayers.find((p) => p.player.id === id)!;

    for (let i = 0; i < result.matches.length; i++) {
      const match = await this.repository.createMatch(
        round.id,
        sessionCourts[i].court.id,
      );

      await this.repository.createMatchPlayers(
        match.id,
        result.matches[i].teamA,
        result.matches[i].teamB,
      );

      playingIds.push(
        ...result.matches[i].teamA,
        ...result.matches[i].teamB,
      );

      generatedMatches.push({
        matchId: match.id,
        courtId: sessionCourts[i].court.id,
        courtNumber: result.matches[i].courtNumber,
        status: MatchStatus.PENDING,
        teamA: result.matches[i].teamA.map((id) => ({
          id: lookup(id).player.id,
          name: lookup(id).player.name,
          skillLevel: lookup(id).player.skillLevel,
        })),
        teamB: result.matches[i].teamB.map((id) => ({
          id: lookup(id).player.id,
          name: lookup(id).player.name,
          skillLevel: lookup(id).player.skillLevel,
        })),
        players: result.matches[i].players.map((id) => ({
          id: lookup(id).player.id,
          name: lookup(id).player.name,
        })),
      });
    }

    await this.repository.resetGamesWaited(playingIds);
    await this.repository.incrementGamesWaited(sessionId, playingIds);

    const waitingPlayers = result.waitingPlayers.map((id) => ({
      id: lookup(id).player.id,
      name: lookup(id).player.name,
      skillLevel: lookup(id).player.skillLevel,
    }));

    return {
      round,
      matches: generatedMatches,
      waitingPlayers,
      waitingCount: waitingPlayers.length,
    };
  }

  async generate(sessionId: string) {
    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);

    const sessionCourts =
      await this.repository.getSessionCourts(sessionId);

    const session = await this.repository.getSessionById(sessionId);
    const gameMode: GameMode =
      (session?.gameMode as GameMode) ?? 'DOUBLES';
    const minPlayers = slotsPerCourt(gameMode);

    if (sessionPlayers.length < minPlayers) {
      throw new NotFoundException(
        `Minimum ${minPlayers} players required.`,
      );
    }

    if (sessionCourts.length === 0) {
      throw new NotFoundException('No courts assigned.');
    }

    const latestRound =
      await this.repository.getLatestRound(sessionId);

    const roundNumber = latestRound?.roundNumber
      ? latestRound.roundNumber + 1
      : 1;

    const skillMode: SkillMode =
      (session?.skillMode as SkillMode) ?? 'NONE';

    const players = await this.buildShufflePlayers(sessionId);

    const result = this.shuffleService.shuffle(
      players,
      sessionCourts.length,
      roundNumber,
      { gameMode, skillMode },
    );

    const round = await this.repository.createRound(
      sessionId,
      roundNumber,
    );

    return this.persistShuffleResult(
      sessionId,
      round,
      result,
      sessionCourts,
      sessionPlayers,
    );
  }

  /**
   * Regenerate the CURRENT round before any of its matches have started.
   * Deletes the round's pending matches and re-runs the shuffle, so organisers
   * can "shuffle again" until they are happy. Refuses if a match has begun.
   */
  async reshuffle(sessionId: string) {
    const round = await this.repository.getCurrentRound(sessionId);
    if (!round) {
      throw new NotFoundException('No round to reshuffle.');
    }

    if (await this.repository.hasStartedMatches(round.id)) {
      throw new BadRequestException(
        'Cannot reshuffle after a match has started.',
      );
    }

    const sessionCourts =
      await this.repository.getSessionCourts(sessionId);
    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);
    const session = await this.repository.getSessionById(sessionId);
    const gameMode: GameMode =
      (session?.gameMode as GameMode) ?? 'DOUBLES';
    const skillMode: SkillMode =
      (session?.skillMode as SkillMode) ?? 'NONE';

    await this.repository.deleteRoundMatches(round.id);

    const players = await this.buildShufflePlayers(sessionId);
    const result = this.shuffleService.shuffle(
      players,
      sessionCourts.length,
      round.roundNumber,
      { gameMode, skillMode },
    );

    const payload = await this.persistShuffleResult(
      sessionId,
      { id: round.id, roundNumber: round.roundNumber },
      result,
      sessionCourts,
      sessionPlayers,
    );

    this.socketService.emitToSession(
      sessionId,
      'round-generated',
      payload,
    );

    return payload;
  }

  /**
   * Rebuild the current round from organiser-specified teams (pick-your-
   * teammate). Validates via the engine (no duplicate/unavailable players,
   * correct team sizes). Refuses if a match has already started.
   */
  async manual(
    sessionId: string,
    manualMatches: { teamA: string[]; teamB: string[] }[],
  ) {
    const round = await this.repository.getCurrentRound(sessionId);
    if (!round) {
      throw new NotFoundException('No round to set teams for.');
    }

    if (await this.repository.hasStartedMatches(round.id)) {
      throw new BadRequestException(
        'Cannot change teams after a match has started.',
      );
    }

    const sessionCourts =
      await this.repository.getSessionCourts(sessionId);
    if (manualMatches.length > sessionCourts.length) {
      throw new BadRequestException(
        `Only ${sessionCourts.length} court(s) available.`,
      );
    }

    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);
    const session = await this.repository.getSessionById(sessionId);
    const gameMode: GameMode =
      (session?.gameMode as GameMode) ?? 'DOUBLES';

    const players = await this.buildShufflePlayers(sessionId);

    let result;
    try {
      result = this.shuffleService.shuffle(
        players,
        sessionCourts.length,
        round.roundNumber,
        { gameMode, teamMode: 'MANUAL', manualMatches },
      );
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Invalid manual teams.',
      );
    }

    await this.repository.deleteRoundMatches(round.id);

    const payload = await this.persistShuffleResult(
      sessionId,
      { id: round.id, roundNumber: round.roundNumber },
      result,
      sessionCourts,
      sessionPlayers,
    );

    this.socketService.emitToSession(
      sessionId,
      'round-generated',
      payload,
    );

    return payload;
  }

  async rematchCourt(
    sessionId: string,
    courtId: string,
    roundId: string,
  ) {
    const sessionCourts =
      await this.repository.getSessionCourts(sessionId);

    const courtIndex = sessionCourts.findIndex(
      (sc) => sc.court.id === courtId,
    );

    if (courtIndex < 0) {
      throw new NotFoundException('Court not assigned to session.');
    }

    const round =
      await this.repository.getCurrentRound(sessionId);

    if (!round || round.id !== roundId) {
      throw new NotFoundException('Round not found.');
    }

    const session = await this.repository.getSessionById(sessionId);
    const gameMode: GameMode =
      (session?.gameMode as GameMode) ?? 'DOUBLES';
    const seats = slotsPerCourt(gameMode);

    const shufflePlayers =
      await this.buildShufflePlayers(sessionId);

    const activeIds =
      await this.repository.getActivePlayerIdsInRound(roundId);

    const sorted = RotationUtil.sortPlayers(shufflePlayers);
    const available = sorted
      .filter((p) => !activeIds.has(p.id))
      .filter((p) => (p.availability ?? 'AVAILABLE') === 'AVAILABLE');

    if (available.length < seats) {
      const waitingPlayers = await this.computeWaitingPlayers(
        sessionId,
        roundId,
      );

      return {
        courtRematch: null,
        waitingPlayers,
        waitingCount: waitingPlayers.length,
        message: 'Not enough waiting players for court rematch.',
      };
    }

    // Fill the court keeping locked doubles pairs together (singles has none).
    const nextFour =
      gameMode === 'SINGLES'
        ? available.slice(0, seats)
        : this.pickCourtPlayersWithPairs(available, seats);

    // Pairing may leave us unable to fill a full court without splitting a pair.
    if (nextFour.length < seats) {
      const waitingPlayers = await this.computeWaitingPlayers(
        sessionId,
        roundId,
      );

      return {
        courtRematch: null,
        waitingPlayers,
        waitingCount: waitingPlayers.length,
        message: 'Not enough waiting players for court rematch.',
      };
    }

    const teams =
      gameMode === 'SINGLES'
        ? { teamA: [nextFour[0]], teamB: [nextFour[1]] }
        : this.formRematchTeams(nextFour, courtIndex, round.roundNumber);

    const teamAIds = teams.teamA.map((p) => p.id);
    const teamBIds = teams.teamB.map((p) => p.id);
    const playingIds = [...teamAIds, ...teamBIds];

    const newMatch = await this.repository.createMatch(
      roundId,
      courtId,
    );

    await this.repository.createMatchPlayers(
      newMatch.id,
      teamAIds,
      teamBIds,
    );

    await this.repository.resetGamesWaited(playingIds);
    await this.repository.incrementGamesWaited(
      sessionId,
      [
        ...Array.from(activeIds),
        ...playingIds,
      ],
    );

    const sessionPlayers =
      await this.repository.getSessionPlayers(sessionId);

    const matchPayload = {
      matchId: newMatch.id,
      courtId,
      courtNumber: sessionCourts[courtIndex].court.courtNumber,
      status: MatchStatus.PENDING,
      teamA: teams.teamA.map((p) => ({
        id: p.id,
        name: p.name,
        skillLevel: p.skillLevel,
      })),
      teamB: teams.teamB.map((p) => ({
        id: p.id,
        name: p.name,
        skillLevel: p.skillLevel,
      })),
      players: nextFour.map((p) => ({
        id: p.id,
        name: p.name,
        skillLevel: p.skillLevel,
      })),
    };

    const waitingPlayers = await this.computeWaitingPlayers(
      sessionId,
      roundId,
    );

    return {
      courtRematch: matchPayload,
      waitingPlayers,
      waitingCount: waitingPlayers.length,
    };
  }

  async getCurrentRound(sessionId: string) {
    const round =
      await this.repository.getCurrentRound(sessionId);

    if (!round) {
      throw new NotFoundException('No round found.');
    }

    return this.formatRoundView(sessionId, round);
  }
}
