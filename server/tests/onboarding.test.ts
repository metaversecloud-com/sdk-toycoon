import { grantStarterMaterials } from "../utils/inventory/grantStarterMaterials";
import { grantClaimGiftRug } from "../utils/booths/grantClaimGiftRug";
import { fireCraftReadyToast } from "../utils/materials/fireCraftReadyToast";
import { getDecorSlotType, getDecorUnlockLevel, isCraftedToy } from "@shared/constants/index.js";

jest.mock("../utils/inventory/inventoryCache", () => ({ getInventoryItems: jest.fn() }));
jest.mock("../utils/inventory/modifyVisitorInventoryItem", () => ({ modifyVisitorInventoryItem: jest.fn() }));
const { getInventoryItems } = jest.requireMock("../utils/inventory/inventoryCache");
const { modifyVisitorInventoryItem } = jest.requireMock("../utils/inventory/modifyVisitorInventoryItem");

const credentials = { profileId: "profile-me", urlSlug: "my-world" } as any;
const makeVisitor = () => ({ fireToast: jest.fn().mockResolvedValue({}) }) as any;

beforeEach(() => {
  jest.clearAllMocks();
  modifyVisitorInventoryItem.mockResolvedValue({});
});

describe("grantStarterMaterials", () => {
  test("gives one Wood and one Fabric, matching ecosystem names loosely", async () => {
    getInventoryItems.mockResolvedValue({
      ecosystemMaterials: {
        w: { id: "w", name: "wood" },
        f: { id: "f", name: "Fabric" },
        p: { id: "p", name: "Paint" },
      },
    });
    const visitor = makeVisitor();

    await grantStarterMaterials(credentials, visitor);

    expect(modifyVisitorInventoryItem).toHaveBeenCalledTimes(2);
    expect(modifyVisitorInventoryItem).toHaveBeenCalledWith({ credentials, id: "w", quantity: 1, visitor });
    expect(modifyVisitorInventoryItem).toHaveBeenCalledWith({ credentials, id: "f", quantity: 1, visitor });
  });

  test("skips a material the ecosystem doesn't have, and never throws", async () => {
    getInventoryItems.mockResolvedValue({ ecosystemMaterials: { w: { id: "w", name: "Wood" } } });
    modifyVisitorInventoryItem.mockRejectedValue(new Error("boom"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(grantStarterMaterials(credentials, makeVisitor())).resolves.toBeUndefined();
    expect(modifyVisitorInventoryItem).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("grantClaimGiftRug", () => {
  const ecosystemDecorations = {
    pink: { id: "pink", name: "Rug Pink", displayName: "Pink Rug", type: "decoration" },
    blue: { id: "blue", name: "Rug Blue", displayName: "Blue Rug", type: "decoration" },
  };

  test("gives the Blue Rug and toasts how to place it", async () => {
    getInventoryItems.mockResolvedValue({ ecosystemDecorations });
    const visitor = makeVisitor();

    await grantClaimGiftRug({ credentials, visitor, visitorInventory: { decorations: {} } as any });

    expect(modifyVisitorInventoryItem).toHaveBeenCalledWith({ credentials, id: "blue", quantity: 1, visitor });
    expect(visitor.fireToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "You got a Blue Rug!", text: "Place it in your new display." }),
    );
  });

  test("does nothing when the player already owns a Blue Rug", async () => {
    getInventoryItems.mockResolvedValue({ ecosystemDecorations });
    const visitor = makeVisitor();

    await grantClaimGiftRug({
      credentials,
      visitor,
      visitorInventory: { decorations: { blue: { quantity: 1 } } } as any,
    });

    expect(modifyVisitorInventoryItem).not.toHaveBeenCalled();
    expect(visitor.fireToast).not.toHaveBeenCalled();
  });
});

describe("fireCraftReadyToast", () => {
  const materials = (wood: number, fabric: number) =>
    ({ w: { name: "Wood", quantity: wood }, f: { name: "Fabric", quantity: fabric } }) as any;
  const newPlayer = { totalToysCrafted: 0, toyCraftStartedAt: {} } as any;

  test("fires on the collect that first makes a Rocking Horse craftable", () => {
    const visitor = makeVisitor();
    fireCraftReadyToast({
      materialsBefore: materials(2, 1),
      materialsAfter: materials(3, 1),
      visitor,
      visitorData: newPlayer,
    });
    expect(visitor.fireToast).toHaveBeenCalledWith(
      expect.objectContaining({ text: "You have enough to craft! Head to Toy Assembly." }),
    );
  });

  test("stays quiet if they could already craft, still can't, or have crafted before", () => {
    const visitor = makeVisitor();
    fireCraftReadyToast({
      materialsBefore: materials(3, 1),
      materialsAfter: materials(4, 1),
      visitor,
      visitorData: newPlayer,
    });
    fireCraftReadyToast({
      materialsBefore: materials(1, 1),
      materialsAfter: materials(2, 1),
      visitor,
      visitorData: newPlayer,
    });
    fireCraftReadyToast({
      materialsBefore: materials(2, 1),
      materialsAfter: materials(3, 1),
      visitor,
      visitorData: { totalToysCrafted: 1, toyCraftStartedAt: {} } as any,
    });
    fireCraftReadyToast({
      materialsBefore: materials(2, 1),
      materialsAfter: materials(3, 1),
      visitor,
      visitorData: { totalToysCrafted: 0, toyCraftStartedAt: { rocking_horse: 123 } } as any,
    });
    expect(visitor.fireToast).not.toHaveBeenCalled();
  });
});

describe("decoration toys", () => {
  test.each([
    ["Spinning Top", 1],
    ["Nutcracker", 2],
    ["Jack-In-The-Box", 2],
    ["Wind-Up Robot", 3],
    ["Sailboat", 3],
  ])("%s goes on a toy spot, isn't crafted, and unlocks at level %i", (name, level) => {
    expect(isCraftedToy({ name })).toBe(false);
    expect(getDecorSlotType({ name, type: "toy" })).toBe("toy");
    expect(getDecorUnlockLevel(name)).toBe(level);
  });
});
