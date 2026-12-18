import { Request, Response } from "express";
import {
  confirmOwnedBooth,
  errorHandler,
  getBoothData,
  getBoothIndex,
  getBoothOwnerStats,
  getOpenAnalytics,
  getCredentials,
  getInventoryItems,
  initializeVisitorData,
  allowsPlayWithoutBooth,
  markBoothActive,
  saveBadgeProgress,
  settleAutoCollect,
  toAnalytics,
} from "@utils/index.js";
import { DroppedAssetInterface } from "@rtsdk/topia";
import { getTimerMultiplier, MAX_SHOPS_VISITED_TRACKED } from "@shared/constants/index.js";
import { getLevelFromXp } from "@shared/levels.js";
import { GameStateResponseType, TargetBoothType } from "@shared/types/BoothTypes.js";

/**
 * Everything a page needs when it opens (GET /game-state), in one request:
 * - the player's data object and inventory, and every ecosystem item the pages show (materials, toys, decor, boosters,
 *   badges)
 * - which display the player owns in this world, and the display they clicked (if any): claimed? by whom? their stats?
 * - world settings: whether players can play without a display (allowPlayWithoutBooth), timer speed, open display count, and (admins only) the all-displays-full alert
 * Opening the app also settles a running Auto-Collector, marks the player's display as active, counts today as a day
 * played (and a visit to someone else's display), and sends the open analytics when the page sends its name (?page=).
 * Optional query flag: forceRefreshInventory (skip the item cache). The display index rescans itself when no display is
 * open (see getBoothIndex); admins can force it with POST /admin/refresh-booths.
 */
export const handleGetGameState = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const { profileId, sceneDropId, urlSlug } = credentials;
    const forceRefreshInventory = req.query.forceRefreshInventory === "true";

    const [{ visitor, visitorData, visitorInventory }, index] = await Promise.all([
      initializeVisitorData(credentials, { forceRefreshInventory, shouldGetVisitorDetails: true }),
      getBoothIndex(credentials, { rescanWhenFull: true }),
    ]);
    const { world, worldData } = index;
    const targetEntry = sceneDropId ? index.booths[sceneDropId] : undefined;

    // The clicked display, and which display the player owns, checked against the display itself: one deleted or
    // cleared outside the app no longer counts as theirs, so they can claim another. When the clicked display may be
    // theirs, its read answers both.
    const readTarget = () => (targetEntry ? getBoothData(credentials, targetEntry.keyAssetId) : Promise.resolve(null));
    const confirmOwnership = (knownBooth?: { sceneDropId: string; ownerId: string | null } | null) =>
      confirmOwnedBooth({ booths: index.booths, credentials, knownBooth, visitor, visitorData, world });
    const targetMayBeOwn =
      !!targetEntry && (targetEntry.ownerId === profileId || visitorData.boothIds?.[urlSlug] === sceneDropId);
    let target: Awaited<ReturnType<typeof readTarget>>;
    let ownership: Awaited<ReturnType<typeof confirmOwnership>>;
    if (targetMayBeOwn) {
      target = await readTarget();
      ownership = await confirmOwnership(target && { sceneDropId, ownerId: target.boothData.ownerId });
    } else {
      [target, ownership] = await Promise.all([readTarget(), confirmOwnership()]);
    }
    const { booths, ownedBoothSceneDropId } = ownership;

    // Cached (and already refreshed above if forced), so this doesn't cost an extra API call
    const { ecosystemBoosters, ecosystemBadges, ecosystemDecorations, ecosystemMaterials, ecosystemToys } =
      await getInventoryItems(credentials);
    const autoCollect = await settleAutoCollect({
      boothKeyAssetId: ownedBoothSceneDropId ? booths[ownedBoothSceneDropId].keyAssetId : "",
      credentials,
      ecosystemMaterials,
      timerSpeed: worldData?.timerSpeed,
      visitor,
      visitorData,
      visitorInventory,
    });

    let targetBooth: TargetBoothType | null = null;
    let ownedBoothAsset: DroppedAssetInterface | null = null;
    let ownedBoothTimestamp: number | undefined; // the owner's stored activity time, when their booth was just read
    let visitedOwnerId: string | null = null; // whose display this is, when it's someone else's

    if (target) {
      const { boothAsset, boothData } = target;
      const isOwnedByVisitor = !!boothData.ownerId && boothData.ownerId === profileId;
      const ownerStats =
        boothData.ownerId && !isOwnedByVisitor ? await getBoothOwnerStats(credentials, boothData.ownerId) : null;
      // The owner's current level: the visitor's own, or worked out from the XP already read for the owner's stats
      const othersLevel = typeof ownerStats?.totalXp === "number" ? getLevelFromXp(ownerStats.totalXp) : null;

      targetBooth = {
        sceneDropId,
        isClaimed: !!boothData.ownerId,
        isOwnedByVisitor,
        ownerDisplayName: boothData.ownerDisplayName,
        level: isOwnedByVisitor ? visitorInventory.level : othersLevel,
        claimDate: boothData.claimDate,
        ownerStats,
      };

      if (isOwnedByVisitor) {
        ownedBoothAsset = boothAsset;
        ownedBoothTimestamp = boothData.lastInteractionTimestamp;
      } else visitedOwnerId = boothData.ownerId;
    }

    // Any app open by an owner (booth, Main Scene, gameplay drawer) counts as activity for their booth's 14-day
    // inactivity check (refreshed every few hours at most). Not awaited: the page shouldn't wait on it.
    if (ownedBoothSceneDropId) {
      markBoothActive({
        boothAsset: ownedBoothAsset,
        credentials,
        keyAssetId: booths[ownedBoothSceneDropId].keyAssetId,
        storedTimestamp: ownedBoothTimestamp,
      });
    }

    // Badge progress: today counts as a day played, and opening someone else's display counts as visiting their shop.
    // Saved in one write with the open analytics. Also catches up on any badge already earned (e.g. one just added to
    // the ecosystem). Runs after the reply.
    const badgeUpdate: { [path: string]: boolean } = {};
    const today = new Date().toISOString().slice(0, 10); // UTC "YYYY-MM-DD"
    if (!visitorData.daysPlayed?.[today]) badgeUpdate[`daysPlayed.${today}`] = true;
    if (
      visitedOwnerId &&
      !visitorData.shopsVisited?.[visitedOwnerId] &&
      Object.keys(visitorData.shopsVisited || {}).length < MAX_SHOPS_VISITED_TRACKED
    ) {
      badgeUpdate[`shopsVisited.${visitedOwnerId}`] = true;
    }
    const openAnalytics = getOpenAnalytics({
      daysPlayed: visitorData.daysPlayed,
      page: typeof req.query.page === "string" ? req.query.page : undefined,
      targetBooth,
      today,
    });
    saveBadgeProgress({
      analytics: toAnalytics(credentials, openAnalytics),
      credentials,
      level: visitorInventory.level,
      update: badgeUpdate,
      visitor,
      visitorData,
    });

    const isAdmin = !!visitor.isAdmin;

    const gameState: GameStateResponseType = {
      visitorData,
      visitorInventory,
      ecosystemBoosters,
      ecosystemMaterials,
      ecosystemToys,
      ecosystemDecorations,
      ecosystemBadges,
      ownsBoothInThisWorld: !!ownedBoothSceneDropId,
      ownedBoothSceneDropId,
      allowPlayWithoutBooth: allowsPlayWithoutBooth(worldData),
      hasStartedInThisWorld: !!visitorData.startedWorlds?.[urlSlug],
      targetBooth,
      boothCount: Object.keys(booths).length,
      availableBoothCount: Object.values(booths).filter(({ ownerId }) => !ownerId).length,
      isAdmin,
      boothsFullAlert: isAdmin ? worldData?.boothsFullAlert || null : null,
      timerSpeed: getTimerMultiplier(worldData?.timerSpeed),
      serverTime: Date.now(),
      autoCollect,
    };

    return res.json({ ...gameState, success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleGetGameState",
      message: "Error getting game state",
      req,
      res,
    });
  }
};
