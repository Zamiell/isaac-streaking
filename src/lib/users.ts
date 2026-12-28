import type { Database } from "@/db";
import { user } from "@/db/schema";
import { and, eq, isNull, ne } from "drizzle-orm";
import { transliterate } from "transliteration";
import { isUniqueViolation } from "./errors";

export const USERNAME_TAKEN_ERROR = "That username is already taken.";

const USERNAME_REGEX = /^[\p{L}\p{N} \-._]{2,25}$/v;

/** Converts Unicode characters to ASCII to prevent look-alike usernames. */
function normalizeUsername(username: string): string {
  return transliterate(username)
    .toLowerCase()
    .replaceAll(/[^\da-z]/gv, "");
}

type UsernameResult =
  | {
      readonly normalizedUsername: string;
      readonly username: string;
      readonly error?: undefined;
    }
  | { readonly error: string };

export function parseUsername(rawUsername: string): UsernameResult {
  const username = rawUsername.trim().replaceAll(/\s+/gv, " ");
  const normalizedUsername = normalizeUsername(username);

  return normalizedUsername === "" || !USERNAME_REGEX.test(username)
    ? {
        error:
          "Usernames must be 2 to 25 letters, numbers, spaces, dots, dashes, or underscores.",
      }
    : {
        normalizedUsername,
        username,
      };
}

type NewUsernameResult =
  | { readonly newUsername: string | null; readonly error?: undefined }
  | { readonly error: string; readonly newUsername?: undefined };

/**
 * Checks the name that a player asks for when they submit a streak. The new username is null if it
 * is the same as the current one.
 */
export async function parseNewUsername(
  db: Database,
  userId: string,
  currentUsername: string,
  rawUsername: string,
): Promise<NewUsernameResult> {
  if (rawUsername.trim() === currentUsername) {
    return { newUsername: null };
  }

  const parsed = parseUsername(rawUsername);
  if (parsed.error !== undefined) {
    return { error: parsed.error };
  }

  const numTaken = await db.$count(
    user,
    and(
      eq(user.normalizedUsername, parsed.normalizedUsername),
      ne(user.id, userId),
    ),
  );
  return numTaken > 0
    ? { error: USERNAME_TAKEN_ERROR }
    : { newUsername: parsed.username };
}

/** Players can only do this once. Returns an error message if it did not work. */
export async function setUsername(
  db: Database,
  userId: string,
  rawUsername: string,
): Promise<string | undefined> {
  const parsed = parseUsername(rawUsername);
  if (parsed.error !== undefined) {
    return parsed.error;
  }

  const { normalizedUsername, username } = parsed;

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
      return USERNAME_TAKEN_ERROR;
    }

    throw error;
  }
}
