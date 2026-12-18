import { Request, Response } from "express";
import {
  confirmOwnedBooth,
  DroppedAsset,
  errorHandler,
  getBaseUrl,
  getBoothIndex,
  getCredentials,
  getVisitor,
  teleportVisitorToAsset,
  trackAnalytics,
} from "@utils/index.js";

/**
 * Sends the visitor to the display they own in this world and opens its drawer (their decorating view).
 * { justClaimed: true } (sent right after a claim) makes that drawer show the next step: go to the Materials Box.
 * 404 if they don't have one here.
 */
export const handleTeleportToMyBooth = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { urlSlug } = credentials;

    const [{ visitor, visitorData }, index] = await Promise.all([getVisitor(credentials), getBoothIndex(credentials)]);

    // Checked against the display itself, so a display deleted or cleared outside the app isn't one to go to
    const { booths, ownedBoothSceneDropId } = await confirmOwnedBooth({
      booths: index.booths,
      credentials,
      visitor,
      visitorData,
      world: index.world,
    });
    if (!ownedBoothSceneDropId) {
      return res.status(404).json({ success: false, message: "You don't have a display in this world yet." });
    }

    const { keyAssetId } = booths[ownedBoothSceneDropId];
    const boothAsset = await DroppedAsset.get(keyAssetId, urlSlug, {
      credentials: { ...credentials, assetId: keyAssetId },
    });

    await teleportVisitorToAsset({
      baseUrl: getBaseUrl(req.hostname),
      credentials,
      droppedAsset: boothAsset,
      // Right after a claim, the display's drawer points the player to their first stop (the Materials Box)
      extraQuery: req.body?.justClaimed ? { justClaimed: "true" } : {},
      sceneDropId: ownedBoothSceneDropId,
      title: "My Display",
      visitor,
    });

    trackAnalytics({ credentials, events: [{ name: "teleport-myBooth" }], visitor });

    return res.json({ success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleTeleportToMyBooth",
      message: "Error teleporting to booth",
      req,
      res,
    });
  }
};
