import { SkillLevel } from '@prisma/client';

/**
 * Map the named SkillLevel enum to a numeric strength (1-4) for the engine's
 * skill scoring. `null` (no skill set) returns null so the engine treats the
 * player as unrated.
 */
export function skillToNumber(skill: SkillLevel | null): number | null {
  switch (skill) {
    case 'BEGINNER':
      return 1;
    case 'INTERMEDIATE':
      return 2;
    case 'ADVANCED':
      return 3;
    case 'EXPERT':
      return 4;
    default:
      return null;
  }
}
