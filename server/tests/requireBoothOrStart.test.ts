import { requireBoothInWorld, requireBoothOrStart } from "../utils/materials/requireBoothInWorld";

jest.mock("../utils/booths/getBoothIndex", () => ({ getBoothIndex: jest.fn() }));

const credentials = { profileId: "profile-me", urlSlug: "my-world" } as any;
const booths = {
  "booth-mine": { keyAssetId: "key-mine", ownerId: "profile-me" },
  "booth-free": { keyAssetId: "key-free", ownerId: null },
};
const noBooths = { "booth-free": { keyAssetId: "key-free", ownerId: null } };
const boothsRequired = { booths: noBooths, leaderboard: {} };
const playWithoutBooth = { booths: noBooths, leaderboard: {}, allowPlayWithoutBooth: true };

describe("requireBoothOrStart", () => {
  test("lets booth owners through with their booth's key asset, whatever the world setting", async () => {
    const result = await requireBoothOrStart(credentials, { boothIds: {} } as any, "crafting toys", {
      booths,
      worldData: { booths, leaderboard: {} },
    });

    expect(result).toEqual({ boothKeyAssetId: "key-mine" });
  });

  test("asks players without a booth to claim one where displays are required", async () => {
    await expect(
      requireBoothOrStart(credentials, { boothIds: {}, startedWorlds: { "my-world": true } } as any, "crafting toys", {
        booths: noBooths,
        worldData: boothsRequired,
      }),
    ).rejects.toMatchObject({ message: "Claim a display at the Start Here sign before crafting toys." });
  });

  test("asks players to press Start where play without a display is allowed and they haven't yet", async () => {
    await expect(
      requireBoothOrStart(
        credentials,
        { boothIds: {}, startedWorlds: { "other-world": true } } as any,
        "selling toys",
        {
          booths: noBooths,
          worldData: playWithoutBooth,
        },
      ),
    ).rejects.toMatchObject({ message: "Press Start on the Start Here sign before selling toys." });
  });

  test("lets players who pressed Start through without a booth where play without a display is allowed", async () => {
    const result = await requireBoothOrStart(
      credentials,
      { boothIds: {}, startedWorlds: { "my-world": true } } as any,
      "selling toys",
      { booths: noBooths, worldData: playWithoutBooth },
    );

    expect(result).toEqual({ boothKeyAssetId: undefined });
  });
});

describe("requireBoothInWorld", () => {
  test("still needs a booth for decorating, even after pressing Start", async () => {
    await expect(
      requireBoothInWorld(
        credentials,
        { boothIds: {}, startedWorlds: { "my-world": true } } as any,
        "decorating",
        noBooths,
      ),
    ).rejects.toMatchObject({ message: "Claim a display at the Start Here sign before decorating." });
  });
});
