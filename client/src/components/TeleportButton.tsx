import { ReactNode, useContext, useState } from "react";

// context
import { GlobalDispatchContext } from "@/context/GlobalContext";
import { ErrorType } from "@/context/types";

// utils
import { backendAPI, setErrorMessage } from "@/utils";

/**
 * Button that asks the server to teleport the player (to their booth, the main scene, or a station).
 * Shows "Teleporting..." while the request runs; the move itself happens in Topia, not in this iframe.
 * Each destination maps to a server route: POST /teleport/<destination>.
 */
export const TeleportButton = ({
  children,
  className = "btn",
  destination,
}: {
  children: ReactNode;
  className?: string;
  destination: "my-booth" | "main-scene" | "materials" | "assembly" | "cashier" | "shop" | "boosters";
}) => {
  const dispatch = useContext(GlobalDispatchContext);
  const [isTeleporting, setIsTeleporting] = useState(false);

  const handleTeleport = () => {
    setIsTeleporting(true);
    setErrorMessage(dispatch, "");

    backendAPI
      .post(`/teleport/${destination}`)
      .catch((error) => setErrorMessage(dispatch, error as ErrorType))
      .finally(() => setIsTeleporting(false));
  };

  return (
    <button type="button" className={className} disabled={isTeleporting} onClick={handleTeleport}>
      {isTeleporting ? "Teleporting..." : children}
    </button>
  );
};

export default TeleportButton;
