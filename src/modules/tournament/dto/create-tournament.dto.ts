import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export enum TournamentFormatDto {
  SINGLE_ELIMINATION = 'SINGLE_ELIMINATION',
  ROUND_ROBIN = 'ROUND_ROBIN',
}

export enum TournamentGameModeDto {
  SINGLES = 'SINGLES',
  DOUBLES = 'DOUBLES',
}

export class TournamentEntrantDto {
  @ApiProperty({ description: 'Player id (team member 1).' })
  @IsString()
  playerAId: string;

  @ApiPropertyOptional({
    description: 'Second player id for doubles teams.',
  })
  @IsOptional()
  @IsString()
  playerBId?: string;

  @ApiPropertyOptional({
    description: 'Display label; defaults to player name(s) if omitted.',
  })
  @IsOptional()
  @IsString()
  label?: string;
}

export class CreateTournamentDto {
  @ApiProperty({ example: 'Club Championship' })
  @IsString()
  @Length(3, 100)
  name: string;

  @ApiProperty({ enum: TournamentFormatDto })
  @IsEnum(TournamentFormatDto)
  format: TournamentFormatDto;

  @ApiPropertyOptional({
    enum: TournamentGameModeDto,
    default: TournamentGameModeDto.SINGLES,
  })
  @IsOptional()
  @IsEnum(TournamentGameModeDto)
  gameMode?: TournamentGameModeDto;

  @ApiProperty({ minimum: 1, maximum: 20, example: 2 })
  @IsInt()
  @Min(1)
  @Max(20)
  totalCourts: number;

  @ApiProperty({
    type: [TournamentEntrantDto],
    description: 'Participants in seed order (index 0 = top seed).',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => TournamentEntrantDto)
  entrants: TournamentEntrantDto[];
}
