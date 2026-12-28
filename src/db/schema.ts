import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { CategorySlug } from "../lib/categories";

// Row-level security is enabled on every table (with no policies) so that nothing is exposed if the
// Neon Data API is ever turned on. The app connects as the table owner, which bypasses it.

const createdAt = timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp({ withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

// -------------------------------------------------------------------------------------------------
// Better Auth tables: https://www.better-auth.com/docs/concepts/database
// -------------------------------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text().primaryKey(),

  /** The Discord display name. */
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt,
  updatedAt,

  /** The name on the leaderboards. Null until the user finishes registering. */
  username: text(),

  /** Prevents having both an "Alice" and an accented "Alice", for example. */
  normalizedUsername: text().unique(),

  isModerator: boolean().notNull().default(false),

  /** Banned users cannot submit and are hidden from the leaderboards. */
  isBanned: boolean().notNull().default(false),
}).enableRLS();

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt,
    updatedAt,
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index().on(table.userId)],
).enableRLS();

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),

    /** The Discord ID. */
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt,
    updatedAt,
  },
  (table) => [
    index().on(table.userId),
    unique().on(table.providerId, table.accountId),
  ],
).enableRLS();

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index().on(table.identifier)],
).enableRLS();

// -------------------------------------------------------------------------------------------------
// Streak tables
// -------------------------------------------------------------------------------------------------

/** Also used for the streaks from this website. */
export const importedStreakStatus = pgEnum("imported_streak_status", [
  "alive",
  "dead",
  "dropped",
  "on_pause",
  "unknown",
]);

export const streak = pgTable(
  "streak",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    /** Matches a slug in "categories.ts". */
    category: text().$type<CategorySlug>().notNull(),

    /** Whether the player can continue it, which includes streaks that are on pause. */
    isAlive: boolean().notNull().default(true),

    /**
     * What the leaderboards show. If null, it depends on `isAlive` (or on the imported streak that
     * this continues).
     */
    status: importedStreakStatus(),

    /** If set, this streak started in the spreadsheet. */
    importedStreakId: integer()
      .unique()
      .references((): AnyPgColumn => importedStreak.id, {
        onDelete: "set null",
      }),
    createdAt,

    /** If set, none of the streak counts, including the part from the spreadsheet. */
    revokedAt: timestamp({ withTimezone: true }),
    revokerId: text().references(() => user.id, { onDelete: "set null" }),
    revokeNote: text(),
  },
  (table) => [
    index().on(table.category),
    // A player can only be working on one streak per category at a time.
    uniqueIndex("streak_one_alive")
      .on(table.userId, table.category)
      .where(sql`${table.isAlive}`),
  ],
).enableRLS();

export const submissionStatus = pgEnum("submission_status", [
  "pending",
  "approved",
  "rejected",
]);

/** An update that a player sends about their streak. */
export const submission = pgTable(
  "submission",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    streakId: integer()
      .notNull()
      .references(() => streak.id, { onDelete: "cascade" }),
    status: submissionStatus().notNull().default("pending"),

    /** The total amount of wins in the streak so far, including any part from the spreadsheet. */
    length: integer().notNull().default(0),

    /** Whether the player lost the run that came after these wins. */
    endsStreak: boolean().notNull(),

    /** The Twitch or YouTube channel of the player. Only null for old submissions. */
    channelUrl: text(),

    /** Shows how the streak ended. */
    clipUrl: text(),
    comment: text(),

    /** Replaces the username of the player on approval. Null if they did not change it. */
    newUsername: text(),
    createdAt,

    /** The moderator who said that they are reviewing this. It does not stop other moderators. */
    claimerId: text().references(() => user.id, { onDelete: "set null" }),
    claimedAt: timestamp({ withTimezone: true }),
    reviewerId: text().references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp({ withTimezone: true }),
    reviewNote: text(),
  },
  (table) => [
    index().on(table.streakId),
    uniqueIndex("submission_one_pending")
      .on(table.streakId)
      .where(sql`${table.status} = 'pending'`),
  ],
).enableRLS();

/**
 * A single win. This is only a record of old submissions, since players used to have to list every
 * win.
 */
export const run = pgTable(
  "run",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    submissionId: integer()
      .notNull()
      .references(() => submission.id, { onDelete: "cascade" }),

    /** The order within the submission, starting at 1. */
    position: integer().notNull(),
    seed: text().notNull(),
    vodUrl: text().notNull(),
  },
  (table) => [unique().on(table.submissionId, table.position)],
).enableRLS();

/**
 * The streaks that were imported from the spreadsheet or added by a moderator. These do not have
 * any submissions.
 */
export const importedStreak = pgTable(
  "imported_streak",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),

    /** Matches a slug in "categories.ts". */
    category: text().$type<CategorySlug>().notNull(),
    playerName: text().notNull(),
    profileUrl: text().notNull(),

    /** Set by a moderator after the player makes an account. */
    userId: text().references(() => user.id, { onDelete: "set null" }),
    length: integer().notNull(),
    status: importedStreakStatus().notNull(),

    /** Usually a clip of how the streak ended. */
    videoUrl: text(),

    /** The moderator who added or last edited this, if any. */
    editorId: text().references(() => user.id, { onDelete: "set null" }),
    editedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index().on(table.category), index().on(table.userId)],
).enableRLS();
