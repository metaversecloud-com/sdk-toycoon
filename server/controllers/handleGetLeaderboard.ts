import { Request, Response } from "express";
import { errorHandler, getCredentials, initializeWorldData, rankLeaderboard, trimLeaderboard } from "@utils/index.js";
import { LeaderboardResponseType } from "@shared/types/LeaderboardTypes.js";
import { LEADERBOARD_DISPLAY_SIZE } from "../constants.js";

/**
 * Returns this world's top LEADERBOARD_DISPLAY_SIZE players to list, and the viewer's own row if they're anywhere on the
 * stored board (top LEADERBOARD_SIZE), for My Stats. Rows are written whenever a player earns XP (awardXp), so viewing
 * the board is a single read, plus a trim back to the top players when the stored board has grown past the cap.
 */
export const handleGetLeaderboard = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { world, worldData } = await initializeWorldData(credentials);

    const ranked = rankLeaderboard(await trimLeaderboard({ world, leaderboard: worldData.leaderboard }));
    const response: LeaderboardResponseType = {
      leaderboard: ranked.slice(0, LEADERBOARD_DISPLAY_SIZE),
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
