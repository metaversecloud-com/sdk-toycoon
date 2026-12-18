import { VisitorInterface } from "@rtsdk/topia";
import { CLAIM_GIFT_RUG_COLOR, getDecorSlotType } from "@shared/constants/index.js";
import { Credentials, VisitorInventoryType } from "../../types/index.js";
import { getInventoryItems } from "../inventory/inventoryCache.js";
import { modifyVisitorInventoryItem } from "../inventory/modifyVisitorInventoryItem.js";

/**
 * Gives a player who just claimed a display a free Blue Rug (CLAIM_GIFT_RUG_COLOR) if they don't own one yet, and
 * fires a toast telling them to place it in their booth. It goes into their inventory only; they place it themselves
 * from their booth's decorating view. Best-effort:
 * the claim already succeeded, so a missing rug item or a failed grant is only logged.
 */
export const grantClaimGiftRug = async ({
  credentials,
  visitor,
  visitorInventory,
}: {
  credentials: Credentials;
  visitor: VisitorInterface;
  visitorInventory: VisitorInventoryType;
}) => {
  try {
    const { ecosystemDecorations } = await getInventoryItems(credentials);
    const rug = Object.values(ecosystemDecorations).find(
      (item) =>
        getDecorSlotType(item) === "rug" &&
        `${item.name} ${item.displayName}`.toLowerCase().includes(CLAIM_GIFT_RUG_COLOR),
    );
    if (!rug) return console.warn(`[claim gift] No ${CLAIM_GIFT_RUG_COLOR} rug in the ecosystem yet`);
    if ((visitorInventory.decorations[rug.id]?.quantity ?? 0) > 0) return;

    await modifyVisitorInventoryItem({ credentials, id: rug.id, quantity: 1, visitor });
    await visitor.fireToast({
      groupId: "toycoon-claim-gift",
      title: `You got a ${rug.displayName}!`,
      text: "Place it in your new display.",
    });
  } catch (error) {
    console.warn("[claim gift] Unable to give the free rug", error);
  }
};
