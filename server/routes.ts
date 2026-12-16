import express from "express";
import {
  handleAbandonBooth,
  handleActivateBooster,
  handleClaimBooth,
  handleClearBooth,
  handleClearInactiveBooths,
  handleCollectAllMaterials,
  handleCollectMaterial,
  handleCollectToy,
  handleCraftToy,
  handleGetGameState,
  handleGetLeaderboard,
  handleGetPlayerState,
  handlePlaceDecoration,
  handlePurchaseBooster,
  handlePurchaseDecoration,
  handleRemoveDecoration,
  handleRefreshBooths,
  handleResetLeaderboard,
  handleResetWorld,
  handleSellToy,
  handleSetPlayWithoutBooth,
  handleSetTimerSpeed,
  handleStartGame,
  handleStartMaterial,
  handleTeleportToMainScene,
  handleTeleportToMyBooth,
  handleTeleportToStation,
  handleTrackEvent,
} from "./controllers/index.js";
import { requireAdmin } from "./middleware/requireAdmin.js";
import { getVersion } from "@utils/getVersion.js";

const router = express.Router();
const SERVER_START_DATE = new Date();

router.get("/", (req, res) => {
  res.json({ message: "Hello from server!" });
});

router.get("/system/health", (req, res) => {
  return res.json({
    appVersion: getVersion(),
    status: "OK",
    serverStartDate: SERVER_START_DATE,
    envs: {
      NODE_ENV: process.env.NODE_ENV,
      INSTANCE_DOMAIN: process.env.INSTANCE_DOMAIN,
      INTERACTIVE_KEY: process.env.INTERACTIVE_KEY,
      S3_BUCKET: process.env.S3_BUCKET,
    },
  });
});

router.get("/game-state", handleGetGameState);
router.get("/player-state", handleGetPlayerState);
router.get("/leaderboard", handleGetLeaderboard);
router.post("/claim-booth", handleClaimBooth);
router.post("/abandon-booth", handleAbandonBooth);
router.post("/start-game", handleStartGame);
router.post("/purchase-decoration", handlePurchaseDecoration);
router.post("/place-decoration", handlePlaceDecoration);
router.post("/remove-decoration", handleRemoveDecoration);
router.post("/start-material", handleStartMaterial);
router.post("/collect-material", handleCollectMaterial);
router.post("/collect-all-materials", handleCollectAllMaterials);
router.post("/craft-toy", handleCraftToy);
router.post("/collect-toy", handleCollectToy);
router.post("/sell-toy", handleSellToy);
router.post("/track-event", handleTrackEvent);
router.post("/teleport/my-booth", handleTeleportToMyBooth);
router.post("/teleport/main-scene", handleTeleportToMainScene);
router.post("/teleport/:station(materials|assembly|cashier|shop|boosters)", handleTeleportToStation);
router.post("/purchase-booster", handlePurchaseBooster);
router.post("/activate-booster", handleActivateBooster);

// Admin — every route here is gated by requireAdmin
router.post("/admin/clear-booth", requireAdmin, handleClearBooth);
router.post("/admin/clear-inactive-booths", requireAdmin, handleClearInactiveBooths);
router.post("/admin/refresh-booths", requireAdmin, handleRefreshBooths);
router.post("/admin/reset-world", requireAdmin, handleResetWorld);
router.post("/admin/reset-leaderboard", requireAdmin, handleResetLeaderboard);
router.post("/admin/timer-speed", requireAdmin, handleSetTimerSpeed);
router.post("/admin/play-without-booth", requireAdmin, handleSetPlayWithoutBooth);

export default router;
