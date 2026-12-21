import { DroppedAssetInterface } from "@rtsdk/topia";
import { BOOTH_ACTIVITY_WRITE_INTERVAL_MS } from "../../constants.js";
import { Credentials } from "../../types/index.js";
import { errorHandler } from "../errorHandler.js";
import { DroppedAsset } from "../topiaInit.js";

// When this server last refreshed each booth's activity timestamp, by key asset id
const lastWrittenAt = new Map<string, number>();

/**
 * Records that the owner used the app, for the booth's 14-day inactivity check. Writes at most every
 * BOOTH_ACTIVITY_WRITE_INTERVAL_MS per booth: pass the booth's stored lastInteractionTimestamp when it's already been
 * read; otherwise this server's own last write is used. Not meant to be awaited; never throws.
 */
export const markBoothActive = ({
  boothAsset,
  credentials,
  keyAssetId,
  storedTimestamp,
}: {
  boothAsset?: DroppedAssetInterface | null;
  credentials: Credentials;
  keyAssetId: string;
  storedTimestamp?: number;
}) => {
  const now = Date.now();
  const last = Math.max(storedTimestamp ?? 0, lastWrittenAt.get(keyAssetId) ?? 0);
  if (now - last < BOOTH_ACTIVITY_WRITE_INTERVAL_MS) return;

  lastWrittenAt.set(keyAssetId, now);
  const asset =
    boothAsset ||
    DroppedAsset.create(keyAssetId, credentials.urlSlug, { credentials: { ...credentials, assetId: keyAssetId } });
  asset.updateDataObject({ lastInteractionTimestamp: now }, {}).catch((error: any) => {
    lastWrittenAt.delete(keyAssetId);
    errorHandler({ error, functionName: "markBoothActive", message: "Error updating booth lastInteractionTimestamp" });
  });
};
