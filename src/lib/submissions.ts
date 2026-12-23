import type { Database } from "@/db";
import { importedStreak, run, streak, submission, user } from "@/db/schema";
import { and, asc, count, desc, eq, inArray, ne } from "drizzle-orm";
import type { CategorySlug } from "./categories";
import { isUniqueViolation } from "./errors";
import type { RunInput } from "./runs";

const PENDING_ERROR =
  "You already have a submission waiting for review in this category.";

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
  category: CategorySlug,
  runs: readonly RunInput[],
  endsStreak: boolean,
): Promise<string | undefined> {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: streak.id,
          importedStreakId: streak.importedStreakId,
        })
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

      const hasWins =
        previousRuns.length > 0
        || (existing !== undefined && existing.importedStreakId !== null);
      if (runs.length === 0 && (!endsStreak || !hasWins)) {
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

/**
 * Deletes one of the player's own submissions. This does nothing if a moderator already reviewed
 * it.
 */
export async function withdrawSubmission(
  db: Database,
  userId: string,
  submissionId: number,
): Promise<void> {
  const userStreaks = db
    .select({ id: streak.id })
    .from(streak)
    .where(eq(streak.userId, userId));

  await db
    .delete(submission)
    .where(
      and(
        eq(submission.id, submissionId),
        eq(submission.status, "pending"),
        inArray(submission.streakId, userStreaks),
      ),
    );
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
      return "This submission was already reviewed or withdrawn.";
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
      importedLength: importedStreak.length,
      userId: streak.userId,
      username: user.username,
    })
    .from(submission)
    .innerJoin(streak, eq(streak.id, submission.streakId))
    .innerJoin(user, eq(user.id, streak.userId))
    .leftJoin(importedStreak, eq(importedStreak.id, streak.importedStreakId))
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
