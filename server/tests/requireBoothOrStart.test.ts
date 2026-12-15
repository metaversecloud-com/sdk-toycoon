import { requireBoothInWorld, requireBoothOrStart } from "../utils/materials/requireBoothInWorld";

jest.mock("../utils/booths/allowsPlayWithoutBooth", () => ({ allowsPlayWithoutBooth: jest.fn() }));
jest.mock("../utils/booths/getBoothIndex", () => ({ getBoothIndex: jest.fn() }));

const { allowsPlayWithoutBooth } = jest.mocked(require("../utils/booths/allowsPlayWithoutBooth"));

const credentials = { profileId: "profile-me", urlSlug: "my-world" } as any;
const booths = {
  "booth-mine": { keyAssetId: "key-mine", ownerId: "profile-me" },
  "booth-free": { keyAssetId: "key-free", ownerId: null },
};
const noBooths = { "booth-free": { keyAssetId: "key-free", ownerId: null } };

describe("requireBoothOrStart", () => {
  beforeEach(() => jest.clearAllMocks());

  test("lets booth owners through with their booth's key asset, without reading Start Here", async () => {
    const result = await requireBoothOrStart(credentials, { boothIds: {} } as any, "crafting toys", booths);

    expect(result).toEqual({ boothKeyAssetId: "key-mine" });
    expect(allowsPlayWithoutBooth).not.toHaveBeenCalled();
  });

  test("asks players without a booth to claim one where displays are required", async () => {
    allowsPlayWithoutBooth.mockResolvedValue(false);

    await expect(
      requireBoothOrStart(credentials, { boothIds: {}, startedWorlds: { "my-world": true } } as any, "crafting toys", noBooths),
    ).rejects.toMatchObject({ message: "Claim a display at the Start Here sign before crafting toys." });
  });

  test("asks players to press Start where displays aren't required and they haven't yet", async () => {
    allowsPlayWithoutBooth.mockResolvedValue(true);

    await expect(
      requireBoothOrStart(credentials, { boothIds: {}, startedWorlds: { "other-world": true } } as any, "selling toys", noBooths),
    ).rejects.toMatchObject({ message: "Press Start on the Start Here sign before selling toys." });
  });

  test("lets players who pressed Start through without a booth where displays aren't required", async () => {
    allowsPlayWithoutBooth.mockResolvedValue(true);

    const result = await requireBoothOrStart(
      credentials,
      { boothIds: {}, startedWorlds: { "my-world": true } } as any,
      "selling toys",
      noBooths,
    );

    expect(result).toEqual({ boothKeyAssetId: undefined });
  });
});

describe("requireBoothInWorld", () => {
  test("still needs a booth for decorating, even after pressing Start where displays aren't required", async () => {
    allowsPlayWithoutBooth.mockResolvedValue(true);

    await expect(
      requireBoothInWorld(credentials, { boothIds: {}, startedWorlds: { "my-world": true } } as any, "decorating", noBooths),
    ).rejects.toMatchObject({ message: "Claim a display at the Start Here sign before decorating." });
  });
});
