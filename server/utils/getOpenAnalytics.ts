import { TargetBoothType } from "@shared/types/BoothTypes.js";
import { AnalyticsEventType } from "./trackAnalytics.js";

// The pages that report an app open (each page sends its name with /game-state). A refresh inside an open page, e.g.
// after an admin action, sends none and isn't counted.
const PAGE_VIEWS: { [page: string]: string } = {
  materials: "pageViews-materials",
  workshop: "pageViews-workshop",
  sell: "pageViews-cashier",
  decorations: "pageViews-decorations",
  trophy: "pageViews-trophy",
  boosters: "pageViews-boosters",
};

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

/**
 * The analytics for opening the app: the open itself, what was opened (a station page, the trophy, or a claimed
 * display — your own or someone else's; the Start Here screen when not at a display), and on a player's first open of
 * a day, whether it's their first day, a return, and which return week it falls in. Days are UTC dates ("YYYY-MM-DD").
 */
export const getOpenAnalytics = ({
  daysPlayed = {},
  page,
  targetBooth,
  today,
}: {
  daysPlayed?: { [day: string]: boolean };
  page?: string;
  targetBooth: TargetBoothType | null;
  today: string;
}): AnalyticsEventType[] => {
  if (!page) return [];

  const events: AnalyticsEventType[] = [{ name: "appOpens" }];

  if (page === "home") {
    if (!targetBooth) events.push({ name: "pageViews-startHere" });
    else if (targetBooth.isClaimed)
      events.push({ name: targetBooth.isOwnedByVisitor ? "displayViews-own" : "displayViews-other" });
  } else if (PAGE_VIEWS[page]) {
    events.push({ name: PAGE_VIEWS[page] });
    // The trophy opens on its Leaderboard tab
    if (page === "trophy") events.push({ name: "trophyTabViews-leaderboard" });
  }

  if (!daysPlayed[today]) {
    const days = Object.keys(daysPlayed).sort();
    if (days.length === 0) {
      events.push({ name: "firstDayPlays" });
    } else {
      events.push({ name: "returnDayPlays" });
      if (daysBetween(days.at(-1)!, today) === 1) events.push({ name: "nextDayReturns" });
      // Return week since the first day, matching the Monster Mash goals: week 1 = 7–13 days after the first open,
      // week 2 = 14–20, and so on with no upper limit
      const week = Math.floor(daysBetween(days[0], today) / 7);
      if (week >= 1) events.push({ name: `weekReturns-${week}` });
    }
  }

  return events;
};
