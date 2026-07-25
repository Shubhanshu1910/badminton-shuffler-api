import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { StatisticsService } from '../services/statistics.service';
import {
  LeaderboardQueryDto,
  LeaderboardSortDto,
  SortOrderDto,
} from '../dto/leaderboard-query.dto';

@ApiTags('Statistics')
@Controller('sessions/:sessionId')
export class StatisticsController {
  constructor(private readonly service: StatisticsService) {}

  @Get('leaderboard')
  @ApiOperation({ summary: 'Session leaderboard' })
  leaderboard(
    @Param('sessionId') sessionId: string,
    @Query() query: LeaderboardQueryDto,
  ) {
    return this.service.getLeaderboard(
      sessionId,
      query.sortBy ?? LeaderboardSortDto.WINS,
      query.order ?? SortOrderDto.DESC,
    );
  }

  @Get('statistics')
  @ApiOperation({ summary: 'Per-session statistics for all players' })
  sessionStatistics(@Param('sessionId') sessionId: string) {
    return this.service.getSessionStatistics(sessionId);
  }

  @Get('summary')
  @ApiOperation({ summary: 'Shareable session summary (text + structured)' })
  summary(@Param('sessionId') sessionId: string) {
    return this.service.getShareableSummary(sessionId);
  }

  @Get('players/:playerId/statistics')
  @ApiOperation({
    summary: 'Detailed statistics for one player in a session',
  })
  playerStatistics(
    @Param('sessionId') sessionId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.service.getPlayerStatistics(sessionId, playerId);
  }
}
