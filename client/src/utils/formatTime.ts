// Formats a countdown for timer displays: 75 → "1:15", 9 → "0:09"
export const formatTime = (totalSeconds: number) =>
  `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, "0")}`;
