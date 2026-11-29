import { useContext, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

// components
import {
  ActionAlert,
  AutoCollectAwayCard,
  AutoCollectBanner,
  ClaimBoothFirst,
  LevelUpModal,
  MaterialStation,
  MaterialsInventoryBar,
  PageContainer,
  PlayerStats,
} from "@/components";

// context
import { GlobalDispatchContext, GlobalStateContext } from "@/context/GlobalContext";
import { AUTO_COLLECT_DISMISSED, ErrorType } from "@/context/types";

// hooks
import { useServerNow } from "@/hooks/useServerNow";

// utils
import {
  applyXpResult,
  backendAPI,
  getErrorText,
  patchGame,
  setErrorMessage,
  setGameState,
  WORLD_OBJECTS,
  XpResultType,
} from "@/utils";
import { getActiveBooster, getMaterialCap, getTimerSeconds, LEVEL_UP_TOKEN_REWARDS } from "@shared/constants";
import { getLevelFromXp } from "@shared/levels";
import { InventoryItemType } from "@shared/types/InventoryItems";
import { VisitorInventoryItemType } from "@shared/types/VisitorData";
import { getMaterialBinState } from "@shared/utils/getMaterialBinState";

// What the level-up popup needs
type LevelUpInfo = { level: number; levelUpTokens: number; levelsGained: number[] };

// Toy Tokens paid for reaching these levels (the server pays them; this is just for the popup text)
const getLevelUpBonus = (levelsGained: number[]) =>
  levelsGained.reduce((total, gained) => total + (LEVEL_UP_TOKEN_REWARDS[gained] ?? 0), 0);

/**
 * The materials workshop. Every material item in the ecosystem gets a station automatically — adding a material later
 * only needs the item (plus a stationImageUrl in its metadata for real art). Each station is two steps:
 * Start → wait spawnIntervalSeconds → Collect (one unit). Countdowns here only mirror the server's timer for display;
 * the server decides when a station is ready. Each material is capped (Wood 20, Fabric 10, …).
 * Taps update the screen immediately (optimistic) and are corrected by the server's reply — or undone if it refuses,
 * with the reason shown right above the dock. Each unit collected earns its material's xpReward.
 *
 * While an Auto-Collector booster runs, the stations run themselves: manual Start/Collect are off, each station shows
 * a looping progress bar, and the page refreshes game state right after each station finishes a cycle (the server
 * grants the units when game state loads) so counts and XP climb live.
 */
export const Materials = () => {
  const dispatch = useContext(GlobalDispatchContext);
  const {
    autoCollectAway,
    ecosystemMaterials,
    hasInteractiveParams,
    ownsBoothInThisWorld,
    serverTimeOffset,
    timerSpeed,
    visitorData,
    visitorInventory,
  } = useContext(GlobalStateContext);

  const [isLoading, setIsLoading] = useState(true);
  const now = useServerNow();
  // Stations with a request in flight ("all" while Collect All runs). Each station is independent, so several can be
  // started back to back without waiting for each other.
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  // Collects still waiting on the server, by material id. A collect doesn't lock its station: the player can tap Start
  // straight away, and that start waits here for the collect to land first (the server only starts an emptied bin).
  // Resolves false if the collect failed.
  const collectsInFlight = useRef<{ [materialId: string]: Promise<boolean> }>({});
  // Start/Collect/Collect All requests still waiting on the server, and how many have ever begun. A quiet reload only
  // lands if none were in flight and none began while it loaded, so it can't undo a tap the server hasn't seen yet.
  const requestsInFlight = useRef(0);
  const requestsBegun = useRef(0);
  const lastResyncAt = useRef(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [levelUp, setLevelUp] = useState<LevelUpInfo | null>(null);
  const [refreshTick, setRefreshTick] = useState(0); // bumps after each live refresh so the next one gets scheduled

  // Lets Topia bust the server's ecosystem inventory cache when new items are uploaded
  const [searchParams] = useSearchParams();
  const forceRefreshInventory = searchParams.get("forceRefreshInventory") === "true";

  // ----- Load the game state when the page opens -----
  useEffect(() => {
    if (hasInteractiveParams) {
      backendAPI
        .get("/game-state", { params: { forceRefreshInventory, page: "materials" } })
        .then((response) => setGameState(dispatch, response.data))
        .catch((error) => setErrorMessage(dispatch, error as ErrorType))
        .finally(() => setIsLoading(false));
    }
  }, [hasInteractiveParams, dispatch]);

  // ----- Auto-Collector: is one running right now? (uses the server's clock) -----
  const autoState = getActiveBooster(visitorData?.activeBoosters, "auto_collect", now);
  const autoActive = !!autoState;

  // Only materials the player's level has unlocked are shown (L1: Rocking Horse materials, L2: + Teddy Bear, L3: all)
  const level = visitorInventory?.level || 1;
  const allMaterials = Object.values(ecosystemMaterials || {});
  const materials = allMaterials.filter(({ unlockLevel }) => unlockLevel <= level);
  const lockedMaterials = allMaterials.filter(({ unlockLevel }) => unlockLevel > level);
  const nextUnlockLevel = lockedMaterials.length ? Math.min(...lockedMaterials.map(({ unlockLevel }) => unlockLevel)) : null;
  const nextUnlockCount = lockedMaterials.filter(({ unlockLevel }) => unlockLevel === nextUnlockLevel).length;

  const stations = materials.map((baseMaterial) => {
    // Station times follow this world's timer speed (set by an admin)
    const material = {
      ...baseMaterial,
      spawnIntervalSeconds: getTimerSeconds(baseMaterial.spawnIntervalSeconds, timerSpeed),
    };
    const owned = visitorInventory?.materials[material.id]?.quantity ?? 0;
    const isLocked = level < material.unlockLevel;
    const isFull = owned >= getMaterialCap(material.name);
    const { state, secondsRemaining } = getMaterialBinState(
      visitorData?.materialGenerationStartedAt?.[material.name],
      material.spawnIntervalSeconds,
      now,
    );
    return {
      material,
      owned,
      isLocked,
      isFull,
      state,
      secondsRemaining,
      canCollect: !isLocked && !isFull && state === "ready",
    };
  });
  const stationsRef = useRef(stations); // lets the live-refresh timer read the latest stations without re-arming
  stationsRef.current = stations;
  // Manual collecting is off while the Auto-Collector runs
  const readyCount = autoActive ? 0 : stations.filter(({ canCollect }) => canCollect).length;

  // ----- Live refresh while the Auto-Collector runs -----
  // Quiet reload of game state (the server grants finished units when it loads). Level-ups open the popup.
  // Sends no page name, so it isn't counted as an app open.
  const refreshQuietly = async () => {
    const begunBefore = requestsBegun.current;
    try {
      const { data } = await backendAPI.get("/game-state");
      if (requestsInFlight.current > 0 || requestsBegun.current !== begunBefore) return;
      // autoCollect is cleared so live deliveries don't pile into the "while you were away" card
      setGameState(dispatch, { ...data, autoCollect: null });
      const gained: number[] = data.autoCollect?.levelsGained ?? [];
      if (gained.length) {
        setLevelUp({
          level: data.visitorInventory?.level ?? level,
          levelUpTokens: getLevelUpBonus(gained),
          levelsGained: gained,
        });
      }
    } catch {
      // A missed refresh just means units show up on the next one
    }
  };

  // Schedules the next refresh for just after the first station finishes a cycle (or the booster ends)
  useEffect(() => {
    if (!autoState) return;
    const serverNow = Date.now() + (serverTimeOffset ?? 0);
    const waits = stationsRef.current
      .filter(({ isLocked, material }) => !isLocked && material.spawnIntervalSeconds > 0)
      .map(({ material }) => {
        const cycleMs = material.spawnIntervalSeconds * 1000;
        return cycleMs - ((serverNow - autoState.startedAt) % cycleMs);
      });
    const wait = Math.min(autoState.endsAt - serverNow, ...waits);
    // +1.2s so the server's clock has passed the boundary; never faster than every 2.5s however many stations line up
    const timer = setTimeout(async () => {
      await refreshQuietly();
      setRefreshTick((tick) => tick + 1);
    }, Math.max(2500, wait + 1200));
    return () => clearTimeout(timer);
  }, [autoActive, autoState?.startedAt, autoState?.endsAt, refreshTick]);

  // One last refresh just after the booster ends, so its final units are delivered and it is closed out
  const wasAutoActive = useRef(false);
  useEffect(() => {
    if (wasAutoActive.current && !autoActive) setTimeout(refreshQuietly, 1200);
    wasAutoActive.current = autoActive;
  }, [autoActive]);

  // ----- Resync with the server -----
  // The drawer can stay open while this player's bins change somewhere else (another drawer or tab, the
  // Auto-Collector), so a bin can still show Collect! after it's been collected, and tapping it says "Start … first".
  // A quiet reload puts the stations right: when the player comes back to the drawer, and after a tap fails.
  const resync = () => {
    if (requestsInFlight.current > 0) return;
    lastResyncAt.current = Date.now();
    refreshQuietly();
  };
  const resyncRef = useRef(resync);
  resyncRef.current = resync;

  useEffect(() => {
    if (!hasInteractiveParams) return;
    const handleReturn = () => {
      // At most every 3s: focus and visibilitychange often fire together
      if (document.visibilityState === "hidden" || Date.now() - lastResyncAt.current < 3000) return;
      resyncRef.current();
    };
    window.addEventListener("focus", handleReturn);
    document.addEventListener("visibilitychange", handleReturn);
    return () => {
      window.removeEventListener("focus", handleReturn);
      document.removeEventListener("visibilitychange", handleReturn);
    };
  }, [hasInteractiveParams]);

  const beginRequest = () => {
    requestsInFlight.current += 1;
    requestsBegun.current += 1;
  };
  // Ends a request; if it failed or the server skipped something, the page reloads quietly once nothing else is pending
  const endRequest = (needsResync: boolean) => {
    requestsInFlight.current -= 1;
    if (needsResync) resync();
  };

  // ----- Welcome-back card: dismiss it, then celebrate a level-up it caused -----
  const handleDismissAway = () => {
    const gained = autoCollectAway?.levelsGained ?? [];
    if (gained.length) setLevelUp({ level, levelUpTokens: getLevelUpBonus(gained), levelsGained: gained });
    dispatch?.({ type: AUTO_COLLECT_DISMISSED, payload: {} });
  };

  const setBusy = (key: string, isBusy: boolean) =>
    setBusyIds((current) => {
      const next = new Set(current);
      if (isBusy) next.add(key);
      else next.delete(key);
      return next;
    });

  // The player's item for a material, or a zero-quantity stand-in if they've never collected any
  const ownedItem = (material: InventoryItemType): VisitorInventoryItemType =>
    visitorInventory?.materials[material.id] ??
    ({ ...material, ecosystemItemId: material.id, quantity: 0, availableQuantity: 0 } as VisitorInventoryItemType);
  const withQuantity = (item: VisitorInventoryItemType, quantity: number) => ({ ...item, quantity, availableQuantity: quantity });

  // XP shown right away for collecting; the server's reply has the confirmed total (and any level-up)
  const previousXp = visitorInventory?.xp ?? 0;
  const xpPatch = (xp: number) => ({ inventory: { xp, level: getLevelFromXp(xp) } });
  const xpNote = (xp: number) => (xp > 0 ? ` +${xp} XP` : "");
  const applyCollectXp = (xpResult: XpResultType) => {
    applyXpResult(dispatch, xpResult);
    if (xpResult?.levelsGained.length) setLevelUp(xpResult);
  };

  // ----- Start button -----
  const handleStart = async (material: InventoryItemType) => {
    const { id, name, displayName } = material;
    if (autoActive || busyIds.has(id) || busyIds.has("all")) return;
    const previousTimer = visitorData?.materialGenerationStartedAt?.[name] ?? null;

    // Start the countdown right away; the server's reply confirms (or corrects) the start time
    patchGame(dispatch, { materialTimers: { [name]: Date.now() + (serverTimeOffset ?? 0) } });
    setBusy(id, true);
    setStatusMessage("");
    setActionError("");
    beginRequest();
    let failed = false;
    try {
      // If this station's collect is still on its way, start once it lands. If it failed, the collect already put the
      // station back to Collect! and showed why, so there's nothing to start.
      const collected = await (collectsInFlight.current[id] ?? true);
      if (!collected) return;

      const { data } = await backendAPI.post("/start-material", { materialId: id });
      patchGame(dispatch, { materialTimers: { [name]: data.generationStartedAt } });
      setStatusMessage(`Started making ${displayName}.`);
    } catch (error) {
      patchGame(dispatch, { materialTimers: { [name]: previousTimer } });
      setActionError(getErrorText(error as ErrorType));
      failed = true;
    } finally {
      setBusy(id, false);
      endRequest(failed);
    }
  };

  // ----- Collect button -----
  const handleCollect = async (material: InventoryItemType) => {
    const { id, name, displayName } = material;
    if (autoActive || busyIds.has(id) || busyIds.has("all") || id in collectsInFlight.current) return;
    const previousTimer = visitorData?.materialGenerationStartedAt?.[name] ?? null;
    const previousItem = ownedItem(material);
    let finishCollect: (collected: boolean) => void = () => undefined;
    collectsInFlight.current[id] = new Promise((resolve) => (finishCollect = resolve));

    // Count it and reset the station right away; the server's reply has the confirmed total
    patchGame(dispatch, {
      materialTimers: { [name]: null },
      materials: { [id]: withQuantity(previousItem, previousItem.quantity + 1) },
      ...xpPatch(previousXp + material.xpReward),
    });
    setStatusMessage("");
    setActionError("");
    beginRequest();
    let failed = false;
    try {
      const { data } = await backendAPI.post("/collect-material", { materialId: id });
      patchGame(dispatch, { materials: { [id]: data.item } });
      applyCollectXp(data.xpResult);
      setStatusMessage(`Collected 1 ${displayName}.${xpNote(material.xpReward)}`);
      finishCollect(true);
    } catch (error) {
      patchGame(dispatch, {
        materialTimers: { [name]: previousTimer },
        materials: { [id]: previousItem },
        ...xpPatch(previousXp),
      });
      setActionError(getErrorText(error as ErrorType));
      finishCollect(false);
      failed = true;
    } finally {
      delete collectsInFlight.current[id];
      endRequest(failed);
    }
  };

  // ----- Collect All button -----
  const handleCollectAll = async () => {
    if (autoActive || busyIds.size > 0) return;
    const ready = stations.filter(({ canCollect }) => canCollect).map(({ material }) => material);
    if (ready.length === 0) return;
    const previous = ready.map((material) => ({
      material,
      timer: visitorData?.materialGenerationStartedAt?.[material.name] ?? null,
      item: ownedItem(material),
    }));

    patchGame(dispatch, {
      materialTimers: Object.fromEntries(ready.map(({ name }) => [name, null])),
      materials: Object.fromEntries(previous.map(({ material, item }) => [material.id, withQuantity(item, item.quantity + 1)])),
      ...xpPatch(previousXp + ready.reduce((total, { xpReward }) => total + xpReward, 0)),
    });
    setBusy("all", true);
    setStatusMessage("");
    setActionError("");
    beginRequest();
    let needsResync = false;
    try {
      const { data } = await backendAPI.post("/collect-all-materials");
      const collected: { [id: string]: VisitorInventoryItemType } = data.collected;
      // Anything the server skipped goes back to how it was for now. It may have been collected somewhere else (another
      // drawer or tab), so the resync below then shows what the server really has.
      const skipped = previous.filter(({ material }) => !collected[material.id]);
      needsResync = skipped.length > 0;
      patchGame(dispatch, {
        materials: { ...Object.fromEntries(skipped.map(({ material, item }) => [material.id, item])), ...collected },
        materialTimers: Object.fromEntries(skipped.map(({ material, timer }) => [material.name, timer])),
      });
      if (data.xpResult) applyCollectXp(data.xpResult);
      else patchGame(dispatch, xpPatch(previousXp));
      const names = Object.values(collected).map(({ displayName, name }) => displayName || name);
      const xpEarned = ready.reduce((total, { id, xpReward }) => total + (collected[id] ? xpReward : 0), 0);
      setStatusMessage(`Collected ${names.join(", ")}.${xpNote(xpEarned)}`);
    } catch (error) {
      patchGame(dispatch, {
        materialTimers: Object.fromEntries(previous.map(({ material, timer }) => [material.name, timer])),
        materials: Object.fromEntries(previous.map(({ material, item }) => [material.id, item])),
        ...xpPatch(previousXp),
      });
      setActionError(getErrorText(error as ErrorType));
      needsResync = true;
    } finally {
      setBusy("all", false);
      endRequest(needsResync);
    }
  };

  // ----- Players without a booth in this world can't use the stations yet -----
  if (!ownsBoothInThisWorld) {
    return (
      <PageContainer isLoading={isLoading}>
        <ClaimBoothFirst
          pageTitle={WORLD_OBJECTS.materials}
          unlocks="The material stations open once you have your own display."
        />
      </PageContainer>
    );
  }

  // ----- The page -----
  return (
    <PageContainer isLoading={isLoading}>
      <div className="tc-workshop">
        <div className="tc-workshop__top">
          <h2 className="tc-sign">{WORLD_OBJECTS.materials}</h2>
          <p className="tc-hint">{autoActive ? "Sit back and watch your stations work!" : "Start a station, wait, then collect!"}</p>
          {autoState && <AutoCollectBanner endsAt={autoState.endsAt} now={now} />}
          <PlayerStats visitorInventory={visitorInventory} />
        </div>

        {/* What the Auto-Collector delivered since the player last looked */}
        {autoCollectAway && !isLoading && <AutoCollectAwayCard summary={autoCollectAway} onDismiss={handleDismissAway} />}

        {allMaterials.length === 0 ? (
          <p className="tc-hint mx-4 mb-6">No materials are set up yet.</p>
        ) : (
          <ul className="tc-floor" aria-label="Material stations">
            {stations.map(({ material, owned, isLocked, isFull, state, secondsRemaining }) => (
              <MaterialStation
                key={material.id}
                material={material}
                state={state}
                secondsRemaining={secondsRemaining}
                isLocked={isLocked}
                isFull={isFull}
                isBusy={false}
                isDisabled={busyIds.has(material.id) || busyIds.has("all")}
                autoState={autoState}
                now={now}
                ownedCount={owned}
                onStart={() => handleStart(material)}
                onCollect={() => handleCollect(material)}
              />
            ))}
          </ul>
        )}

        {nextUnlockLevel !== null && (
          <p className="tc-hint tc-unlock-hint">
            <span aria-hidden="true">🔒</span>
            Reach level {nextUnlockLevel} to unlock {nextUnlockCount} more {nextUnlockCount === 1 ? "material" : "materials"}
          </p>
        )}
      </div>

      <p className="sr-only" role="status">
        {statusMessage}
      </p>

      {materials.length > 0 && (
        <div className="tc-dock">
          <ActionAlert message={actionError} onDismiss={() => setActionError("")} />
          <button
            type="button"
            className="tc-collect-all"
            disabled={readyCount === 0 || busyIds.size > 0}
            onClick={handleCollectAll}
          >
            {autoActive
              ? "Auto-Collecting..."
              : busyIds.has("all")
                ? "Collecting..."
                : readyCount > 0
                  ? `Collect All (${readyCount})`
                  : "Collect All"}
          </button>
          <MaterialsInventoryBar materials={materials} visitorInventory={visitorInventory} />
        </div>
      )}

      {levelUp && (
        <LevelUpModal
          level={levelUp.level}
          bonusTokens={levelUp.levelUpTokens}
          levelsGained={levelUp.levelsGained}
          onClose={() => setLevelUp(null)}
        />
      )}
    </PageContainer>
  );
};

export default Materials;