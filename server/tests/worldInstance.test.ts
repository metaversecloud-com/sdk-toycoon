import { initializeWorldData } from "../utils/initializeWorldData";
import { getBoothIndex } from "../utils/booths/getBoothIndex";
import { findNearestAsset } from "../utils/findNearestAsset";
import { updateLeaderboardEntry } from "../utils/leaderboard/updateLeaderboardEntry";
import { BOOTH_RESCAN_INTERVAL_MS } from "../constants";

// One fake world shared by every World.create call; each test sets what its data object and scenes hold
const world = {
  fetchDataObject: jest.fn(),
  setDataObject: jest.fn().mockResolvedValue(undefined),
  updateDataObject: jest.fn().mockResolvedValue(undefined),
  fetchScenes: jest.fn(),
  fetchDroppedAssetsBySceneDropId: jest.fn().mockResolvedValue([]),
  fetchDroppedAssetsWithUniqueName: jest.fn(),
};
const boothKeyData: { [assetId: string]: { ownerId: string | null } } = {};

jest.mock("../utils/topiaInit", () => ({
  World: { create: jest.fn(() => world) },
  DroppedAsset: {
    create: jest.fn((assetId: string) => ({ fetchDataObject: jest.fn(async () => boothKeyData[assetId] ?? null) })),
  },
}));

const credentials = { profileId: "profile-me", urlSlug: "my-world", displayName: "Me" } as any;

// A world with one display scene (scene-1) whose key asset is booth-key-1
const sceneWithBooth = (sceneDropId: string, keyAssetId: string) => ({
  [sceneDropId]: {
    droppedAssets: {
      [keyAssetId]: { metaName: "toycoon_booth" },
      [`${sceneDropId}-sign`]: { metaName: "toycoon_sign" },
    },
  },
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(boothKeyData)) delete boothKeyData[key];
});

describe("initializeWorldData", () => {
  test("sets up an empty World data object with the defaults", async () => {
    world.fetchDataObject.mockResolvedValueOnce(null).mockResolvedValueOnce({ booths: {}, leaderboard: {} });

    const { worldData } = await initializeWorldData(credentials);

    expect(world.setDataObject).toHaveBeenCalledWith({ booths: {}, leaderboard: {} }, expect.anything());
    expect(worldData).toEqual({ booths: {}, leaderboard: {} });
  });

  test("adds only the missing fields to a World data object that has data, keeping its settings", async () => {
    const stored = { booths: { "scene-1": { keyAssetId: "k", ownerId: null } }, allowPlayWithoutBooth: true };
    world.fetchDataObject.mockResolvedValueOnce(stored).mockResolvedValueOnce({ ...stored, leaderboard: {} });

    const { worldData } = await initializeWorldData(credentials);

    expect(world.setDataObject).not.toHaveBeenCalled();
    expect(world.updateDataObject).toHaveBeenCalledWith({ leaderboard: {} }, expect.anything());
    expect(worldData.allowPlayWithoutBooth).toBe(true);
  });

  test("writes nothing when every field is already there", async () => {
    world.fetchDataObject.mockResolvedValueOnce({ booths: {}, leaderboard: {} });

    await initializeWorldData(credentials);

    expect(world.setDataObject).not.toHaveBeenCalled();
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });
});

describe("getBoothIndex", () => {
  const fullIndex = { "scene-1": { keyAssetId: "booth-key-1", ownerId: "profile-other" } };

  test("rescans a world with no displays once the last scan is old enough, and saves when it scanned", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: {}, boothsIndexedAt: 0 });
    world.fetchScenes.mockResolvedValue({ scenes: sceneWithBooth("scene-1", "booth-key-1") });

    const { booths } = await getBoothIndex(credentials);

    expect(booths).toEqual({ "scene-1": { keyAssetId: "booth-key-1", ownerId: null } });
    expect(world.updateDataObject).toHaveBeenCalledWith(
      { booths, boothsIndexedAt: expect.any(Number) },
      expect.anything(),
    );
  });

  test("doesn't rescan a world with no displays again within the rescan interval", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: {}, boothsIndexedAt: Date.now() - 1000 });

    await getBoothIndex(credentials);

    expect(world.fetchScenes).not.toHaveBeenCalled();
  });

  test("rescans a full world only when asked to (rescanWhenFull), and finds newly dropped displays", async () => {
    const indexedAt = Date.now() - BOOTH_RESCAN_INTERVAL_MS - 1000;
    world.fetchDataObject.mockResolvedValue({ booths: fullIndex, leaderboard: {}, boothsIndexedAt: indexedAt });
    world.fetchScenes.mockResolvedValue({
      scenes: { ...sceneWithBooth("scene-1", "booth-key-1"), ...sceneWithBooth("scene-2", "booth-key-2") },
    });
    boothKeyData["booth-key-1"] = { ownerId: "profile-other" };

    await getBoothIndex(credentials);
    expect(world.fetchScenes).not.toHaveBeenCalled();

    const { booths } = await getBoothIndex(credentials, { rescanWhenFull: true });
    expect(world.fetchScenes).toHaveBeenCalledTimes(1);
    expect(booths["scene-2"]).toEqual({ keyAssetId: "booth-key-2", ownerId: null });
  });

  test("rescans right away when the visitor clicked part of a display the index doesn't know yet", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: fullIndex, leaderboard: {}, boothsIndexedAt: Date.now() });
    world.fetchScenes.mockResolvedValue({ scenes: sceneWithBooth("scene-2", "booth-key-2") });

    await getBoothIndex({ ...credentials, sceneDropId: "scene-2", uniqueName: "toycoon_sign" });

    expect(world.fetchScenes).toHaveBeenCalledTimes(1);
  });

  test("still answers with what it found when saving the rebuilt index loses the lock", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: {}, boothsIndexedAt: 0 });
    world.fetchScenes.mockResolvedValue({ scenes: sceneWithBooth("scene-1", "booth-key-1") });
    world.updateDataObject.mockRejectedValueOnce(new Error("locked"));

    const { booths } = await getBoothIndex(credentials, { forceRefresh: true });

    expect(Object.keys(booths)).toEqual(["scene-1"]);
  });
});

describe("findNearestAsset", () => {
  const asset = (id: string, uniqueName: string, x: number, y: number) => ({ id, uniqueName, position: { x, y } });

  test("picks the copy nearest the visitor, counting suffixed names and every unique name", async () => {
    world.fetchDroppedAssetsWithUniqueName.mockImplementation(async ({ uniqueName }: { uniqueName: string }) =>
      uniqueName === "toycoon_decorations"
        ? [asset("far", "toycoon_decorations", 1000, 1000)]
        : [asset("near", "toycoon_shop_2", 110, 90), asset("other", "my_toycoon_shop", 100, 100)],
    );
    const visitor = { moveTo: { x: 100, y: 100 }, fetchVisitor: jest.fn().mockResolvedValue(undefined) } as any;

    const nearest = await findNearestAsset({
      credentials,
      uniqueNames: ["toycoon_decorations", "toycoon_shop"],
      visitor,
    });

    // "my_toycoon_shop" matched the partial search but doesn't start with a station name, so it doesn't count
    expect(nearest?.id).toBe("near");
    expect(visitor.fetchVisitor).toHaveBeenCalled();
  });

  test("uses the first copy when the visitor's position can't be read", async () => {
    world.fetchDroppedAssetsWithUniqueName.mockResolvedValue([
      asset("first", "toycoon_start", 0, 0),
      asset("second", "toycoon_start", 5, 5),
    ]);
    const visitor = { fetchVisitor: jest.fn().mockRejectedValue(new Error("gone")) } as any;

    const nearest = await findNearestAsset({ credentials, uniqueNames: ["toycoon_start"], visitor });

    expect(nearest?.id).toBe("first");
  });
});

describe("updateLeaderboardEntry", () => {
  // Each test uses its own world, since the server keeps a copy of each world's leaderboard between calls
  const inWorld = (urlSlug: string) => ({ ...credentials, urlSlug });
  // A full board: 100 players with 1000..1099 XP and 1 toy crafted each
  const fullBoard = () => {
    const leaderboard: Record<string, string> = {};
    for (let index = 0; index < 100; index++) leaderboard[`profile-${index}`] = `P${index}|${1000 + index}|5|1`;
    return leaderboard;
  };

  test("writes the visitor's row into the World data object's leaderboard map", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: {} });

    const entry = await updateLeaderboardEntry({
      credentials: inWorld("lb-empty"),
      stats: { totalXp: 900, level: 3, totalToysCrafted: 5 },
    });

    expect(entry).toBe("Me|900|3|5");
    expect(world.updateDataObject).toHaveBeenCalledWith({ "leaderboard.profile-me": "Me|900|3|5" }, {});
  });

  test("skips the write when the board is full and the visitor wouldn't make it", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: fullBoard() });

    const entry = await updateLeaderboardEntry({
      credentials: inWorld("lb-full-below"),
      stats: { totalXp: 1000, level: 5, totalToysCrafted: 1 }, // ties the last row, so doesn't beat it
    });

    expect(entry).toBeNull();
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });

  test("writes a visitor who beats the last row of a full board", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: fullBoard() });

    await updateLeaderboardEntry({
      credentials: inWorld("lb-full-beats"),
      stats: { totalXp: 1000, level: 5, totalToysCrafted: 2 }, // same XP as the last row, more toys
    });

    expect(world.updateDataObject).toHaveBeenCalledWith({ "leaderboard.profile-me": "Me|1000|5|2" }, {});
  });

  test("always updates a visitor who's already on a full board", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: { ...fullBoard(), "profile-0": "Me|1000|5|1" } });

    await updateLeaderboardEntry({
      credentials: { ...inWorld("lb-full-on"), profileId: "profile-0" },
      stats: { totalXp: 1001, level: 5, totalToysCrafted: 1 },
    });

    expect(world.updateDataObject).toHaveBeenCalledWith({ "leaderboard.profile-0": "Me|1001|5|1" }, {});
  });

  test("trims a board stored past the cap before deciding", async () => {
    world.fetchDataObject.mockResolvedValue({
      booths: {},
      leaderboard: { ...fullBoard(), "profile-low": "Low|1|1|0", "profile-lower": "Lower|0|1|0" },
    });

    const entry = await updateLeaderboardEntry({
      credentials: inWorld("lb-over"),
      stats: { totalXp: 2, level: 1, totalToysCrafted: 0 },
    });

    expect(entry).toBeNull();
    expect(world.updateDataObject).toHaveBeenCalledTimes(1);
    const [[saved]] = world.updateDataObject.mock.calls;
    expect(Object.keys(saved.leaderboard)).toHaveLength(100);
    expect(saved.leaderboard).not.toHaveProperty("profile-low");
  });

  test("reads the board once and reuses it for the next update in the same world", async () => {
    world.fetchDataObject.mockResolvedValue({ booths: {}, leaderboard: {} });
    const stats = { totalXp: 10, level: 1, totalToysCrafted: 0 };

    await updateLeaderboardEntry({ credentials: inWorld("lb-cached"), stats });
    await updateLeaderboardEntry({ credentials: inWorld("lb-cached"), stats });

    expect(world.fetchDataObject).toHaveBeenCalledTimes(1);
    expect(world.updateDataObject).toHaveBeenCalledTimes(2);
  });
});
