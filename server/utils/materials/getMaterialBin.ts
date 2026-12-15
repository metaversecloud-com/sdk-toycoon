import { getActiveBooster, getMaterialCap, getTimerSeconds } from "@shared/constants/index.js";
import { getMaterialBinState } from "@shared/utils/getMaterialBinState.js";
import { Credentials } from "../../types/index.js";
import { initializeVisitorData } from "../initializeVisitorData.js";
import { getBoothIndex } from "../booths/getBoothIndex.js";
import { getInventoryItems } from "../inventory/inventoryCache.js";
import { standardizeError } from "../standardizeError.js";
import { requireBoothOrStart } from "./requireBoothInWorld.js";

/**
 * Loads everything a material bin action needs and runs the checks shared by start and collect:
 * the visitor owns a booth in this world (or pressed Start where booths aren't required), the material exists, is unlocked at the visitor's level, the visitor
 * isn't already at its inventory cap, and no Auto-Collector is running (it runs the stations itself).
 */
export const getMaterialBin = async (credentials: Credentials, materialId: string) => {
  try {
    if (!materialId) throw "Valid materialId is required";

    // Independent Topia calls run in parallel so a Start/Collect tap waits on one round-trip, not three
    const [{ ecosystemMaterials }, { visitor, visitorData, visitorInventory }, { booths, worldData }] =
      await Promise.all([
        getInventoryItems(credentials),
        initializeVisitorData(credentials),
        getBoothIndex(credentials),
      ]);
    const material = ecosystemMaterials[materialId];
    if (!material) throw "Invalid material";

    const { boothKeyAssetId } = await requireBoothOrStart(credentials, visitorData, "collecting materials", {
      booths,
      worldData,
    });
    if (visitorInventory.level < material.unlockLevel) throw "Material not unlocked yet.";

    // The Auto-Collector starts and collects every station itself, so manual play would double up
    if (getActiveBooster(visitorData.activeBoosters, "auto_collect")) {
      throw "Your Auto-Collector is handling your stations right now.";
    }

    const owned = visitorInventory.materials[materialId]?.quantity ?? 0;
    const cap = getMaterialCap(material.name);
    if (owned >= cap) throw `Your ${material.displayName} is full (${owned}/${cap}). Use some before collecting more.`;

    const generationStartedAt = visitorData.materialGenerationStartedAt?.[material.name] ?? null;
    // How long this station takes in this world (an admin can speed timers up or slow them down)
    const timerSeconds = getTimerSeconds(material.spawnIntervalSeconds, worldData?.timerSpeed);
    const { state } = getMaterialBinState(generationStartedAt, timerSeconds);

    return {
      boothKeyAssetId,
      cap,
      generationStartedAt,
      material,
      owned,
      state,
      timerSeconds,
      visitor,
      visitorData,
      visitorInventory,
    };
  } catch (error) {
    throw standardizeError(error);
  }
};
