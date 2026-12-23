import type { Database } from "@/db";
import { importedStreak, streak, submission, user } from "@/db/schema";
import { and, desc, eq, sql } from "drizzle-orm";
import type { CategorySlug } from "./categories";
import { CONTINUABLE_STATUSES } from "./importedStreaks";
import type { StreakStatus } from "./leaderboard";
import {
  CHANNEL_ERROR,
  parseChannelUrl,
  parseClipUrl,
  parseLength,
} from "./submissionInput";

interface NewStreak {
  readonly category: CategorySlug;
  readonly channelUrl: string;
  readonly clipUrl: string;
  readonly length: string;
  readonly playerName: string;
  readonly status: StreakStatus;
}

/**
 * Adds a streak for a player who did not submit it on this website. It is stored in the same way as
 * the streaks from the spreadsheet. Returns an error message if it did not work.
 */
export async function addStreak(
  db: Database,
  moderatorId: string,
  input: NewStreak,
): Promise<string | undefined> {
  const { category, status } = input;
  const playerName = input.playerName.trim();
  if (playerName === "") {
    return "You must enter the name of the player.";
  }

  const channelUrl = parseChannelUrl(input.channelUrl);
  if (channelUrl === undefined) {
    return CHANNEL_ERROR;
  }

  const { error: lengthError, length } = parseLength(input.length);
  if (lengthError !== undefined) {
    return lengthError;
  }

  const { error: clipError, clipUrl } = parseClipUrl(input.clipUrl);
  if (clipError !== undefined) {
    return clipError;
  }

  return await db.transaction(async (tx) => {
    // The same player must always have the same link, since that is how their streaks are grouped.
    const allImported = await tx
      .select({
        category: importedStreak.category,
        isAlive: streak.isAlive,
        length: importedStreak.length,
        profileUrl: importedStreak.profileUrl,
        status: importedStreak.status,
        userId: importedStreak.userId,
      })
      .from(importedStreak)
      .leftJoin(streak, eq(streak.importedStreakId, importedStreak.id));
    const playerStreaks = allImported.filter(
      ({ profileUrl }) =>
        parseChannelUrl(profileUrl)?.toLowerCase() === channelUrl.toLowerCase(),
    );

    const [account] = await tx
      .select({ id: user.id })
      .from(submission)
      .innerJoin(streak, eq(streak.id, submission.streakId))
      .innerJoin(user, eq(user.id, streak.userId))
      .where(
        and(
          eq(submission.status, "approved"),
          eq(sql`lower(${submission.channelUrl})`, channelUrl.toLowerCase()),
        ),
      )
      .orderBy(desc(submission.id))
      .limit(1);
    const [firstStreak] = playerStreaks;
    const userId = firstStreak?.userId ?? account?.id ?? null;
    if (userId === moderatorId) {
      return "Another moderator has to add your streak.";
    }

    const categoryStreaks = playerStreaks.filter(
      (row) => row.category === category,
    );
    if (categoryStreaks.some((row) => row.length === length)) {
      return "This streak is already listed.";
    }

    const isContinuable = CONTINUABLE_STATUSES.has(status);
    const submitted =
      userId === null
        ? []
        : await tx
            .select({ id: streak.id })
            .from(streak)
            .where(
              and(
                eq(streak.userId, userId),
                eq(streak.category, category),
                eq(streak.isAlive, true),
              ),
            );
    const hasCurrentStreak =
      submitted.length > 0
      || categoryStreaks.some(
        (row) => CONTINUABLE_STATUSES.has(row.status) && row.isAlive !== false,
      );
    if (isContinuable && hasCurrentStreak) {
      return "This player already has a streak that is still going in this category. Edit that one instead.";
    }

    const [added] = await tx
      .insert(importedStreak)
      .values({
        category,
        editedAt: new Date(),
        editorId: moderatorId,
        length,
        playerName,
        profileUrl: firstStreak?.profileUrl ?? channelUrl,
        status,
        userId,
        videoUrl: clipUrl,
      })
      .returning({ id: importedStreak.id });

    // The player can continue it on this website.
    if (isContinuable && userId !== null) {
      await tx.insert(streak).values({
        category,
        importedStreakId: added?.id,
        userId,
      });
    }

    return undefined;
  });
}
