import { Request, Response } from "express";
import { errorHandler, getCredentials, getLeaderboardAsset, rankLeaderboard } from "@utils/index.js";
import { LeaderboardResponseType } from "@shared/types/LeaderboardTypes.js";
import { LEADERBOARD_SIZE } from "../constants.js";

/**
 * Returns this world's top players plus the viewer's own rank. Read-only: rows are written whenever a player earns XP
 * (awardXp), so viewing the board costs a single read.
 */
export const handleGetLeaderboard = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const keyAsset = await getLeaderboardAsset(credentials);

    const ranked = rankLeaderboard(keyAsset.dataObject?.leaderboard || {});
    const response: LeaderboardResponseType = {
      leaderboard: ranked.slice(0, LEADERBOARD_SIZE),
      myEntry: ranked.find((entry) => entry.profileId === credentials.profileId) || null,
    };

    return res.json({ ...response, success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleGetLeaderboard",
      message: "Error getting leaderboard",
      req,
      res,
    });
  }
};
