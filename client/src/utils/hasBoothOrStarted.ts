import { InitialState } from "@/context/types";

/**
 * Whether the gameplay stations are open to this player: they own a display here, or this world is played without
 * displays (Start Here's allowPlayWithoutBooth: true) and they pressed Start. The server enforces the same rule
 * (requireBoothOrStart). While game state is still loading, allowPlayWithoutBooth is unknown and displays count as required.
 */
export const hasBoothOrStarted = ({
  allowPlayWithoutBooth,
  hasStartedInThisWorld,
  ownsBoothInThisWorld,
}: Pick<InitialState, "allowPlayWithoutBooth" | "hasStartedInThisWorld" | "ownsBoothInThisWorld">) =>
  !!ownsBoothInThisWorld || (!!allowPlayWithoutBooth && !!hasStartedInThisWorld);
