"use server";

import { getDB } from "@/db";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getAuth, getUser, requireModerator, requireUser } from "./auth";
import { CATEGORIES } from "./categories";
import { notifyClaim, notifySubmission } from "./discord";
import { linkPlayer, unlinkPlayer } from "./importedStreaks";
import { parseRuns } from "./runs";
import {
  claimSubmission,
  releaseSubmission,
  reviewSubmission,
  revokeStreak,
  submitRuns,
  withdrawSubmission,
} from "./submissions";
import { setUsername } from "./users";

export interface FormState {
  readonly error?: string;

  /** What the user typed, since React clears the form after an action. */
  readonly values?: Readonly<Record<string, string>>;
}

const usernameSchema = z.object({ username: z.string() });

const submitSchema = z.object({
  category: z.enum(CATEGORIES.map(({ slug }) => slug)),
  endsStreak: z.literal("on").optional(),
  runs: z.string(),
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

const reviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  note: noteSchema,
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

  const input = submitSchema.parse(Object.fromEntries(formData));
  const values = {
    category: input.category,
    endsStreak: input.endsStreak ?? "",
    runs: input.runs,
  };

  const parsed = parseRuns(input.runs);
  if (parsed.error !== undefined) {
    return {
      error: parsed.error,
      values,
    };
  }

  const endsStreak = input.endsStreak === "on";
  const error = await submitRuns(
    db,
    user.id,
    input.category,
    parsed.runs,
    endsStreak,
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
      category: input.category,
      endsStreak,
      numRuns: parsed.runs.length,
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
      numRuns: result.numRuns,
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
  const { db, user } = await requireModerator();
  const { decision, note, submissionId } = reviewSchema.parse(
    Object.fromEntries(formData),
  );

  const error = await reviewSubmission(
    db,
    user.id,
    submissionId,
    decision === "approve",
    note,
  );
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
