import { Request, Response } from "express";
import {
  allowsPlayWithoutBooth,
  errorHandler,
  flagBoothsFull,
  getBoothIndex,
  getCredentials,
  initializeVisitorData,
} from "@utils/index.js";

/**
 * POST /start-game: the Start button on a Start Here sign, in worlds whose World data object has
 * allowPlayWithoutBooth: true. Marks this world as started on the visitor's record, which opens the gameplay stations
 * without a display. Worlds that require a display reject it (players claim a display there instead).
 * Pressing Start again is a no-op.
 * If the world has displays but every one is taken, a first Start also counts toward the admins' all-displays-full
 * alert, since this player would have claimed one if they could.
 */
export const handleStartGame = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, urlSlug } = credentials;

    const [{ visitor, visitorData }, { booths, world, worldData }] = await Promise.all([
      initializeVisitorData(credentials),
      getBoothIndex(credentials, { rescanWhenFull: true }),
    ]);

    if (!allowsPlayWithoutBooth(worldData)) {
      return res.status(400).json({ success: false, message: "Claim a display at the Start Here sign to play here." });
    }

    if (!visitorData.startedWorlds?.[urlSlug]) {
      const boothList = Object.values(booths);
      const hasOpenBooth = boothList.some(({ ownerId }) => !ownerId);
      const allBoothsTaken = boothList.length > 0 && !hasOpenBooth;
      // Whether the player could have claimed a display instead (a world with no displays counts as unavailable)
      const analyticName = hasOpenBooth ? "starts-boothsAvailable" : "starts-boothsUnavailable";

      await Promise.all([
        // Whole map written (not a dot path) so records created before startedWorlds existed get it as an object
        visitor.updateDataObject(
          { startedWorlds: { ...visitorData.startedWorlds, [urlSlug]: true } },
          { analytics: [{ analyticName, profileId, urlSlug, uniqueKey: profileId }] },
        ),
        allBoothsTaken ? flagBoothsFull({ credentials, world, worldData }) : null,
      ]);
    }

    return res.json({ success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleStartGame",
      message: "Error starting the game",
      req,
      res,
    });
  }
};
