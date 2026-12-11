import { Credentials, IDroppedAsset } from "../../types/index.js";
import { MAIN_SCENE_UNIQUE_NAME } from "../../constants.js";
import { initializeDroppedAssetDataObject } from "../droppedAssets/initializeDroppedAssetDataObject.js";
import { standardizeError } from "../standardizeError.js";
import { DroppedAsset, World } from "../topiaInit.js";

// The Start Here asset's id per world. Finding it searches the whole world, and the asset doesn't move between
// worlds, so the search runs once per world per server; the first lookup also makes sure its leaderboard map exists.
const leaderboardAssetIds = new Map<string, string>();

const getAssetCredentials = (credentials: Credentials, assetId: string) => ({
  credentials: { ...credentials, assetId },
});

// Finds the Start Here asset, sets up its leaderboard map if needed, and remembers its id
const findLeaderboardAsset = async (credentials: Credentials): Promise<IDroppedAsset> => {
  const world = World.create(credentials.urlSlug, { credentials });
  const [keyAsset] = await world.fetchDroppedAssetsWithUniqueName({ uniqueName: MAIN_SCENE_UNIQUE_NAME });
  if (!keyAsset?.id) throw `No "${MAIN_SCENE_UNIQUE_NAME}" asset found in this world.`;

  await initializeDroppedAssetDataObject(keyAsset as IDroppedAsset);
  leaderboardAssetIds.set(credentials.urlSlug, keyAsset.id);
  return keyAsset as IDroppedAsset;
};

/**
 * The world's leaderboard lives on the Main Scene's "Start Here" asset — one per world, so the leaderboard is scoped
 * to this world instance. Returns the asset with its data object (and leaderboard map) loaded.
 */
export const getLeaderboardAsset = async (credentials: Credentials): Promise<IDroppedAsset> => {
  try {
    const assetId = leaderboardAssetIds.get(credentials.urlSlug);
    if (!assetId) return await findLeaderboardAsset(credentials);

    const keyAsset = DroppedAsset.create(assetId, credentials.urlSlug, getAssetCredentials(credentials, assetId));
    try {
      await keyAsset.fetchDataObject();
    } catch {
      // The asset may have been replaced since it was remembered: look it up again
      leaderboardAssetIds.delete(credentials.urlSlug);
      return await findLeaderboardAsset(credentials);
    }
    return keyAsset as IDroppedAsset;
  } catch (error) {
    throw standardizeError(error);
  }
};

/**
 * The Start Here asset ready for a leaderboard write, without reading its data object. Costs no request once the
 * world's asset has been found (its leaderboard map was set up then, so dot-path writes into it are safe).
 * Call forgetLeaderboardAsset if a write to it fails, so the next call looks it up again.
 */
export const getLeaderboardAssetForWrite = async (credentials: Credentials): Promise<IDroppedAsset> => {
  try {
    const assetId = leaderboardAssetIds.get(credentials.urlSlug);
    if (!assetId) return await findLeaderboardAsset(credentials);
    return DroppedAsset.create(
      assetId,
      credentials.urlSlug,
      getAssetCredentials(credentials, assetId),
    ) as IDroppedAsset;
  } catch (error) {
    throw standardizeError(error);
  }
};

export const forgetLeaderboardAsset = (urlSlug: string) => leaderboardAssetIds.delete(urlSlug);
