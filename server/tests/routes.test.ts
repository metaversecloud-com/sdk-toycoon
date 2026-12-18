import express from "express";
import request from "supertest";

import router from "../routes.js";

// Topia-facing utils are mocked; getCredentials, errorHandler, getOwnedBoothSceneDropId, toAnalytics and
// rankLeaderboard are the real ones.
jest.mock("@utils/index.js", () => ({
  errorHandler: jest.requireActual("../utils/errorHandler").errorHandler,
  getCredentials: jest.requireActual("../utils/getCredentials").getCredentials,
  getOwnedBoothSceneDropId: jest.requireActual("../utils/booths/getOwnedBoothSceneDropId").getOwnedBoothSceneDropId,
  toAnalytics: jest.requireActual("../utils/trackAnalytics").toAnalytics,
  rankLeaderboard: jest.requireActual("../utils/leaderboard/leaderboardEntries").rankLeaderboard,
  trimLeaderboard: jest.requireActual("../utils/leaderboard/trimLeaderboard").trimLeaderboard,
  initializeWorldData: jest.fn(),
  allowsPlayWithoutBooth: jest.requireActual("../utils/booths/allowsPlayWithoutBooth").allowsPlayWithoutBooth,
  flagBoothsFull: jest.fn(),
  markBoothActive: jest.fn(),
  initializeVisitorData: jest.fn(),
  getBoothIndex: jest.fn(),
  getInventoryItems: jest.fn(),
  settleAutoCollect: jest.fn(),
  getBoothData: jest.fn(),
  getBoothOwnerStats: jest.fn(),
  saveBadgeProgress: jest.fn(),
  trackAnalytics: jest.fn(),
  getOpenAnalytics: jest.fn(),
  confirmOwnedBooth: jest.fn(),
  getBoothReleaseUpdate: jest.requireActual("../utils/booths/confirmOwnedBooth").getBoothReleaseUpdate,
  isNotFoundError: jest.requireActual("../utils/booths/confirmOwnedBooth").isNotFoundError,
  claimBooth: jest.fn(),
  getBoothSpots: jest.fn(),
  setBoothSign: jest.fn(),
  resetBoothSpots: jest.fn(),
  grantClaimGiftRug: jest.fn(),
}));

const mockUtils = jest.mocked(require("@utils/index.js"));

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  return app;
}

process.env.INTERACTIVE_KEY ||= "test-public-key";

const baseCreds = {
  assetId: "asset-123",
  interactivePublicKey: process.env.INTERACTIVE_KEY,
  interactiveNonce: "nonce-xyz",
  profileId: "profile-me",
  sceneDropId: "booth-theirs",
  urlSlug: "my-world",
  visitorId: "1",
};

const ecosystem = {
  ecosystemBoosters: { b1: { id: "b1" } },
  ecosystemBadges: { badge1: { id: "badge1" } },
  ecosystemDecorations: { d1: { id: "d1" } },
  ecosystemMaterials: { m1: { id: "m1" } },
  ecosystemToys: { t1: { id: "t1" } },
};

// The World data object the mocked getBoothIndex returns; tests flip its settings (e.g. allowPlayWithoutBooth)
let currentWorldData: any;

const setUpWorld = () => {
  const visitor = { isAdmin: false, updateDataObject: jest.fn().mockResolvedValue(undefined) };
  const visitorData = { boothIds: { "my-world": "booth-mine" }, daysPlayed: {}, shopsVisited: {} };
  const visitorInventory = { level: 3 };
  const booths = {
    "booth-mine": { keyAssetId: "key-mine", ownerId: "profile-me" },
    "booth-theirs": { keyAssetId: "key-theirs", ownerId: "profile-other" },
    "booth-free": { keyAssetId: "key-free", ownerId: null },
  };

  mockUtils.initializeVisitorData.mockResolvedValue({ visitor, visitorData, visitorInventory });
  currentWorldData = { booths, leaderboard: {}, timerSpeed: 2, boothsFullAlert: { at: 1 } };
  mockUtils.getBoothIndex.mockResolvedValue({ booths, worldData: currentWorldData });
  mockUtils.confirmOwnedBooth.mockImplementation(async ({ booths }: any) => ({
    booths,
    ownedBoothSceneDropId: "booth-mine",
  }));
  mockUtils.getInventoryItems.mockResolvedValue(ecosystem);
  mockUtils.settleAutoCollect.mockResolvedValue(null);
  mockUtils.getBoothData.mockResolvedValue({
    boothAsset: {},
    boothData: { ownerId: "profile-other", ownerDisplayName: "Other", claimDate: 123 },
  });
  mockUtils.getBoothOwnerStats.mockResolvedValue({ toysCrafted: 4, totalXp: 150 });
  mockUtils.getOpenAnalytics.mockReturnValue([{ name: "appOpens" }]);

  return { booths, visitor, visitorData, visitorInventory };
};

describe("routes", () => {
  beforeEach(() => jest.clearAllMocks());

  test("GET /system/health returns status OK and env keys", async () => {
    const res = await request(makeApp()).get("/api/system/health");

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status", "OK");
    expect(res.body).toHaveProperty("envs");
    expect(res.body.envs).toHaveProperty("NODE_ENV");
  });

  test("GET /game-state returns the visitor's booth, the clicked booth and the ecosystem items", async () => {
    const { visitorData, visitorInventory } = setUpWorld();

    const res = await request(makeApp()).get("/api/game-state").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      visitorData,
      visitorInventory,
      ...ecosystem,
      ownsBoothInThisWorld: true,
      ownedBoothSceneDropId: "booth-mine",
      allowPlayWithoutBooth: false,
      hasStartedInThisWorld: false,
      targetBooth: {
        sceneDropId: "booth-theirs",
        isClaimed: true,
        isOwnedByVisitor: false,
        ownerDisplayName: "Other",
        level: 2, // from the owner's 150 XP, not anything stored on the booth
        claimDate: 123,
        ownerStats: { toysCrafted: 4, totalXp: 150 },
      },
      boothCount: 3,
      availableBoothCount: 1,
      isAdmin: false,
      boothsFullAlert: null, // admins only
      timerSpeed: 2,
      autoCollect: null,
    });

    const credentials = mockUtils.initializeVisitorData.mock.calls[0][0];
    expect(credentials).toMatchObject({ profileId: "profile-me", urlSlug: "my-world", visitorId: 1 });
    expect(mockUtils.getBoothData).toHaveBeenCalledWith(credentials, "key-theirs");
    expect(mockUtils.getBoothOwnerStats).toHaveBeenCalledWith(credentials, "profile-other");

    // Opening the app counts as activity on the visitor's own booth (the clicked booth is someone else's, so no stored
    // timestamp or asset is passed along).
    expect(mockUtils.markBoothActive).toHaveBeenCalledWith({
      boothAsset: null,
      credentials,
      keyAssetId: "key-mine",
      storedTimestamp: undefined,
    });

    // Badge progress (today is a day played, the other player's shop counts as visited) and the open analytics are
    // saved together, in one write.
    const today = new Date().toISOString().slice(0, 10);
    expect(mockUtils.saveBadgeProgress).toHaveBeenCalledTimes(1);
    expect(mockUtils.saveBadgeProgress).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 3,
        update: { [`daysPlayed.${today}`]: true, "shopsVisited.profile-other": true },
        analytics: [
          { analyticName: "appOpens", profileId: "profile-me", urlSlug: "my-world", uniqueKey: "profile-me" },
        ],
      }),
    );
  });

  test("GET /player-state returns the player's own state and settles the Auto-Collector, without reading displays", async () => {
    const { visitorData, visitorInventory } = setUpWorld();
    mockUtils.settleAutoCollect.mockResolvedValue({ unitsCollected: 2, xpEarned: 10, levelsGained: [] });

    const res = await request(makeApp()).get("/api/player-state").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      visitorData,
      visitorInventory,
      timerSpeed: 2,
      serverTime: expect.any(Number),
      autoCollect: { unitsCollected: 2, xpEarned: 10, levelsGained: [] },
    });
    expect(mockUtils.settleAutoCollect).toHaveBeenCalledWith(expect.objectContaining({ boothKeyAssetId: "key-mine" }));
    // None of the page-open work: no display read, no activity write, no badge progress or analytics
    expect(mockUtils.getBoothData).not.toHaveBeenCalled();
    expect(mockUtils.markBoothActive).not.toHaveBeenCalled();
    expect(mockUtils.saveBadgeProgress).not.toHaveBeenCalled();
  });

  test("GET /leaderboard ranks the World data object's rows without loading or writing the visitor", async () => {
    mockUtils.initializeWorldData.mockResolvedValue({
      worldData: { booths: {}, leaderboard: { "profile-other": "Other|500|2|3", "profile-me": "Me|900|3|5" } },
    });

    const res = await request(makeApp()).get("/api/leaderboard").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body.leaderboard.map(({ profileId }: { profileId: string }) => profileId)).toEqual([
      "profile-me",
      "profile-other",
    ]);
    expect(res.body.myEntry).toMatchObject({ profileId: "profile-me", rank: 1, totalXp: 900 });
    expect(mockUtils.initializeVisitorData).not.toHaveBeenCalled();
  });

  test("GET /leaderboard trims a board past 100 players to the top 100, lists 25, and leaves out a viewer who isn't on it", async () => {
    const world = { updateDataObject: jest.fn().mockResolvedValue(undefined) };
    // 101 players with 1000..1100 XP, plus the viewer at the bottom with 5 XP
    const leaderboard: Record<string, string> = { "profile-me": "Me|5|1|0" };
    for (let index = 0; index <= 100; index++) leaderboard[`profile-${index}`] = `P${index}|${1000 + index}|5|1`;
    mockUtils.initializeWorldData.mockResolvedValue({ world, worldData: { booths: {}, leaderboard } });

    const res = await request(makeApp()).get("/api/leaderboard").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body.leaderboard).toHaveLength(25);
    expect(res.body.leaderboard[0]).toMatchObject({ profileId: "profile-100", rank: 1 });
    expect(res.body.leaderboard[24]).toMatchObject({ profileId: "profile-76", rank: 25 });
    expect(res.body.myEntry).toBeNull();

    const [[saved, options]] = world.updateDataObject.mock.calls;
    expect(Object.keys(saved.leaderboard)).toHaveLength(100);
    expect(saved.leaderboard).not.toHaveProperty("profile-me");
    expect(saved.leaderboard).not.toHaveProperty("profile-0");
    expect(options).toMatchObject({ lock: { releaseLock: true } });
  });

  test("GET /leaderboard gives the viewer's rank when they're on the board but below the 25 listed", async () => {
    const leaderboard: Record<string, string> = { "profile-me": "Me|500|3|0" };
    for (let index = 0; index < 40; index++) leaderboard[`profile-${index}`] = `P${index}|${1000 + index}|5|1`;
    mockUtils.initializeWorldData.mockResolvedValue({ world: { updateDataObject: jest.fn() }, worldData: { booths: {}, leaderboard } });

    const res = await request(makeApp()).get("/api/leaderboard").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body.leaderboard).toHaveLength(25);
    expect(res.body.myEntry).toMatchObject({ profileId: "profile-me", rank: 41 });
  });

  test("GET /leaderboard doesn't write when the board is within the cap", async () => {
    const world = { updateDataObject: jest.fn() };
    mockUtils.initializeWorldData.mockResolvedValue({
      world,
      worldData: { booths: {}, leaderboard: { "profile-me": "Me|900|3|5" } },
    });

    const res = await request(makeApp()).get("/api/leaderboard").query(baseCreds);

    expect(res.status).toBe(200);
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });

  test("GET /game-state answers with the error when loading the visitor fails", async () => {
    setUpWorld();
    mockUtils.initializeVisitorData.mockRejectedValue(new Error("Visitor not found"));

    const res = await request(makeApp()).get("/api/game-state").query(baseCreds);

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ success: false, message: "Error getting game state" });
    expect(mockUtils.saveBadgeProgress).not.toHaveBeenCalled();
  });

  test("GET /game-state rejects credentials for another app before calling Topia", async () => {
    setUpWorld();

    const res = await request(makeApp())
      .get("/api/game-state")
      .query({ ...baseCreds, interactivePublicKey: "someone-else" });

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ success: false, error: { message: "Provided public key does not match" } });
    expect(mockUtils.initializeVisitorData).not.toHaveBeenCalled();
    expect(mockUtils.getBoothIndex).not.toHaveBeenCalled();
  });

  test("GET /game-state reports a world played without displays and whether the visitor pressed Start", async () => {
    const { visitorData } = setUpWorld();
    Object.assign(visitorData, { startedWorlds: { "my-world": true } });
    currentWorldData.allowPlayWithoutBooth = true;

    const res = await request(makeApp()).get("/api/game-state").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ allowPlayWithoutBooth: true, hasStartedInThisWorld: true });
  });

  test("POST /start-game marks this world as started in one write, with the starts analytic", async () => {
    const { visitor } = setUpWorld(); // has an open display
    currentWorldData.allowPlayWithoutBooth = true;

    const res = await request(makeApp()).post("/api/start-game").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(visitor.updateDataObject).toHaveBeenCalledTimes(1);
    expect(visitor.updateDataObject).toHaveBeenCalledWith(
      { startedWorlds: { "my-world": true } },
      {
        analytics: [
          {
            analyticName: "starts-boothsAvailable",
            profileId: "profile-me",
            urlSlug: "my-world",
            uniqueKey: "profile-me",
          },
        ],
      },
    );
  });

  test("POST /start-game reports starts-boothsUnavailable when every display is taken or there are none", async () => {
    const { visitor } = setUpWorld();
    const unavailable = expect.objectContaining({
      analytics: [expect.objectContaining({ analyticName: "starts-boothsUnavailable" })],
    });

    mockUtils.getBoothIndex.mockResolvedValue({
      booths: { "booth-a": { keyAssetId: "key-a", ownerId: "profile-a" } },
      world: {},
      worldData: { allowPlayWithoutBooth: true },
    });
    await request(makeApp()).post("/api/start-game").query(baseCreds);
    expect(visitor.updateDataObject).toHaveBeenLastCalledWith(expect.anything(), unavailable);

    mockUtils.getBoothIndex.mockResolvedValue({ booths: {}, world: {}, worldData: { allowPlayWithoutBooth: true } });
    await request(makeApp()).post("/api/start-game").query(baseCreds);
    expect(visitor.updateDataObject).toHaveBeenLastCalledWith(expect.anything(), unavailable);
  });

  test("POST /start-game keeps other worlds' starts and doesn't write again once started here", async () => {
    const { visitor, visitorData } = setUpWorld();
    currentWorldData.allowPlayWithoutBooth = true;

    Object.assign(visitorData, { startedWorlds: { "other-world": true } });
    await request(makeApp()).post("/api/start-game").query(baseCreds);
    expect(visitor.updateDataObject).toHaveBeenCalledWith(
      { startedWorlds: { "other-world": true, "my-world": true } },
      expect.anything(),
    );

    visitor.updateDataObject.mockClear();
    Object.assign(visitorData, { startedWorlds: { "my-world": true } });
    const res = await request(makeApp()).post("/api/start-game").query(baseCreds);
    expect(res.status).toBe(200);
    expect(visitor.updateDataObject).not.toHaveBeenCalled();
  });

  test("POST /start-game is rejected in worlds that require a display", async () => {
    const { visitor } = setUpWorld();

    const res = await request(makeApp()).post("/api/start-game").query(baseCreds);

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: "Claim a display at the Start Here sign to play here." });
    expect(visitor.updateDataObject).not.toHaveBeenCalled();
  });

  test("POST /start-game counts toward the displays-full alert when every display is taken", async () => {
    setUpWorld();
    currentWorldData.allowPlayWithoutBooth = true;
    const world = { id: "world" };
    const worldData = { allowPlayWithoutBooth: true, boothsFullAlert: { turnedAwayCount: 2 } };
    mockUtils.getBoothIndex.mockResolvedValue({
      booths: { "booth-a": { keyAssetId: "key-a", ownerId: "profile-a" } },
      world,
      worldData,
    });

    const res = await request(makeApp()).post("/api/start-game").query(baseCreds);

    expect(res.status).toBe(200);
    expect(mockUtils.flagBoothsFull).toHaveBeenCalledWith({ credentials: expect.anything(), world, worldData });
  });

  test("POST /start-game doesn't flag the alert when a display is open or the world has none", async () => {
    setUpWorld(); // has an open display
    currentWorldData.allowPlayWithoutBooth = true;
    await request(makeApp()).post("/api/start-game").query(baseCreds);

    mockUtils.getBoothIndex.mockResolvedValue({ booths: {}, world: {}, worldData: { allowPlayWithoutBooth: true } });
    await request(makeApp()).post("/api/start-game").query(baseCreds);

    expect(mockUtils.flagBoothsFull).not.toHaveBeenCalled();
  });

  test("GET /game-state lets a player whose display is gone claim a new one", async () => {
    setUpWorld();
    mockUtils.confirmOwnedBooth.mockImplementation(async ({ booths }: any) => {
      const { ["booth-mine"]: _gone, ...rest } = booths;
      return { booths: rest, ownedBoothSceneDropId: null };
    });

    const res = await request(makeApp()).get("/api/game-state").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ownsBoothInThisWorld: false, ownedBoothSceneDropId: null, boothCount: 2 });
    expect(mockUtils.settleAutoCollect).toHaveBeenCalledWith(expect.objectContaining({ boothKeyAssetId: "" }));
    expect(mockUtils.markBoothActive).not.toHaveBeenCalled();
  });

  test("GET /game-state checks a clicked display that may be the player's with the read it already made", async () => {
    setUpWorld();
    mockUtils.getBoothData.mockResolvedValue({ boothAsset: {}, boothData: { ownerId: null } });

    await request(makeApp())
      .get("/api/game-state")
      .query({ ...baseCreds, sceneDropId: "booth-mine" });

    expect(mockUtils.getBoothData).toHaveBeenCalledTimes(1);
    expect(mockUtils.confirmOwnedBooth).toHaveBeenCalledWith(
      expect.objectContaining({ knownBooth: { sceneDropId: "booth-mine", ownerId: null } }),
    );
  });

  test("POST /claim-booth claims a new display when the old one is gone, clearing its stale decor", async () => {
    const { booths, visitor, visitorData } = setUpWorld();
    Object.assign(visitorData, { placedDecorations: { toycoon_rug: { "my-world": "Blue Rug", "other-world": "Red" } } });
    const world = { updateDataObject: jest.fn().mockResolvedValue(undefined) };
    mockUtils.getBoothIndex.mockResolvedValue({ booths, world, worldData: currentWorldData });
    mockUtils.confirmOwnedBooth.mockResolvedValue({ booths, ownedBoothSceneDropId: null });
    mockUtils.claimBooth.mockResolvedValue({ status: "claimed" });
    mockUtils.getBoothSpots.mockResolvedValue({});

    const res = await request(makeApp()).post("/api/claim-booth").query(baseCreds);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, result: "claimed", ownedBoothSceneDropId: "booth-free" });
    expect(visitor.updateDataObject).toHaveBeenCalledWith(
      { "placedDecorations.toycoon_rug.my-world": null, boothIds: { "my-world": "booth-free" } },
      {},
    );
  });

  test("POST /claim-booth skips a display deleted from the world since the index was built", async () => {
    const { visitor } = setUpWorld();
    const booths = {
      "booth-gone": { keyAssetId: "key-gone", ownerId: null },
      "booth-free": { keyAssetId: "key-free", ownerId: null },
    };
    const world = { updateDataObject: jest.fn().mockResolvedValue(undefined) };
    mockUtils.getBoothIndex.mockResolvedValue({ booths, world, worldData: currentWorldData });
    mockUtils.confirmOwnedBooth.mockResolvedValue({ booths, ownedBoothSceneDropId: null });
    mockUtils.claimBooth.mockImplementation(async ({ keyAssetId }: any) => {
      if (keyAssetId === "key-gone") throw Object.assign(new Error("Asset not found"), { originalError: { status: 404 } });
      return { status: "claimed" };
    });
    mockUtils.getBoothSpots.mockResolvedValue({});

    const res = await request(makeApp())
      .post("/api/claim-booth")
      .query({ ...baseCreds, sceneDropId: "booth-gone" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ result: "claimed", ownedBoothSceneDropId: "booth-free" });
    expect(visitor.updateDataObject).toHaveBeenCalled();
  });
});
