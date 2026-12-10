import { useContext } from "react";

// components
import { BoothView, Leaderboard, PageContainer, SHOW_LEADERBOARD, StartHere } from "@/components";

// context
import { GlobalStateContext } from "@/context/GlobalContext";

// hooks
import { useGameState } from "@/hooks/useGameState";

/**
 * The iframe page for a booth key asset or the Start Here sign. A booth shows that display (plus the
 * leaderboard when it's turned on); anything else, like the Start Here sign, shows the how-to-play screen.
 */
export const Home = () => {
  const { targetBooth } = useContext(GlobalStateContext);
  // The server works out targetBooth from the clicked asset
  const { isLoading } = useGameState("home");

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
