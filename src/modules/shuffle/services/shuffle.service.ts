import { Injectable } from '@nestjs/common';

import { ShufflePlayer } from '../interfaces/player.interface';
import { ShuffleRound } from '../interfaces/round.interface';
import {
  EnginePlayer,
  GameMode,
  ShuffleOptions,
  generateRound,
} from '../engine';

export interface ShuffleServiceOptions {
  gameMode?: GameMode;
  teamMode?: 'RANDOM' | 'MANUAL';
  skillMode?: 'NONE' | 'BALANCED' | 'SIMILAR';
  manualMatches?: { teamA: string[]; teamB: string[] }[];
  rng?: () => number;
}

@Injectable()
export class ShuffleService {
  /**
   * Bridge the NestJS-facing ShufflePlayer shape into the pure engine's
   * EnginePlayer shape. `consecutiveRests` is derived from `gamesWaited` when
   * not explicitly provided — in this codebase gamesWaited is reset to 0 the
   * moment a player is put on a court, so it already tracks consecutive rests.
   */
  private toEnginePlayer(p: ShufflePlayer): EnginePlayer {
    return {
      id: p.id,
      name: p.name,
      skillLevel: p.skillLevel ?? null,
      gamesPlayed: p.gamesPlayed,
      gamesWaited: p.gamesWaited,
      lastRoundPlayed: p.lastRoundPlayed ?? 0,
      consecutiveRests: p.consecutiveRests ?? p.gamesWaited ?? 0,
      availability: p.availability ?? 'AVAILABLE',
      partnerHistory: p.partnerHistory ?? {},
      opponentHistory: p.opponentHistory ?? {},
      lockedPartnerId: p.lockedPartnerId ?? null,
    };
  }

  shuffle(
    players: ShufflePlayer[],
    totalCourts: number,
    roundNumber: number,
    options: ShuffleServiceOptions = {},
  ): ShuffleRound {
    const enginePlayers = players.map((p) => this.toEnginePlayer(p));

    const engineOptions: ShuffleOptions = {
      gameMode: options.gameMode ?? 'DOUBLES',
      teamMode: options.teamMode ?? 'RANDOM',
      skillMode: options.skillMode ?? 'NONE',
      manualMatches: options.manualMatches,
      rng: options.rng,
    };

    const result = generateRound(
      enginePlayers,
      totalCourts,
      roundNumber,
      engineOptions,
    );

    return {
      roundNumber: result.roundNumber,
      matches: result.matches.map((m) => ({
        courtNumber: m.courtNumber,
        players: m.players,
        teamA: m.teamA,
        teamB: m.teamB,
      })),
      waitingPlayers: result.waitingPlayers,
    };
  }
}
