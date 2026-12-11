// XP needed to reach each level: index 0 = Level 1. V1 stops at Level 3 (Train).
export const LEVEL_XP_THRESHOLDS = [0, 100, 1000];

// A player's level from their total XP (0-99 = 1, 100-999 = 2, 1000+ = 3)
export const getLevelFromXp = (xp: number): number =>
  Math.max(1, LEVEL_XP_THRESHOLDS.filter((threshold) => xp >= threshold).length);
