import { WorldDataObjectType } from "@shared/types/BoothTypes.js";
import { Credentials } from "../types/index.js";
import { DEFAULT_WORLD_DATA } from "../constants.js";
import { standardizeError } from "./standardizeError.js";
import { World } from "./topiaInit.js";

/**
 * Reads the World data object, first making sure it has every default field (DEFAULT_WORLD_DATA). Everything shared by
 * the whole world lives there — the display index, leaderboard, settings — so it's one instance of the game however
 * many Start Here signs and stations the world has.
 * Only missing fields are written (never setDataObject on a world that has data), under a lock rounded to the minute so
 * two requests setting it up at once can't both write; the loser just reads what the winner wrote.
 */
export const initializeWorldData = async (credentials: Credentials) => {
  try {
    const world = World.create(credentials.urlSlug, { credentials });
    let worldData = ((await world.fetchDataObject()) || {}) as Partial<WorldDataObjectType>;

    const missingDefaults = Object.fromEntries(
      Object.entries(DEFAULT_WORLD_DATA).filter(([key]) => worldData[key as keyof WorldDataObjectType] === undefined),
    );
    if (Object.keys(missingDefaults).length > 0) {
      const lockId = `world_data_init_${Math.floor(Date.now() / 60000) * 60000}`;
      const isEmpty = Object.keys(worldData).length === 0;
      await (
        isEmpty
          ? world.setDataObject(missingDefaults, { lock: { lockId, releaseLock: true } })
          : world.updateDataObject(missingDefaults, { lock: { lockId, releaseLock: true } })
      ).catch(() => console.warn("Unable to acquire lock, another request may be setting up the World data object"));
      worldData = ((await world.fetchDataObject()) || {}) as Partial<WorldDataObjectType>;
    }

    // Defaults fill in anything still missing (e.g. the setup write lost the lock race and the winner hasn't landed yet)
    return { world, worldData: { ...DEFAULT_WORLD_DATA, ...worldData } as WorldDataObjectType };
  } catch (error) {
    throw standardizeError(error);
  }
};
