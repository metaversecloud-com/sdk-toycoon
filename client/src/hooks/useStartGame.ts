import { useContext, useState } from "react";

// context
import { GlobalDispatchContext } from "@/context/GlobalContext";
import { ErrorType } from "@/context/types";

// utils
import { backendAPI, setErrorMessage, setGameState } from "@/utils";

/**
 * The Start button on the Start Here sign in worlds played without displays (Start Here's allowPlayWithoutBooth: true).
 * Marks this world as started, then refreshes game state so the stations open.
 */
export const useStartGame = () => {
  const dispatch = useContext(GlobalDispatchContext);

  const [isStarting, setIsStarting] = useState(false);
  const [justStarted, setJustStarted] = useState(false);

  const startGame = async () => {
    setIsStarting(true);
    setErrorMessage(dispatch, "");

    try {
      await backendAPI.post("/start-game");
      const { data: gameState } = await backendAPI.get("/game-state");
      setGameState(dispatch, gameState);
      setJustStarted(true);
    } catch (error) {
      setErrorMessage(dispatch, error as ErrorType);
    } finally {
      setIsStarting(false);
    }
  };

  return { isStarting, justStarted, startGame };
};

export default useStartGame;
