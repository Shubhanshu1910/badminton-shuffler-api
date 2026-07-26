import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export enum RotationTypeDto {
  ROUND_ROBIN = 'ROUND_ROBIN',
  FCFS = 'FCFS',
}

export enum GameModeDto {
  SINGLES = 'SINGLES',
  DOUBLES = 'DOUBLES',
}

export enum ScoringModeDto {
  SIMPLE = 'SIMPLE',
  DETAILED = 'DETAILED',
}

export enum SkillModeDto {
  NONE = 'NONE',
  BALANCED = 'BALANCED',
  SIMILAR = 'SIMILAR',
}

export class CreateSessionDto {
  @ApiProperty({
    example: 'Friday Evening Badminton',
  })
  @IsString()
  @Length(3, 100)
  title: string;

  @ApiPropertyOptional({
    example: 'Weekly badminton session',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    minimum: 1,
    maximum: 20,
    example: 2,
  })
  @IsInt()
  @Min(1)
  @Max(20)
  totalCourts: number;

  @ApiProperty({
    minimum: 2,
    maximum: 100,
    example: 16,
    description:
      'Session player cap. Minimum 2 (singles); doubles effectively needs 4+ to form a match.',
  })
  @IsInt()
  @Min(2)
  @Max(100)
  maxPlayers: number;

  @ApiPropertyOptional({
    enum: RotationTypeDto,
    default: RotationTypeDto.ROUND_ROBIN,
    description:
      'ROUND_ROBIN: full-round shuffle when all courts finish. FCFS: next 4 players fill a court as soon as it frees.',
  })
  @IsOptional()
  @IsEnum(RotationTypeDto)
  rotationType?: RotationTypeDto;

  @ApiPropertyOptional({
    enum: GameModeDto,
    default: GameModeDto.DOUBLES,
    description:
      'DOUBLES: 2v2 (4 players per court). SINGLES: 1v1 (2 players per court). Odd/indivisible counts are handled automatically via the resting pool.',
  })
  @IsOptional()
  @IsEnum(GameModeDto)
  gameMode?: GameModeDto;

  @ApiPropertyOptional({
    enum: ScoringModeDto,
    default: ScoringModeDto.SIMPLE,
    description:
      'SIMPLE: pick the winning team. DETAILED: enter per-game scores (best-of-3, 21 win-by-2 cap-30).',
  })
  @IsOptional()
  @IsEnum(ScoringModeDto)
  scoringMode?: ScoringModeDto;

  @ApiPropertyOptional({
    enum: SkillModeDto,
    default: SkillModeDto.NONE,
    description:
      'NONE: skill ignored. BALANCED: equalise team strength. SIMILAR: group similar-level players.',
  })
  @IsOptional()
  @IsEnum(SkillModeDto)
  skillMode?: SkillModeDto;
}