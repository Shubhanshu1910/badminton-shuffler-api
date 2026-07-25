import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class GameScoreDto {
  @ApiProperty({ example: 21 })
  @IsInt()
  @Min(0)
  @Max(30)
  teamAScore: number;

  @ApiProperty({ example: 15 })
  @IsInt()
  @Min(0)
  @Max(30)
  teamBScore: number;
}

export class FinishGameDto {
  @ApiPropertyOptional({
    example: 1,
    description:
      'Winning team (1 or 2). Required for SIMPLE scoring; ignored when `games` is provided (winner is derived from game scores).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2)
  winner?: number;

  @ApiPropertyOptional({
    type: [GameScoreDto],
    description:
      'Per-game scores for DETAILED (best-of-3) scoring. When provided, the match winner and points are computed from these games.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GameScoreDto)
  games?: GameScoreDto[];
}
