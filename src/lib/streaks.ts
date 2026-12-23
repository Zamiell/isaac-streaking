import type { Database } from "@/db";
import { run, streak, submission, user } from "@/db/schema";
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { isUniqueViolation } from "./errors";
import type { RunInput } from "./runs";

const LEADERBOARD_SIZE = 100;
const PENDING_ERROR =
  "You already have a submission waiting for review in this category.";

interface LeaderboardEntry {
  readonly rank: number;
  readonly streakId: number;
  readonly username: string;
  readonly length: number;
  readonly isAlive: boolean;
  readonly vodUrl: string;
}

/** Only approved runs count. Players are listed once, with their best streak. */
export async function getLeaderboard(
  db: Database,
  category: string,
): Promise<readonly LeaderboardEntry[]> {
  const streaks = db.$with("streaks").as(
    db
      .select({
        isAlive: streak.isAlive,
        length: count(run.id).as("length"),
        place:
          sql<number>`row_number() over (partition by ${streak.userId} order by count(${run.id}) desc, ${streak.isAlive} desc, ${streak.id})`.as(
            "place",
          ),
        streakId: streak.id,
        userId: streak.userId,
        username: user.username,
        // The VOD of the most recent win.
        vodUrl:
          sql<string>`(array_agg(${run.vodUrl} order by ${submission.id} desc, ${run.position} desc))[1]`.as(
            "latest_vod_url",
          ),
      })
      .from(streak)
      .innerJoin(user, eq(user.id, streak.userId))
      .innerJoin(submission, eq(submission.streakId, streak.id))
      .innerJoin(run, eq(run.submissionId, submission.id))
      .where(
        and(
          eq(streak.category, category),
          eq(submission.status, "approved"),
          eq(user.isBanned, false),
        ),
      )
      .groupBy(streak.id, user.username),
  );

  const rows = await db
    .with(streaks)
    .select({
      isAlive: streaks.isAlive,
      length: streaks.length,
      rank: sql<number>`rank() over (order by ${streaks.length} desc)`.mapWith(
        Number,
      ),
      streakId: streaks.streakId,
      username: streaks.username,
      vodUrl: streaks.vodUrl,
    })
    .from(streaks)
    .where(eq(streaks.place, 1))
    .orderBy(desc(streaks.length), asc(streaks.streakId))
    .limit(LEADERBOARD_SIZE);

  return rows.map((row) => ({
    ...row,
    username: row.username ?? "Unknown",
  }));
}

function getInserted<T>(row: T | undefined): T {
  if (row === undefined) {
    throw new Error("The database did not return the inserted row.");
  }

  return row;
}

/**
 * Adds wins to the player's current streak in the category, or starts a new one. Returns an error
 * message if it did not work.
 */
export async function submitRuns(
  db: Database,
  userId: string,
  category: string,
  runs: readonly RunInput[],
  endsStreak: boolean,
): Promise<string | undefined> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: streak.id })
        .from(streak)
        .where(
          and(
            eq(streak.userId, userId),
            eq(streak.category, category),
            eq(streak.isAlive, true),
          ),
        )
        .for("update");

      const previousRuns =
        existing === undefined
          ? []
          : await tx
              .select({
                seed: run.seed,
                status: submission.status,
              })
              .from(run)
              .innerJoin(submission, eq(submission.id, run.submissionId))
              .where(
                and(
                  eq(submission.streakId, existing.id),
                  ne(submission.status, "rejected"),
                ),
              );

      if (previousRuns.some(({ status }) => status === "pending")) {
        return PENDING_ERROR;
      }

      if (runs.length === 0 && (!endsStreak || previousRuns.length === 0)) {
        return "You must submit at least one run.";
      }

      const previousSeeds = new Set(previousRuns.map(({ seed }) => seed));
      const duplicate = runs.find(({ seed }) => previousSeeds.has(seed));
      if (duplicate !== undefined) {
        return `The seed ${duplicate.seed} is already part of this streak.`;
      }

      let streakId = existing?.id;
      if (streakId === undefined) {
        const [created] = await tx
          .insert(streak)
          .values({
            category,
            userId,
          })
          .returning({ id: streak.id });
        streakId = getInserted(created).id;
      }

      const [createdSubmission] = await tx
        .insert(submission)
        .values({
          endsStreak,
          streakId,
        })
        .returning({ id: submission.id });
      const { id: submissionId } = getInserted(createdSubmission);

      if (runs.length > 0) {
        await tx.insert(run).values(
          runs.map(({ seed, vodUrl }, i) => ({
            position: i + 1,
            seed,
            submissionId,
            vodUrl,
          })),
        );
      }

      return undefined;
    });
  } catch (error) {
    // The unique indexes catch two submissions that are sent at the same time.
    if (isUniqueViolation(error)) {
      return PENDING_ERROR;
    }

    throw error;
  }
}

/** Returns an error message if it did not work. */
export async function reviewSubmission(
  db: Database,
  reviewerId: string,
  submissionId: number,
  isApproved: boolean,
  note: string,
): Promise<string | undefined> {
  return await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        endsStreak: submission.endsStreak,
        streakId: submission.streakId,
        userId: streak.userId,
      })
      .from(submission)
      .innerJoin(streak, eq(streak.id, submission.streakId))
      .where(
        and(eq(submission.id, submissionId), eq(submission.status, "pending")),
      )
      .for("update");

    if (found === undefined) {
      return "This submission was already reviewed.";
    }

    if (found.userId === reviewerId) {
      return "You cannot review your own submission.";
    }

    if (!isApproved && note === "") {
      return "You must give a reason when rejecting a submission.";
    }

    await tx
      .update(submission)
      .set({
        reviewedAt: new Date(),
        reviewerId,
        reviewNote: note === "" ? null : note,
        status: isApproved ? "approved" : "rejected",
      })
      .where(eq(submission.id, submissionId));

    if (isApproved && found.endsStreak) {
      await tx
        .update(streak)
        .set({ isAlive: false })
        .where(eq(streak.id, found.streakId));
    }

    return undefined;
  });
}

/** Oldest first. */
export async function getPendingSubmissions(db: Database) {
  const submissions = await db
    .select({
      category: streak.category,
      createdAt: submission.createdAt,
      endsStreak: submission.endsStreak,
      id: submission.id,
      userId: streak.userId,
      username: user.username,
    })
    .from(submission)
    .innerJoin(streak, eq(streak.id, submission.streakId))
    .innerJoin(user, eq(user.id, streak.userId))
    .where(and(eq(submission.status, "pending"), eq(user.isBanned, false)))
    .orderBy(asc(submission.id))
    .limit(20);

  const runs = await db
    .select()
    .from(run)
    .where(
      inArray(
        run.submissionId,
        submissions.map(({ id }) => id),
      ),
    )
    .orderBy(asc(run.position));

  return submissions.map((row) => ({
    ...row,
    runs: runs.filter(({ submissionId }) => submissionId === row.id),
  }));
}

/** Newest first. */
export async function getUserSubmissions(db: Database, userId: string) {
  return await db
    .select({
      category: streak.category,
      createdAt: submission.createdAt,
      endsStreak: submission.endsStreak,
      id: submission.id,
      numRuns: count(run.id),
      reviewNote: submission.reviewNote,
      status: submission.status,
    })
    .from(submission)
    .innerJoin(streak, eq(streak.id, submission.streakId))
    .leftJoin(run, eq(run.submissionId, submission.id))
    .where(eq(streak.userId, userId))
    .groupBy(submission.id, streak.id)
    .orderBy(desc(submission.id))
    .limit(50);
}
