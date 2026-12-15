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
 * POST /start-game: the Start button on the Start Here sign, in worlds whose Start Here asset has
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

    const [{ visitor, visitorData }, allowPlayWithoutBooth, { booths, world, worldData }] = await Promise.all([
      initializeVisitorData(credentials),
      allowsPlayWithoutBooth(credentials),
      getBoothIndex(credentials),
    ]);

    if (!allowPlayWithoutBooth) {
      return res.status(400).json({ success: false, message: "Claim a display at the Start Here sign to play here." });
    }

    if (!visitorData.startedWorlds?.[urlSlug]) {
      const boothList = Object.values(booths);
      const allBoothsTaken = boothList.length > 0 && boothList.every(({ ownerId }) => !!ownerId);

      await Promise.all([
        // Whole map written (not a dot path) so records created before startedWorlds existed get it as an object
        visitor.updateDataObject(
          { startedWorlds: { ...visitorData.startedWorlds, [urlSlug]: true } },
          { analytics: [{ analyticName: "starts", profileId, urlSlug, uniqueKey: profileId }] },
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
