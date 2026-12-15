import { Credentials } from "../../types/index.js";
import { BoothDataObjectType, BoothIndexType, WorldDataObjectType } from "@shared/types/BoothTypes.js";
import { DECOR_SPOTS, SIGN_UNIQUE_NAME } from "@shared/constants/index.js";
import { BOOTH_KEY_UNIQUE_NAME, BOOTH_RESCAN_INTERVAL_MS } from "../../constants.js";
import { initializeWorldData } from "../initializeWorldData.js";
import { standardizeError } from "../standardizeError.js";
import { DroppedAsset } from "../topiaInit.js";

const CONCURRENCY_LIMIT = 20;

type ScenesResponseType = {
  scenes?: {
    [sceneDropId: string]: { droppedAssets?: { [droppedAssetId: string]: { metaName?: string | null } } };
  };
};

// Dropping a scene can suffix its assets' unique names, so accept "toycoon_booth" and "toycoon_booth<suffix>"
const isBoothKeyName = (name?: string | null) => !!name && name.startsWith(BOOTH_KEY_UNIQUE_NAME);

// Every asset a display scene is made of (key asset, sign, decor spots), so clicking any part of a new display counts
const BOOTH_SCENE_NAMES = [BOOTH_KEY_UNIQUE_NAME, SIGN_UNIQUE_NAME, ...Object.keys(DECOR_SPOTS)];
const isBoothSceneName = (name?: string | null) =>
  !!name && BOOTH_SCENE_NAMES.some((prefix) => name.startsWith(prefix));

/**
 * Returns an index of every booth scene in the world (sceneDropId → key asset id + owner), plus the World data object
 * it's cached on (with every default field, see initializeWorldData). The index is rebuilt from the world's scenes:
 * - when forced (admin "Refresh displays", world reset)
 * - when the visitor clicked part of a display the index doesn't know about yet (e.g. a newly dropped display scene)
 * - when the world has no displays, or (with rescanWhenFull) none open, and the last rebuild is older than
 *   BOOTH_RESCAN_INTERVAL_MS — so displays dropped later show up on Start Here on their own
 * A world with no booth scenes returns an empty index rather than failing, so non-booth pages still load.
 */
export const getBoothIndex = async (
  credentials: Credentials,
  { forceRefresh = false, rescanWhenFull = false }: { forceRefresh?: boolean; rescanWhenFull?: boolean } = {},
): Promise<{ booths: BoothIndexType; world: any; worldData: WorldDataObjectType }> => {
  try {
    const { sceneDropId, uniqueName, urlSlug } = credentials;

    const { world, worldData } = await initializeWorldData(credentials);
    let booths = worldData.booths;

    const isUnknownBooth = isBoothSceneName(uniqueName) && !!sceneDropId && !booths[sceneDropId];
    const boothList = Object.values(booths) as BoothIndexType[string][];
    const needsMoreBooths = boothList.length === 0 || (rescanWhenFull && boothList.every(({ ownerId }) => !!ownerId));
    const isRescanDue = Date.now() - (worldData.boothsIndexedAt || 0) > BOOTH_RESCAN_INTERVAL_MS;

    if (forceRefresh || isUnknownBooth || (needsMoreBooths && isRescanDue)) {
      const scenesResponse = (await world.fetchScenes()) as ScenesResponseType;
      const scenes = scenesResponse?.scenes || {};
      const sceneDropIds = Object.keys(scenes);

      const rebuilt: BoothIndexType = {};
      const failedSceneDropIds: string[] = [];
      for (let index = 0; index < sceneDropIds.length; index += CONCURRENCY_LIMIT) {
        const batch = sceneDropIds.slice(index, index + CONCURRENCY_LIMIT);
        await Promise.all(
          batch.map(async (id) => {
            try {
              // fetchScenes already lists each dropped asset's unique name (metaName), so look there first
              const keyAssetIdFromScene = Object.entries(scenes[id]?.droppedAssets || {}).find(([, asset]) =>
                isBoothKeyName(asset?.metaName),
              )?.[0];

              let keyAssetId = keyAssetIdFromScene;
              if (!keyAssetId) {
                const [keyAsset] = await world.fetchDroppedAssetsBySceneDropId({
                  sceneDropId: id,
                  uniqueName: BOOTH_KEY_UNIQUE_NAME,
                });
                keyAssetId = keyAsset?.id;
              }
              // Scenes without a booth key asset (e.g. the Main Scene) aren't booths
              if (!keyAssetId) return;

              const keyAsset = DroppedAsset.create(keyAssetId, urlSlug, {
                credentials: { ...credentials, assetId: keyAssetId },
              });
              const boothData = (await keyAsset.fetchDataObject()) as Partial<BoothDataObjectType> | null;
              rebuilt[id] = { keyAssetId, ownerId: boothData?.ownerId || null };
            } catch (error: any) {
              // Skip scenes we can't read rather than failing the whole index, but report them below
              failedSceneDropIds.push(`${id} (${error?.message || error})`);
            }
          }),
        );
      }

      // One line per rebuild so a world with missing/misnamed booths is easy to diagnose: lists each scene's
      // asset unique names (first few) so you can see what the booth asset is actually called once dropped
      const sceneSummaries = sceneDropIds.map((id) => {
        const names = Object.values(scenes[id]?.droppedAssets || {}).map(
          (asset) => asset?.metaName || "(no unique name)",
        );
        const shown = names.slice(0, 8).join(", ") + (names.length > 8 ? `, +${names.length - 8} more` : "");
        return `${id} [${names.length} assets: ${shown}]`;
      });

      // Saved even when empty: boothsIndexedAt is what spaces out rebuilds in a world with no (open) displays. Removed
      // booths drop out. Another request rebuilding at the same moment may hold the lock; this one still answers with
      // what it found.
      const boothsIndexedAt = Date.now();
      const lockId = `world_booths_${Math.floor(boothsIndexedAt / 60000) * 60000}`;
      await world
        .updateDataObject({ booths: rebuilt, boothsIndexedAt }, { lock: { lockId, releaseLock: true } })
        .catch(() =>
          console.warn("[booths] Unable to save the rebuilt display index; another request may be saving it"),
        );

      booths = rebuilt;
      worldData.booths = rebuilt;
      worldData.boothsIndexedAt = boothsIndexedAt;
    }

    return { booths, world, worldData };
  } catch (error) {
    throw standardizeError(error);
  }
};
