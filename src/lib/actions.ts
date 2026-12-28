"use server";

import type { Database } from "@/db";
import { getDB } from "@/db";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { addStreak } from "./addStreak";
import { getAuth, getUser, requireModerator, requireUser } from "./auth";
import { CATEGORIES } from "./categories";
import { notifyClaim, notifyReview, notifySubmission } from "./discord";
import { editStreak, getEditableStreak, renamePlayer } from "./editStreak";
import { linkPlayer, unlinkPlayer } from "./importedStreaks";
import { parseSubmission } from "./submissionInput";
import {
  claimSubmission,
  releaseSubmission,
  reviewSubmission,
  revokeStreak,
  submitStreak,
  withdrawSubmission,
} from "./submissions";
import { parseNewUsername, setUsername } from "./users";

export interface FormState {
  readonly error?: string;

  /** What the user typed, since React clears the form after an action. */
  readonly values?: Readonly<Record<string, string>>;
}

const usernameSchema = z.object({ username: z.string() });

const submitSchema = z.object({
  category: z.enum(CATEGORIES.map(({ slug }) => slug)),
  channelUrl: z.string().max(200),
  clipUrl: z.string().max(200),
  comment: z.string().max(500),
  leaderboardName: z.string().max(50),
  length: z.string(),
  status: z.enum(["alive", "over"]),
});

const linkSchema = z.object({
  profileUrl: z.string(),
  username: z.string().trim(),
});

const unlinkSchema = z.object({ profileUrl: z.string() });

const submissionIdSchema = z.coerce.number().int().positive();

const submissionSchema = z.object({ submissionId: submissionIdSchema });

const claimSchema = z.object({
  isTakeover: z.enum(["true", "false"]),
  submissionId: submissionIdSchema,
});

const noteSchema = z.string().trim().max(500);

const revokeSchema = z.object({
  note: noteSchema,
  streakId: z.coerce.number().int().positive(),
});

const statusSchema = z.enum([
  "alive",
  "dead",
  "dropped",
  "on_pause",
  "unknown",
]);

const newStreakSchema = z.object({
  category: z.enum(CATEGORIES.map(({ slug }) => slug)),
  channelUrl: z.string().max(200),
  clipUrl: z.string().max(500),
  length: z.string(),
  playerName: z.string().max(50),
  status: statusSchema,
});

const editSchema = z.object({
  clipUrl: z.string().max(500),
  id: z.string(),
  length: z.string(),
  status: statusSchema,
});

const renameSchema = z.object({
  id: z.string(),
  name: z.string().max(50),
});

const reviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: noteSchema,

  /** Empty if the player is new to the leaderboards. */
  profileUrl: z.string(),
  submissionId: submissionIdSchema,
});

export async function signIn(): Promise<void> {
  const result = await getAuth()?.api.signInSocial({
    body: {
      callbackURL: "/register",
      provider: "discord",
    },
  });

  redirect(result?.url ?? "/");
}

export async function signOut(): Promise<void> {
  await getAuth()?.api.signOut({ headers: await headers() });
  redirect("/");
}

export async function register(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await getUser();
  const db = getDB();
  if (user === undefined || db === undefined) {
    redirect("/");
  }

  const { username } = usernameSchema.parse(Object.fromEntries(formData));
  const error = await setUsername(db, user.id, username);
  if (error !== undefined) {
    return {
      error,
      values: {
        username,
      },
    };
  }

  redirect("/submit");
}

export async function submit(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user, username } = await requireUser();
  if (user.isBanned === true) {
    return { error: "You are banned from submitting streaks." };
  }

  const values = submitSchema.parse(Object.fromEntries(formData));
  const { error: parseError, input } = parseSubmission(values);
  if (parseError !== undefined) {
    return {
      error: parseError,
      values,
    };
  }

  const { error: nameError, newUsername } = await parseNewUsername(
    db,
    user.id,
    username,
    values.leaderboardName,
  );
  if (nameError !== undefined) {
    return {
      error: nameError,
      values,
    };
  }

  const error = await submitStreak(
    db,
    user.id,
    values.category,
    input,
    newUsername,
  );
  if (error !== undefined) {
    return {
      error,
      values,
    };
  }

  // This runs after the response, so that the player does not have to wait for Discord.
  after(async () => {
    await notifySubmission({
      category: values.category,
      endsStreak: input.endsStreak,
      length: input.length,
      username,
    });
  });

  redirect("/profile");
}

export async function withdraw(formData: FormData): Promise<void> {
  const { db, user } = await requireUser();
  const { submissionId } = submissionSchema.parse(Object.fromEntries(formData));
  await withdrawSubmission(db, user.id, submissionId);
  revalidatePath("/profile");
}

export async function claim(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user, username } = await requireModerator();
  const { isTakeover, submissionId } = claimSchema.parse(
    Object.fromEntries(formData),
  );

  const result = await claimSubmission(
    db,
    user.id,
    submissionId,
    isTakeover === "true",
  );

  // If it did not work, then the page is out of date.
  revalidatePath("/review");

  if (result.error !== undefined) {
    return { error: result.error };
  }

  after(async () => {
    await notifyClaim(username, {
      category: result.category,
      endsStreak: result.endsStreak,
      length: result.length,
      username: result.username ?? "Unknown",
    });
  });

  return {};
}

export async function release(formData: FormData): Promise<void> {
  const { db, user } = await requireModerator();
  const { submissionId } = submissionSchema.parse(Object.fromEntries(formData));
  await releaseSubmission(db, user.id, submissionId);
  revalidatePath("/review");
}

export async function review(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user, username } = await requireModerator();
  const { decision, note, profileUrl, submissionId } = reviewSchema.parse(
    Object.fromEntries(formData),
  );

  const isApproved = decision === "approve";
  const result = await reviewSubmission(
    db,
    user.id,
    submissionId,
    isApproved,
    note,
    profileUrl,
  );
  if (result.error !== undefined) {
    return {
      error: result.error,
      values: {
        note,
        profileUrl,
      },
    };
  }

  after(async () => {
    await notifyReview(username, isApproved, {
      category: result.category,
      endsStreak: result.endsStreak,
      length: result.length,
      username: result.username ?? "Unknown",
    });
  });

  revalidatePath("/review");
  return {};
}

export async function revoke(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await requireModerator();
  const { note, streakId } = revokeSchema.parse(Object.fromEntries(formData));

  const error = await revokeStreak(db, user.id, streakId, note);
  if (error !== undefined) {
    return {
      error,
      values: {
        note,
      },
    };
  }

  revalidatePath("/review");
  return {};
}

export async function add(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await requireModerator();
  const values = newStreakSchema.parse(Object.fromEntries(formData));

  const error = await addStreak(db, user.id, values);
  if (error !== undefined) {
    return {
      error,
      values,
    };
  }

  redirect(`/leaderboards/${values.category}`);
}

export async function edit(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await requireModerator();
  const values = editSchema.parse(Object.fromEntries(formData));

  const error = await editStreak(db, user.id, values.id, values);
  if (error !== undefined) {
    return {
      error,
      values,
    };
  }

  return await redirectToLeaderboard(db, values.id);
}

export async function rename(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await requireModerator();
  const values = renameSchema.parse(Object.fromEntries(formData));

  const error = await renamePlayer(db, user.id, values.id, values.name);
  if (error !== undefined) {
    return {
      error,
      values,
    };
  }

  return await redirectToLeaderboard(db, values.id);
}

async function redirectToLeaderboard(
  db: Database,
  streakId: string,
): Promise<never> {
  const found = await getEditableStreak(db, streakId);
  redirect(found === undefined ? "/" : `/leaderboards/${found.category}`);
}

export async function link(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await requireModerator();
  const values = linkSchema.parse(Object.fromEntries(formData));

  const error = await linkPlayer(
    db,
    user.id,
    values.profileUrl,
    values.username,
  );
  if (error !== undefined) {
    return {
      error,
      values,
    };
  }

  revalidatePath("/review");
  return {};
}

export async function unlink(formData: FormData): Promise<void> {
  const { db, user } = await requireModerator();
  const { profileUrl } = unlinkSchema.parse(Object.fromEntries(formData));
  await unlinkPlayer(db, user.id, profileUrl);
  revalidatePath("/review");
}
