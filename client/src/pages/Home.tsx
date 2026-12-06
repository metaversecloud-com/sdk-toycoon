import { useContext, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

// components
import { BoothView, Leaderboard, PageContainer, SHOW_LEADERBOARD, StartHere } from "@/components";

// context
import { GlobalDispatchContext, GlobalStateContext } from "@/context/GlobalContext";
import { ErrorType } from "@/context/types";

// utils
import { backendAPI, setErrorMessage, setGameState } from "@/utils";

/**
 * The iframe page for a booth key asset or the Start Here sign. A booth shows that display (plus the
 * leaderboard when it's turned on); anything else, like the Start Here sign, shows the how-to-play screen.
 */
export const Home = () => {
  const dispatch = useContext(GlobalDispatchContext);
  const { hasInteractiveParams, targetBooth } = useContext(GlobalStateContext);

  const [isLoading, setIsLoading] = useState(true);

  // Lets Topia bust the server's ecosystem inventory cache when new items are uploaded
  const [searchParams] = useSearchParams();
  const forceRefreshInventory = searchParams.get("forceRefreshInventory") === "true";

  // Load game state once Topia's interactive params are ready. The server works out targetBooth from the clicked asset.
  useEffect(() => {
    if (hasInteractiveParams) {
      backendAPI
        .get("/game-state", { params: { forceRefreshInventory, page: "home" } })
        .then((response) => {
          setGameState(dispatch, response.data);
        })
        .catch((error) => setErrorMessage(dispatch, error as ErrorType))
        .finally(() => setIsLoading(false));
    }
  }, [hasInteractiveParams]);

  return (
    <PageContainer isLoading={isLoading}>
      {targetBooth ? (
        <div className="grid gap-6">
          <BoothView booth={targetBooth} />
          {SHOW_LEADERBOARD && <Leaderboard />}
        </div>
      ) : (
        <StartHere />
      )}
    </PageContainer>
  );
};

export default Home;
