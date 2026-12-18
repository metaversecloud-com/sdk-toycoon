import { errorHandler, World } from "@utils/index.js";
import { Credentials } from "../../types/index.js";
import { standardizeError } from "../standardizeError.js";
import { getBoothData } from "./getBoothData.js";

/**
 * Attempts to claim a single booth for the visitor.
 * The booth's key asset data object is re-read first (the world's booth index can be stale), then written under a
 * lock versioned by claimCount and intentionally never released: once one claim lands, any other request that read
 * the same open state uses the same lockId and is rejected instead of overwriting the owner.
 */
export const claimBooth = async ({
  credentials,
  keyAssetId,
  sceneDropId,
  boothRequired,
}: {
  credentials: Credentials;
  keyAssetId: string;
  sceneDropId: string; // only for logging
  boothRequired: boolean; // false when the world lets players play without a display (allowPlayWithoutBooth)
}): Promise<{ status: "claimed" } | { status: "taken"; ownerId: string } | { status: "locked" }> => {
  try {
    const { displayName, profileId, urlSlug } = credentials;

    const { boothAsset, boothData } = await getBoothData(credentials, keyAssetId);
    if (boothData.ownerId) return { status: "taken", ownerId: boothData.ownerId };

    const claimCount = boothData.claimCount || 0;

    try {
      await boothAsset.updateDataObject(
        {
          ownerId: profileId,
          ownerDisplayName: displayName,
          claimDate: new Date().toISOString(),
          lastInteractionTimestamp: Date.now(),
          claimCount: claimCount + 1,
        },
        {
          lock: { lockId: `claim-${keyAssetId}-${claimCount}`, releaseLock: false },
          analytics: [
            {
              analyticName: boothRequired ? "boothsClaimed-boothRequired" : "boothsClaimed-boothOptional",
              profileId,
              urlSlug,
              uniqueKey: profileId,
            },
          ],
        },
      );
    } catch (error) {
      console.warn(`Unable to acquire claim lock for booth ${sceneDropId}; another visitor may be claiming it`, error);
      return { status: "locked" };
    }

    if (boothAsset.position) {
      World.create(urlSlug, { credentials })
        .triggerParticle({ name: "classicConfetti_explosion", duration: 3, position: boothAsset.position })
        .catch((error: any) =>
          errorHandler({ error, functionName: "handlePlaceDecoration", message: "Error triggering particle effect" }),
        );
    }

    return { status: "claimed" };
  } catch (error) {
    throw standardizeError(error);
  }
};
