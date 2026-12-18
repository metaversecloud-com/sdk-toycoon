import { WorldDataObjectType } from "@shared/types/BoothTypes.js";
import { Credentials } from "../../types/index.js";
import { errorHandler } from "../errorHandler.js";

/**
 * Records a player who wanted a display but every one in the world was taken: bumps the all-displays-full alert admins
 * see in the admin view. Called when a claim finds no open display, and when a player presses Start in a world that
 * has displays (allowPlayWithoutBooth) but none open. Best-effort: never throws.
 */
export const flagBoothsFull = async ({
  credentials,
  world,
  worldData,
}: {
  credentials: Credentials;
  world: any;
  worldData: WorldDataObjectType | null;
}) => {
  const { profileId, urlSlug } = credentials;
  // TODO: delivery mechanism for this alert is still TBD with the team — for now it's a flag shown in the admin view
  await world
    .updateDataObject(
      {
        boothsFullAlert: {
          lastTriggeredAt: Date.now(),
          turnedAwayCount: (worldData?.boothsFullAlert?.turnedAwayCount || 0) + 1,
        },
      },
      { analytics: [{ analyticName: "boothClaimsTurnedAway", profileId, urlSlug, uniqueKey: profileId }] },
    )
    .catch((error: any) =>
      errorHandler({ error, functionName: "flagBoothsFull", message: "Error flagging all-booths-taken alert" }),
    );
};
