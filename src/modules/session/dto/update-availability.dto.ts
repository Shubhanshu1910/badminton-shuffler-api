import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum AvailabilityDto {
  AVAILABLE = 'AVAILABLE',
  RESTING = 'RESTING',
  LEFT = 'LEFT',
}

export class UpdateAvailabilityDto {
  @ApiProperty({
    enum: AvailabilityDto,
    description:
      'AVAILABLE: eligible to be scheduled. RESTING: temporarily sitting out. LEFT: has left the session (can rejoin by setting AVAILABLE).',
  })
  @IsEnum(AvailabilityDto)
  availability: AvailabilityDto;
}
