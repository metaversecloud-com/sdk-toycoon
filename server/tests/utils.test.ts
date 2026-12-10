import { claimActionLock } from "../utils/claimActionLock";
import { markBoothActive } from "../utils/booths/markBoothActive";
import { BOOTH_ACTIVITY_WRITE_INTERVAL_MS } from "../constants";

jest.mock("../utils/topiaInit", () => ({ DroppedAsset: { create: jest.fn() } }));
const { DroppedAsset } = jest.requireMock("../utils/topiaInit");

const credentials = { profileId: "profile-me", urlSlug: "my-world" } as any;

describe("claimActionLock", () => {
  test("bumps the action's version, writes the extra fields and sends the analytics in a single write", async () => {
    const visitor = { updateDataObject: jest.fn().mockResolvedValue({}), fetchDataObject: jest.fn() } as any;
    const analytics = [
      { analyticName: "materialCollects", profileId: "profile-me", urlSlug: "my-world", uniqueKey: "profile-me" },
    ];

    const claimed = await claimActionLock({
      action: "collect_Wood",
      alsoWrite: { materialsCollected: 4 },
      analytics,
      profileId: "profile-me",
      visitor,
      visitorData: { lockVersions: { collect_Wood: 2 } } as any,
    });

    expect(claimed).toBe(true);
    expect(visitor.updateDataObject).toHaveBeenCalledTimes(1);
    expect(visitor.updateDataObject).toHaveBeenCalledWith(
      { "lockVersions.collect_Wood": 3, "materialsCollected": 4 },
      { lock: { lockId: "collect_Wood_profile-me_2", releaseLock: false }, analytics },
    );
  });

  test("leaves the analytics option out when there are none", async () => {
    const visitor = { updateDataObject: jest.fn().mockResolvedValue({}), fetchDataObject: jest.fn() } as any;

    await claimActionLock({ action: "sell", profileId: "profile-me", visitor, visitorData: {} as any });

    expect(visitor.updateDataObject).toHaveBeenCalledWith(
      { "lockVersions.sell": 1 },
      { lock: { lockId: "sell_profile-me_0", releaseLock: false } },
    );
  });
});

describe("markBoothActive", () => {
  test("writes when the stored timestamp is stale, then not again within the interval", () => {
    const boothAsset = { updateDataObject: jest.fn().mockResolvedValue({}) } as any;
    const staleTimestamp = Date.now() - BOOTH_ACTIVITY_WRITE_INTERVAL_MS - 1000;

    markBoothActive({ boothAsset, credentials, keyAssetId: "key-a", storedTimestamp: staleTimestamp });
    markBoothActive({ boothAsset, credentials, keyAssetId: "key-a" });

    expect(boothAsset.updateDataObject).toHaveBeenCalledTimes(1);
    expect(boothAsset.updateDataObject).toHaveBeenCalledWith({ lastInteractionTimestamp: expect.any(Number) }, {});
  });

  test("skips the write when the stored timestamp is recent", () => {
    const boothAsset = { updateDataObject: jest.fn().mockResolvedValue({}) } as any;

    markBoothActive({ boothAsset, credentials, keyAssetId: "key-b", storedTimestamp: Date.now() - 60_000 });

    expect(boothAsset.updateDataObject).not.toHaveBeenCalled();
  });

  test("creates the booth asset without a request when it wasn't already loaded", () => {
    const created = { updateDataObject: jest.fn().mockResolvedValue({}) };
    DroppedAsset.create.mockReturnValue(created);

    markBoothActive({ credentials, keyAssetId: "key-c" });

    expect(DroppedAsset.create).toHaveBeenCalledWith("key-c", "my-world", {
      credentials: expect.objectContaining({ assetId: "key-c" }),
    });
    expect(created.updateDataObject).toHaveBeenCalledTimes(1);
  });
});
