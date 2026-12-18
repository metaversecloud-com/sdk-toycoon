import { LeaderboardDataType } from "@shared/types/LeaderboardTypes.js";
import { Credentials } from "../../types/index.js";
import { LEADERBOARD_CACHE_MS, LEADERBOARD_SIZE, LEADERBOARD_TRIM_SLACK } from "../../constants.js";
import { initializeWorldData } from "../initializeWorldData.js";
import { standardizeError } from "../standardizeError.js";
import { World } from "../topiaInit.js";
import { LeaderboardStatsType, rankLeaderboard, serializeLeaderboardEntry } from "./leaderboardEntries.js";
import { trimLeaderboard } from "./trimLeaderboard.js";

// Most worlds this server keeps a leaderboard copy for; the least recently read is forgotten first
const MAX_CACHED_WORLDS = 500;

// This server's copy of each world's leaderboard (urlSlug → rows and when they were read). Rows this server writes are
// added as it goes; rows from other servers show up on the next read.
const leaderboardCache = new Map<string, { leaderboard: LeaderboardDataType; readAt: number }>();

// Forgets this server's copy of a world's leaderboard, so the next update reads it again (e.g. after a reset)
export const forgetCachedLeaderboard = (urlSlug: string) => leaderboardCache.delete(urlSlug);

// This world's leaderboard, read (and trimmed to LEADERBOARD_SIZE) at most once per LEADERBOARD_CACHE_MS. Reading also
// makes sure the World data object has its leaderboard map, so dot-path writes into it are safe.
const getCachedLeaderboard = async (credentials: Credentials) => {
  const { urlSlug } = credentials;
  const cached = leaderboardCache.get(urlSlug);
  if (cached && Date.now() - cached.readAt < LEADERBOARD_CACHE_MS) return cached;

  const { world, worldData } = await initializeWorldData(credentials);
  const leaderboard = await trimLeaderboard({ world, leaderboard: worldData.leaderboard });
  const fresh = { leaderboard: { ...leaderboard }, readAt: Date.now() };

  leaderboardCache.delete(urlSlug);
  leaderboardCache.set(urlSlug, fresh);
  if (leaderboardCache.size > MAX_CACHED_WORLDS) {
    const oldestUrlSlug = leaderboardCache.keys().next().value;
    if (oldestUrlSlug !== undefined) leaderboardCache.delete(oldestUrlSlug);
  }
  return fresh;
};

// Whether a row with these stats belongs on the board: the player is already on it, the board isn't full, or they
// beat its last row (same order as rankLeaderboard: total XP, then toys crafted)
const makesTheBoard = (
  leaderboard: LeaderboardDataType,
  profileId: string,
  { totalXp, totalToysCrafted }: Pick<LeaderboardStatsType, "totalXp" | "totalToysCrafted">,
) => {
  if (leaderboard[profileId]) return true;
  const ranked = rankLeaderboard(leaderboard);
  if (ranked.length < LEADERBOARD_SIZE) return true;

  const last = ranked[LEADERBOARD_SIZE - 1];
  return totalXp > last.totalXp || (totalXp === last.totalXp && totalToysCrafted > last.totalToysCrafted);
};

/**
 * Upserts the visitor's row on this world's leaderboard (the World data object's leaderboard map). Call after anything
 * that changes XP, level, or toys crafted. The leaderboard keeps only the top LEADERBOARD_SIZE players, so a player who
 * wouldn't make it isn't written at all. The row is written directly (dot-path, so concurrent updates from different
 * players don't overwrite each other); the board is read at most once a minute per world, and trimmed when it has grown
 * past the cap. Returns the stored entry string, or null when the player didn't make the board.
 */
export const updateLeaderboardEntry = async ({
  credentials,
  stats,
}: {
  credentials: Credentials;
  stats: Omit<LeaderboardStatsType, "displayName">;
}): Promise<string | null> => {
  try {
    const { displayName, profileId, urlSlug } = credentials;

    const cached = await getCachedLeaderboard(credentials);
    if (!makesTheBoard(cached.leaderboard, profileId, stats)) return null;

    const entry = serializeLeaderboardEntry({ displayName, ...stats });
    const world = World.create(urlSlug, { credentials });
    await world.updateDataObject({ [`leaderboard.${profileId}`]: entry }, {}).catch((error: unknown) => {
      // Read the board again next time (e.g. the world was reset in a way that removed the map)
      forgetCachedLeaderboard(urlSlug);
      throw error;
    });

    cached.leaderboard[profileId] = entry;
    // Grown well past the cap: read it again on the next update, which trims it
    if (Object.keys(cached.leaderboard).length > LEADERBOARD_SIZE + LEADERBOARD_TRIM_SLACK) {
      forgetCachedLeaderboard(urlSlug);
    }

    return entry;
  } catch (error) {
    throw standardizeError(error);
  }
};
