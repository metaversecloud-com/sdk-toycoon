import { InventoryItemCategory } from "./VisitorData.js";

// An ecosystem inventory item definition (what can be owned), structured from its metadata
export type InventoryItemType = {
  id: string;
  name: string;
  displayName: string;
  type: InventoryItemCategory | undefined;
  icon: string;
  description: string;
  sortOrder: number;
  cost: number; // price in Toy Tokens (decorations, boosters)
  reward: number; // Toy Tokens earned when a toy is sold
  xpReward: number; // XP for selling a toy or collecting a material
  unlockLevel: number;
  spawnIntervalSeconds: number; // materials: seconds a station takes to make one unit
  stationImageUrl?: string; // materials: the workstation art shown on the Materials page
  slot?: string; // decorations: the kind of spot ("rug", "awning", "lights") or a spot's unique name
  layerUrl?: string; // decorations: the picture shown on the display spot
};
