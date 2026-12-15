import { Request, Response } from "express";
import {
  errorHandler,
  findNearestAsset,
  getBaseUrl,
  getCredentials,
  getVisitorInstance,
  teleportVisitorToAsset,
  trackAnalytics,
} from "@utils/index.js";
import { STATIONS, StationType } from "../constants.js";

/**
 * Sends the visitor to the nearest copy of a station (Materials Box, Toy Assembly, Cashier, Shop, Boosters) and opens
 * that station's page, so each step on the Start Here sign can take players straight to where they do it
 */
export const handleTeleportToStation = async (req: Request, res: Response) => {
  try {
    const credentials = getCredentials(req.query);
    const station = STATIONS[req.params.station as StationType];
    if (!station) throw "Unknown station";

    // Teleporting doesn't need the visitor's data object, only their position (read by findNearestAsset)
    const visitor = await getVisitorInstance(credentials);
    const stationAsset = await findNearestAsset({ credentials, uniqueNames: station.uniqueNames, visitor });

    if (!stationAsset) throw `No "${station.uniqueNames.join('" or "')}" asset found in this world.`;

    await teleportVisitorToAsset({
      baseUrl: getBaseUrl(req.hostname),
      credentials,
      droppedAsset: stationAsset,
      path: station.path,
      title: station.title,
      visitor,
    });

    trackAnalytics({ credentials, events: [{ name: `teleport-${req.params.station}` }], visitor });

    return res.json({ success: true });
  } catch (error) {
    return errorHandler({
      error,
      functionName: "handleTeleportToStation",
      message: "Error teleporting to station",
      req,
      res,
    });
  }
};
