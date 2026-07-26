import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  ValidateNested,
} from 'class-validator';

export class ManualMatchDto {
  @ApiProperty({
    type: [String],
    description: 'Player ids for team A (1 for singles, 2 for doubles).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @IsString({ each: true })
  teamA: string[];

  @ApiProperty({
    type: [String],
    description: 'Player ids for team B (1 for singles, 2 for doubles).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @IsString({ each: true })
  teamB: string[];
}

export class ManualTeamsDto {
  @ApiProperty({
    type: [ManualMatchDto],
    description: 'One entry per court, in court order.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ManualMatchDto)
  matches: ManualMatchDto[];
}
