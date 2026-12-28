import type { Database } from "@/db";
import { importedStreak, streak, submission, user } from "@/db/schema";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { CategorySlug } from "./categories";
import { isUniqueViolation } from "./errors";
import { formatWins } from "./format";
import { CONTINUABLE_STATUSES } from "./importedStreaks";
import type { StreakStatus } from "./leaderboard";
import { parseClipUrl, parseLength } from "./submissionInput";
import { parseUsername, USERNAME_TAKEN_ERROR } from "./users";

const EDIT_NOTE = "A moderator edited this streak.";

export interface EditableStreak {
  readonly category: CategorySlug;
  readonly clipUrl: string | null;

  /** The same as in the leaderboard, such as "streak-1" or "imported-1". */
  readonly id: string;
  readonly length: number;
  readonly name: string;
  readonly status: StreakStatus;
  readonly userId: string | null;
}

interface StreakEdit {
  readonly clipUrl: string;
  readonly length: string;
  readonly status: StreakStatus;
}

function parseId(id: string) {
  const match = /^(?<type>imported|streak)-(?<number>\d{1,9})$/v.exec(id);
  return match === null
    ? undefined
    : {
        isImported: match.groups?.["type"] === "imported",
        number: Number(match.groups?.["number"]),
      };
}

/** The ID comes from the leaderboard. Returns undefined if the streak does not exist. */
export async function getEditableStreak(
  db: Database,
  id: string,
): Promise<EditableStreak | undefined> {
  const parsed = parseId(id);
  if (parsed === undefined) {
    return undefined;
  }

  if (parsed.isImported) {
    const [found] = await db
      .select({
        category: importedStreak.category,
        clipUrl: importedStreak.videoUrl,
        isAlive: streak.isAlive,
        length: importedStreak.length,
        playerName: importedStreak.playerName,
        revokedAt: streak.revokedAt,
        status: importedStreak.status,
        submittedStatus: streak.status,
        userId: importedStreak.userId,
        username: user.username,
      })
      .from(importedStreak)
      .leftJoin(user, eq(user.id, importedStreak.userId))
      .leftJoin(streak, eq(streak.importedStreakId, importedStreak.id))
      .where(eq(importedStreak.id, parsed.number));

    if (found === undefined || found.revokedAt !== null) {
      return undefined;
    }

    return {
      category: found.category,
      clipUrl: found.clipUrl,
      id,
      length: found.length,
      name: found.username ?? found.playerName,
      status:
        found.submittedStatus
        ?? (found.isAlive === false ? "dead" : found.status),
      userId: found.userId,
    };
  }

  const [found] = await db
    .select({
      category: streak.category,
      clipUrl: submission.clipUrl,
      isAlive: streak.isAlive,
      length: submission.length,
      status: streak.status,
      userId: streak.userId,
      username: user.username,
    })
    .from(streak)
    .innerJoin(user, eq(user.id, streak.userId))
    .innerJoin(submission, eq(submission.streakId, streak.id))
    .where(
      and(
        eq(streak.id, parsed.number),
        eq(submission.status, "approved"),
        isNull(streak.revokedAt),
      ),
    )
    .orderBy(desc(submission.id))
    .limit(1);

  return found === undefined
    ? undefined
    : {
        category: found.category,
        clipUrl: found.clipUrl,
        id,
        length: found.length,
        name: found.username ?? "Unknown",
        status: found.status ?? (found.isAlive ? "alive" : "dead"),
        userId: found.userId,
      };
}

/** Returns an error message if it did not work. */
export async function editStreak(
  db: Database,
  moderatorId: string,
  id: string,
  edit: StreakEdit,
): Promise<string | undefined> {
  const length = parseLength(edit.length);
  if (length.error !== undefined) {
    return length.error;
  }

  try {
    return await db.transaction(async (tx) => {
      const current = await getEditableStreak(tx, id);
      const parsed = parseId(id);
      if (current === undefined || parsed === undefined) {
        return "This streak does not exist anymore.";
      }

      if (current.userId === moderatorId) {
        return "Another moderator has to edit your streak.";
      }

      // Some clips from the spreadsheet are on other websites.
      const clipText = edit.clipUrl.trim();
      const clip =
        clipText === current.clipUrl
          ? { clipUrl: current.clipUrl }
          : parseClipUrl(clipText);
      if (clip.error !== undefined) {
        return clip.error;
      }

      // For imported streaks, this is the continuation on this website, if there is one.
      const [submitted] = await tx
        .select({
          id: streak.id,
          importedStreakId: streak.importedStreakId,
        })
        .from(streak)
        .where(
          eq(
            parsed.isImported ? streak.importedStreakId : streak.id,
            parsed.number,
          ),
        )
        .for("update");

      if (submitted !== undefined) {
        const numPending = await tx.$count(
          submission,
          and(
            eq(submission.streakId, submitted.id),
            eq(submission.status, "pending"),
          ),
        );
        if (numPending > 0) {
          return "This streak has a submission that is waiting for review. Review that first.";
        }

        if (!parsed.isImported && submitted.importedStreakId !== null) {
          const [imported] = await tx
            .select({ length: importedStreak.length })
            .from(importedStreak)
            .where(eq(importedStreak.id, submitted.importedStreakId));
          if (imported !== undefined && length.length < imported.length) {
            return `This streak already had ${formatWins(imported.length)} before the player continued it on this website.`;
          }
        }

        await tx
          .update(streak)
          .set({
            isAlive: CONTINUABLE_STATUSES.has(edit.status),
            status: edit.status,
          })
          .where(eq(streak.id, submitted.id));
      }

      const now = new Date();
      if (parsed.isImported) {
        await tx
          .update(importedStreak)
          .set({
            editedAt: now,
            editorId: moderatorId,
            length: length.length,
            status: edit.status,
            videoUrl: clip.clipUrl,
          })
          .where(eq(importedStreak.id, parsed.number));
        return undefined;
      }

      // This is a new submission so that there is a record of what the player submitted.
      const [latest] = await tx
        .select({ channelUrl: submission.channelUrl })
        .from(submission)
        .where(
          and(
            eq(submission.streakId, parsed.number),
            eq(submission.status, "approved"),
          ),
        )
        .orderBy(desc(submission.id))
        .limit(1);
      await tx.insert(submission).values({
        channelUrl: latest?.channelUrl,
        clipUrl: clip.clipUrl,
        endsStreak: edit.status === "dead",
        length: length.length,
        reviewedAt: now,
        reviewerId: moderatorId,
        reviewNote: EDIT_NOTE,
        status: "approved",
        streakId: parsed.number,
      });

      return undefined;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return "This player already has a newer streak that is alive in this category.";
    }

    throw error;
  }
}

/**
 * Changes the name of the player who has the streak, which applies to all of their streaks. Returns
 * an error message if it did not work.
 */
export async function renamePlayer(
  db: Database,
  moderatorId: string,
  id: string,
  rawName: string,
): Promise<string | undefined> {
  try {
    return await db.transaction(async (tx) => {
      const current = await getEditableStreak(tx, id);
      const parsedId = parseId(id);
      if (current === undefined || parsedId === undefined) {
        return "This streak does not exist anymore.";
      }

      if (current.userId === moderatorId) {
        return "Another moderator has to change your name.";
      }

      if (current.userId !== null) {
        const parsed = parseUsername(rawName);
        if (parsed.error !== undefined) {
          return parsed.error;
        }

        const { normalizedUsername, username } = parsed;
        await tx
          .update(user)
          .set({
            normalizedUsername,
            username,
          })
          .where(eq(user.id, current.userId));
        return undefined;
      }

      const playerName = rawName.trim();
      if (playerName === "") {
        return "You must enter the name of the player.";
      }

      // Players without an account are grouped by their link.
      const profileUrls = tx
        .select({ profileUrl: importedStreak.profileUrl })
        .from(importedStreak)
        .where(eq(importedStreak.id, parsedId.number));
      await tx
        .update(importedStreak)
        .set({
          editedAt: new Date(),
          editorId: moderatorId,
          playerName,
        })
        .where(inArray(importedStreak.profileUrl, profileUrls));
      return undefined;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return USERNAME_TAKEN_ERROR;
    }

    throw error;
  }
}
