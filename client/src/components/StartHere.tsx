import { ReactNode, useContext, useEffect, useRef, useState } from "react";

// components
import { AbandonBoothButton, TeleportButton } from "@/components";

// context
import { GlobalStateContext } from "@/context/GlobalContext";

// hooks
import { useClaimBooth } from "@/hooks/useClaimBooth";
import { useStartGame } from "@/hooks/useStartGame";

// utils
import { getCarriesOverText, getDecorLaterText, getMaterialIcons, hasBoothOrStarted, WORLD_OBJECTS } from "@/utils";
import { BOOSTERS_UNLOCK_LEVEL, getBoosterForItem, getCraftedToyItem, TOY_RECIPES } from "@shared/constants";

/**
 * The welcome screen on the Main Scene's "Start Here" asset — the first thing a new player sees.
 * New players learn the loop step by step (each step names the in-world object to walk to) and claim a display.
 * In worlds with the world's allowPlayWithoutBooth: true they can press Start and play without a display; if the
 * world has displays, they can still claim one (now, or later when one opens up) and keep all their progress.
 * Once they have a display (or pressed Start), each step gets a button that teleports them to that step's station.
 * Below the steps, a Boosters card shows what comes next: grayed out and locked until BOOSTERS_UNLOCK_LEVEL, then it
 * gets its own Go to button like the steps.
 */
export const StartHere = () => {
  const {
    availableBoothCount = 0,
    allowPlayWithoutBooth,
    boothCount = 0,
    ecosystemBoosters,
    ecosystemMaterials,
    ecosystemToys,
    hasStartedInThisWorld,
    ownsBoothInThisWorld,
    visitorInventory,
  } = useContext(GlobalStateContext);
  const { claimBooth, claimResult, isClaiming } = useClaimBooth();
  const { isStarting, justStarted, startGame } = useStartGame();
  const resultRef = useRef<HTMLHeadingElement>(null);
  const startResultRef = useRef<HTMLHeadingElement>(null);
  const [hasAbandoned, setHasAbandoned] = useState(false);
  const canUseStations = hasBoothOrStarted({ allowPlayWithoutBooth, hasStartedInThisWorld, ownsBoothInThisWorld });
  // Playing without a display: Start is offered, plus claiming one if this world has displays
  const playsWithoutBooth = !!allowPlayWithoutBooth && !ownsBoothInThisWorld;
  const worldHasBooths = boothCount > 0;

  // The claim/abandon/start buttons disappear once used, so move focus to the result instead of stranding keyboard users
  useEffect(() => {
    if (justStarted) startResultRef.current?.focus();
  }, [justStarted]);
  useEffect(() => {
    if (claimResult || hasAbandoned) resultRef.current?.focus();
  }, [claimResult, hasAbandoned]);

  // The same art the game uses (ecosystem item images); emoji only where there's no item or it has no image yet
  const woodIcon = getMaterialIcons(ecosystemMaterials).Wood;
  const firstToy = TOY_RECIPES[0];
  const firstToyIcon = getCraftedToyItem(firstToy, Object.values(ecosystemToys || {}))?.icon;
  const howItWorks: {
    art: ReactNode;
    title: string;
    text: string;
    station: "materials" | "assembly" | "cashier" | "shop";
  }[] = [
    {
      station: "materials",
      art: woodIcon ? <img src={woodIcon} alt="" /> : "🪵",
      title: "Collect materials",
      text: `Go to the ${WORLD_OBJECTS.materials}. Press Start, wait for the timer, then Collect.`,
    },
    {
      station: "assembly",
      art: firstToyIcon ? <img src={firstToyIcon} alt="" /> : "🐴",
      title: "Craft toys",
      text: `Take your materials to ${WORLD_OBJECTS.assembly} and craft a ${firstToy.displayName}.`,
    },
    {
      station: "cashier",
      art: "🪙",
      title: "Sell toys",
      text: `Sell toys you've crafted at the ${WORLD_OBJECTS.cashier} for Toy Tokens. Every step earns XP!`,
    },
    {
      station: "shop",
      art: "🛍️",
      title: "Go shopping",
      text: playsWithoutBooth
        ? `Buy rugs, lights, and toys at ${WORLD_OBJECTS.shop} to set out ${getDecorLaterText(worldHasBooths)}.`
        : `Buy rugs, lights, and toys at ${WORLD_OBJECTS.shop}, then set them out on your display.`,
    },
  ];
  const hasStarted = (visitorInventory?.xp ?? 0) > 0;

  // Boosters: the Auto-Collector's picture if its ecosystem item has one
  const boostersLocked = (visitorInventory?.level ?? 1) < BOOSTERS_UNLOCK_LEVEL;
  const boosterIcon = Object.values(ecosystemBoosters || {}).find(
    (item) => getBoosterForItem(item)?.id === "auto_collect",
  )?.icon;

  const nextStepText = hasStarted
    ? "Jump to any station with the buttons above."
    : `Start with step 1: go to the ${WORLD_OBJECTS.materials} and collect Wood and Fabric for your first ${firstToy.displayName}.`;

  // Playing without a display: the Start button, then a welcome once started
  const renderStartPanel = () => {
    if (hasStartedInThisWorld) {
      return (
        <div className="tc-panel" role="status">
          <h3 ref={startResultRef} tabIndex={-1} className="tc-panel__title">
            {justStarted ? "🎉 You're all set!" : "Welcome back!"}
          </h3>
          <p className="p2">{nextStepText}</p>
          <p className="p3 tc-muted">{getCarriesOverText(worldHasBooths)}</p>
        </div>
      );
    }

    return (
      <div className="tc-panel">
        <button type="button" className="tc-cta" disabled={isStarting} onClick={startGame}>
          {isStarting ? "Starting..." : "Start"}
        </button>
        <p className="p3 tc-muted">
          {worldHasBooths ? "Start playing now, no display needed. " : "No display needed in this world. "}
          {getCarriesOverText(worldHasBooths)}
        </p>
      </div>
    );
  };

  // Playing without a display in a world that has displays: claim one now if any are open, or later when one opens up
  const renderOptionalClaimPanel = () => {
    const hasOpenBooths = availableBoothCount > 0;
    return (
      <section className="tc-panel" aria-labelledby="tc-claim-later-title">
        {hasAbandoned && (
          <div role="status">
            <h3 ref={resultRef} tabIndex={-1} className="tc-panel__title">
              You gave up your display
            </h3>
            <p className="p2">Your toys and materials are still yours. Claim a new display whenever you're ready.</p>
          </div>
        )}
        {claimResult === "allBoothsTaken" && (
          <p ref={resultRef} tabIndex={-1} className="p2" role="status">
            Someone just took the last open display. We've let the world admin know.
          </p>
        )}
        <h3 id="tc-claim-later-title" className="tc-panel__title">
          Want your own display?
        </h3>
        <p className="tc-pill">
          <span aria-hidden="true">🎪 </span>
          {availableBoothCount === 1 ? "1 display open" : `${availableBoothCount} displays open`}
        </p>
        {hasOpenBooths ? (
          <button
            type="button"
            className="tc-cta"
            disabled={isClaiming}
            onClick={() => claimBooth({ teleportAfterClaim: true })}
          >
            {isClaiming ? "Claiming..." : "Claim my display"}
          </button>
        ) : (
          <p className="p2">
            All displays are taken right now. Keep playing, and check back here: you can claim one as soon as it opens
            up.
          </p>
        )}
        <p className="p3 tc-muted">
          Your display is where you show off your toys at the craft fair. One per player in each world — it's yours to
          keep and decorate.
        </p>
      </section>
    );
  };

  const renderAction = () => {
    // allowPlayWithoutBooth: Start replaces the claim requirement; claiming stays available where there are displays
    if (playsWithoutBooth) {
      return (
        <>
          {renderStartPanel()}
          {worldHasBooths && renderOptionalClaimPanel()}
        </>
      );
    }

    if (claimResult === "allBoothsTaken") {
      return (
        <div className="tc-panel" role="status">
          <h3 ref={resultRef} tabIndex={-1} className="tc-panel__title">
            All displays are taken
          </h3>
          <p className="p2">
            Every display in this world is claimed right now. We've let the world admin know — check back soon!
          </p>
        </div>
      );
    }

    if (ownsBoothInThisWorld) {
      const justClaimed = claimResult === "claimed";
      return (
        <div className="tc-panel" role="status">
          <h3 ref={resultRef} tabIndex={-1} className="tc-panel__title">
            {justClaimed ? "🎉 Your display is ready!" : "Welcome back!"}
          </h3>
          <p className="p2">{nextStepText}</p>
          <TeleportButton destination="my-booth" className="btn btn-outline">
            Go to my display
          </TeleportButton>
          {!justClaimed && <AbandonBoothButton onAbandoned={() => setHasAbandoned(true)} />}
        </div>
      );
    }

    const hasOpenBooths = availableBoothCount > 0;
    return (
      <div className="tc-panel">
        {hasAbandoned && (
          <div role="status">
            <h3 ref={resultRef} tabIndex={-1} className="tc-panel__title">
              You gave up your display
            </h3>
            <p className="p2">Your toys and materials are still yours. Claim a new display whenever you're ready.</p>
          </div>
        )}
        <p className="tc-pill">
          <span aria-hidden="true">🎪 </span>
          {availableBoothCount === 1 ? "1 display open" : `${availableBoothCount} displays open`}
        </p>
        <button
          type="button"
          className="tc-cta"
          disabled={isClaiming || !hasOpenBooths}
          onClick={() => claimBooth({ teleportAfterClaim: true })}
        >
          {isClaiming ? "Claiming..." : hasOpenBooths ? "Claim my display" : "No displays open"}
        </button>
        <p className="p3 tc-muted">
          Your display is where you show off your toys at the craft fair. One per player in each world — it's yours to
          keep and decorate.
        </p>
      </div>
    );
  };

  return (
    <div className="tc-workshop">
      <div className="tc-workshop__top">
        <h2 className="tc-sign">Toycoon</h2>
        <p className="tc-hint">Run your own toy workshop!</p>
      </div>

      <div className="tc-welcome">
        <section aria-labelledby="tc-how-it-works">
          <h3 id="tc-how-it-works" className="tc-section-title">
            How it works
          </h3>
          <ol className="tc-steps">
            {howItWorks.map(({ art, station, title, text }, index) => (
              <li key={title} className="tc-step">
                <span className="tc-step__number" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="tc-step__art" aria-hidden="true">
                  {art}
                </span>
                <span className="tc-step__title">{title}</span>
                <span className="tc-step__text">{text}</span>
                {/* Stations open once you have a display (or pressed Start), so new players see the steps and the button */}
                {canUseStations && (
                  <TeleportButton destination={station} className="tc-step__go">
                    Go to {station === "assembly" || station === "shop" ? "" : "the "}
                    {WORLD_OBJECTS[station]}
                  </TeleportButton>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section
          aria-labelledby="tc-boosters-title"
          className={`tc-step tc-boosters-card${boostersLocked ? " tc-boosters-card--locked" : ""}`}
        >
          <span className="tc-step__art" aria-hidden="true">
            {boosterIcon ? <img src={boosterIcon} alt="" /> : "⚡"}
          </span>
          <h3 id="tc-boosters-title" className="tc-step__title">
            Boosters
          </h3>
          <p className="tc-step__text">
            Spend Toy Tokens on boosters that speed up your stations, collect materials for you, or finish crafts
            instantly.
          </p>
          {boostersLocked ? (
            <button type="button" className="tc-step__go tc-step__go--locked" disabled>
              <span aria-hidden="true">🔒 </span>Unlocks at level {BOOSTERS_UNLOCK_LEVEL}
            </button>
          ) : (
            canUseStations && (
              <TeleportButton destination="boosters" className="tc-step__go">
                Go to {WORLD_OBJECTS.boosters}
              </TeleportButton>
            )
          )}
        </section>

        {renderAction()}
      </div>
    </div>
  );
};

export default StartHere;
