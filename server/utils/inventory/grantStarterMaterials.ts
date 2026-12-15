import { VisitorInterface } from "@rtsdk/topia";
import { STARTER_MATERIALS, toCanonicalMaterialName } from "@shared/constants/index.js";
import { Credentials } from "../../types/index.js";
import { getInventoryItems } from "./inventoryCache.js";
import { modifyVisitorInventoryItem } from "./modifyVisitorInventoryItem.js";

/**
 * Gives a brand-new player their starter materials (STARTER_MATERIALS). Called once, when their data object is first
 * created. Materials are matched by name, so "wood" or "Woods" in the ecosystem still count as Wood. Best-effort: a
 * material missing from the ecosystem, or a failed grant, is logged and skipped.
 */
export const grantStarterMaterials = async (credentials: Credentials, visitor: VisitorInterface) => {
  try {
    const { ecosystemMaterials } = await getInventoryItems(credentials);
    const materials = Object.values(ecosystemMaterials);

    await Promise.all(
      Object.entries(STARTER_MATERIALS).map(async ([materialName, quantity]) => {
        const item = materials.find(({ name }) => toCanonicalMaterialName(name) === materialName);
        if (!item) return console.warn(`[starter] ${materialName} isn't in the ecosystem yet`);
        await modifyVisitorInventoryItem({ credentials, id: item.id, quantity, visitor }).catch((error) =>
          console.warn(`[starter] Unable to grant ${materialName}`, error),
        );
      }),
    );
  } catch (error) {
    console.warn("[starter] Unable to grant starter materials", error);
  }
};
