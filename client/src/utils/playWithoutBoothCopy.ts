/**
 * Wording for players without a display in worlds with Start Here's allowPlayWithoutBooth: true. It differs between a
 * world with no displays at all and one whose displays can be claimed (possibly all taken right now).
 */

// Progress isn't lost without a display: it travels with the player
export const getCarriesOverText = (worldHasBooths: boolean) =>
  worldHasBooths
    ? "Everything you earn (toys, materials, Toy Tokens, XP, and decorations) stays with you, so you can claim a " +
      "display whenever one opens up and pick up right where you left off."
    : "Everything you earn here (toys, materials, Toy Tokens, XP, and decorations) stays with you, so you can use it " +
      "in any Toycoon world with displays.";

// Where decorations bought without a display end up
export const getDecorLaterText = (worldHasBooths: boolean) =>
  worldHasBooths ? "once you claim a display" : "on your display in any Toycoon world with displays";
