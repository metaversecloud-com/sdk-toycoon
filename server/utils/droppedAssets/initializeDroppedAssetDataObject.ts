import { IDroppedAsset } from "../../types/DroppedAssetTypes.js";
import { standardizeError } from "../standardizeError.js";

/**
 * Makes sure a key asset's data object has a leaderboard map before anything writes into it (used for the Start Here
 * sign, toycoon_start, which stores this world's leaderboard). Fetches the data object onto the asset either way.
 * The lock id is rounded to the minute, so two requests setting it up at once can't both write; the loser just reads
 * what the winner wrote.
 */
export const initializeDroppedAssetDataObject = async (droppedAsset: IDroppedAsset) => {
  try {
    await droppedAsset.fetchDataObject();

    if (!droppedAsset?.dataObject?.leaderboard) {
      const lockId = `${droppedAsset.id}-${new Date(Math.round(new Date().getTime() / 60000) * 60000)}`;
      await droppedAsset
        // Keep anything already on the asset (e.g. an admin-set allowPlayWithoutBooth); only the leaderboard map is added
        .setDataObject({ ...(droppedAsset.dataObject || {}), leaderboard: {} }, { lock: { lockId, releaseLock: true } })
        .catch(() => console.warn("Unable to acquire lock, another process may be updating the data object"));

      await droppedAsset.fetchDataObject();
    }

    return;
  } catch (error: any) {
    throw standardizeError(error);
  }
};
