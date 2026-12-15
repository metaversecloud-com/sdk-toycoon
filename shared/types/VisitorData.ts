import { BoosterActiveStateType } from "../constants/economy.js";

/**
 * Shared types between client and server for visitor data
 */

export type InventoryItemCategory = "material" | "toy" | "decoration" | "booster" | "badge";

// One item the player owns (or could own), with its ecosystem details and how many they have
export type VisitorInventoryItemType = {
  id: string;
  ecosystemItemId: string;
  type?: InventoryItemCategory;
  status?: string;
  description: string;
  icon: string;
  name: string;
  displayName: string;
  quantity: number; // owned
  availableQuantity: number; // owned minus placed across all worlds (decorations only)
  sortOrder: number;

  // Economy
  cost: number; // decor price in Toy Tokens
  reward: number; // Toy Tokens earned when a toy is sold (metadata: rewardTokens)
  xpReward: number; // XP earned when a toy is sold or a material is collected (metadata: rewardXP)
  unlockLevel: number;

  // Materials
  spawnIntervalSeconds: number;
  stationImageUrl?: string; // workstation art shown on the Materials page

  // Decorations
  slot?: string; // the kind of spot ("rug", "awning", "lights") or a spot's unique name
  layerUrl?: string; // the picture shown on the display spot
};

// The player's Topia inventory, grouped by item type (built by getVisitorInventory)
export type VisitorInventoryType = {
  coins: number; // "Toy Tokens" currency balance
  xp: number; // "Experience Points" inventory item
  level: number; // derived from xp, never stored
  materials: {
    [itemId: string]: VisitorInventoryItemType;
  };
  toys: {
    [itemId: string]: VisitorInventoryItemType;
  };
  decorations: {
    [itemId: string]: VisitorInventoryItemType;
  };
  boosters: {
    [itemId: string]: VisitorInventoryItemType; // bought but not yet activated (quantity = how many)
  };
  badges: {
    [itemId: string]: VisitorInventoryItemType;
  };
};

// The player's data object: progress, counters, timers, and what they've placed (DEFAULT_VISITOR_DATA has every field)
export type VisitorDataObjectType = {
  totalCoinsEarned: number; // lifetime Toy Tokens earned; only ever increments. Also the "has started playing" sentinel
  totalToysCrafted: number; // all toy types; shown on the leaderboard
  totalToysSold: number; // only ever increments
  badges: string[]; // ids of the badges granted (see shared/constants/badges.ts); the inventory items are what's shown
  // Badge progress (see shared/constants/badges.ts). Maps rather than lists where two tabs might write at once, so a
  // dot-path write of the same key is harmless.
  materialsCollected: number;
  toysCraftedByType: { [recipeId: string]: number };
  recentCraftTimes: number[]; // server ms timestamps of the last few toys collected
  daysPlayed: { [day: string]: boolean }; // "YYYY-MM-DD" (UTC) → true
  shopsVisited: { [ownerProfileId: string]: boolean }; // other players' displays opened, up to MAX_SHOPS_VISITED_TRACKED
  decorPlacedEver: { [itemId: string]: boolean };
  materialGenerationStartedAt: {
    [materialName: string]: number | null; // server ms timestamp the bin was started; null/missing = idle (see getMaterialBinState)
  };
  toyCraftStartedAt: {
    [recipeId: string]: number | null; // server ms timestamp a craft started; null/missing = no craft in progress
  };
  // Versions for one-shot action locks (see claimActionLock). Only ever increase — even when an action fails — so a
  // lock held by an earlier attempt can never block the next one.
  lockVersions: {
    [action: string]: number;
  };
  placedDecorations: {
    [spot: string]: {
      // Item name shown on that spot (a booth asset's unique name, e.g. "toycoon_rug") in that world, e.g. "Blue Rug".
      // null = removed. See shared/constants/decor.ts.
      [urlSlug: string]: string | null;
    };
  };
  // Toys bought at the Decorations shop, by ecosystem item id → copies owned. Display pieces only: kept here, never in
  // the Topia inventory, so they can't be sold at the Cashier (crafted toys live in the inventory and are what's sold).
  decorToys: {
    [itemId: string]: number;
  };
  boothIds: {
    [urlSlug: string]: string; // sceneDropId of this visitor's booth in that world (one booth per world)
  };
  // Worlds that don't need a display (Start Here's allowPlayWithoutBooth: true) where this visitor pressed Start.
  // Optional: records created before this field existed don't have it.
  startedWorlds?: {
    [urlSlug: string]: boolean;
  };
  // Boosters currently running, by booster id. null/missing = not active. See getActiveBooster.
  activeBoosters: {
    [boosterId: string]: BoosterActiveStateType | null;
  };
};
