import type { Database } from "@/db";
import { getDB } from "@/db";
import * as schema from "@/db/schema";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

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

const cache: { auth?: ReturnType<typeof createAuth> } = {};

/** Returns undefined if the site is missing the environment variables needed to sign in. */
export function getAuth(): ReturnType<typeof createAuth> | undefined {
  if (cache.auth !== undefined) {
    return cache.auth;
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

  cache.auth = createAuth(db, secret, clientId, clientSecret);
  return cache.auth;
}

export async function getUser() {
  const requestHeaders = await headers();
  const session = await getAuth()?.api.getSession({ headers: requestHeaders });
  return session?.user;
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

  if (user.isModerator !== true || user.isBanned === true) {
    redirect("/");
  }

  return {
    db,
    user,
  };
}
