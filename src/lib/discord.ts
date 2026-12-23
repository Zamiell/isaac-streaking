import type { CategorySlug } from "./categories";
import { getCategory } from "./categories";
import { formatSubmission } from "./format";
import { SITE_URL } from "./links";

interface SubmissionInfo {
  readonly category: CategorySlug;
  readonly endsStreak: boolean;
  readonly length: number;
  readonly username: string;
}

/** The angle brackets prevent Discord from showing a preview of the website. */
const REVIEW_URL = `<${SITE_URL}/review>`;

/** Tells the Discord server that a submission is waiting for review. */
export async function notifySubmission(info: SubmissionInfo): Promise<void> {
  await sendMessage(
    `${formatName(info.username)} made a submission for ${formatInfo(info)}. It is waiting for [review](${REVIEW_URL}).`,
  );
}

/** Tells the Discord server that a moderator has started to review a submission. */
export async function notifyClaim(
  moderatorUsername: string,
  info: SubmissionInfo,
): Promise<void> {
  await sendMessage(
    `${formatName(moderatorUsername)} is now [reviewing](${REVIEW_URL}) the submission from ${formatName(info.username)} for ${formatInfo(info)}.`,
  );
}

/** Tells the Discord server that a moderator has approved or rejected a submission. */
export async function notifyReview(
  moderatorUsername: string,
  isApproved: boolean,
  info: SubmissionInfo,
): Promise<void> {
  const verb = isApproved ? "approved" : "rejected";
  await sendMessage(
    `${formatName(moderatorUsername)} ${verb} the submission from ${formatName(info.username)} for ${formatInfo(info)}.`,
  );
}

function formatName(username: string): string {
  // Underscores are the only Markdown characters that usernames can have.
  return `**${username.replaceAll("_", String.raw`\_`)}**`;
}

function formatInfo({ category, endsStreak, length }: SubmissionInfo): string {
  return `${getCategory(category).name}: ${formatSubmission(length, endsStreak)}`;
}

/**
 * This never throws, since the change to the submission is already saved. It does nothing if the
 * webhook is not configured.
 */
async function sendMessage(content: string) {
  const webhookURL = process.env["DISCORD_REVIEW_WEBHOOK_URL"] ?? "";
  if (webhookURL === "") {
    return;
  }

  try {
    const response = await fetch(webhookURL, {
      body: JSON.stringify({
        allowed_mentions: {
          parse: [],
        },
        content,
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
