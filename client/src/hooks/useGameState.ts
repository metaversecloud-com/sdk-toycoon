import { useContext, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { GlobalDispatchContext, GlobalStateContext } from "@/context/GlobalContext";
import { ErrorType } from "@/context/types";
import { backendAPI, setErrorMessage, setGameState } from "@/utils";

/**
 * Loads GET /game-state once the page opens (as soon as Topia's interactive params are ready) and puts it in the global
 * state. `page` names the page for the open analytics (leave it out for a page that isn't counted as an app open).
 * Returns isLoading for the first load, and refresh() to reload after an action; refreshes aren't counted as opens.
 * ?forceRefreshInventory=true in the URL lets Topia bust the server's ecosystem item cache after new items are uploaded.
 */
export const useGameState = (page?: string) => {
  const dispatch = useContext(GlobalDispatchContext);
  const { hasInteractiveParams } = useContext(GlobalStateContext);
  const [searchParams] = useSearchParams();
  const forceRefreshInventory = searchParams.get("forceRefreshInventory") === "true";
  const [isLoading, setIsLoading] = useState(true);

  const load = async (isOpening: boolean) => {
    const { data } = await backendAPI.get("/game-state", {
      params: { forceRefreshInventory, page: isOpening ? page : undefined },
    });
    setGameState(dispatch, data);
  };

  useEffect(() => {
    if (!hasInteractiveParams) return;
    load(true)
      .catch((error) => setErrorMessage(dispatch, error as ErrorType))
      .finally(() => setIsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasInteractiveParams, dispatch]);

  return { isLoading, refresh: () => load(false) };
};
