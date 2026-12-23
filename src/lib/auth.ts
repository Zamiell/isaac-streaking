import type { Database } from "@/db";
import { getDB } from "@/db";
import * as schema from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

const DEFAULT_URL =
  process.env["VERCEL_ENV"] === "production"
    ? "https://www.isaacstreaking.com"
    : "http://localhost:3000";

function createAuth(
  db: Database,
  secret: string,
  clientId: string,
  clientSecret: string,
) {
  return betterAuth({
    baseURL: process.env["SITE_URL"] ?? DEFAULT_URL,
    database: drizzleAdapter(db, {
      schema,
      provider: "pg",
    }),
    plugins: [nextCookies()], // Must be the last plugin.
    secret,
    socialProviders: {
      discord: {
        clientId,
        clientSecret,
      },
    },
    user: {
      additionalFields: {
        // None of these can be set through the Better Auth API.
        isBanned: {
          input: false,
          required: false,
          type: "boolean",
        },
        isModerator: {
          input: false,
          required: false,
          type: "boolean",
        },
        username: {
          input: false,
          required: false,
          type: "string",
        },
      },
    },
  });
}

const authCache: { auth?: ReturnType<typeof createAuth> } = {};

/** Returns undefined if the site is missing the environment variables needed to sign in. */
export function getAuth(): ReturnType<typeof createAuth> | undefined {
  if (authCache.auth !== undefined) {
    return authCache.auth;
  }

  const db = getDB();
  const secret = process.env["AUTH_SECRET"] ?? "";
  const clientId = process.env["DISCORD_CLIENT_ID"] ?? "";
  const clientSecret = process.env["DISCORD_CLIENT_SECRET"] ?? "";

  if (
    db === undefined
    || secret === ""
    || clientId === ""
    || clientSecret === ""
  ) {
    return undefined;
  }

  authCache.auth = createAuth(db, secret, clientId, clientSecret);
  return authCache.auth;
}

/** Cached so that the header and the page share one session lookup per request. */
export const getUser = cache(async () => {
  const requestHeaders = await headers();
  const session = await getAuth()?.api.getSession({ headers: requestHeaders });
  return session?.user;
});

/** For public content, which has to keep working (as if signed out) when the database is down. */
export async function getUserIfAvailable() {
  // Next.js uses errors from this function to detect dynamic pages, so it must not be caught below.
  await headers();

  try {
    return await getUser();
  } catch (error) {
    console.error("Failed to get the user:", error);
    return undefined;
  }
}

type User = NonNullable<Awaited<ReturnType<typeof getUser>>>;

export function canModerate(user: User): boolean {
  return user.isModerator === true && user.isBanned !== true;
}

/** For pages and actions that need a signed in user who has picked a username. */
export async function requireUser() {
  const user = await getUser();
  const db = getDB();

  if (user === undefined || db === undefined) {
    redirect("/");
  }

  if (typeof user.username !== "string") {
    redirect("/register");
  }

  return {
    db,
    user,
  };
}

export async function requireModerator() {
  const { db, user } = await requireUser();

  if (!canModerate(user)) {
    redirect("/");
  }

  return {
    db,
    user,
  };
}
