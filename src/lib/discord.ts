import type { CategorySlug } from "./categories";
import { getCategory } from "./categories";
import { formatSubmission } from "./format";
import { SITE_URL } from "./links";

interface SubmissionNotification {
  readonly category: CategorySlug;
  readonly endsStreak: boolean;
  readonly numRuns: number;
  readonly username: string;
}

/**
 * Tells the Discord server that a submission is waiting for review. This never throws, since the
 * submission is already saved. It does nothing if the webhook is not configured.
 */
export async function notifySubmission({
  category,
  endsStreak,
  numRuns,
  username,
}: SubmissionNotification): Promise<void> {
  const webhookURL = process.env["DISCORD_REVIEW_WEBHOOK_URL"] ?? "";
  if (webhookURL === "") {
    return;
  }

  // Underscores are the only Markdown characters that usernames can have.
  const name = username.replaceAll("_", String.raw`\_`);
  const { character } = getCategory(category);
  const summary = formatSubmission(numRuns, endsStreak);

  try {
    const response = await fetch(webhookURL, {
      body: JSON.stringify({
        allowed_mentions: {
          parse: [],
        },
        // The angle brackets prevent Discord from showing a preview of the website.
        content: `**${name}** made a submission for ${character}: ${summary}. It is waiting for [review](<${SITE_URL}/review>).`,
      }),
      headers: {
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error("Discord rejected the notification:", response.status);
    }
  } catch (error) {
    console.error("Failed to notify Discord:", error);
  }
}
