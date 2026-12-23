import type { Database } from "@/db";
import { user } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { transliterate } from "transliteration";
import { isUniqueViolation } from "./errors";

const USERNAME_REGEX = /^[\p{L}\p{N} \-._]{2,25}$/v;

/** Converts Unicode characters to ASCII to prevent look-alike usernames. */
function normalizeUsername(username: string): string {
  return transliterate(username)
    .toLowerCase()
    .replaceAll(/[^\da-z]/gv, "");
}

/** Usernames can only be set once. Returns an error message if it did not work. */
export async function setUsername(
  db: Database,
  userId: string,
  rawUsername: string,
): Promise<string | undefined> {
  const username = rawUsername.trim().replaceAll(/\s+/gv, " ");
  const normalizedUsername = normalizeUsername(username);

  if (normalizedUsername === "" || !USERNAME_REGEX.test(username)) {
    return "Usernames must be 2 to 25 letters, numbers, spaces, dots, dashes, or underscores.";
  }

  try {
    const rows = await db
      .update(user)
      .set({
        normalizedUsername,
        username,
      })
      .where(and(eq(user.id, userId), isNull(user.username)))
      .returning({ id: user.id });

    return rows.length === 0 ? "You already have a username." : undefined;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return "That username is already taken.";
    }

    throw error;
  }
}
