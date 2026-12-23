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

/** For example: "3 wins, streak over" */
export function formatSubmission(
  numRuns: number,
  endsStreak: boolean,
  importedLength: number | null = null,
): string {
  const parts = [`${numRuns} ${numRuns === 1 ? "win" : "wins"}`];

  if (importedLength !== null) {
    parts.push(`continuing a streak of ${importedLength} from the spreadsheet`);
  }

  if (endsStreak) {
    parts.push("streak over");
  }

  return parts.join(", ");
}
