import { Request, Response } from "express";
import { errorHandler, getBoothIndex, getCredentials } from "@utils/index.js";

/**
 * Admin: rebuilds the display index from the world's scenes right away, so displays just dropped (or removed) show up
 * on Start Here without waiting for the automatic rescan. Returns how many displays the world has and how many are open.
 */
export const handleRefreshBooths = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { booths } = await getBoothIndex(credentials, { forceRefresh: true });

    const boothList = Object.values(booths);
    return res.json({
      success: true,
      boothCount: boothList.length,
      availableBoothCount: boothList.filter(({ ownerId }) => !ownerId).length,
    });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleRefreshBooths",
      message: "Error refreshing displays",
      req,
      res,
    });
  }
};
