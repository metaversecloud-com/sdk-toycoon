import { AnalyticType, VisitorInterface } from "@rtsdk/topia";
import { Credentials } from "../types/index.js";
import { errorHandler } from "./errorHandler.js";

// One analytics event: its name and, optionally, how much to add (default 1)
export type AnalyticsEventType = { name: string; incrementBy?: number };

/**
 * Turns events into the SDK's analytics entries. Every event carries the player's profile id and the world's URL slug,
 * and uses the profile id as its unique key, so the dashboard shows a total and a count of distinct players (see the
 * Toycoon Analytics doc). Pass the result as the `analytics` option of a data-object write the action already makes,
 * so the events cost no extra request.
 */
export const toAnalytics = ({ profileId, urlSlug }: Credentials, events: AnalyticsEventType[]): AnalyticType[] =>
  events.map(({ name, incrementBy }) => ({
    analyticName: name,
    profileId,
    urlSlug,
    uniqueKey: profileId,
    ...(incrementBy !== undefined && { incrementBy }),
  }));

/**
 * Sends analytics events on their own, with no data change. Only for actions that make no other visitor write (e.g. a
 * teleport); otherwise attach the events to that write with toAnalytics. Never throws and isn't meant to be awaited:
 * analytics must not slow down or fail what the player did.
 */
export const trackAnalytics = ({
  credentials,
  events,
  visitor,
}: {
  credentials: Credentials;
  events: AnalyticsEventType[];
  visitor: VisitorInterface;
}) => {
  if (events.length === 0) return Promise.resolve();

  return visitor.updateDataObject({}, { analytics: toAnalytics(credentials, events) }).catch((error: any) =>
    errorHandler({
      error,
      functionName: "trackAnalytics",
      message: `Error tracking ${events.map(({ name }) => name).join(", ")}`,
    }),
  );
};
