import { Credentials } from "../../types/index.js";
import { standardizeError } from "../standardizeError.js";
import { forgetLeaderboardAsset, getLeaderboardAssetForWrite } from "./getLeaderboardAsset.js";
import { LeaderboardStatsType, serializeLeaderboardEntry } from "./leaderboardEntries.js";

/**
 * Upserts the visitor's row on this world's leaderboard. Call after anything that changes XP, level, or toys
 * crafted. Writes the row directly (dot-path, so concurrent updates from different players don't overwrite each other)
 * without reading the leaderboard first: once the world's Start Here asset is known, this is a single request.
 * Returns the stored entry string.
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

    const leaderboardAsset = await getLeaderboardAssetForWrite(credentials);
    await leaderboardAsset.updateDataObject({ [`leaderboard.${profileId}`]: entry }, {}).catch((error: unknown) => {
      forgetLeaderboardAsset(urlSlug);
      throw error;
    });

    return entry;
  } catch (error) {
    throw standardizeError(error);
  }
};
