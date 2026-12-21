import { confirmOwnedBooth, getBoothReleaseUpdate } from "../utils/booths/confirmOwnedBooth";
import { getBoothIndex } from "../utils/booths/getBoothIndex";
import { DroppedAsset } from "../utils/topiaInit";

jest.mock("../utils/topiaInit", () => ({ DroppedAsset: { create: jest.fn() } }));
jest.mock("../utils/booths/getBoothIndex", () => ({ getBoothIndex: jest.fn() }));

const credentials = { profileId: "profile-me", urlSlug: "my-world" } as any;
const fetchDataObject = jest.fn();

const setUp = ({ indexedOwner = "profile-me" as string | null } = {}) => {
  const booths: any = {
    "booth-mine": { keyAssetId: "key-mine", ownerId: indexedOwner },
    "booth-free": { keyAssetId: "key-free", ownerId: null },
  };
  const visitorData: any = {
    boothIds: { "my-world": "booth-mine", "other-world": "booth-elsewhere" },
    placedDecorations: { toycoon_rug: { "my-world": "Blue Rug", "other-world": "Red Rug" } },
  };
  const visitor = { updateDataObject: jest.fn().mockResolvedValue(undefined) } as any;
  const world = { updateDataObject: jest.fn().mockResolvedValue(undefined) };
  return { booths, visitor, visitorData, world };
};

const released = {
  "boothIds.my-world": null,
  "placedDecorations.toycoon_rug.my-world": null,
};

describe("confirmOwnedBooth", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (DroppedAsset.create as jest.Mock).mockReturnValue({ fetchDataObject });
  });

  test("keeps a display that's still the visitor's, without writing anything", async () => {
    const { booths, visitor, visitorData, world } = setUp();
    fetchDataObject.mockResolvedValue({ ownerId: "profile-me" });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(result.ownedBoothSceneDropId).toBe("booth-mine");
    expect(DroppedAsset.create).toHaveBeenCalledWith("key-mine", "my-world", {
      credentials: { ...credentials, assetId: "key-mine" },
    });
    expect(visitor.updateDataObject).not.toHaveBeenCalled();
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });

  test("lets go of a display whose data was cleared outside the app, so the visitor can claim another", async () => {
    const { booths, visitor, visitorData, world } = setUp();
    fetchDataObject.mockResolvedValue({});

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(result.ownedBoothSceneDropId).toBeNull();
    expect(result.booths["booth-mine"].ownerId).toBeNull();
    expect(world.updateDataObject).toHaveBeenCalledWith({ "booths.booth-mine.ownerId": null });
    expect(visitor.updateDataObject).toHaveBeenCalledWith(released, {});
    // The reply shows it right away; other worlds are untouched
    expect(visitorData.boothIds).toEqual({ "other-world": "booth-elsewhere" });
    expect(visitorData.placedDecorations).toEqual({ toycoon_rug: { "other-world": "Red Rug" } });
  });

  test("lets go of a display now owned by someone else and records the real owner in the index", async () => {
    const { booths, visitor, visitorData, world } = setUp();
    fetchDataObject.mockResolvedValue({ ownerId: "profile-other" });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(result.ownedBoothSceneDropId).toBeNull();
    expect(world.updateDataObject).toHaveBeenCalledWith({ "booths.booth-mine.ownerId": "profile-other" });
    expect(visitor.updateDataObject).toHaveBeenCalledWith(released, {});
  });

  test("rebuilds the index and lets go when the display was deleted from the world", async () => {
    const { booths, visitor, visitorData, world } = setUp();
    fetchDataObject.mockRejectedValue({ status: 404, message: "Asset not found" });
    const rebuilt = { "booth-free": { keyAssetId: "key-free", ownerId: null } };
    (getBoothIndex as jest.Mock).mockResolvedValue({ booths: rebuilt });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(getBoothIndex).toHaveBeenCalledWith(credentials, { forceRefresh: true });
    expect(result).toEqual({ booths: rebuilt, ownedBoothSceneDropId: null });
    expect(visitor.updateDataObject).toHaveBeenCalledWith(released, {});
  });

  test("trusts the index when the display can't be read for another reason", async () => {
    const { booths, visitor, visitorData, world } = setUp();
    fetchDataObject.mockRejectedValue({ status: 500, message: "Network error" });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(result.ownedBoothSceneDropId).toBe("booth-mine");
    expect(getBoothIndex).not.toHaveBeenCalled();
    expect(visitor.updateDataObject).not.toHaveBeenCalled();
    expect(visitorData.boothIds["my-world"]).toBe("booth-mine");
  });

  test("recovers a display the index missed, from the visitor's record", async () => {
    const { booths, visitor, visitorData, world } = setUp({ indexedOwner: null });
    fetchDataObject.mockResolvedValue({ ownerId: "profile-me" });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData, world });

    expect(result.ownedBoothSceneDropId).toBe("booth-mine");
    expect(world.updateDataObject).toHaveBeenCalledWith({ "booths.booth-mine.ownerId": "profile-me" });
    expect(visitor.updateDataObject).not.toHaveBeenCalled();
  });

  test("uses a display the caller already read instead of reading it again", async () => {
    const { booths, visitor, visitorData, world } = setUp();

    const result = await confirmOwnedBooth({
      booths,
      credentials,
      knownBooth: { sceneDropId: "booth-mine", ownerId: null },
      visitor,
      visitorData,
      world,
    });

    expect(result.ownedBoothSceneDropId).toBeNull();
    expect(DroppedAsset.create).not.toHaveBeenCalled();
  });

  test("has nothing to check for a visitor with no display here", async () => {
    const { booths, visitor, world } = setUp({ indexedOwner: null });

    const result = await confirmOwnedBooth({ booths, credentials, visitor, visitorData: { boothIds: {} } as any, world });

    expect(result.ownedBoothSceneDropId).toBeNull();
    expect(DroppedAsset.create).not.toHaveBeenCalled();
  });
});

describe("getBoothReleaseUpdate", () => {
  test("releases only this world's display and decor", () => {
    expect(
      getBoothReleaseUpdate(
        {
          boothIds: { "my-world": "booth-mine", "other-world": "b" },
          placedDecorations: { toycoon_rug: { "my-world": "Blue Rug" }, toycoon_slot1: { "other-world": "Bear" } },
        },
        "my-world",
      ),
    ).toEqual(released);
  });
});
