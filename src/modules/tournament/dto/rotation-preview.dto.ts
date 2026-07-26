import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export enum RotationFormatDto {
  AMERICANO = 'AMERICANO',
  KING_OF_THE_COURT = 'KING_OF_THE_COURT',
}

export class RotationPreviewDto {
  @ApiProperty({ enum: RotationFormatDto })
  @IsEnum(RotationFormatDto)
  format: RotationFormatDto;

  @ApiProperty({
    type: [String],
    description: 'Player ids in seed order (min 4).',
  })
  @IsArray()
  @ArrayMinSize(4)
  @IsString({ each: true })
  playerIds: string[];

  @ApiPropertyOptional({
    description: 'Optional cap on the number of rounds (Americano).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxRounds?: number;
}
