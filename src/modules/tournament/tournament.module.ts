import { Module } from '@nestjs/common';

import { TournamentController } from './controllers/tournament.controller';
import { TournamentService } from './services/tournament.service';
import { TournamentRepository } from './repositories/tournament.repository';

@Module({
  controllers: [TournamentController],
  providers: [TournamentService, TournamentRepository],
  exports: [TournamentService],
})
export class TournamentModule {}
