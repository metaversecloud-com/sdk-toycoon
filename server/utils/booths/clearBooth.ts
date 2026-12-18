import { DroppedAssetInterface } from "@rtsdk/topia";
import { Credentials } from "../../types/index.js";
import { BoothDataObjectType } from "@shared/types/BoothTypes.js";
import { VisitorDataObjectType } from "@shared/types/VisitorData.js";
import { SIGN_UNIQUE_NAME, UNCLAIMED_SIGN_TEXT } from "@shared/constants/index.js";
import { errorHandler } from "../errorHandler.js";
import { standardizeError } from "../standardizeError.js";
import { User } from "../topiaInit.js";
import { getBoothSpots, resetBoothSpots, setBoothSign } from "./boothSpots.js";
import { getBoothReleaseUpdate } from "./confirmOwnedBooth.js";

/**
 * Releases a booth back to unclaimed without touching the previous owner's persistent inventory.
 * - Owner record: drops this world's boothIds entry and un-places this world's decor (every
 *   placedDecorations[slot][urlSlug]), which returns those items to the owner's available count in every world.
 *   Inventory (owned decor, Toy Tokens, XP) and counters/badges are never modified — decor is owned globally and permanently.
 * - Booth scene: every decor spot goes back to its empty picture and the sign to "✴ Claim Me ✴" (best-effort).
 * - Booth: owner metadata reset. claimCount is intentionally preserved; it versions the claim lock, and resetting it
 *   would make a future claim reuse a lock id that's still held from an earlier claim.
 *
 * The owner record is cleaned up first so a failure leaves the booth still owned and the clear can simply be retried.
 */
export const clearBooth = async ({
  boothAsset,
  boothData,
  credentials,
  sceneDropId,
  world,
}: {
  boothAsset: DroppedAssetInterface;
  boothData: BoothDataObjectType;
  credentials: Credentials;
  // The booth scene's id from the world's booth index. boothData.sceneDropId isn't used: it's written once when the
  // booth's data object is first set up and can point at a different drop of the scene, whose assets aren't here.
  sceneDropId: string;
  world: any;
}): Promise<{ previousOwnerId: string | null }> => {
  try {
    const { profileId, urlSlug } = credentials;
    const { ownerId: previousOwnerId } = boothData;

    if (previousOwnerId) {
      // profileId must be top-level: the SDK's data-object methods read it from there, not from credentials
      const owner = User.create({
        profileId: previousOwnerId,
        credentials: { ...credentials, profileId: previousOwnerId },
      });
      const ownerData = (await owner.fetchDataObject()) as VisitorDataObjectType | null;
      const recordedBoothId = ownerData?.boothIds?.[urlSlug];

      // Skip if the owner's record points at a different booth in this world — that data isn't ours to clear
      if (ownerData && (!recordedBoothId || recordedBoothId === sceneDropId)) {
        const update = getBoothReleaseUpdate(ownerData, urlSlug);
        if (Object.keys(update).length > 0) await owner.updateDataObject(update, {});
      }
    }

    // So the next owner gets an empty booth. Best-effort: a spot that can't be reset shouldn't block the clear.
    await getBoothSpots(credentials, sceneDropId)
      .then((spots) =>
        Promise.all([
          resetBoothSpots({ spots }),
          setBoothSign({ sign: spots[SIGN_UNIQUE_NAME], text: UNCLAIMED_SIGN_TEXT, textColor: "#21642c" }),
        ]),
      )
      .catch((error: any) =>
        errorHandler({
          error,
          functionName: "clearBooth",
          message: `Error resetting decor/sign for booth ${sceneDropId}`,
        }),
      );

    await boothAsset.updateDataObject(
      {
        ownerId: null,
        ownerDisplayName: null,
        claimDate: null,
        lastInteractionTimestamp: 0,
      },
      { analytics: [{ analyticName: "boothsCleared", profileId, urlSlug, uniqueKey: sceneDropId }] },
    );

    await world.updateDataObject({ [`booths.${sceneDropId}.ownerId`]: null });

    return { previousOwnerId };
  } catch (error) {
    throw standardizeError(error);
  }
};
