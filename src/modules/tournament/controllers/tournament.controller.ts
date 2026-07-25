import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { TournamentService } from '../services/tournament.service';
import { CreateTournamentDto } from '../dto/create-tournament.dto';
import { ReportResultDto } from '../dto/report-result.dto';
import { RotationPreviewDto } from '../dto/rotation-preview.dto';

@ApiTags('Tournaments')
@Controller('tournaments')
export class TournamentController {
  constructor(private readonly service: TournamentService) {}

  @Post()
  @ApiOperation({ summary: 'Create a tournament with participants' })
  create(@Body() dto: CreateTournamentDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  getDetail(@Param('id') id: string) {
    return this.service.getDetail(id);
  }

  @Post(':id/generate')
  @ApiOperation({ summary: 'Generate bracket / schedule' })
  generate(@Param('id') id: string) {
    return this.service.generate(id);
  }

  @Get(':id/standings')
  standings(@Param('id') id: string) {
    return this.service.getStandings(id);
  }

  @Post('matches/:matchId/result')
  @ApiOperation({ summary: 'Report a match result' })
  reportResult(
    @Param('matchId') matchId: string,
    @Body() dto: ReportResultDto,
  ) {
    return this.service.reportResult(matchId, dto);
  }

  @Post('rotation/preview')
  @ApiOperation({
    summary: 'Preview an Americano / King of the Court schedule (stateless)',
  })
  previewRotation(@Body() dto: RotationPreviewDto) {
    return this.service.previewRotation(
      dto.format,
      dto.playerIds,
      dto.maxRounds,
    );
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
