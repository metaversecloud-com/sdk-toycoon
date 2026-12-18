import { InventoryItemInterface } from "@rtsdk/topia";
import { getMaterialCap } from "@shared/constants/index.js";
import { Credentials, InventoryItemType } from "../../types/index.js";
import { standardizeError } from "../standardizeError.js";
import { Ecosystem } from "../topiaInit.js";
import { isActiveInventoryItem, structureEcosystemInventoryItem } from "./structureEcosystemInventoryItem.js";

// Ecosystem item definitions rarely change, so cache them per interactive key for 6 hours.
// Pass forceRefresh (from the forceRefreshInventory query param) to pick up newly uploaded items immediately.
const CACHE_DURATION_MS = 6 * 60 * 60 * 1000;

/* ---------------------------------------------------------------------------------------------------------
 * TYPES
 * Every item defined in the ecosystem, grouped by its metadata "type".
 * ------------------------------------------------------------------------------------------------------- */
export type EcosystemInventoryType = {
  allItems: InventoryItemInterface[];
  activeItemsById: Map<string, InventoryItemInterface>; // for O(1) lookups by id (getInventoryItem)
  ecosystemMaterials: { [itemId: string]: InventoryItemType };
  ecosystemToys: { [itemId: string]: InventoryItemType };
  ecosystemDecorations: { [itemId: string]: InventoryItemType };
  ecosystemBoosters: { [itemId: string]: InventoryItemType }; // items with metadata type "booster"
  ecosystemBadges: { [itemId: string]: InventoryItemType };
};

const cache = new Map<string, { data: EcosystemInventoryType; timestamp: number }>();

// Sorts a group of items by their sortOrder (set in the items' ecosystem metadata)
export const sortByOrder = <T extends { sortOrder: number }>(items: { [itemId: string]: T }) =>
  Object.fromEntries(Object.entries(items).sort(([, a], [, b]) => a.sortOrder - b.sortOrder));

/* ---------------------------------------------------------------------------------------------------------
 * FETCH: asks Topia for every ecosystem item and sorts each one into its group
 * ------------------------------------------------------------------------------------------------------- */
const fetchEcosystemInventory = async (credentials: Credentials): Promise<EcosystemInventoryType> => {
  const ecosystem = await Ecosystem.create({ credentials });
  await ecosystem.fetchInventoryItems();
  const allItems = ecosystem.inventoryItems || [];

  const ecosystemMaterials: { [itemId: string]: InventoryItemType } = {};
  const ecosystemToys: { [itemId: string]: InventoryItemType } = {};
  const ecosystemDecorations: { [itemId: string]: InventoryItemType } = {};
  const ecosystemBoosters: { [itemId: string]: InventoryItemType } = {};
  const ecosystemBadges: { [itemId: string]: InventoryItemType } = {};

  const uncategorized: string[] = [];
  for (const item of allItems) {
    if (!isActiveInventoryItem(item)) continue;
    const data = structureEcosystemInventoryItem(item);

    // Badges are a Topia item type (BADGE); everything else is sorted by its metadata type
    if (item.type === "BADGE") ecosystemBadges[data.id] = { ...data, type: "badge" };
    else if (data.type === "material") ecosystemMaterials[data.id] = data;
    else if (data.type === "toy") ecosystemToys[data.id] = data;
    else if (data.type === "decoration") ecosystemDecorations[data.id] = data;
    else if (data.type === "booster") ecosystemBoosters[data.id] = data;
    else uncategorized.push(`${data.name} (status: ${item.status ?? "none"}, metadata.type: ${data.type ?? "none"})`);
  }

  const activeItemsById = new Map(
    allItems.filter((item) => isActiveInventoryItem(item) && item.id).map((item) => [item.id as string, item]),
  );

  return {
    allItems,
    activeItemsById,
    ecosystemMaterials: sortByOrder(ecosystemMaterials),
    ecosystemToys: sortByOrder(ecosystemToys),
    ecosystemDecorations: sortByOrder(ecosystemDecorations),
    ecosystemBoosters: sortByOrder(ecosystemBoosters),
    ecosystemBadges: sortByOrder(ecosystemBadges),
  };
};

/* ---------------------------------------------------------------------------------------------------------
 * CACHED LOOKUP: returns the cached items if they're fresh, otherwise fetches them again
 * ------------------------------------------------------------------------------------------------------- */
export const getInventoryItems = async (credentials: Credentials, forceRefresh = false) => {
  const key = credentials.interactivePublicKey;
  const cached = cache.get(key);

  if (cached && !forceRefresh && Date.now() - cached.timestamp < CACHE_DURATION_MS) return cached.data;

  try {
    const data = await fetchEcosystemInventory(credentials);
    cache.set(key, { data, timestamp: Date.now() });
    return data;
  } catch (error) {
    // Serve stale data rather than failing if the ecosystem fetch has a hiccup
    if (cached) return cached.data;
    throw standardizeError(error);
  }
};

/**
 * Looks up one active ecosystem item definition by id (a map lookup) or name (from the cache)
 */
export const getInventoryItem = async (credentials: Credentials, { id, name }: { id?: string; name?: string }) => {
  try {
    if (!id && !name) throw "Either id or name is required to look up an inventory item";

    const { activeItemsById } = await getInventoryItems(credentials);
    const inventoryItem = id
      ? activeItemsById.get(id)
      : [...activeItemsById.values()].find((item) => item.name === name);
    if (!inventoryItem) throw `Inventory item ${id ? `with id ${id}` : `"${name}"`} not found in ecosystem`;

    return inventoryItem;
  } catch (error) {
    throw standardizeError(error);
  }
};
