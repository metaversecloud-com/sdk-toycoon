import { BADGES, getEarnedBadgeIds } from "@shared/constants/badges.js";
import { awardEarnedBadges } from "../utils/awardEarnedBadges";

jest.mock("../utils/inventory/inventoryCache", () => ({ getInventoryItems: jest.fn() }));
const { getInventoryItems } = jest.requireMock("../utils/inventory/inventoryCache");

const urlSlug = "my-world";
const days = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`2026-11-${i + 1}`, true]));
const shops = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`owner-${i}`, true]));

const decorItems = [
  { id: "rug-blue", name: "Blue Rug", type: "decoration", slot: "rug", unlockLevel: 1 },
  { id: "rug-pink", name: "Pink Rug", type: "decoration", slot: "rug", unlockLevel: 1 },
  { id: "lights-white", name: "White Lights", type: "decoration", slot: "lights", unlockLevel: 1 },
  { id: "awning-green", name: "Green Awning", type: "decoration", slot: "awning", unlockLevel: 2 },
  { id: "decor-duck", name: "Rubber Duck", type: "toy", slot: "toy", unlockLevel: 1 }, // decor toys don't count
];

const isEarned = (id: string, progress: object, level = 1) =>
  getEarnedBadgeIds({ progress, level, urlSlug, decorItems }).includes(id);

describe("badge thresholds", () => {
  test.each([
    ["workshop_hero", { totalToysCrafted: 99 }, { totalToysCrafted: 100 }],
    ["toy_tycoon", { totalToysCrafted: 499 }, { totalToysCrafted: 500 }],
    ["piggy_bank", { totalCoinsEarned: 499 }, { totalCoinsEarned: 500 }],
    ["big_bank", { totalCoinsEarned: 4999 }, { totalCoinsEarned: 5000 }],
    ["bear_hugs", { toysCraftedByType: { teddy_bear: 49 } }, { toysCraftedByType: { teddy_bear: 50 } }],
    ["giddy_up", { toysCraftedByType: { rocking_horse: 49 } }, { toysCraftedByType: { rocking_horse: 50 } }],
    ["conductor", { toysCraftedByType: { train: 49 } }, { toysCraftedByType: { train: 50 } }],
    ["workshop_legend", { daysPlayed: days(29) }, { daysPlayed: days(30) }],
    ["shop_hop", { shopsVisited: shops(4) }, { shopsVisited: shops(5) }],
  ])("%s is earned at its goal and not one short of it", (id, below, atGoal) => {
    expect(isEarned(id, below)).toBe(false);
    expect(isEarned(id, atGoal)).toBe(true);
  });

  test("each toy badge counts only its own toy", () => {
    const fiftyOfEach = { toysCraftedByType: { teddy_bear: 50 } };
    expect(isEarned("bear_hugs", fiftyOfEach)).toBe(true);
    expect(isEarned("giddy_up", fiftyOfEach)).toBe(false);
    expect(isEarned("conductor", fiftyOfEach)).toBe(false);
  });

  describe("showstopper_shop", () => {
    const allLevel1 = { "rug-blue": true, "rug-pink": true, "lights-white": true };

    test("needs every unlocked decoration placed at some point, not decor toys", () => {
      expect(isEarned("showstopper_shop", { decorPlacedEver: { "rug-blue": true, "rug-pink": true } })).toBe(false);
      expect(isEarned("showstopper_shop", { decorPlacedEver: allLevel1 })).toBe(true);
    });

    test("counts decorations placed now, by name, as well as ones placed before", () => {
      const progress = {
        decorPlacedEver: { "rug-blue": true, "rug-pink": true },
        placedDecorations: { toycoon_lights: { [urlSlug]: "White Lights" } },
      };
      expect(isEarned("showstopper_shop", progress)).toBe(true);
    });

    test("a newly unlocked decoration has to be placed too", () => {
      expect(isEarned("showstopper_shop", { decorPlacedEver: allLevel1 }, 2)).toBe(false);
      expect(isEarned("showstopper_shop", { decorPlacedEver: { ...allLevel1, "awning-green": true } }, 2)).toBe(true);
    });
  });

  test("every badge id is unique", () => {
    expect(new Set(BADGES.map(({ id }) => id)).size).toBe(BADGES.length);
  });
});

describe("awardEarnedBadges", () => {
  const credentials = { profileId: "profile-me", urlSlug } as any;
  const makeVisitor = () =>
    ({
      grantInventoryItem: jest.fn().mockResolvedValue({}),
      fireToast: jest.fn().mockResolvedValue({}),
      updateDataObject: jest.fn().mockResolvedValue({}),
    }) as any;

  test("grants the active badge item when an archived one has the same name", async () => {
    const archived = { id: "old", name: "Piggy Bank", type: "BADGE", status: "ARCHIVED" };
    const active = { id: "new", name: "Piggy Bank", type: "BADGE", status: "ACTIVE" };
    getInventoryItems.mockResolvedValue({ allItems: [archived, active], ecosystemDecorations: {}, ecosystemToys: {} });
    const visitor = makeVisitor();

    const granted = await awardEarnedBadges({
      credentials,
      level: 1,
      visitor,
      visitorData: { badges: [], totalCoinsEarned: 500 } as any,
    });

    expect(granted).toEqual(["piggy_bank"]);
    expect(visitor.grantInventoryItem).toHaveBeenCalledWith(active, 1);
    expect(visitor.updateDataObject).toHaveBeenCalledWith({ badges: ["piggy_bank"] }, expect.any(Object));
  });

  test("doesn't grant a badge the player already has", async () => {
    const item = { id: "hop", name: "Shop Hop", type: "BADGE", status: "ACTIVE" };
    getInventoryItems.mockResolvedValue({ allItems: [item], ecosystemDecorations: {}, ecosystemToys: {} });
    const visitor = makeVisitor();

    const granted = await awardEarnedBadges({
      credentials,
      level: 1,
      visitor,
      visitorData: { badges: ["shop_hop"], shopsVisited: shops(5) } as any,
    });

    expect(granted).toEqual([]);
    expect(visitor.grantInventoryItem).not.toHaveBeenCalled();
  });
});
