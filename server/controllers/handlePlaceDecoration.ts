import { Request, Response } from "express";
import {
  countPlacements,
  DECOR_SPOT_LABELS,
  DECOR_SPOTS,
  getDecorImageUrl,
  getDecorSlotType,
  getOwnedDecorCount,
} from "@shared/constants/index.js";
import {
  awardEarnedBadges,
  claimActionLock,
  errorHandler,
  getBoothIndex,
  getBoothSpots,
  getCredentials,
  getInventoryItems,
  initializeVisitorData,
  getFitScale,
  getSpotBox,
  requireBoothInWorld,
  toAnalytics,
  World,
} from "@utils/index.js";

/**
 * Puts a decoration ({ itemId, spot }) on a spot of the player's display in this world, replacing whatever was there
 * (which goes back to the player's available items). Rugs, awnings, and lights each have their own spot; toys bought
 * at the Decorations shop can go on any of the three toy spots (crafted toys are for selling, not decorating).
 * A player can place as many copies of an item as they own.
 * The spot's picture is swapped to the item's booth picture (its S3 booth picture, its layerUrl, or its inventory image) —
 * toys fitted to an 80px box, the rest at their own size.
 */
export const handlePlaceDecoration = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, urlSlug } = credentials;
    const { itemId, spot } = req.body || {};

    const spotType = DECOR_SPOTS[spot];
    if (!spotType) throw "Choose a spot on your display.";

    const [{ ecosystemDecorations, ecosystemToys }, { visitor, visitorData, visitorInventory }, { booths }] =
      await Promise.all([
        getInventoryItems(credentials),
        initializeVisitorData(credentials),
        getBoothIndex(credentials),
      ]);
    const booth = await requireBoothInWorld(credentials, visitorData, "decorating", booths);

    const item = ecosystemDecorations[itemId] ?? ecosystemToys[itemId];
    if (!item) throw "Invalid decoration";
    const spotLabel = DECOR_SPOT_LABELS[spot];
    if (getDecorSlotType(item) !== spotType) throw `${item.displayName} can't go on the ${spotLabel} spot.`;

    const current = visitorData.placedDecorations?.[spot]?.[urlSlug] ?? null;
    if (current === item.name) throw `${item.displayName} is already on the ${spotLabel} spot.`;

    // Toys come from the Decorations shop (decorToys), never the crafted toys that are for selling
    const owned = getOwnedDecorCount(item, visitorInventory, visitorData);
    if (owned < 1) throw `Buy a ${item.displayName} at Decorations first.`;
    if (owned - countPlacements(visitorData.placedDecorations, item.name, { spot, urlSlug }) < 1) {
      throw `All your ${item.displayName}s are already on display. Buy another one to put it here too.`;
    }

    const imageUrl = getDecorImageUrl(item);
    if (!imageUrl) throw `${item.displayName} doesn't have a picture yet.`;

    // Swapping the picture only needs the spot's id, so the scene listing is enough
    const spots = await getBoothSpots(credentials, booth.sceneDropId, { only: [spot], withDetails: false });
    const spotAsset = spots[spot];
    if (!spotAsset) throw `Your display doesn't have a ${spotLabel} spot set up yet.`;

    // Topia shows a new picture at its own pixel size: toys are fitted to the toy spots' box, the rest (booth
    // pictures) show as they are
    const box = getSpotBox(spot);
    const scale = box ? await getFitScale(imageUrl, box) : 1;

    // One decor change at a time, so a double-tap can't place one copy on two spots
    const placementPath = `placedDecorations.${spot}.${urlSlug}`;
    // Remembered for good (for badges like Showstopper Shop), even after it's taken down again
    const placedEverPath = `decorPlacedEver.${item.id}`;
    const wasPlacedBefore = visitorData.decorPlacedEver?.[item.id] ?? null;
    const claimed = await claimActionLock({
      action: "decor",
      alsoWrite: { [placementPath]: item.name, [placedEverPath]: true },
      analytics: toAnalytics(credentials, [{ name: `decorPlacements-${spotType}` }]),
      profileId,
      visitor,
      visitorData,
    });
    if (!claimed)
      return res.status(409).json({ success: false, message: "Already decorating — try again in a moment." });

    try {
      await spotAsset.updateWebImageLayers(imageUrl, "");
    } catch (swapError) {
      // The picture didn't change, so the placement didn't happen
      await visitor
        .updateDataObject({ [placementPath]: current, [placedEverPath]: wasPlacedBefore }, {})
        .catch((error: any) =>
          errorHandler({ error, functionName: "handlePlaceDecoration", message: "Error undoing placement record" }),
        );
      throw swapError;
    }

    // Best-effort: the decoration is placed either way, just not resized if this fails. Always sent: Topia doesn't
    // report a spot's current size, so there's no telling whether it already matches.
    await spotAsset
      .updateScale(scale)
      .catch((error: any) =>
        errorHandler({ error, functionName: "handlePlaceDecoration", message: `Error resizing ${spot}` }),
      );

    // Celebrate the new decoration on its spot
    if (spotAsset.position) {
      World.create(urlSlug, { credentials })
        .triggerParticle({ name: "Firework2_BlueGreen", duration: 3, position: spotAsset.position })
        .catch((error: any) =>
          errorHandler({ error, functionName: "handlePlaceDecoration", message: "Error triggering particle effect" }),
        );
    }

    const placedDecorations = {
      ...visitorData.placedDecorations,
      [spot]: { ...visitorData.placedDecorations?.[spot], [urlSlug]: item.name },
    };
    // The placement was saved with the lock; this only writes if a badge was earned
    awardEarnedBadges({
      credentials,
      level: visitorInventory.level,
      visitor,
      visitorData: {
        ...visitorData,
        placedDecorations,
        decorPlacedEver: { ...visitorData.decorPlacedEver, [item.id]: true },
      },
    });
    return res.json({ success: true, spot, itemName: item.name, replaced: current, placedDecorations });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handlePlaceDecoration",
      message: "Error placing decoration",
      req,
      res,
    });
  }
};
