import { useContext, useState } from "react";

// components
import { ActionAlert, ClaimBoothFirst, PageContainer, PlayerStats, ShopItemCard } from "@/components";

// context
import { GlobalStateContext } from "@/context/GlobalContext";
import { ErrorType } from "@/context/types";

// hooks
import { useGameState } from "@/hooks/useGameState";

// utils
import { backendAPI, getErrorText, WORLD_OBJECTS } from "@/utils";
import {
  DECOR_SLOT_TYPE_LABELS,
  DecorSlotType,
  getDecorPrice,
  getDecorSlotType,
  getOwnedDecorCount,
} from "@shared/constants";

// types
import { InventoryItemType } from "@shared/types/InventoryItems";

// The order the shop's sections appear in
const SLOT_TYPE_ORDER: DecorSlotType[] = ["toy", "rug", "awning", "lights"];

/**
 * Decoration shop: buy toys, rugs, awnings, and lights with Toy Tokens, in one section per kind with small cards two
 * per row. Each purchase adds one copy; players set them out on their display from the display itself
 * (BoothView → DisplayDecor), one item per spot. Toys bought here are display pieces, separate from the toys players
 * craft and sell.
 */
export const Decorations = () => {
  const { ecosystemDecorations, ecosystemToys, ownsBoothInThisWorld, visitorData, visitorInventory } =
    useContext(GlobalStateContext);

  const { isLoading, refresh } = useGameState("decorations");
  // The item whose purchase is in flight; one purchase at a time
  const [busyId, setBusyId] = useState<string | null>(null);
  // Screen-reader announcement of the last purchase
  const [statusMessage, setStatusMessage] = useState("");
  // Shown in the dismissable ActionAlert at the bottom
  const [actionError, setActionError] = useState("");

  // Lets Topia bust the server's ecosystem inventory cache when new items are uploaded

  // Runs one purchase (`request`), reloads game state so tokens and owned counts are current, then announces `success`
  const runAction = async (id: string, request: () => Promise<unknown>, success: string) => {
    if (busyId) return;
    setBusyId(id);
    setStatusMessage("");
    setActionError("");
    try {
      await request();
      await refresh();
      setStatusMessage(success);
    } catch (error) {
      setActionError(getErrorText(error as ErrorType));
    } finally {
      setBusyId(null);
    }
  };

  const level = visitorInventory?.level || 1;
  const tokens = visitorInventory?.coins || 0;
  // Everything that can go on a display, with the kind of spot it goes on
  const catalog = [...Object.values(ecosystemToys || {}), ...Object.values(ecosystemDecorations || {})]
    .map((item) => ({ item, slotType: getDecorSlotType(item) }))
    .filter((entry): entry is { item: InventoryItemType; slotType: DecorSlotType } => !!entry.slotType);

  // The shop is locked until the player has claimed a display
  if (!ownsBoothInThisWorld && !isLoading) {
    return (
      <PageContainer isLoading={isLoading}>
        <ClaimBoothFirst pageTitle={WORLD_OBJECTS.shop} unlocks="Decorating opens once you have your own display." />
      </PageContainer>
    );
  }

  return (
    <PageContainer isLoading={isLoading}>
      <div className="tc-workshop">
        <div className="tc-workshop__top">
          <h2 className="tc-sign">{WORLD_OBJECTS.shop}</h2>
          <p className="tc-hint">Buy decorations, then set them out on your display!</p>
          <PlayerStats visitorInventory={visitorInventory} />
        </div>

        <div className="tc-shop">
          {SLOT_TYPE_ORDER.map((slotType) => {
            // Sections with nothing in them (e.g. no lights uploaded yet) are left out
            const items = catalog.filter((entry) => entry.slotType === slotType).map(({ item }) => item);
            if (!items.length) return null;
            return (
              <section key={slotType} aria-labelledby={`tc-shop-${slotType}`}>
                <h3 id={`tc-shop-${slotType}`} className="tc-section-title">
                  {DECOR_SLOT_TYPE_LABELS[slotType]}
                </h3>
                <ul className="tc-shop-items">
                  {items.map((item) => {
                    const price = getDecorPrice(item);
                    // Why the Buy button is disabled (shown on the card), or null when it can be bought
                    const blockedReason =
                      level < item.unlockLevel
                        ? `Level ${item.unlockLevel}`
                        : tokens < price
                          ? `You need ${price - tokens} more Toy Tokens`
                          : null;
                    return (
                      <ShopItemCard
                        key={item.id}
                        item={item}
                        price={price}
                        owned={getOwnedDecorCount(item, visitorInventory, visitorData)}
                        blockedReason={blockedReason}
                        isBusy={busyId === item.id}
                        isDisabled={busyId !== null}
                        onBuy={() =>
                          runAction(
                            item.id,
                            () => backendAPI.post("/purchase-decoration", { decorationId: item.id }),
                            `Bought ${item.displayName}. Set it out from your display.`,
                          )
                        }
                      />
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      <p className="sr-only" role="status">
        {statusMessage}
      </p>

      <div className="tc-dock">
        <ActionAlert message={actionError} onDismiss={() => setActionError("")} />
      </div>
    </PageContainer>
  );
};

export default Decorations;
