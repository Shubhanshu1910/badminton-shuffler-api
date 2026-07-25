import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export enum LeaderboardSortDto {
  WINS = 'wins',
  WIN_PCT = 'winPct',
  POINTS = 'points',
  PLAYED = 'played',
}

export enum SortOrderDto {
  ASC = 'asc',
  DESC = 'desc',
}

export class LeaderboardQueryDto {
  @ApiPropertyOptional({
    enum: LeaderboardSortDto,
    default: LeaderboardSortDto.WINS,
  })
  @IsOptional()
  @IsEnum(LeaderboardSortDto)
  sortBy?: LeaderboardSortDto;

  @ApiPropertyOptional({
    enum: SortOrderDto,
    default: SortOrderDto.DESC,
  })
  @IsOptional()
  @IsEnum(SortOrderDto)
  order?: SortOrderDto;
}
