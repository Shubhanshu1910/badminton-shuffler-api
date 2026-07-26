import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export const SHOT_TYPES = [
  'SERVE',
  'CLEAR',
  'DROP',
  'SMASH',
  'NET',
  'BACKHAND',
] as const;

export class ShotRatingItemDto {
  @ApiProperty({ enum: SHOT_TYPES })
  @IsString()
  @IsIn(SHOT_TYPES as unknown as string[])
  shot: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;
}

export class SaveShotRatingsDto {
  @ApiPropertyOptional({ description: 'Session these ratings belong to.' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiProperty({ type: [ShotRatingItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShotRatingItemDto)
  ratings: ShotRatingItemDto[];
}
