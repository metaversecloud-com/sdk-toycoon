import { Credentials } from "../../types/index.js";
import { initializeWorldData } from "../initializeWorldData.js";
import { standardizeError } from "../standardizeError.js";
import { World } from "../topiaInit.js";
import { LeaderboardStatsType, serializeLeaderboardEntry } from "./leaderboardEntries.js";

// Worlds whose World data object this server has seen with its leaderboard map, so dot-path writes into it are safe
const worldsWithLeaderboard = new Set<string>();

/**
 * Upserts the visitor's row on this world's leaderboard (the World data object's leaderboard map). Call after anything
 * that changes XP, level, or toys crafted. Writes the row directly (dot-path, so concurrent updates from different
 * players don't overwrite each other) without reading the leaderboard first: once the world's data object is known to
 * be set up, this is a single request. Returns the stored entry string.
 */
export const updateLeaderboardEntry = async ({
  credentials,
  stats,
}: {
  credentials: Credentials;
  stats: Omit<LeaderboardStatsType, "displayName">;
}): Promise<string> => {
  try {
    const { displayName, profileId, urlSlug } = credentials;
    const entry = serializeLeaderboardEntry({ displayName, ...stats });

    if (!worldsWithLeaderboard.has(urlSlug)) {
      await initializeWorldData(credentials);
      worldsWithLeaderboard.add(urlSlug);
    }

    const world = World.create(urlSlug, { credentials });
    await world.updateDataObject({ [`leaderboard.${profileId}`]: entry }, {}).catch((error: unknown) => {
      // Check the data object again next time (e.g. the world was reset in a way that removed the map)
      worldsWithLeaderboard.delete(urlSlug);
      throw error;
    });

    return entry;
  } catch (error) {
    throw standardizeError(error);
  }
};
