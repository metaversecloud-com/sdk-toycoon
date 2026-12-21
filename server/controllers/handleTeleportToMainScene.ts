import { Request, Response } from "express";
import {
  errorHandler,
  findNearestAsset,
  getBaseUrl,
  getCredentials,
  getVisitorInstance,
  teleportVisitorToAsset,
  trackAnalytics,
} from "@utils/index.js";
import { MAIN_SCENE_UNIQUE_NAME } from "../constants.js";

/**
 * Return teleport: sends the visitor to the nearest Start Here sign (toycoon_start; a world may have several) and opens
 * the Start Here screen in the drawer
 */
export const handleTeleportToMainScene = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    // Teleporting doesn't need the visitor's data object, only their position (read by findNearestAsset)
    const visitor = await getVisitorInstance(credentials);
    const startAsset = await findNearestAsset({ credentials, uniqueNames: [MAIN_SCENE_UNIQUE_NAME], visitor });

    if (!startAsset) throw `No "${MAIN_SCENE_UNIQUE_NAME}" asset found in this world.`;

    await teleportVisitorToAsset({
      baseUrl: getBaseUrl(req.hostname),
      credentials,
      droppedAsset: startAsset,
      title: "Toycoon",
      visitor,
    });

    trackAnalytics({ credentials, events: [{ name: "teleport-mainScene" }], visitor });

    return res.json({ success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleTeleportToMainScene",
      message: "Error teleporting to Main Scene",
      req,
      res,
    });
  }
};
