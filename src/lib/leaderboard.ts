import type { Database } from "@/db";
import type { importedStreakStatus } from "@/db/schema";
import { importedStreak, streak, submission, user } from "@/db/schema";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import type { CategorySlug } from "./categories";

const LEADERBOARD_SIZE = 100;

export type StreakStatus = (typeof importedStreakStatus.enumValues)[number];

interface LeaderboardEntry {
  readonly id: string;
  readonly isImported: boolean;
  readonly length: number;
  readonly name: string;

  /** The ID of the user, or the channel if the player does not have an account. */
  readonly player: string;

  readonly profileUrl: string | null;
  readonly rank: number;
  readonly status: StreakStatus;
  readonly videoUrl: string | null;
}

/**
 * Only approved submissions and imported streaks count. Players are listed once, with their best
 * streak.
 */
export async function getLeaderboard(
  db: Database,
  category: CategorySlug,
): Promise<readonly LeaderboardEntry[]> {
  const submittedStreaks = db
    .select({
      id: sql<string>`'streak-' || ${streak.id}`.as("id"),
      isImported: sql<boolean>`false`.as("is_imported"),
      length:
        sql<number>`greatest((array_agg(${submission.length} order by ${submission.id} desc))[1], ${importedStreak.length})`.as(
          "length",
        ),
      name: sql<string>`coalesce(${user.username}, 'Unknown')`.as("name"),
      player: sql<string>`${streak.userId}`.as("player"),
      profileUrl: sql<
        string | null
      >`(array_agg(${submission.channelUrl} order by ${submission.id} desc))[1]`.as(
        "profile_url",
      ),
      status:
        sql<StreakStatus>`case when ${streak.isAlive} then 'alive' else 'dead' end`.as(
          "status",
        ),
      videoUrl: sql<
        string | null
      >`(array_agg(${submission.clipUrl} order by ${submission.id} desc))[1]`.as(
        "video_url",
      ),
    })
    .from(streak)
    .innerJoin(user, eq(user.id, streak.userId))
    .innerJoin(submission, eq(submission.streakId, streak.id))
    .leftJoin(importedStreak, eq(importedStreak.id, streak.importedStreakId))
    .where(
      and(
        eq(streak.category, category),
        eq(submission.status, "approved"),
        isNull(streak.revokedAt),
        eq(user.isBanned, false),
      ),
    )
    .groupBy(streak.id, user.username, importedStreak.length);

  const importedStreaks = db
    .select({
      id: sql<string>`'imported-' || ${importedStreak.id}`.as("id"),
      isImported: sql<boolean>`true`.as("is_imported"),
      length: sql<number>`${importedStreak.length}`.as("length"),
      name: sql<string>`coalesce(${user.username}, ${importedStreak.playerName})`.as(
        "name",
      ),
      // The spreadsheet can have more than one streak for the same player.
      player:
        sql<string>`coalesce(${importedStreak.userId}, ${importedStreak.profileUrl})`.as(
          "player",
        ),
      profileUrl: sql<string | null>`${importedStreak.profileUrl}`.as(
        "profile_url",
      ),
      // If the streak was continued on this website, then it can also end there.
      status:
        sql<StreakStatus>`case when ${streak.isAlive} = false then 'dead' else ${importedStreak.status}::text end`.as(
          "status",
        ),
      videoUrl: sql<string | null>`${importedStreak.videoUrl}`.as("video_url"),
    })
    .from(importedStreak)
    .leftJoin(user, eq(user.id, importedStreak.userId))
    .leftJoin(streak, eq(streak.importedStreakId, importedStreak.id))
    .where(
      and(
        eq(importedStreak.category, category),
        or(isNull(user.id), eq(user.isBanned, false)),
        isNull(streak.revokedAt),
      ),
    );

  const allStreaks = unionAll(submittedStreaks, importedStreaks).as(
    "all_streaks",
  );

  const rankedStreaks = db
    .select({
      id: allStreaks.id,
      isImported: allStreaks.isImported,
      length: allStreaks.length,
      name: allStreaks.name,
      place:
        sql<number>`row_number() over (partition by ${allStreaks.player} order by ${allStreaks.length} desc, ${allStreaks.status}, ${allStreaks.isImported}, ${allStreaks.id})`.as(
          "place",
        ),
      player: allStreaks.player,
      profileUrl: allStreaks.profileUrl,
      status: allStreaks.status,
      videoUrl: allStreaks.videoUrl,
    })
    .from(allStreaks)
    .as("ranked_streaks");

  return await db
    .select({
      id: rankedStreaks.id,
      isImported: rankedStreaks.isImported,
      length: rankedStreaks.length,
      name: rankedStreaks.name,
      player: rankedStreaks.player,
      profileUrl: rankedStreaks.profileUrl,
      rank: sql<number>`rank() over (order by ${rankedStreaks.length} desc)`.mapWith(
        Number,
      ),
      status: rankedStreaks.status,
      videoUrl: rankedStreaks.videoUrl,
    })
    .from(rankedStreaks)
    .where(eq(rankedStreaks.place, 1))
    .orderBy(desc(rankedStreaks.length), asc(rankedStreaks.name))
    .limit(LEADERBOARD_SIZE);
}
