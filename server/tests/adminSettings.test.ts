import express from "express";
import request from "supertest";

import router from "../routes.js";

const world = { updateDataObject: jest.fn() };

jest.mock("@utils/index.js", () => ({
  errorHandler: jest.requireActual("../utils/errorHandler").errorHandler,
  getCredentials: jest.requireActual("../utils/getCredentials").getCredentials,
  getVisitorInstance: jest.fn(),
  World: { create: jest.fn(() => world) },
}));

const mockUtils = jest.mocked(require("@utils/index.js"));

const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  return app;
};

process.env.INTERACTIVE_KEY ||= "test-public-key";

const creds = {
  assetId: "asset-123",
  interactivePublicKey: process.env.INTERACTIVE_KEY,
  interactiveNonce: "nonce-xyz",
  profileId: "profile-admin",
  urlSlug: "my-world",
  visitorId: "1",
};

describe("POST /admin/play-without-booth", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    world.updateDataObject.mockResolvedValue(undefined);
    mockUtils.getVisitorInstance.mockResolvedValue({ isAdmin: true });
  });

  test.each([true, false])("saves allowPlayWithoutBooth: %s on the World data object", async (value) => {
    const res = await request(makeApp())
      .post("/api/admin/play-without-booth")
      .query(creds)
      .send({ allowPlayWithoutBooth: value });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, allowPlayWithoutBooth: value });
    expect(mockUtils.World.create).toHaveBeenCalledWith("my-world", expect.anything());
    expect(world.updateDataObject).toHaveBeenCalledWith(
      { allowPlayWithoutBooth: value },
      {
        analytics: [
          {
            analyticName: `playWithoutBoothChanges-${value ? "on" : "off"}`,
            profileId: "profile-admin",
            urlSlug: "my-world",
            uniqueKey: "profile-admin",
          },
        ],
      },
    );
  });

  test("rejects anything that isn't true or false", async () => {
    const res = await request(makeApp())
      .post("/api/admin/play-without-booth")
      .query(creds)
      .send({ allowPlayWithoutBooth: "yes" });

    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });

  test("refuses non-admins", async () => {
    mockUtils.getVisitorInstance.mockResolvedValue({ isAdmin: false });

    const res = await request(makeApp())
      .post("/api/admin/play-without-booth")
      .query(creds)
      .send({ allowPlayWithoutBooth: true });

    expect(res.status).toBe(403);
    expect(world.updateDataObject).not.toHaveBeenCalled();
  });
});
