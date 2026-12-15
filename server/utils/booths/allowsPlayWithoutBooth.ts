import { WorldDataObjectType } from "@shared/types/BoothTypes.js";

/**
 * Whether players can play in this world without their own display: allowPlayWithoutBooth === true on the World data
 * object (set by hand) lets players press Start on any Start Here sign instead of claiming a display. Anything else
 * (missing, false) keeps displays required. Pass the World data object getBoothIndex already read.
 */
export const allowsPlayWithoutBooth = (worldData?: Partial<WorldDataObjectType> | null) =>
  worldData?.allowPlayWithoutBooth === true;
