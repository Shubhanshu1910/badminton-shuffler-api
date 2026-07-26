import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  IsArray,
  ArrayMinSize,
  IsOptional,
} from 'class-validator';

export class AddPlayerDto {
  @ApiProperty({
    example: [
      "playerId1",
      "playerId2"
    ]
  })
  @IsArray()
  @ArrayMinSize(1)
  playerIds: string[];

  /**
   * Locked doubles partner pairs. Each entry is a two-element array of player
   * ids [a, b] who must always play on the same team this session. Both ids
   * must also appear in `playerIds`. Optional — omit for no locked pairs.
   */
  @ApiPropertyOptional({
    example: [["playerId1", "playerId2"]],
    description:
      'Locked doubles partner pairs; each [a, b] plays on the same team.',
  })
  @IsOptional()
  @IsArray()
  pairs?: string[][];
}
