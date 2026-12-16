/**
 * Shared types between client and server for the per-world leaderboard
 */

// The World data object's leaderboard map: profileId → "displayName|totalXp|level|totalToysCrafted". Holds only the top
// LEADERBOARD_SIZE players (server/constants.ts).
export type LeaderboardDataType = Record<string, string>;

// One ranked row, parsed from the stored string (see rankLeaderboard)
export interface LeaderboardEntryType {
  rank: number;
  profileId: string;
  displayName: string;
  level: number;
  totalXp: number;
  totalToysCrafted: number;
}

// GET /leaderboard
export interface LeaderboardResponseType {
  leaderboard: LeaderboardEntryType[]; // top LEADERBOARD_DISPLAY_SIZE (25), to list
  myEntry: LeaderboardEntryType | null; // the viewer's own row if they're in the stored top 100, even below the list
}
