import { BoothDataObjectType, WorldDataObjectType } from "@shared/types/BoothTypes.js";
import { VisitorDataObjectType } from "@shared/types/VisitorData.js";

// Every booth scene must contain exactly one asset with this unique name; its data object holds the BoothData
export const BOOTH_KEY_UNIQUE_NAME = "toycoon_booth";

// What an unclaimed display's key asset stores (written the first time the display is read, see getBoothData)
export const getDefaultBoothData = (sceneDropId: string): BoothDataObjectType => ({
  sceneDropId,
  ownerId: null,
  ownerDisplayName: null,
  claimDate: null,
  level: 1,
  badges: [],
  lastInteractionTimestamp: 0,
  claimCount: 0,
});

// Written to the World data object the first time the world is read (see initializeWorldData). The map fields MUST be
// present as {}: dot-path writes into a missing map (e.g. leaderboard.<profileId>) are stored as literal "a.b" keys.
export const DEFAULT_WORLD_DATA: WorldDataObjectType = {
  booths: {},
  leaderboard: {},
};

// When a world has no displays, or none open, the display index is rebuilt from the world's scenes at most this often
// (so newly dropped display scenes show up without anyone clicking them first)
export const BOOTH_RESCAN_INTERVAL_MS = 2 * 60 * 1000;

// How many open booths to try before giving up when claims collide
export const MAX_CLAIM_ATTEMPTS = 5;

// The "Start Here" sign(s): open the Start Here screen; return teleports land at the nearest one
export const MAIN_SCENE_UNIQUE_NAME = "toycoon_start";

// The gameplay stations, one per step on the Start Here sign (POST /teleport/<station>). A world may have several copies
// of a station; each teleport lands next to the copy nearest the player and opens the station's page in the drawer.
// A station may go by more than one unique name (copies under any of them count): the Decorations shop was first
// named toycoon_shop.
export const STATIONS = {
  materials: { uniqueNames: ["toycoon_materials"], path: "/materials", title: "Materials Box" },
  assembly: { uniqueNames: ["toycoon_assembly"], path: "/workshop", title: "Toy Assembly" },
  cashier: { uniqueNames: ["toycoon_cashier"], path: "/sell", title: "Cashier" },
  shop: { uniqueNames: ["toycoon_decorations", "toycoon_shop"], path: "/decorations", title: "Decorations" },
  // TODO: confirm the booster prop's unique name
  boosters: { uniqueNames: ["toycoon_boosters"], path: "/boosters", title: "Boosters" },
} as const;

// "materials" | "assembly" | "cashier" | "shop" | "boosters": the :station in POST /teleport/:station
export type StationType = keyof typeof STATIONS;

// Visitors land this many px below the target asset so they don't spawn on top of it
// TODO: tune once real booth/Main Scene layouts exist
export const TELEPORT_Y_OFFSET = 140;

// Owned booths with no owner interaction for this long are released by clearInactiveBooths
export const INACTIVE_BOOTH_THRESHOLD_MS = 14 * 24 * 60 * 60 * 1000;

// An owner's booth activity timestamp is refreshed at most this often (it only needs to be accurate to well within
// the inactivity threshold above)
export const BOOTH_ACTIVITY_WRITE_INTERVAL_MS = 6 * 60 * 60 * 1000;

// How many booths to clear in parallel during bulk admin operations
export const CLEAR_BOOTHS_CONCURRENCY = 10;

// How many players the leaderboard keeps (and ranks, for My Stats). Rows below this are dropped, so the World data
// object stays small however many people play in the world.
export const LEADERBOARD_SIZE = 100;

// How many of those players GET /leaderboard sends to show in the list, so it doesn't need much scrolling
export const LEADERBOARD_DISPLAY_SIZE = 25;

// How long a server trusts its copy of a world's leaderboard when deciding whether a player makes the board
export const LEADERBOARD_CACHE_MS = 60 * 1000;

// How many rows past LEADERBOARD_SIZE a server lets a world's leaderboard grow before it reads and trims it again
export const LEADERBOARD_TRIM_SLACK = 10;

// Ecosystem inventory item names for currencies (both type=CURRENCY in the ecosystem).
// The in-game currency is "Toy Tokens"; internal field names (visitorInventory.coins, totalCoinsEarned) predate the
// name and still refer to it.
export const CURRENCY_ITEM_NAME = "Toy Tokens";
export const XP_ITEM_NAME = "Experience Points";

// Written to a visitor's data object the first time they open the app. The object fields MUST be present as {} —
// otherwise Firebase stores later dot-path updates (e.g. materialGenerationStartedAt.Wood) as literal "a.b" keys at the root.
export const DEFAULT_VISITOR_DATA: VisitorDataObjectType = {
  totalCoinsEarned: 0,
  totalToysCrafted: 0,
  totalToysSold: 0,
  badges: [],
  materialsCollected: 0,
  toysCraftedByType: {},
  recentCraftTimes: [],
  daysPlayed: {},
  shopsVisited: {},
  decorPlacedEver: {},
  materialGenerationStartedAt: {},
  toyCraftStartedAt: {},
  lockVersions: {},
  placedDecorations: {},
  decorToys: {},
  boothIds: {},
  startedWorlds: {},
  activeBoosters: {},
};
