import { Request, Response } from "express";
import { errorHandler, forgetCachedLeaderboard, getCredentials, World } from "@utils/index.js";

/**
 * Admin: empties this world's leaderboard. Only the World data object's leaderboard map is touched — players keep their
 * XP, level, toys crafted, Toy Tokens, badges, and decor, and reappear as their stats next update.
 */
export const handleResetLeaderboard = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, urlSlug } = credentials;

    const world = World.create(urlSlug, { credentials });
    await world.updateDataObject(
      { leaderboard: {} },
      { analytics: [{ analyticName: "leaderboardResets", profileId, urlSlug, uniqueKey: profileId }] },
    );
    // This server's copy is out of date now; other servers catch up within LEADERBOARD_CACHE_MS
    forgetCachedLeaderboard(urlSlug);

    return res.json({ success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleResetLeaderboard",
      message: "Error resetting leaderboard",
      req,
      res,
    });
  }
};
