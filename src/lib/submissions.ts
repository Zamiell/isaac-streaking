import type { Database } from "@/db";
import { importedStreak, streak, submission, user } from "@/db/schema";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  max,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { CategorySlug } from "./categories";
import { isUniqueViolation } from "./errors";
import { formatWins } from "./format";
import { linkPlayerToUser } from "./importedStreaks";
import type { SubmissionInput } from "./submissionInput";
import { parseUsername, USERNAME_TAKEN_ERROR } from "./users";

const PENDING_ERROR =
  "You already have a submission waiting for review in this category.";
const ALREADY_REVIEWED_ERROR =
  "This submission was already reviewed or withdrawn.";

/**
 * The length of a streak before any pending submission, or null if there is nothing yet. This needs
 * a query that has the streak and imported streak tables.
 */
const approvedLength = sql<number | null>`greatest(
  (select approved.length from ${submission} approved where approved."streakId" = ${streak.id} and approved.status = 'approved' order by approved.id desc limit 1),
  ${importedStreak.length}
)`;

function getInserted<T>(row: T | undefined): T {
  if (row === undefined) {
    throw new Error("The database did not return the inserted row.");
  }

  return row;
}

/**
 * Updates the player's current streak in the category, or starts a new one. Returns an error
 * message if it did not work.
 */
export async function submitStreak(
  db: Database,
  userId: string,
  category: CategorySlug,
  input: SubmissionInput,
  newUsername: string | null = null,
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
      } else {
        const [previous] = await tx
          .select({ length: approvedLength })
          .from(streak)
          .leftJoin(
            importedStreak,
            eq(importedStreak.id, streak.importedStreakId),
          )
          .where(eq(streak.id, streakId));
        const previousLength = previous?.length ?? 0;

        if (input.length < previousLength) {
          return `Your current streak in this category already has ${formatWins(previousLength)}. If it is over, submit that first.`;
        }

        if (input.length === previousLength && !input.endsStreak) {
          return `Your current streak in this category is already listed with ${formatWins(previousLength)}.`;
        }
      }

      await tx.insert(submission).values({
        ...input,
        newUsername,
        streakId,
      });

      return undefined;
    });
  } catch (error) {
    // The unique indexes only allow one pending submission, even if two are sent at the same time.
    if (isUniqueViolation(error)) {
      return PENDING_ERROR;
    }

    throw error;
  }
}

/** The channel that the player used last, so that they do not have to enter it every time. */
export async function getChannelUrl(
  db: Database,
  userId: string,
): Promise<string | undefined> {
  const [latest] = await db
    .select({ channelUrl: submission.channelUrl })
    .from(submission)
    .innerJoin(streak, eq(streak.id, submission.streakId))
    .where(and(eq(streak.userId, userId), isNotNull(submission.channelUrl)))
    .orderBy(desc(submission.id))
    .limit(1);

  if (latest !== undefined) {
    return latest.channelUrl ?? undefined;
  }

  const [imported] = await db
    .select({ profileUrl: importedStreak.profileUrl })
    .from(importedStreak)
    .where(eq(importedStreak.userId, userId))
    .limit(1);
  return imported?.profileUrl;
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

/** Describes the submission that was changed, or why it did not work. */
type SubmissionResult =
  | {
      readonly category: CategorySlug;
      readonly endsStreak: boolean;
      readonly length: number;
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
): Promise<SubmissionResult> {
  return await db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        category: streak.category,
        claimerId: submission.claimerId,
        endsStreak: submission.endsStreak,
        length: submission.length,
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
      length: found.length,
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

/**
 * Approves or rejects a submission. A note is required when rejecting. If the player was already on
 * the leaderboards without an account, then `profileUrl` is the link of that player. Approving the
 * submission links them, so that they are not listed twice.
 */
export async function reviewSubmission(
  db: Database,
  reviewerId: string,
  submissionId: number,
  isApproved: boolean,
  note: string,
  profileUrl = "",
): Promise<SubmissionResult> {
  try {
    return await db.transaction(async (tx) => {
      const [found] = await tx
        .select({
          category: streak.category,
          endsStreak: submission.endsStreak,
          length: submission.length,
          newUsername: submission.newUsername,
          streakId: submission.streakId,
          userId: streak.userId,
          username: user.username,
        })
        .from(submission)
        .innerJoin(streak, eq(streak.id, submission.streakId))
        .innerJoin(user, eq(user.id, streak.userId))
        .where(
          and(
            eq(submission.id, submissionId),
            eq(submission.status, "pending"),
          ),
        )
        .for("update", { of: [submission, streak] });

      if (found === undefined) {
        return { error: ALREADY_REVIEWED_ERROR };
      }

      if (found.userId === reviewerId) {
        return { error: "You cannot review your own submission." };
      }

      if (!isApproved && note === "") {
        return { error: "You must give a reason when rejecting a submission." };
      }

      if (isApproved && profileUrl !== "") {
        const error = await linkPlayerToUser(tx, found.userId, profileUrl);
        if (error !== undefined) {
          return { error };
        }
      }

      if (isApproved && found.newUsername !== null) {
        const { error, ...names } = parseUsername(found.newUsername);
        if (error !== undefined) {
          throw new Error(`The new username is not valid: ${error}`);
        }

        await tx.update(user).set(names).where(eq(user.id, found.userId));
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

      if (isApproved) {
        // This also resumes a streak that was on pause.
        await tx
          .update(streak)
          .set({
            isAlive: !found.endsStreak,
            status: found.endsStreak ? "dead" : "alive",
          })
          .where(eq(streak.id, found.streakId));
      }

      return {
        category: found.category,
        endsStreak: found.endsStreak,
        length: found.length,
        username: found.username,
      };
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: USERNAME_TAKEN_ERROR };
    }

    throw error;
  }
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
      isAlive: streak.isAlive,
      length: sql<number>`greatest((array_agg(${submission.length} order by ${submission.id} desc))[1], ${importedStreak.length})`,
      userId: streak.userId,
      username: user.username,
    })
    .from(streak)
    .innerJoin(user, eq(user.id, streak.userId))
    .innerJoin(submission, eq(submission.streakId, streak.id))
    .leftJoin(importedStreak, eq(importedStreak.id, streak.importedStreakId))
    .where(and(eq(submission.status, "approved"), isNull(streak.revokedAt)))
    .groupBy(streak.id, user.username, importedStreak.length)
    .orderBy(desc(max(submission.id)));
}

/** Oldest first. */
export async function getPendingSubmissions(db: Database) {
  const claimer = alias(user, "claimer");
  return await db
    .select({
      category: streak.category,
      channelUrl: submission.channelUrl,
      claimedAt: submission.claimedAt,
      claimerId: submission.claimerId,
      claimerUsername: claimer.username,
      clipUrl: submission.clipUrl,
      comment: submission.comment,
      createdAt: submission.createdAt,
      endsStreak: submission.endsStreak,
      id: submission.id,
      length: submission.length,
      newUsername: submission.newUsername,
      previousLength: approvedLength,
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
}

/** Newest first. */
export async function getUserSubmissions(db: Database, userId: string) {
  return await db
    .select({
      category: streak.category,
      createdAt: submission.createdAt,
      endsStreak: submission.endsStreak,
      id: submission.id,
      length: submission.length,
      reviewNote: submission.reviewNote,
      revokedAt: streak.revokedAt,
      revokeNote: streak.revokeNote,
      status: submission.status,
    })
    .from(submission)
    .innerJoin(streak, eq(streak.id, submission.streakId))
    .where(eq(streak.userId, userId))
    .orderBy(desc(submission.id))
    .limit(50);
}
