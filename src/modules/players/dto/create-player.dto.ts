import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';

export enum SkillLevelDto {
  BEGINNER = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
  EXPERT = 'EXPERT',
}

export class CreatePlayerDto {
  @ApiProperty({
    example: 'Shubhanshu Mishra',
  })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiPropertyOptional({
    example: '+91XXXXXXXXXX',
  })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: 5,
    example: 3,
    description: 'Legacy 1-5 skill. Optional; defaults to 3 (intermediate).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  skillLevel?: number;

  @ApiPropertyOptional({
    enum: SkillLevelDto,
    description:
      'Named skill level. Optional — players can have no skill level.',
  })
  @IsOptional()
  @IsEnum(SkillLevelDto)
  skill?: SkillLevelDto;

  @ApiPropertyOptional({
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}