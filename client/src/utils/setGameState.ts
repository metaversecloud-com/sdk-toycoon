import { ActionType, SET_GAME_STATE } from "@/context/types";
import { Dispatch } from "react";

// Replaces the game state with a GET /game-state response (and clears any error); see the SET_GAME_STATE reducer case
export const setGameState = (dispatch: Dispatch<ActionType> | null, gameState: object) => {
  if (!dispatch) return;

  dispatch({
    type: SET_GAME_STATE,
    payload: { ...gameState, error: "" },
  });
};
