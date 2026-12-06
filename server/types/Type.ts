// The metadata fields Lina sets on each ecosystem item in Topia. Values may arrive as strings, so they're converted to
// numbers when items are read (see structureEcosystemInventoryItem).
export type MetadataType = {
  displayName?: string;
  type?: "material" | "toy" | "decoration" | "booster";
  sortOrder?: number | string;
  cost?: number | string;
  rewardTokens?: number | string; // Toy Tokens earned when a toy is sold
  rewardXP?: number | string; // XP earned when a toy is sold
  reward?: number | string; // older name for rewardTokens
  xpReward?: number | string; // older name for rewardXP
  unlockLevel?: number | string;
  spawnIntervalSeconds?: number | string;
  stationImageUrl?: string; // materials: the station picture on the Materials page
  slot?: string; // decorations: which display spot it goes on (rug, awning, lights, toy)
  layerUrl?: string; // decorations: the picture shown on the display spot
};
