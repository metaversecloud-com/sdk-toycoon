import { Request, Response } from "express";
import {
  awardBonusXp,
  awardEarnedBadges,
  collectFromBin,
  errorHandler,
  fireCraftReadyToast,
  getCredentials,
  getMaterialBin,
  toAnalytics,
} from "@utils/index.js";

/**
 * Step 2 of 2: collects one unit from a ready bin (server-validated timer) and resets the bin to idle.
 * Blocked once the visitor is at the material's inventory cap. Each unit collected earns the material's XP (none if it's set to 0).
 * The collect counter (for Stocked Up / Supply Run) and the analytics are saved in the same write that resets the bin.
 */
export const handleCollectMaterial = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { boothKeyAssetId, generationStartedAt, material, state, visitor, visitorData, visitorInventory } =
      await getMaterialBin(credentials, req.body?.materialId);

    if (state === "idle") throw `Start ${material.displayName} first.`;
    if (state === "generating") throw `${material.displayName} isn't ready yet.`;

    const materialsCollected = (visitorData.materialsCollected || 0) + 1;

    // The XP is granted at the same time as the material (not after), so the collect costs one less round trip
    const result = await collectFromBin({
      alongsideGrant:
        material.xpReward > 0
          ? () => awardBonusXp({ amount: material.xpReward, boothKeyAssetId, credentials, visitor, visitorData })
          : undefined,
      alsoWrite: { materialsCollected },
      analytics: toAnalytics(credentials, [{ name: "materialCollects", incrementBy: 1 }]),
      credentials,
      generationStartedAt: generationStartedAt!,
      material,
      visitor,
      visitorData,
    });
    if (result.status === "locked") {
      return res.status(409).json({ success: false, message: "Already collecting — try again in a moment." });
    }

    // Runs after the reply; writes only if a badge was earned
    awardEarnedBadges({
      credentials,
      level: result.alongside?.level ?? visitorInventory.level,
      visitor,
      visitorData: { ...visitorData, materialsCollected },
    });

    fireCraftReadyToast({
      materialsAfter: { ...visitorInventory.materials, [material.id]: result.item },
      materialsBefore: visitorInventory.materials,
      visitor,
      visitorData,
    });

    return res.json({
      success: true,
      materialName: material.name,
      item: result.item,
      xpResult: result.alongside ?? null,
    });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleCollectMaterial",
      message: "Error collecting material",
      req,
      res,
    });
  }
};
