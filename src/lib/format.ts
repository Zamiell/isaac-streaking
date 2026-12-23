export const STATUS_TEXT = {
  alive: "Alive",
  dead: "Dead",
  dropped: "Dropped",
  on_pause: "On pause",
  unknown: "Unknown",
} as const;

/** Formats a date like "2026-01-31". */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const relativeTimeFormat = new Intl.RelativeTimeFormat("en");

/** For example: "2 hours ago" */
export function formatTimeAgo(date: Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) {
    return "just now";
  }

  if (minutes < 60) {
    return relativeTimeFormat.format(-minutes, "minute");
  }

  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? relativeTimeFormat.format(-hours, "hour")
    : relativeTimeFormat.format(-Math.floor(hours / 24), "day");
}

export function formatWins(length: number): string {
  return `${length} ${length === 1 ? "win" : "wins"}`;
}

/** For example: "12 wins (up from 9), streak over" */
export function formatSubmission(
  length: number,
  endsStreak: boolean,
  previousLength: number | null = null,
): string {
  const wins =
    previousLength === null || previousLength === length
      ? formatWins(length)
      : `${formatWins(length)} (up from ${previousLength})`;
  return endsStreak ? `${wins}, streak over` : wins;
}
