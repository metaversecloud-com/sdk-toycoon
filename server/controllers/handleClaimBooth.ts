import { Request, Response } from "express";
import {
  allowsPlayWithoutBooth,
  claimBooth,
  confirmOwnedBooth,
  errorHandler,
  flagBoothsFull,
  getBoothSpots,
  getBoothIndex,
  getBoothReleaseUpdate,
  getCredentials,
  grantClaimGiftRug,
  isNotFoundError,
  initializeVisitorData,
  resetBoothSpots,
  setBoothSign,
} from "@utils/index.js";
import { getClaimedSignText, SIGN_UNIQUE_NAME } from "@shared/constants/index.js";
import { ClaimBoothResponseType } from "@shared/types/BoothTypes.js";
import { MAX_CLAIM_ATTEMPTS } from "../constants.js";

/**
 * Assigns the visitor an open booth in this world (one booth per visitor per world). Opened from an open booth's own
 * asset, it claims that booth; from Start Here (or if that booth was just taken), any open one.
 * - Visitor already owns a booth here → returns it so the client can teleport them straight there
 * - No open booths → flags an alert for admins on the World data object
 */
export const handleClaimBooth = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, sceneDropId: clickedSceneDropId, urlSlug } = credentials;

    const [{ visitor, visitorData, visitorInventory }, index] = await Promise.all([
      initializeVisitorData(credentials),
      getBoothIndex(credentials, { rescanWhenFull: true }),
    ]);
    const { world, worldData } = index;

    // Checked against the display itself, so a player whose display was deleted or cleared outside the app can claim
    // a new one instead of being sent to one they no longer have
    const { booths, ownedBoothSceneDropId: existingBoothSceneDropId } = await confirmOwnedBooth({
      booths: index.booths,
      credentials,
      visitor,
      visitorData,
      world,
    });
    if (existingBoothSceneDropId) {
      const response: ClaimBoothResponseType = {
        result: "alreadyOwned",
        ownedBoothSceneDropId: existingBoothSceneDropId,
      };
      return res.json({ ...response, success: true });
    }

    if (Object.keys(booths).length === 0) {
      return res.status(404).json({ success: false, message: "This world doesn't have any displays set up yet." });
    }

    // Random order so simultaneous claimers spread across booths instead of colliding on the same one
    const openBoothIds = Object.keys(booths).filter((id) => !booths[id].ownerId);
    for (let i = openBoothIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [openBoothIds[i], openBoothIds[j]] = [openBoothIds[j], openBoothIds[i]];
    }
    // The booth the visitor is standing at goes first
    const clickedIndex = openBoothIds.indexOf(clickedSceneDropId);
    if (clickedIndex > 0) openBoothIds.unshift(...openBoothIds.splice(clickedIndex, 1));

    let claimedBoothSceneDropId: string | null = null;
    let lockedAttempts = 0;

    for (const sceneDropId of openBoothIds) {
      const { keyAssetId } = booths[sceneDropId];
      const claim = await claimBooth({
        credentials,
        keyAssetId,
        sceneDropId,
        level: visitorInventory.level,
        badges: visitorData.badges,
        boothRequired: !allowsPlayWithoutBooth(worldData),
      }).catch((error) => {
        // A display deleted from the world since the index was built: try the next one (the index drops it on its
        // next rebuild)
        if (isNotFoundError(error)) return null;
        throw error;
      });
      if (!claim) continue;

      if (claim.status === "claimed") {
        claimedBoothSceneDropId = sceneDropId;
        break;
      }

      if (claim.status === "taken") {
        // Index was stale; correct it so the next visitor doesn't try this booth
        await world.updateDataObject({ [`booths.${sceneDropId}.ownerId`]: claim.ownerId });
        continue;
      }

      lockedAttempts++;
      if (lockedAttempts >= MAX_CLAIM_ATTEMPTS) break;
    }

    if (claimedBoothSceneDropId) {
      const boothSceneDropId = claimedBoothSceneDropId;
      await Promise.all([
        world.updateDataObject({ [`booths.${boothSceneDropId}.ownerId`]: profileId }),
        // Any decor still recorded as placed in this world belonged to a display they no longer have, and the new
        // display starts out empty, so those items go back to their available count
        visitor.updateDataObject(
          {
            ...getBoothReleaseUpdate({ placedDecorations: visitorData.placedDecorations }, urlSlug),
            boothIds: { ...visitorData.boothIds, [urlSlug]: boothSceneDropId },
          },
          {},
        ),
        // The booth's sign changes from "✴ Claim Me ✴" to "<name>'s Display", and every decor spot starts out empty.
        // Best-effort: the claim already succeeded.
        getBoothSpots(credentials, boothSceneDropId)
          .then((spots) =>
            Promise.all([
              setBoothSign({
                sign: spots[SIGN_UNIQUE_NAME],
                text: getClaimedSignText(credentials.displayName),
                textColor: "#000000",
              }),
              resetBoothSpots({ spots }),
            ]),
          )
          .catch((error: any) =>
            errorHandler({ error, functionName: "handleClaimBooth", message: "Error updating the booth's sign" }),
          ),
        // A free Blue Rug (with a toast) if they don't own one yet. Best-effort, never throws.
        grantClaimGiftRug({ credentials, visitor, visitorInventory }),
      ]);

      const response: ClaimBoothResponseType = { result: "claimed", ownedBoothSceneDropId: claimedBoothSceneDropId };
      return res.json({ ...response, success: true });
    }

    if (lockedAttempts > 0) {
      return res.status(409).json({
        success: false,
        message: "Displays are being claimed right now. Please try again.",
      });
    }

    await flagBoothsFull({ credentials, world, worldData });

    const response: ClaimBoothResponseType = { result: "allBoothsTaken", ownedBoothSceneDropId: null };
    return res.json({ ...response, success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleClaimBooth",
      message: "Error claiming booth",
      req,
      res,
    });
  }
};
