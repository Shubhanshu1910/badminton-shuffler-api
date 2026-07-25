import {
  Body,
  Controller,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { RoundService } from '../services/round.service';
import { ManualTeamsDto } from '../dto/manual-teams.dto';

@ApiTags('Round')
@Controller('rounds')
export class RoundController {
  constructor(
    private readonly service: RoundService,
  ) {}

  @Post(':sessionId/generate')
  generate(
    @Param('sessionId') sessionId: string,
  ) {
    return this.service.generate(
      sessionId,
    );
  }

  @Post(':sessionId/reshuffle')
  reshuffle(
    @Param('sessionId') sessionId: string,
  ) {
    return this.service.reshuffle(sessionId);
  }

  @Post(':sessionId/manual')
  manual(
    @Param('sessionId') sessionId: string,
    @Body() dto: ManualTeamsDto,
  ) {
    return this.service.manual(sessionId, dto.matches);
  }

  @Get(':sessionId/current')
  getCurrentRound(
    @Param('sessionId') sessionId: string,
  ) {
    return this.service.getCurrentRound(
      sessionId,
    );
  }
}
