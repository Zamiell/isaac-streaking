/** Formats a date like "2026-01-31". */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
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
