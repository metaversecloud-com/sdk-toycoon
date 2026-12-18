import { Request, Response } from "express";
import { errorHandler, getCredentials, World } from "@utils/index.js";

/**
 * Admin: turns play without a display on or off for this world ({ allowPlayWithoutBooth: boolean }).
 * Saved on the World data object. When it's on, players without a display can press Start on any Start Here sign and
 * use the stations. Turning it off only affects players without a display: they're asked to claim one before their
 * next action. Their inventory and progress stay as they are.
 */
export const handleSetPlayWithoutBooth = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, urlSlug } = credentials;
    const allowPlayWithoutBooth = req.body?.allowPlayWithoutBooth;
    if (typeof allowPlayWithoutBooth !== "boolean") {
      throw "allowPlayWithoutBooth must be true or false.";
    }

    const world = World.create(urlSlug, { credentials });
    const analyticName = `playWithoutBoothChanges-${allowPlayWithoutBooth ? "on" : "off"}`;
    await world.updateDataObject(
      { allowPlayWithoutBooth },
      { analytics: [{ analyticName, profileId, urlSlug, uniqueKey: profileId }] },
    );

    return res.json({ success: true, allowPlayWithoutBooth });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleSetPlayWithoutBooth",
      message: "Error changing play without a display",
      req,
      res,
    });
  }
};
