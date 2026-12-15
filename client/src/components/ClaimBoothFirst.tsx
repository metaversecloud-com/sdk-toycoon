import { useContext } from "react";

// components
import { TeleportButton } from "@/components";

// context
import { GlobalStateContext } from "@/context/GlobalContext";

// utils
import { getCarriesOverText, WORLD_OBJECTS } from "@/utils";

/**
 * Shown on gameplay pages (Materials, Workshop, …) to players who can't use them yet: in most worlds that's players
 * who haven't claimed a display here; in worlds with Start Here's allowPlayWithoutBooth: true it's players who haven't
 * pressed Start (or claimed one of the world's displays, if it has any). The server enforces the same rule, so this is
 * just the friendly version.
 * whatOpens is the start of the sentence, e.g. "The Cashier opens".
 */
export const ClaimBoothFirst = ({ pageTitle, whatOpens }: { pageTitle: string; whatOpens: string }) => {
  const { allowPlayWithoutBooth, boothCount = 0 } = useContext(GlobalStateContext);
  const worldHasBooths = boothCount > 0;

  const renderMessage = () => {
    if (!allowPlayWithoutBooth) {
      return (
        <p className="p2">
          {whatOpens} once you have your own display. Head to the {WORLD_OBJECTS.start} to claim one — it's free!
        </p>
      );
    }
    return (
      <>
        <p className="p2">
          {worldHasBooths
            ? `${whatOpens} once you press Start or claim a display at the ${WORLD_OBJECTS.start}.`
            : `${whatOpens} once you press Start at the ${WORLD_OBJECTS.start}. No display needed in this world!`}
        </p>
        <p className="p3 tc-muted">{getCarriesOverText(worldHasBooths)}</p>
      </>
    );
  };

  return (
    <div className="tc-workshop">
      <div className="tc-workshop__top">
        <h2 className="tc-sign">{pageTitle}</h2>
      </div>
      <div className="tc-welcome">
        <div className="tc-panel">
          <h3 className="tc-panel__title">
            <span aria-hidden="true">🔒 </span>
            {allowPlayWithoutBooth ? "Press Start first" : "Claim a display first"}
          </h3>
          {renderMessage()}
          <TeleportButton destination="main-scene" className="tc-cta">
            Go to the {WORLD_OBJECTS.start}
          </TeleportButton>
        </div>
      </div>
    </div>
  );
};

export default ClaimBoothFirst;
