import { LeaderboardDataType } from "@shared/types/LeaderboardTypes.js";
import { LEADERBOARD_SIZE } from "../../constants.js";
import { rankLeaderboard } from "./leaderboardEntries.js";

/**
 * Keeps only the top LEADERBOARD_SIZE rows of a world's leaderboard. When there are more, the World data object's
 * leaderboard map is replaced with the top rows (the data object API can't delete a single key). A row another player
 * writes during that moment can be lost; it comes back the next time they earn XP. Best-effort: if the write fails
 * (e.g. another request is trimming), the trimmed rows are still returned. Returns the leaderboard unchanged when it's
 * already within the cap.
 */
export const trimLeaderboard = async ({
  leaderboard = {},
  world,
}: {
  leaderboard?: LeaderboardDataType;
  world: { updateDataObject: (data: object, options: object) => Promise<unknown> };
}): Promise<LeaderboardDataType> => {
  if (Object.keys(leaderboard).length <= LEADERBOARD_SIZE) return leaderboard;

  const kept: LeaderboardDataType = Object.fromEntries(
    rankLeaderboard(leaderboard)
      .slice(0, LEADERBOARD_SIZE)
      .map(({ profileId }) => [profileId, leaderboard[profileId]]),
  );

  const lockId = `world_leaderboard_trim_${Math.floor(Date.now() / 60000) * 60000}`;
  await world
    .updateDataObject({ leaderboard: kept }, { lock: { lockId, releaseLock: true } })
    .catch(() => console.warn("[leaderboard] Unable to trim the leaderboard; another request may be trimming it"));

  return kept;
};
