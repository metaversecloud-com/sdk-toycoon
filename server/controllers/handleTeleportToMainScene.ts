import { Request, Response } from "express";
import {
  errorHandler,
  getBaseUrl,
  getCredentials,
  getVisitor,
  teleportVisitorToAsset,
  trackAnalytics,
  World,
} from "@utils/index.js";
import { MAIN_SCENE_UNIQUE_NAME } from "../constants.js";

/**
 * Return teleport: sends the visitor back to the Main Scene's Start Here sign (toycoon_start) and opens the Start Here
 * screen in the drawer
 */
export const handleTeleportToMainScene = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { urlSlug } = credentials;

    const world = World.create(urlSlug, { credentials });
    const [{ visitor }, [startAsset]] = await Promise.all([
      getVisitor(credentials),
      world.fetchDroppedAssetsWithUniqueName({ uniqueName: MAIN_SCENE_UNIQUE_NAME }),
    ]);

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
