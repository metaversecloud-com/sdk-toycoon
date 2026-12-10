import { Request, Response } from "express";
import {
  errorHandler,
  getBoothIndex,
  getCredentials,
  getInventoryItems,
  getOwnedBoothSceneDropId,
  initializeVisitorData,
  settleAutoCollect,
} from "@utils/index.js";
import { getTimerMultiplier } from "@shared/constants/index.js";
import { PlayerStateResponseType } from "@shared/types/BoothTypes.js";

/**
 * The player's own state, for refreshing an open page (GET /player-state): their data object and inventory, this
 * world's timer speed, and the server's clock. Settles a running Auto-Collector, like /game-state, so the Materials
 * page can poll this while one runs. Unlike /game-state it reads no display, sends no open analytics and saves no
 * badge progress, so a refresh costs only the reads it needs.
 */
export const handleGetPlayerState = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, urlSlug } = credentials;

    const [{ visitor, visitorData, visitorInventory }, { booths, worldData }, { ecosystemMaterials }] =
      await Promise.all([
        initializeVisitorData(credentials),
        getBoothIndex(credentials),
        getInventoryItems(credentials),
      ]);
    const ownedBoothSceneDropId = getOwnedBoothSceneDropId({ booths, profileId, urlSlug, visitorData });

    const autoCollect = await settleAutoCollect({
      boothKeyAssetId: ownedBoothSceneDropId ? booths[ownedBoothSceneDropId].keyAssetId : "",
      credentials,
      ecosystemMaterials,
      timerSpeed: worldData?.timerSpeed,
      visitor,
      visitorData,
      visitorInventory,
    });

    const playerState: PlayerStateResponseType = {
      visitorData,
      visitorInventory,
      timerSpeed: getTimerMultiplier(worldData?.timerSpeed),
      serverTime: Date.now(),
      autoCollect,
    };
    return res.json({ ...playerState, success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleGetPlayerState",
      message: "Error getting player state",
      req,
      res,
    });
  }
};
