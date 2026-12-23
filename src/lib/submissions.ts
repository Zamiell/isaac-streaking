import type { Database } from "@/db";
import { importedStreak, run, streak, submission, user } from "@/db/schema";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  max,
  ne,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { CategorySlug } from "./categories";
import { isUniqueViolation } from "./errors";
import type { RunInput } from "./runs";

const PENDING_ERROR =
  "You already have a submission waiting for review in this category.";
const ALREADY_REVIEWED_ERROR =
  "This submission was already reviewed or withdrawn.";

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

type ClaimResult =
  | {
      readonly category: CategorySlug;
      readonly endsStreak: boolean;
      readonly numRuns: number;
      readonly username: string | null;
      readonly error?: undefined;
    }
  | { readonly error: string };

/**
 * Shows the other moderators that someone is reviewing a submission. Claims from another moderator
 * are only replaced if `isTakeover` is true, since the page might be out of date.
 */
export async function claimSubmission(
  db: Database,
  moderatorId: string,
  submissionId: number,
  isTakeover: boolean,
): Promise<ClaimResult> {
  return await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        category: streak.category,
        claimerId: submission.claimerId,
        endsStreak: submission.endsStreak,
        userId: streak.userId,
        username: user.username,
      })
      .from(submission)
      .innerJoin(streak, eq(streak.id, submission.streakId))
      .innerJoin(user, eq(user.id, streak.userId))
      .where(
        and(eq(submission.id, submissionId), eq(submission.status, "pending")),
      )
      .for("update", { of: submission });

    if (found === undefined) {
      return { error: ALREADY_REVIEWED_ERROR };
    }

    if (found.userId === moderatorId) {
      return { error: "You cannot review your own submission." };
    }

    if (found.claimerId === moderatorId) {
      return { error: "You already claimed this submission." };
    }

    if (!isTakeover && found.claimerId !== null) {
      return { error: "Another moderator just claimed this submission." };
    }

    await tx
      .update(submission)
      .set({
        claimedAt: new Date(),
        claimerId: moderatorId,
      })
      .where(eq(submission.id, submissionId));

    return {
      category: found.category,
      endsStreak: found.endsStreak,
      numRuns: await tx.$count(run, eq(run.submissionId, submissionId)),
      username: found.username,
    };
  });
}

/** Undoes `claimSubmission`. This does nothing if another moderator has taken over. */
export async function releaseSubmission(
  db: Database,
  moderatorId: string,
  submissionId: number,
): Promise<void> {
  await db
    .update(submission)
    .set({
      claimedAt: null,
      claimerId: null,
    })
    .where(
      and(
        eq(submission.id, submissionId),
        eq(submission.claimerId, moderatorId),
        eq(submission.status, "pending"),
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
      return ALREADY_REVIEWED_ERROR;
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

/**
 * Invalidates an entire streak, since one fraudulent win means that none of it can be trusted. The
 * submissions are kept as a record. Returns an error message if it did not work.
 */
export async function revokeStreak(
  db: Database,
  moderatorId: string,
  streakId: number,
  note: string,
): Promise<string | undefined> {
  if (note === "") {
    return "You must give a reason when revoking a streak.";
  }

  return await db.transaction(async (tx) => {
    const [found] = await tx
      .select({ userId: streak.userId })
      .from(streak)
      .where(and(eq(streak.id, streakId), isNull(streak.revokedAt)))
      .for("update");

    if (found === undefined) {
      return "This streak was already revoked.";
    }

    if (found.userId === moderatorId) {
      return "You cannot revoke your own streak.";
    }

    const now = new Date();

    // The player has to start a new streak.
    await tx
      .update(streak)
      .set({
        isAlive: false,
        revokedAt: now,
        revokeNote: note,
        revokerId: moderatorId,
      })
      .where(eq(streak.id, streakId));

    await tx
      .update(submission)
      .set({
        reviewedAt: now,
        reviewerId: moderatorId,
        reviewNote: note,
        status: "rejected",
      })
      .where(
        and(
          eq(submission.streakId, streakId),
          eq(submission.status, "pending"),
        ),
      );

    return undefined;
  });
}

/** Streaks that can be revoked. The most recently submitted ones are first. */
export async function getApprovedStreaks(db: Database) {
  return await db
    .select({
      category: streak.category,
      id: streak.id,
      importedLength: importedStreak.length,
      isAlive: streak.isAlive,
      numRuns: count(run.id),
      userId: streak.userId,
      username: user.username,
    })
    .from(streak)
    .innerJoin(user, eq(user.id, streak.userId))
    .innerJoin(submission, eq(submission.streakId, streak.id))
    .leftJoin(run, eq(run.submissionId, submission.id))
    .leftJoin(importedStreak, eq(importedStreak.id, streak.importedStreakId))
    .where(and(eq(submission.status, "approved"), isNull(streak.revokedAt)))
    .groupBy(streak.id, user.username, importedStreak.length)
    .orderBy(desc(max(submission.id)));
}

/** Oldest first. */
export async function getPendingSubmissions(db: Database) {
  const claimer = alias(user, "claimer");
  const submissions = await db
    .select({
      category: streak.category,
      claimedAt: submission.claimedAt,
      claimerId: submission.claimerId,
      claimerUsername: claimer.username,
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
    .leftJoin(claimer, eq(claimer.id, submission.claimerId))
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
      revokedAt: streak.revokedAt,
      revokeNote: streak.revokeNote,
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
