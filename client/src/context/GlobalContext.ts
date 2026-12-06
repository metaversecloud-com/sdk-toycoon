import { createContext } from "react";
import { ActionType, InitialState } from "./types";
import { initialState } from "./constants";

// Pages read the game state with useContext(GlobalStateContext) and change it through GlobalDispatchContext
// (usually via setGameState, patchGame or setErrorMessage)
export const GlobalStateContext = createContext<InitialState>(initialState);

export const GlobalDispatchContext = createContext<React.Dispatch<ActionType> | null>(null);
