import { Credentials, VisitorDataObjectType } from "../../types/index.js";
import { BoothIndexType } from "@shared/types/BoothTypes.js";
import { getBoothIndex } from "../booths/getBoothIndex.js";
import { getOwnedBoothSceneDropId } from "../booths/getOwnedBoothSceneDropId.js";
import { allowsPlayWithoutBooth } from "../booths/allowsPlayWithoutBooth.js";
import { standardizeError } from "../standardizeError.js";

// The 403 message, e.g. "Claim a display at the Start Here sign before crafting toys."
export const getClaimBoothFirstMessage = (action: string) => `Claim a display at the Start Here sign before ${action}.`;

// The 403 message in worlds that don't need a display, e.g. "Press Start on the Start Here sign before crafting toys."
export const getPressStartFirstMessage = (action: string) => `Press Start on the Start Here sign before ${action}.`;

/**
 * Decorating needs a display to decorate, so it's only for players who own a booth in this world. Throws a 403
 * otherwise, so the server enforces it even if someone calls the endpoints directly instead of using the pages.
 * Returns the owned booth (its scene and key asset), e.g. to find its decor spots.
 * Pass booths if the caller already fetched the index (ideally in parallel with its other Topia calls).
 */
export const requireBoothInWorld = async (
  credentials: Credentials,
  visitorData: VisitorDataObjectType,
  action = "collecting materials",
  prefetchedBooths?: BoothIndexType,
) => {
  try {
    const { profileId, urlSlug } = credentials;
    const booths = prefetchedBooths ?? (await getBoothIndex(credentials)).booths;
    const ownedBoothSceneDropId = getOwnedBoothSceneDropId({ booths, profileId, urlSlug, visitorData });
    if (!ownedBoothSceneDropId) throw Object.assign(new Error(getClaimBoothFirstMessage(action)), { status: 403 });
    return { sceneDropId: ownedBoothSceneDropId, keyAssetId: booths[ownedBoothSceneDropId].keyAssetId };
  } catch (error) {
    throw standardizeError(error);
  }
};

/**
 * Gameplay (materials, crafting, selling, boosters) is for players who own a booth in this world — or, in a world whose
 * Start Here asset has allowPlayWithoutBooth: true, players who pressed Start there. Throws a 403 otherwise.
 * Returns the owned booth's key asset id (to update the booth's level on level-up), or undefined without a booth.
 * Pass booths if the caller already fetched the index (ideally in parallel with its other Topia calls).
 */
export const requireBoothOrStart = async (
  credentials: Credentials,
  visitorData: VisitorDataObjectType,
  action = "collecting materials",
  prefetchedBooths?: BoothIndexType,
): Promise<{ boothKeyAssetId: string | undefined }> => {
  try {
    const { profileId, urlSlug } = credentials;
    const booths = prefetchedBooths ?? (await getBoothIndex(credentials)).booths;
    const ownedBoothSceneDropId = getOwnedBoothSceneDropId({ booths, profileId, urlSlug, visitorData });
    if (ownedBoothSceneDropId) return { boothKeyAssetId: booths[ownedBoothSceneDropId].keyAssetId };

    // Only players without a display pay for the Start Here lookup (cached per world after the first)
    if (!(await allowsPlayWithoutBooth(credentials))) {
      throw Object.assign(new Error(getClaimBoothFirstMessage(action)), { status: 403 });
    }
    if (!visitorData.startedWorlds?.[urlSlug]) {
      throw Object.assign(new Error(getPressStartFirstMessage(action)), { status: 403 });
    }
    return { boothKeyAssetId: undefined };
  } catch (error) {
    throw standardizeError(error);
  }
};
