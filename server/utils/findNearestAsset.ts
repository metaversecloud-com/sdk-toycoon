import { DroppedAssetInterface, VisitorInterface } from "@rtsdk/topia";
import { Credentials } from "../types/index.js";
import { errorHandler } from "./errorHandler.js";
import { standardizeError } from "./standardizeError.js";
import { World } from "./topiaInit.js";

/**
 * The copy of a world object (a station, a Start Here sign) nearest the visitor. A world can have several copies, and
 * all of them are the same game, so teleports go to whichever is closest.
 * Copies count under any of uniqueNames, including suffixed names ("toycoon_materials<suffix>", as dropping a scene
 * can produce). Reads the visitor's position (fetchVisitor); if that fails, the first copy found is used.
 * Returns undefined when the world has no copy at all.
 */
export const findNearestAsset = async ({
  credentials,
  uniqueNames,
  visitor,
}: {
  credentials: Credentials;
  uniqueNames: readonly string[];
  visitor: VisitorInterface;
}): Promise<DroppedAssetInterface | undefined> => {
  try {
    const world = World.create(credentials.urlSlug, { credentials });
    const [assetLists] = await Promise.all([
      Promise.all(
        uniqueNames.map(
          (uniqueName) =>
            world.fetchDroppedAssetsWithUniqueName({ uniqueName, isPartial: true }) as Promise<DroppedAssetInterface[]>,
        ),
      ),
      visitor
        .fetchVisitor()
        .catch((error: any) =>
          errorHandler({ error, functionName: "findNearestAsset", message: "Error reading the visitor's position" }),
        ),
    ]);

    // isPartial matches the name anywhere, so keep only names that start with one of ours; one asset can match two names
    const copies = new Map<string, DroppedAssetInterface>();
    for (const asset of assetLists.flat()) {
      const name = asset?.uniqueName;
      if (asset?.id && name && uniqueNames.some((uniqueName) => name.startsWith(uniqueName)))
        copies.set(asset.id, asset);
    }
    const candidates = [...copies.values()];
    if (candidates.length <= 1) return candidates[0];

    // moveTo is where the visitor is (or is walking to)
    const { x, y } = visitor.moveTo || {};
    if (typeof x !== "number" || typeof y !== "number") return candidates[0];
    const distanceTo = ({ position }: DroppedAssetInterface) =>
      Math.hypot((position?.x ?? 0) - x, (position?.y ?? 0) - y);
    return candidates.reduce((nearest, asset) => (distanceTo(asset) < distanceTo(nearest) ? asset : nearest));
  } catch (error) {
    throw standardizeError(error);
  }
};
