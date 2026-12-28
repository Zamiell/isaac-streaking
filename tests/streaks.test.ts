import type { Database } from "@/db";
import * as schema from "@/db/schema";
import { addStreak } from "@/lib/addStreak";
import type { CategorySlug } from "@/lib/categories";
import { editStreak, renamePlayer } from "@/lib/editStreak";
import {
  findMatchingPlayer,
  getUnlinkedPlayers,
  linkPlayer,
  unlinkPlayer,
} from "@/lib/importedStreaks";
import { getLeaderboard } from "@/lib/leaderboard";
import {
  claimSubmission,
  getApprovedStreaks,
  getChannelUrl,
  getPendingSubmissions,
  getUserSubmissions,
  releaseSubmission,
  reviewSubmission,
  revokeStreak,
  submitStreak,
  withdrawSubmission,
} from "@/lib/submissions";
import { parseNewUsername, setUsername } from "@/lib/users";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const client = new PGlite();
const pgliteDB = drizzle(client, { schema });
const db: Database = pgliteDB;

const MODERATOR = "moderator";
const CATEGORY = "eden";
const ACCENTED_ALICE = `${String.fromCodePoint(0xc0)}lice`;

const CHANNEL_URL = "https://www.twitch.tv/alice";
const CLIP_URL = "https://clips.twitch.tv/Rip";

async function submit(userId: string, length: number, endsStreak = false) {
  return await submitStreak(db, userId, CATEGORY, {
    channelUrl: CHANNEL_URL,
    clipUrl: endsStreak ? CLIP_URL : null,
    comment: null,
    endsStreak,
    length,
  });
}

async function reviewAll(isApproved = true) {
  const submissions = await getPendingSubmissions(db);
  for (const { id } of submissions) {
    // eslint-disable-next-line no-await-in-loop
    const result = await reviewSubmission(
      db,
      MODERATOR,
      id,
      isApproved,
      "note",
    );
    expect(result.error).toBeUndefined();
  }
}

async function getRows() {
  const entries = await getLeaderboard(db, CATEGORY);
  return entries.map(({ length, name, rank, status }) => [
    rank,
    name,
    length,
    status === "alive",
  ]);
}

beforeAll(async () => {
  await migrate(pgliteDB, { migrationsFolder: "drizzle" });
});

beforeEach(async () => {
  await db.delete(schema.user);
  await db.delete(schema.importedStreak);
  await db.insert(schema.user).values(
    ["alice", "bob", "carol", MODERATOR].map((id) => ({
      email: `${id}@example.com`,
      id,
      name: id,
      normalizedUsername: id,
      username: id,
    })),
  );
});

afterAll(async () => {
  await client.close();
});

describe("streaks", () => {
  it("only counts approved submissions", async () => {
    expect(await submit("alice", 3)).toBeUndefined();
    expect(await getRows()).toEqual([]);

    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 3, true]]);

    await submit("alice", 5);
    await reviewAll(false);
    expect(await getRows()).toEqual([[1, "alice", 3, true]]);
  });

  it("updates the current streak and shows the channel and clip", async () => {
    await submit("alice", 3);
    await reviewAll();
    await submit("alice", 5, true);
    await reviewAll();

    expect(await getRows()).toEqual([[1, "alice", 5, false]]);
    const [entry] = await getLeaderboard(db, CATEGORY);
    expect(entry).toMatchObject({
      profileUrl: CHANNEL_URL,
      videoUrl: CLIP_URL,
    });
  });

  it("starts a new streak after a loss and keeps the best one", async () => {
    await submit("alice", 4);
    await reviewAll();
    expect(await submit("alice", 4, true)).toBeUndefined();
    await reviewAll();
    await submit("alice", 2);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 4, false]]);

    await submit("alice", 5);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 5, true]]);
  });

  it("gives tied players the same rank", async () => {
    await submit("alice", 2);
    await submit("bob", 3);
    await submit("carol", 3);
    await reviewAll();
    expect(await getRows()).toEqual([
      [1, "bob", 3, true],
      [1, "carol", 3, true],
      [3, "alice", 2, true],
    ]);
  });

  it("hides banned players and separates categories", async () => {
    await submit("alice", 2);
    await submit("bob", 1);
    await reviewAll();
    await db
      .update(schema.user)
      .set({ isBanned: true })
      .where(eq(schema.user.id, "alice"));
    expect(await getRows()).toEqual([[1, "bob", 1, true]]);
    expect(await getLeaderboard(db, "lost")).toEqual([]);
  });

  it("combines imported streaks with submitted ones", async () => {
    const imported = {
      category: CATEGORY,
      playerName: "Alice_TV",
      profileUrl: "https://www.twitch.tv/alice_tv",
      status: "on_pause",
    } as const;
    await db.insert(schema.importedStreak).values([
      {
        ...imported,
        length: 5,
      },
      {
        ...imported,
        length: 3,
      },
      {
        ...imported,
        category: "lost",
        length: 9,
      },
    ]);
    await submit("alice", 2);
    await submit("bob", 5);
    await reviewAll();

    const entries = await getLeaderboard(db, CATEGORY);
    expect(
      entries.map(({ length, name, rank, status }) => [
        rank,
        name,
        length,
        status,
      ]),
    ).toEqual([
      [1, "Alice_TV", 5, "on_pause"],
      [1, "bob", 5, "alive"],
      [3, "alice", 2, "alive"],
    ]);

    // Link the imported streaks to the account.
    await db.update(schema.importedStreak).set({ userId: "alice" });
    expect(await getRows()).toEqual([
      [1, "alice", 5, false],
      [1, "bob", 5, true],
    ]);

    await db
      .update(schema.user)
      .set({ isBanned: true })
      .where(eq(schema.user.id, "alice"));
    expect(await getRows()).toEqual([[1, "bob", 5, true]]);
  });

  it("rejects bad submissions", async () => {
    await submit("alice", 3);
    expect(await submit("alice", 4)).toContain("waiting for review");
    await reviewAll();
    expect(await submit("alice", 2)).toContain("already has 3 wins");
    expect(await submit("alice", 2, true)).toContain("already has 3 wins");
    expect(await submit("alice", 3)).toContain("already listed with 3 wins");
    expect(await submit("alice", 3, true)).toBeUndefined();
  });

  it("shows moderators what the streak was before", async () => {
    await submit("alice", 3);
    const [first] = await getPendingSubmissions(db);
    expect(first?.previousLength).toBeNull();
    await reviewAll();
    await submit("alice", 90);
    await reviewAll(false);
    await submit("alice", 5);
    const [second] = await getPendingSubmissions(db);
    expect(second).toMatchObject({
      length: 5,
      previousLength: 3,
    });
  });

  it("remembers the channel", async () => {
    expect(await getChannelUrl(db, "alice")).toBeUndefined();
    await submit("alice", 1);
    expect(await getChannelUrl(db, "alice")).toBe(CHANNEL_URL);
    expect(await getChannelUrl(db, "bob")).toBeUndefined();
  });

  it("allows the same total after a rejection", async () => {
    await submit("alice", 1);
    await reviewAll(false);
    expect(await submit("alice", 1)).toBeUndefined();

    const submissions = await getUserSubmissions(db, "alice");
    expect(
      submissions.map(({ reviewNote, status }) => [status, reviewNote]),
    ).toEqual([
      ["pending", null],
      ["rejected", "note"],
    ]);
  });

  it("lets players withdraw only their own pending submissions", async () => {
    await submit("alice", 1);
    const [first] = await getPendingSubmissions(db);
    await withdrawSubmission(db, "bob", first?.id ?? 0);
    expect(await getPendingSubmissions(db)).toHaveLength(1);
    await withdrawSubmission(db, "alice", first?.id ?? 0);
    expect(await getUserSubmissions(db, "alice")).toEqual([]);

    expect(await submit("alice", 2)).toBeUndefined();
    const [second] = await getPendingSubmissions(db);
    await reviewAll();
    await withdrawSubmission(db, "alice", second?.id ?? 0);
    expect(await getRows()).toEqual([[1, "alice", 2, true]]);
  });

  it("lets one moderator at a time claim a submission", async () => {
    await submit("alice", 2);
    const [pending] = await getPendingSubmissions(db);
    const id = pending?.id ?? 0;

    async function getClaimer() {
      const [row] = await getPendingSubmissions(db);
      return row?.claimerUsername;
    }

    const own = await claimSubmission(db, "alice", id, false);
    expect(own.error).toContain("own");
    expect(await claimSubmission(db, MODERATOR, id, false)).toEqual({
      category: CATEGORY,
      endsStreak: false,
      length: 2,
      username: "alice",
    });
    expect(await getClaimer()).toBe(MODERATOR);

    const late = await claimSubmission(db, "bob", id, false);
    expect(late.error).toContain("Another moderator");
    const takeover = await claimSubmission(db, "bob", id, true);
    expect(takeover.error).toBeUndefined();
    await releaseSubmission(db, MODERATOR, id);
    expect(await getClaimer()).toBe("bob");
    await releaseSubmission(db, "bob", id);
    expect(await getClaimer()).toBeNull();

    // A claim does not stop other moderators.
    await claimSubmission(db, "bob", id, false);
    await reviewAll();
    const reviewed = await claimSubmission(db, "bob", id, true);
    expect(reviewed.error).toContain("already reviewed");
  });

  it("revokes an entire streak", async () => {
    await submit("alice", 2);
    await reviewAll();
    await submit("alice", 5);
    await reviewAll();
    await submit("alice", 6);
    const [approved] = await getApprovedStreaks(db);
    expect(approved).toMatchObject({
      length: 5,
      username: "alice",
    });
    const id = approved?.id ?? 0;

    expect(await revokeStreak(db, "alice", id, "fake")).toContain("own");
    expect(await revokeStreak(db, MODERATOR, id, "")).toContain("reason");
    expect(await revokeStreak(db, MODERATOR, id, "fake")).toBeUndefined();
    expect(await revokeStreak(db, MODERATOR, id, "fake")).toContain("already");

    expect(await getRows()).toEqual([]);
    expect(await getApprovedStreaks(db)).toEqual([]);
    expect(await getPendingSubmissions(db)).toEqual([]);
    const submissions = await getUserSubmissions(db, "alice");
    expect(
      submissions.map(({ revokeNote, status }) => [status, revokeNote]),
    ).toEqual([
      ["rejected", "fake"],
      ["approved", "fake"],
      ["approved", "fake"],
    ]);

    // The next submission starts a new streak.
    await submit("alice", 1);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 1, true]]);
  });

  it("restricts reviews", async () => {
    await submit("alice", 1);
    const [pending] = await getPendingSubmissions(db);
    const id = pending?.id ?? 0;

    const own = await reviewSubmission(db, "alice", id, true, "");
    expect(own.error).toContain("own");
    const noReason = await reviewSubmission(db, MODERATOR, id, false, "");
    expect(noReason.error).toContain("reason");
    expect(await reviewSubmission(db, MODERATOR, id, true, "")).toEqual({
      category: CATEGORY,
      endsStreak: false,
      length: 1,
      username: "alice",
    });
    const late = await reviewSubmission(db, MODERATOR, id, true, "");
    expect(late.error).toContain("already reviewed");
  });
});

describe("linkPlayer", () => {
  const profileUrl = "https://www.twitch.tv/old_player";

  async function addImported(
    length: number,
    status: "alive" | "dead" | "on_pause",
    category: CategorySlug = CATEGORY,
  ) {
    await db.insert(schema.importedStreak).values({
      category,
      length,
      playerName: "Old_Player",
      profileUrl,
      status,
    });
  }

  async function link(username = "alice") {
    return await linkPlayer(db, MODERATOR, profileUrl, username);
  }

  it("continues a streak that was still going", async () => {
    await addImported(40, "on_pause");
    await addImported(9, "dead", "lost");
    expect(await link()).toBeUndefined();
    expect(await getRows()).toEqual([[1, "alice", 40, false]]);

    expect(await getChannelUrl(db, "alice")).toBe(profileUrl);
    expect(await submit("alice", 2)).toContain("already has 40 wins");
    await submit("alice", 42);
    const [pending] = await getPendingSubmissions(db);
    expect(pending?.previousLength).toBe(40);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 42, true]]);

    await submit("alice", 42, true);
    await reviewAll();
    await submit("alice", 1);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 42, false]]);
  });

  it("loses the imported part when the streak is revoked", async () => {
    await addImported(40, "alive");
    await link();
    await submit("alice", 42);
    await reviewAll();
    const [approved] = await getApprovedStreaks(db);
    await revokeStreak(db, MODERATOR, approved?.id ?? 0, "fake");
    expect(await getRows()).toEqual([]);
  });

  it("can end an imported streak without any new wins", async () => {
    await addImported(40, "alive");
    await link();
    expect(await submit("alice", 40, true)).toBeUndefined();
    await reviewAll();
    const [entry] = await getLeaderboard(db, CATEGORY);
    expect(entry).toMatchObject({
      length: 40,
      status: "dead",
      videoUrl: CLIP_URL,
    });
  });

  it("does not lose wins from before the account was linked", async () => {
    await submit("alice", 43, true);
    await reviewAll();
    await submit("alice", 1);
    await reviewAll();
    await addImported(40, "alive");
    await link();
    expect(await getRows()).toEqual([[1, "alice", 43, false]]);
  });

  it("does not continue a streak that was over", async () => {
    await addImported(40, "dead");
    await link();
    await submit("alice", 2);
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 40, false]]);
  });

  it("rejects bad links", async () => {
    await addImported(40, "alive");
    expect(await link("nobody")).toContain("no account");
    expect(await link(MODERATOR)).toContain("Another moderator");
    await link();
    expect(await link("bob")).toContain("already linked");
    expect(await getUnlinkedPlayers(db)).toEqual([]);
  });

  it("can be undone", async () => {
    await addImported(40, "alive");
    await link();
    await submit("alice", 42);
    await reviewAll();
    await unlinkPlayer(db, MODERATOR, profileUrl);
    expect(await getRows()).toEqual([
      [1, "alice", 42, true],
      [2, "Old_Player", 40, true],
    ]);
    expect(await link("bob")).toBeUndefined();
  });

  it("restores a continued streak when a wrong link is undone", async () => {
    await addImported(40, "on_pause");
    await submit("alice", 3, true);
    await reviewAll();
    await link();
    expect(await getRows()).toEqual([[1, "alice", 40, false]]);

    await unlinkPlayer(db, MODERATOR, profileUrl);
    const [entry] = await getLeaderboard(db, CATEGORY);
    expect(entry).toMatchObject({
      length: 40,
      status: "on_pause",
    });

    await link("bob");
    await submit("bob", 41);
    await reviewAll();
    expect(await getRows()).toEqual([
      [1, "bob", 41, true],
      [2, "alice", 3, false],
    ]);
  });

  it("does not let moderators unlink their own account", async () => {
    await addImported(40, "alive");
    await link();
    await unlinkPlayer(db, "alice", profileUrl);
    expect(await getUnlinkedPlayers(db)).toEqual([]);
  });
});

async function getTopEntry() {
  const [entry] = await getLeaderboard(db, CATEGORY);
  return entry;
}

async function addOldPlayer(userId: string | null = null) {
  const [row] = await db
    .insert(schema.importedStreak)
    .values({
      category: CATEGORY,
      length: 40,
      playerName: "Old_Player",
      profileUrl: "https://www.twitch.tv/old_player",
      status: "alive",
      userId,
      videoUrl: "https://drive.google.com/old",
    })
    .returning({ id: schema.importedStreak.id });
  return `imported-${row?.id}`;
}

describe("editStreak", () => {
  const edit = {
    clipUrl: "",
    length: "9",
    status: "alive",
  } as const;

  it("edits a submitted streak and keeps a record", async () => {
    await submit("alice", 5);
    await reviewAll();
    const entry = await getTopEntry();
    const id = entry?.id ?? "";

    expect(
      await editStreak(db, MODERATOR, id, {
        clipUrl: CLIP_URL,
        length: "4",
        status: "dead",
      }),
    ).toBeUndefined();
    expect(await getTopEntry()).toMatchObject({
      length: 4,
      profileUrl: CHANNEL_URL,
      status: "dead",
      videoUrl: CLIP_URL,
    });
    const submissions = await getUserSubmissions(db, "alice");
    expect(submissions.map(({ length }) => length)).toEqual([4, 5]);

    // The player can now start a new streak, which means that the old one has to stay over.
    await submit("alice", 1);
    expect(await editStreak(db, MODERATOR, id, edit)).toContain("newer streak");
    expect(await getRows()).toEqual([[1, "alice", 4, false]]);
  });

  it("edits an imported streak", async () => {
    const id = await addOldPlayer();
    const clipUrl = "https://drive.google.com/old";
    const changes = {
      clipUrl,
      length: "45",
      status: "dropped",
    } as const;
    expect(await editStreak(db, MODERATOR, id, changes)).toBeUndefined();
    expect(await getTopEntry()).toMatchObject({
      length: 45,
      status: "dropped",
      videoUrl: clipUrl,
    });
    expect(
      await editStreak(db, MODERATOR, id, {
        ...changes,
        clipUrl: "https://drive.google.com/new",
      }),
    ).toContain("Twitch or YouTube");
  });

  it("ends the continuation of an imported streak", async () => {
    const id = await addOldPlayer();
    await linkPlayer(
      db,
      MODERATOR,
      "https://www.twitch.tv/old_player",
      "alice",
    );
    expect(
      await editStreak(db, MODERATOR, id, {
        clipUrl: "",
        length: "41",
        status: "dead",
      }),
    ).toBeUndefined();

    // This would be too low if it still continued the old streak.
    expect(await submit("alice", 1)).toBeUndefined();
    await reviewAll();
    expect(await getRows()).toEqual([[1, "alice", 41, false]]);
  });

  it.each(["on_pause", "dropped", "unknown"] as const)(
    "can set a submitted streak to %s",
    async (status) => {
      await submit("alice", 5);
      await reviewAll();
      const entry = await getTopEntry();
      const changes = {
        clipUrl: "",
        length: "5",
        status,
      };
      expect(
        await editStreak(db, MODERATOR, entry?.id ?? "", changes),
      ).toBeUndefined();
      expect(await getTopEntry()).toMatchObject({ status });

      // Only a streak that is on pause can be continued.
      const error = await submit("alice", 4);
      if (status === "on_pause") {
        expect(error).toContain("already has 5 wins");
        await submit("alice", 6);
        await reviewAll();
        expect(await getRows()).toEqual([[1, "alice", 6, true]]);
      } else {
        expect(error).toBeUndefined();
      }
    },
  );

  it("shows the exact status of a linked streak", async () => {
    const id = await addOldPlayer();
    await linkPlayer(
      db,
      MODERATOR,
      "https://www.twitch.tv/old_player",
      "alice",
    );
    await editStreak(db, MODERATOR, id, {
      clipUrl: "",
      length: "40",
      status: "dropped",
    });
    expect(await getTopEntry()).toMatchObject({ status: "dropped" });
  });

  it("rejects bad edits", async () => {
    await submit("alice", 5);
    await reviewAll();
    const entry = await getTopEntry();
    const id = entry?.id ?? "";
    expect(await editStreak(db, "alice", id, edit)).toContain("Another");
    expect(
      await editStreak(db, MODERATOR, id, {
        ...edit,
        length: "x",
      }),
    ).toContain("number");
    expect(await editStreak(db, MODERATOR, "streak-0", edit)).toContain(
      "not exist",
    );
    expect(await editStreak(db, MODERATOR, "x", edit)).toContain("not exist");

    await submit("alice", 6);
    expect(await editStreak(db, MODERATOR, id, edit)).toContain("Review that");

    const imported = await addOldPlayer("alice");
    expect(await editStreak(db, "alice", imported, edit)).toContain("Another");
  });
});

describe("approving a player who is already listed", () => {
  const profileUrl = "https://www.twitch.tv/old_player";

  it("replaces the old entry", async () => {
    await addOldPlayer();
    await submit("alice", 68);
    const [pending] = await getPendingSubmissions(db);
    const id = pending?.id ?? 0;
    const missing = await reviewSubmission(db, MODERATOR, id, true, "", "x");
    expect(missing.error).toContain("already linked");
    expect(await getPendingSubmissions(db)).toHaveLength(1);

    const result = await reviewSubmission(
      db,
      MODERATOR,
      id,
      true,
      "",
      profileUrl,
    );
    expect(result.error).toBeUndefined();
    expect(await getRows()).toEqual([[1, "alice", 68, true]]);
  });

  it("does not link the player when rejecting", async () => {
    await addOldPlayer();
    await submit("alice", 68);
    const [pending] = await getPendingSubmissions(db);
    await reviewSubmission(
      db,
      MODERATOR,
      pending?.id ?? 0,
      false,
      "fake",
      profileUrl,
    );
    expect(await getUnlinkedPlayers(db)).toHaveLength(1);
  });

  it("finds the player by channel and then by name", () => {
    const byName = {
      playerName: "Alice",
      profileUrl: "https://www.youtube.com/@other",
    };
    const byChannel = {
      playerName: "Other",
      profileUrl: "https://twitch.tv/Alice/",
    };
    const players = [byName, byChannel];
    expect(findMatchingPlayer(players, CHANNEL_URL, ["alice"])).toBe(byChannel);
    expect(findMatchingPlayer(players, null, [null, "alice"])).toBe(byName);
    expect(findMatchingPlayer(players, null, ["bob", null])).toBeUndefined();
  });
});

async function submitWithName(newUsername: string) {
  const input = {
    channelUrl: CHANNEL_URL,
    clipUrl: null,
    comment: null,
    endsStreak: false,
    length: 5,
  };
  await submitStreak(db, "alice", CATEGORY, input, newUsername);
  const [pending] = await getPendingSubmissions(db);
  return pending?.id ?? 0;
}

async function parseAliceName(name: string) {
  return await parseNewUsername(db, "alice", "alice", name);
}

describe("names", () => {
  it("checks the name in a submission", async () => {
    expect(await parseAliceName("alice")).toEqual({ newUsername: null });
    expect(await parseAliceName("Alice")).toEqual({ newUsername: "Alice" });
    expect(await parseAliceName(" Alice_TV ")).toEqual({
      newUsername: "Alice_TV",
    });
    const taken = await parseAliceName("B.ob");
    expect(taken.error).toContain("taken");
    const invalid = await parseAliceName("<b>");
    expect(invalid.error).toContain("must be");
  });

  it("changes the name when a submission is approved", async () => {
    const id = await submitWithName("Alice_TV");
    await reviewSubmission(db, MODERATOR, id, true, "");
    expect(await getRows()).toEqual([[1, "Alice_TV", 5, true]]);
  });

  it("does not approve a name that was taken in the meantime", async () => {
    const id = await submitWithName("Bob");
    const result = await reviewSubmission(db, MODERATOR, id, true, "");
    expect(result.error).toContain("taken");
    expect(await getPendingSubmissions(db)).toHaveLength(1);
  });

  it("lets moderators rename players with an account", async () => {
    await submit("alice", 5);
    await reviewAll();
    const entry = await getTopEntry();
    const id = entry?.id ?? "";
    expect(await renamePlayer(db, "alice", id, "New")).toContain("Another");
    expect(await renamePlayer(db, MODERATOR, id, "Bob")).toContain("taken");
    expect(await renamePlayer(db, MODERATOR, id, "New")).toBeUndefined();
    expect(await getRows()).toEqual([[1, "New", 5, true]]);
  });

  it("lets moderators rename players without an account", async () => {
    const id = await addOldPlayer();
    await addOldPlayer();
    expect(await renamePlayer(db, MODERATOR, id, " ")).toContain("name");
    expect(await renamePlayer(db, MODERATOR, id, "New")).toBeUndefined();
    const rows = await db.select().from(schema.importedStreak);
    expect(rows.map(({ playerName }) => playerName)).toEqual(["New", "New"]);
  });
});

describe("addStreak", () => {
  const input = {
    category: CATEGORY,
    channelUrl: "twitch.tv/New_Player",
    clipUrl: "",
    length: "30",
    playerName: " New_Player ",
    status: "alive",
  } as const;

  it("adds a streak for a player without an account", async () => {
    expect(await addStreak(db, MODERATOR, input)).toBeUndefined();
    const [entry] = await getLeaderboard(db, CATEGORY);
    expect(entry).toMatchObject({
      length: 30,
      name: "New_Player",
      profileUrl: "https://www.twitch.tv/New_Player",
      status: "alive",
    });
    expect(await getUnlinkedPlayers(db)).toHaveLength(1);
  });

  it("lists a player once, even if the link is written differently", async () => {
    await addStreak(db, MODERATOR, input);
    const other = {
      ...input,
      channelUrl: "https://twitch.tv/new_player/",
    };
    expect(await addStreak(db, MODERATOR, other)).toContain("already listed");
    expect(
      await addStreak(db, MODERATOR, {
        ...other,
        length: "31",
      }),
    ).toContain("Edit that one");
    expect(
      await addStreak(db, MODERATOR, {
        ...other,
        length: "50",
        status: "dead",
      }),
    ).toBeUndefined();
    expect(await getRows()).toEqual([[1, "New_Player", 50, false]]);
  });

  it("gives the streak to the account that uses the channel", async () => {
    await submit("alice", 5);
    await reviewAll();
    const lost = {
      ...input,
      category: "lost",
      channelUrl: CHANNEL_URL,
    } as const;
    expect(await addStreak(db, "alice", lost)).toContain("Another moderator");
    expect(await addStreak(db, MODERATOR, lost)).toBeUndefined();
    const [entry] = await getLeaderboard(db, "lost");
    expect(entry).toMatchObject({
      length: 30,
      name: "alice",
    });
    expect(
      await addStreak(db, MODERATOR, {
        ...lost,
        category: CATEGORY,
      }),
    ).toContain("Edit that one");
  });

  it.each([
    [{ playerName: " " }, "name"],
    [{ channelUrl: "https://youtu.be/abc" }, "channel"],
    [{ length: "0" }, "number"],
    [{ clipUrl: "https://example.com" }, "clip"],
  ])("rejects %j", async (changes, expected) => {
    const error = await addStreak(db, MODERATOR, {
      ...input,
      ...changes,
    });
    expect(error).toContain(expected);
  });
});

describe("setUsername", () => {
  beforeEach(async () => {
    await db.insert(schema.user).values({
      email: "new@example.com",
      id: "new",
      name: "new",
    });
  });

  it("rejects look-alike and invalid usernames", async () => {
    expect(await setUsername(db, "new", ACCENTED_ALICE)).toContain("taken");
    expect(await setUsername(db, "new", "a.lice")).toContain("taken");
    expect(await setUsername(db, "new", "<b>")).toContain("must be");
    expect(await setUsername(db, "new", "--")).toContain("must be");
  });

  it("can only be set once", async () => {
    expect(await setUsername(db, "new", " Dave  D ")).toBeUndefined();
    expect(await setUsername(db, "new", "Other")).toContain("already");
  });
});
