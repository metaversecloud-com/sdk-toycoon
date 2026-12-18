/**
 * Shared types between client and server for displays (booths in code), the World data object, and GET /game-state
 */

import { InventoryItemType } from "./InventoryItems.js";
import { VisitorDataObjectType, VisitorInventoryType } from "./VisitorData.js";

// Stored on the booth's key asset (uniqueName BOOTH_KEY_UNIQUE_NAME) data object — the source of truth for who owns a
// booth. The scene's id isn't stored: it comes from the clicked asset's credentials or the World data object's index.
export interface BoothDataObjectType {
  ownerId: string | null; // profileId; null = unclaimed
  ownerDisplayName: string | null; // shown on the display without fetching the owner
  claimDate: string | null; // ISO date
  lastInteractionTimestamp: number; // ms; drives the 14-day inactivity check
  claimCount: number; // increments on every claim; versions the claim lock so a stale read can't double-claim
}

// Lightweight index of every booth scene in a world, cached on the World data object
export interface BoothIndexType {
  [sceneDropId: string]: {
    keyAssetId: string; // droppedAssetId of the booth's key asset
    ownerId: string | null;
  };
}

// Raised when a visitor tries to claim a booth and none are open, surfaced to admins
export interface BoothsFullAlertType {
  lastTriggeredAt: number; // ms
  turnedAwayCount: number;
}

// The World data object: everything shared by the whole world, however many Start Here signs, stations, and displays
// it has. Created with DEFAULT_WORLD_DATA (server/constants.ts) the first time the world is read.
export interface WorldDataObjectType {
  booths: BoothIndexType;
  boothsIndexedAt?: number; // ms; when the display index was last rebuilt from the world's scenes
  boothsFullAlert?: BoothsFullAlertType | null;
  // { profileId: "displayName|totalXp|level|totalToysCrafted" }; see server/utils/leaderboard/leaderboardEntries.ts
  leaderboard: { [profileId: string]: string };
  timerSpeed?: number | string; // multiplier set by an admin (older worlds: a preset name); read with getTimerMultiplier
  // Set by an admin (or by hand). true = players can press Start on any Start Here sign and play without a display
  allowPlayWithoutBooth?: boolean;
}

// An owner's lifetime stats; a stat is null if it couldn't be read
export interface BoothOwnerStatsType {
  totalToysCrafted: number | null;
  totalToysSold: number | null;
  totalXp: number | null;
}

// The display the visitor clicked to open the app (in GET /game-state), from their point of view
export interface TargetBoothType {
  sceneDropId: string;
  isClaimed: boolean;
  isOwnedByVisitor: boolean;
  ownerDisplayName: string | null;
  level: number | null; // the owner's current level (from their XP); null when unclaimed or their XP couldn't be read
  claimDate: string | null;
  ownerStats: BoothOwnerStatsType | null; // only sent for someone else's claimed booth
}

// GET /game-state: everything a page needs when it opens (see handleGetGameState)
export interface GameStateResponseType {
  visitorData: VisitorDataObjectType;
  visitorInventory: VisitorInventoryType;
  ecosystemMaterials: { [itemId: string]: InventoryItemType }; // every collectable material, for the Materials page
  ecosystemToys: { [itemId: string]: InventoryItemType }; // every craftable toy item (incl. color variants), for the Workshop
  ecosystemDecorations: { [itemId: string]: InventoryItemType }; // rugs, awnings, lights — for the Decorations shop
  ecosystemBadges: { [itemId: string]: InventoryItemType }; // every BADGE item, for the trophy's Badges tab
  ownsBoothInThisWorld: boolean;
  ownedBoothSceneDropId: string | null;
  allowPlayWithoutBooth: boolean; // true when the World data object has allowPlayWithoutBooth: true (play without a display)
  hasStartedInThisWorld: boolean; // pressed Start here (only used when allowPlayWithoutBooth is true)
  targetBooth: TargetBoothType | null; // null when the clicked asset isn't part of a booth scene (e.g. Main Scene)
  boothCount: number; // every display in this world, claimed or not (0 = a world without displays)
  availableBoothCount: number;
  isAdmin: boolean;
  boothsFullAlert: BoothsFullAlertType | null; // only populated for admins
  timerSpeed: number; // this world's timer multiplier (see shared/constants/timerSpeed.ts)
  serverTime: number; // server's Date.now() when this was built, so the client can correct for clock differences
  ecosystemBoosters: { [itemId: string]: InventoryItemType }; // every booster item, for the Boosters page
  // Set when an Auto-Collector just granted units on this load (the inventory in this response already includes them)
  autoCollect?: { unitsCollected: number; xpEarned: number; levelsGained: number[] } | null;
}

// GET /player-state: the player's own state, for refreshing an open page without a full /game-state
export type PlayerStateResponseType = Pick<
  GameStateResponseType,
  "visitorData" | "visitorInventory" | "timerSpeed" | "serverTime" | "autoCollect"
>;

// POST /claim-booth: what happened, and the visitor's display if they have one now
export type ClaimBoothResultType = "claimed" | "alreadyOwned" | "allBoothsTaken";

export interface ClaimBoothResponseType {
  result: ClaimBoothResultType;
  ownedBoothSceneDropId: string | null;
}
