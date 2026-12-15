import { Credentials } from "../../types/index.js";
import { errorHandler } from "../errorHandler.js";
import { getLeaderboardAsset } from "../leaderboard/getLeaderboardAsset.js";

/**
 * Whether players can play in this world without their own display. Set by an admin on the Start Here asset's
 * (toycoon_start) data object: allowPlayWithoutBooth === true lets players press Start on the Start Here sign instead
 * of claiming a display. Anything else (missing, false) keeps displays required.
 * If the Start Here asset can't be read, displays stay required.
 */
export const allowsPlayWithoutBooth = async (credentials: Credentials): Promise<boolean> => {
  try {
    const startAsset = await getLeaderboardAsset(credentials);
    return startAsset.dataObject?.allowPlayWithoutBooth === true;
  } catch (error) {
    errorHandler({
      error,
      functionName: "allowsPlayWithoutBooth",
      message: "Error reading allowPlayWithoutBooth from Start Here",
    });
    return false;
  }
};
