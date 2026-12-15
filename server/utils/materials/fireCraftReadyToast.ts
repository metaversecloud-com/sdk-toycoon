import { VisitorInterface } from "@rtsdk/topia";
import { canCraft, getMaterialCountsByName, TOY_RECIPES } from "@shared/constants/index.js";
import { VisitorDataObjectType, VisitorInventoryItemType } from "../../types/index.js";

type MaterialsType = { [itemId: string]: VisitorInventoryItemType };

/**
 * The one-time nudge toward Toy Assembly: fires when a collect gives a player who has never crafted enough materials
 * for their first toy (the first recipe, the Rocking Horse). It only fires on the collect that crosses that line, and
 * materials only go back down by crafting, so a player sees it once. Not awaited; a failed toast is only logged.
 */
export const fireCraftReadyToast = ({
  materialsAfter,
  materialsBefore,
  visitor,
  visitorData,
}: {
  materialsAfter: MaterialsType;
  materialsBefore: MaterialsType;
  visitor: VisitorInterface;
  visitorData: VisitorDataObjectType;
}) => {
  const firstRecipe = TOY_RECIPES[0];
  const hasCrafted =
    (visitorData.totalToysCrafted || 0) > 0 || Object.values(visitorData.toyCraftStartedAt || {}).some(Boolean);
  if (hasCrafted) return;

  const couldCraftBefore = canCraft(firstRecipe, getMaterialCountsByName(materialsBefore));
  const canCraftNow = canCraft(firstRecipe, getMaterialCountsByName(materialsAfter));
  if (couldCraftBefore || !canCraftNow) return;

  visitor
    .fireToast({
      groupId: "toycoon-craft-ready",
      title: "Ready to craft!",
      text: "You have enough to craft! Head to Toy Assembly.",
    })
    .catch((error: any) => console.warn("Unable to fire the craft-ready toast", error));
};
