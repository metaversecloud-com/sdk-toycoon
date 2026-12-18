import { VisitorInterface } from "@rtsdk/topia";
import { BoothDataObjectType, BoothIndexType } from "@shared/types/BoothTypes.js";
import { VisitorDataObjectType } from "@shared/types/VisitorData.js";
import { Credentials } from "../../types/index.js";
import { errorHandler } from "../errorHandler.js";
import { DroppedAsset } from "../topiaInit.js";
import { getBoothIndex } from "./getBoothIndex.js";
import { getOwnedBoothSceneDropId } from "./getOwnedBoothSceneDropId.js";

// Topia answers 404 for an asset that's no longer in the world. SDK errors carry status directly; after
// standardizeError it's on originalError.
export const isNotFoundError = (error: any) => error?.status === 404 || error?.originalError?.status === 404;

/**
 * The write that lets go of a player's display in one world: drops boothIds[urlSlug] and un-places this world's decor
 * (every placedDecorations[spot][urlSlug]), which returns those items to the player's available count. Dot-paths set
 * to null so nested keys are actually removed. Empty when there's nothing to release.
 */
export const getBoothReleaseUpdate = (visitorData: Partial<VisitorDataObjectType> | null, urlSlug: string) => {
  const update: { [path: string]: null } = {};
  if (visitorData?.boothIds?.[urlSlug]) update[`boothIds.${urlSlug}`] = null;
  for (const [spot, placementsByWorld] of Object.entries(visitorData?.placedDecorations || {})) {
    if (placementsByWorld?.[urlSlug] !== undefined) update[`placedDecorations.${spot}.${urlSlug}`] = null;
  }
  return update;
};

/**
 * Lets go of the visitor's display in this world on their own record (see getBoothReleaseUpdate) and in the
 * visitorData passed in, so the caller's reply shows it right away. Best-effort: never throws.
 */
const releaseVisitorBooth = async (visitor: VisitorInterface, visitorData: VisitorDataObjectType, urlSlug: string) => {
  const update = getBoothReleaseUpdate(visitorData, urlSlug);
  if (!Object.keys(update).length) return;

  if (visitorData.boothIds) delete visitorData.boothIds[urlSlug];
  for (const placementsByWorld of Object.values(visitorData.placedDecorations || {})) {
    if (placementsByWorld) delete placementsByWorld[urlSlug];
  }
  await visitor
    .updateDataObject(update, {})
    .catch((error: any) => console.warn("[booths] Unable to release a display that's no longer the visitor's", error));
};

/**
 * Which display the visitor owns in this world, checked against the display itself. The booth index on the World data
 * object only learns about changes made through the app, so a display that was deleted from the world, or whose data
 * was wiped or handed to someone else outside the app, would otherwise still look like the visitor's: they couldn't
 * claim a new one and "Go to my display" would lead nowhere.
 * - Still theirs: the index is corrected if it had missed it.
 * - Deleted from the world: the index is rebuilt from the world's scenes, and the visitor's record lets go of it.
 * - No longer theirs (cleared, or someone else's): the index gets the real owner, and the visitor's record lets go of it.
 * When the display can't be read for another reason (e.g. a network error), the index is trusted as before, so a
 * hiccup never takes a display away from its owner.
 * Pass knownBooth when the caller just read that display's data object (saves a second read).
 * Updates visitorData in place when it lets go of a display. Returns the booth index to use from here on (it may have
 * been rebuilt) and the owned display's scene drop id, or null.
 */
export const confirmOwnedBooth = async ({
  booths,
  credentials,
  knownBooth,
  visitor,
  visitorData,
  world,
}: {
  booths: BoothIndexType;
  credentials: Credentials;
  knownBooth?: { sceneDropId: string; ownerId: string | null } | null;
  visitor: VisitorInterface;
  visitorData: VisitorDataObjectType;
  world: any;
}): Promise<{ booths: BoothIndexType; ownedBoothSceneDropId: string | null }> => {
  const { profileId, urlSlug } = credentials;
  const indexedSceneDropId = getOwnedBoothSceneDropId({ booths, profileId, urlSlug, visitorData });

  // The display to check: the one the index gives them, or else the one their record names (the index may have missed
  // a claim)
  const recordedSceneDropId = visitorData.boothIds?.[urlSlug];
  const sceneDropId =
    indexedSceneDropId || (recordedSceneDropId && booths[recordedSceneDropId] ? recordedSceneDropId : null);
  if (!sceneDropId) return { booths, ownedBoothSceneDropId: null };

  const { keyAssetId, ownerId: indexedOwnerId } = booths[sceneDropId];
  let ownerId: string | null;
  if (knownBooth?.sceneDropId === sceneDropId) {
    ownerId = knownBooth.ownerId ?? null;
  } else {
    try {
      const boothData = (await DroppedAsset.create(keyAssetId, urlSlug, {
        credentials: { ...credentials, assetId: keyAssetId },
      }).fetchDataObject()) as Partial<BoothDataObjectType> | null;
      ownerId = boothData?.ownerId ?? null;
    } catch (error) {
      if (!isNotFoundError(error)) {
        errorHandler({ error, functionName: "confirmOwnedBooth", message: `Error checking display ${sceneDropId}` });
        return { booths, ownedBoothSceneDropId: indexedSceneDropId };
      }

      // The display was deleted from the world: rebuild the index (it drops displays that are gone) and let go of it
      console.warn(`[booths] Display ${sceneDropId} is no longer in ${urlSlug}; rebuilding the display index`);
      if (recordedSceneDropId === sceneDropId) await releaseVisitorBooth(visitor, visitorData, urlSlug);
      const rebuilt = await getBoothIndex(credentials, { forceRefresh: true });
      return {
        booths: rebuilt.booths,
        ownedBoothSceneDropId: getOwnedBoothSceneDropId({ booths: rebuilt.booths, profileId, urlSlug, visitorData }),
      };
    }
  }

  // Keep the index in step with the display itself. Best-effort: the answer below doesn't depend on it.
  if (indexedOwnerId !== ownerId) {
    booths[sceneDropId] = { ...booths[sceneDropId], ownerId };
    world
      .updateDataObject({ [`booths.${sceneDropId}.ownerId`]: ownerId })
      .catch((error: any) =>
        console.warn(`[booths] Unable to correct display ${sceneDropId}'s owner in the index`, error),
      );
  }

  if (ownerId === profileId) return { booths, ownedBoothSceneDropId: sceneDropId };

  if (recordedSceneDropId === sceneDropId) await releaseVisitorBooth(visitor, visitorData, urlSlug);
  return { booths, ownedBoothSceneDropId: null };
};
