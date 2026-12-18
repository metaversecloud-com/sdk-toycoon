import { useContext } from "react";

// context
import { GlobalStateContext } from "@/context/GlobalContext";

// types
import { LeaderboardEntryType } from "@shared/types/LeaderboardTypes";

/**
 * The viewer's own level, XP, and toys crafted, in its own panel above Top Players. Read from their game state, so it's
 * up to date even if they aren't on the board. Their rank shows only when they're one of the players the leaderboard
 * keeps (the top 100), which can be below the 25 listed.
 */
export const MyStats = ({ myEntry }: { myEntry: LeaderboardEntryType | null }) => {
  const { visitorData, visitorInventory } = useContext(GlobalStateContext);

  const rows = [
    ...(myEntry ? [{ label: "Rank", value: `#${myEntry.rank}` }] : []),
    { label: "Level", value: (visitorInventory?.level || 1).toLocaleString() },
    { label: "Experience Points", value: (visitorInventory?.xp || 0).toLocaleString() },
    { label: "Toys crafted", value: (visitorData?.totalToysCrafted || 0).toLocaleString() },
  ];

  return (
    <section className="tc-panel tc-panel--list tc-my-stats" aria-labelledby="tc-my-stats">
      <h3 id="tc-my-stats" className="tc-admin-section__title">
        My Stats
      </h3>
      <dl className="tc-booth-stats">
        {rows.map(({ label, value }) => (
          <div key={label} className="tc-booth-stats__row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default MyStats;
