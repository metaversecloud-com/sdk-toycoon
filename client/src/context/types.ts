import { VisitorDataObjectType, VisitorInventoryItemType, VisitorInventoryType } from "@shared/types/VisitorData";
import { BoothsFullAlertType, TargetBoothType } from "@shared/types/BoothTypes";
import { InventoryItemType } from "@shared/types/InventoryItems";
import { PlacedDecorationsType } from "@shared/constants";

// Reducer action names (see reducer.ts)
// Set once App has read the Topia credentials from the URL, so pages know they can call the API
export const SET_HAS_INTERACTIVE_PARAMS = "SET_HAS_INTERACTIVE_PARAMS";
// Replaces the game state with a GET /game-state response
export const SET_GAME_STATE = "SET_GAME_STATE";
// Shows (or clears) the page-level error message
export const SET_ERROR = "SET_ERROR";
// Merges just the parts of the game state a gameplay action changed (see GamePatchType)
export const GAME_PATCHED = "GAME_PATCHED";
// Clears the "Auto-Collector delivered" summary once the player has seen it
export const AUTO_COLLECT_DISMISSED = "AUTO_COLLECT_DISMISSED";
// Replaces just the player's own state with a GET /player-state response (leaves displays and ecosystem items alone)
export const PLAYER_STATE_SYNCED = "PLAYER_STATE_SYNCED";

/**
 * A targeted change to game state: only the listed timers/items/fields are touched, so several actions in flight at
 * once (e.g. starting two material stations quickly) can't overwrite each other's updates.
 */
export type GamePatchType = {
  materialTimers?: { [materialName: string]: number | null };
  craftTimers?: { [recipeId: string]: number | null };
  materials?: { [itemId: string]: VisitorInventoryItemType };
  toys?: { [itemId: string]: VisitorInventoryItemType };
  decorations?: { [itemId: string]: VisitorInventoryItemType };
  placedDecorations?: PlacedDecorationsType; // replaces the whole record (it's small)
  visitorData?: Partial<Pick<VisitorDataObjectType, "totalCoinsEarned" | "totalToysCrafted" | "totalToysSold">>;
  inventory?: Partial<Pick<VisitorInventoryType, "coins" | "xp" | "level">>;
};

// What the Auto-Collector granted when the server settled it (sent by /game-state as `autoCollect`)
export type AutoCollectSummaryType = {
  unitsCollected: number;
  xpEarned: number;
  levelsGained: number[];
};

// The Topia credentials in the iframe's URL; backendAPI sends them with every request
export type InteractiveParams = {
  assetId: string;
  displayName: string;
  identityId: string;
  interactiveNonce: string;
  interactivePublicKey: string;
  profileId: string;
  sceneDropId: string;
  uniqueName: string;
  urlSlug: string;
  username: string;
  visitorId: string;
};

// The app's global state: mostly the last GET /game-state response, kept current by patches
export interface InitialState {
  isAdmin?: boolean;
  error?: string;
  hasInteractiveParams?: boolean;
  visitorData?: VisitorDataObjectType;
  visitorInventory?: VisitorInventoryType;
  ecosystemMaterials?: { [itemId: string]: InventoryItemType };
  ecosystemToys?: { [itemId: string]: InventoryItemType };
  ecosystemDecorations?: { [itemId: string]: InventoryItemType };
  ecosystemBadges?: { [itemId: string]: InventoryItemType };
  timerSpeed?: number; // this world's timer multiplier
  ownsBoothInThisWorld?: boolean;
  allowPlayWithoutBooth?: boolean; // true = this world can be played without a display (players press Start on the Start Here sign)
  hasStartedInThisWorld?: boolean; // pressed Start here (only matters when allowPlayWithoutBooth is true)
  ownedBoothSceneDropId?: string | null;
  targetBooth?: TargetBoothType | null;
  boothCount?: number; // every display in this world, claimed or not
  availableBoothCount?: number;
  boothsFullAlert?: BoothsFullAlertType | null;
  // Server clock minus client clock (ms), measured when game state loads; added to Date.now() for countdowns
  serverTimeOffset?: number;
  serverTime?: number;
  ecosystemBoosters?: { [itemId: string]: InventoryItemType };
  // Units the Auto-Collector delivered since the player last saw the summary (adds up across page loads)
  autoCollectAway?: AutoCollectSummaryType;
}

// A reducer action: its type (one of the names above) and what it carries
export type ActionType = {
  type: string;
  payload: Partial<InitialState> & { patch?: GamePatchType; autoCollect?: AutoCollectSummaryType | null };
};

// An error from a request: a thrown string, or an axios error carrying the server's message (read with getErrorText)
export type ErrorType =
  | string
  | {
      message?: string;
      response?: { data?: { error?: { message?: string }; message?: string } };
    };