import type { Database } from "@/db";
import type { importedStreakStatus } from "@/db/schema";
import { importedStreak, run, streak, submission, user } from "@/db/schema";
import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import type { CategorySlug } from "./categories";

const LEADERBOARD_SIZE = 100;

type StreakStatus = (typeof importedStreakStatus.enumValues)[number];

interface LeaderboardEntry {
  readonly id: string;
  readonly length: number;
  readonly name: string;

  /** Only exists for imported streaks. */
  readonly profileUrl: string | null;
  readonly rank: number;
  readonly status: StreakStatus;
  readonly videoUrl: string | null;
}

/**
 * Only approved runs and imported streaks count. Players are listed once, with their best streak.
 */
export async function getLeaderboard(
  db: Database,
  category: CategorySlug,
): Promise<readonly LeaderboardEntry[]> {
  const submittedStreaks = db
    .select({
      id: sql<string>`'streak-' || ${streak.id}`.as("id"),
      length:
        sql<number>`(count(${run.id}) + coalesce(${importedStreak.length}, 0))::integer`.as(
          "length",
        ),
      name: sql<string>`coalesce(${user.username}, 'Unknown')`.as("name"),
      player: sql<string>`${streak.userId}`.as("player"),
      profileUrl: sql<string | null>`null::text`.as("profile_url"),
      status:
        sql<StreakStatus>`case when ${streak.isAlive} then 'alive' else 'dead' end`.as(
          "status",
        ),
      // The VOD of the most recent win.
      videoUrl: sql<
        string | null
      >`(array_agg(${run.vodUrl} order by ${submission.id} desc, ${run.position} desc))[1]`.as(
        "video_url",
      ),
    })
    .from(streak)
    .innerJoin(user, eq(user.id, streak.userId))
    .innerJoin(submission, eq(submission.streakId, streak.id))
    .innerJoin(run, eq(run.submissionId, submission.id))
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
      length: allStreaks.length,
      name: allStreaks.name,
      place:
        sql<number>`row_number() over (partition by ${allStreaks.player} order by ${allStreaks.length} desc, ${allStreaks.status}, ${allStreaks.id})`.as(
          "place",
        ),
      profileUrl: allStreaks.profileUrl,
      status: allStreaks.status,
      videoUrl: allStreaks.videoUrl,
    })
    .from(allStreaks)
    .as("ranked_streaks");

  return await db
    .select({
      id: rankedStreaks.id,
      length: rankedStreaks.length,
      name: rankedStreaks.name,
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
