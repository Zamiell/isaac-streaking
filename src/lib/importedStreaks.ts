import type { Database } from "@/db";
import { importedStreak, streak, user } from "@/db/schema";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";

/** A player that has dropped their streak or lost it has to start a new one. */
const CONTINUABLE_STATUSES: ReadonlySet<string> = new Set([
  "alive",
  "on_pause",
]);

/** Only players that are not linked to an account yet. */
export async function getUnlinkedPlayers(db: Database) {
  return await db
    .selectDistinctOn([importedStreak.profileUrl], {
      playerName: importedStreak.playerName,
      profileUrl: importedStreak.profileUrl,
    })
    .from(importedStreak)
    .where(isNull(importedStreak.userId))
    .orderBy(asc(importedStreak.profileUrl), asc(importedStreak.id));
}

export async function getLinkedPlayers(db: Database) {
  return await db
    .selectDistinctOn([importedStreak.profileUrl], {
      playerName: importedStreak.playerName,
      profileUrl: importedStreak.profileUrl,
      userId: user.id,
      username: user.username,
    })
    .from(importedStreak)
    .innerJoin(user, eq(user.id, importedStreak.userId))
    .where(isNotNull(importedStreak.userId))
    .orderBy(asc(importedStreak.profileUrl), asc(importedStreak.id));
}

/**
 * Gives a player's imported streaks to an account. If a streak was still going, then the first
 * streak that the player has on this website is the continuation of it. Returns an error message if
 * it did not work.
 */
export async function linkPlayer(
  db: Database,
  moderatorId: string,
  profileUrl: string,
  username: string,
): Promise<string | undefined> {
  return await db.transaction(async (tx) => {
    const [account] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.username, username))
      .for("update");
    if (account === undefined) {
      return `There is no account with the username "${username}".`;
    }

    if (account.id === moderatorId) {
      return "Another moderator has to link your account.";
    }

    const userId = account.id;
    const alreadyLinked = await tx
      .select({ id: importedStreak.id })
      .from(importedStreak)
      .where(eq(importedStreak.userId, userId))
      .limit(1);
    if (alreadyLinked.length > 0) {
      return `${username} is already linked to a player.`;
    }

    const imported = await tx
      .update(importedStreak)
      .set({ userId })
      .where(
        and(
          eq(importedStreak.profileUrl, profileUrl),
          isNull(importedStreak.userId),
        ),
      )
      .returning();
    if (imported.length === 0) {
      return "This player is already linked to an account.";
    }

    for (const { id, category, status } of imported) {
      if (!CONTINUABLE_STATUSES.has(status)) {
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      const [first] = await tx
        .select({
          id: streak.id,
          isAlive: streak.isAlive,
        })
        .from(streak)
        .where(and(eq(streak.userId, userId), eq(streak.category, category)))
        .orderBy(asc(streak.id))
        .limit(1)
        .for("update");

      if (first === undefined) {
        // eslint-disable-next-line no-await-in-loop
        await tx.insert(streak).values({
          category,
          importedStreakId: id,
          userId,
        });
        continue;
      }

      // eslint-disable-next-line no-await-in-loop
      await tx
        .update(streak)
        .set({ importedStreakId: id })
        .where(eq(streak.id, first.id));

      if (!first.isAlive) {
        // eslint-disable-next-line no-await-in-loop
        await tx
          .update(importedStreak)
          .set({ status: "dead" })
          .where(eq(importedStreak.id, id));
      }
    }

    return undefined;
  });
}

/** Undoes `linkPlayer`. Wins that were submitted on this website stay with the account. */
export async function unlinkPlayer(
  db: Database,
  profileUrl: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const imported = await tx
      .update(importedStreak)
      .set({ userId: null })
      .where(eq(importedStreak.profileUrl, profileUrl))
      .returning({ id: importedStreak.id });

    for (const { id } of imported) {
      // eslint-disable-next-line no-await-in-loop
      await tx
        .update(streak)
        .set({ importedStreakId: null })
        .where(eq(streak.importedStreakId, id));
    }
  });
}
