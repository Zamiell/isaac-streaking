import { CategoryTabs } from "@/components/CategoryTabs";
import { ExternalLink } from "@/components/ExternalLink";
import { getDB } from "@/db";
import { signIn } from "@/lib/actions";
import { canModerate, getAuth, getUserIfAvailable } from "@/lib/auth";
import type { CategorySlug } from "@/lib/categories";
import { findCategory } from "@/lib/categories";
import { STATUS_TEXT } from "@/lib/format";
import { getLeaderboard } from "@/lib/leaderboard";
import { SPREADSHEET_URL } from "@/lib/links";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

const STATUS_ICONS = {
  alive: "/status/alive.png",
  dead: "/status/dead.png",
  dropped: "/status/dropped.png",
  on_pause: "/status/on-pause.png",
  unknown: "/status/unknown.png",
} as const;

const CELL_CLASS = "px-1 py-2 sm:px-3";

type Props = PageProps<"/leaderboards/[category]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const category = findCategory(slug);
  return category === undefined
    ? {}
    : { title: `${category.name} Leaderboard` };
}

/** Returns undefined if the database is not configured or not working. */
async function getEntries(category: CategorySlug) {
  const db = getDB();
  if (db === undefined) {
    return undefined;
  }

  try {
    return await getLeaderboard(db, category);
  } catch (error) {
    console.error("Failed to get the leaderboard:", error);
    return undefined;
  }
}

export default async function LeaderboardPage({ params }: Props) {
  const { category: slug } = await params;
  const category = findCategory(slug);
  if (category === undefined) {
    notFound();
  }

  const user = await getUserIfAvailable();
  const entries = await getEntries(category.slug);
  const isModerator = user !== undefined && canModerate(user);

  return (
    <main className="mx-auto max-w-6xl">
      <CategoryTabs current={category.slug} />

      <div className="paper">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 sm:px-3">
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{category.name}</h1>
            <p className="mt-1 max-w-xl sm:text-xl">
              {category.goalDescription}
            </p>
          </div>
          {user !== undefined && (
            <div className="flex flex-wrap gap-3">
              {isModerator && (
                <Link
                  className="button button-secondary sm:text-xl"
                  href={`/review/add?category=${category.slug}`}
                >
                  Add a player
                </Link>
              )}
              <Link className="button sm:text-xl" href="/submit">
                Add your streak
              </Link>
            </div>
          )}
          {user === undefined && getAuth() !== undefined && (
            <form action={signIn}>
              <button className="button sm:text-xl" type="submit">
                Sign in to add your streak
              </button>
            </form>
          )}
        </div>

        {entries === undefined || entries.length === 0 ? (
          <p className="py-12 text-center text-xl">
            {entries === undefined
              ? "The leaderboard is not available right now."
              : "No streaks have been approved yet."}
          </p>
        ) : (
          <table className="w-full text-left text-sm sm:text-xl">
            <thead className="text-faded">
              <tr>
                {["Rank", "Name", "Streak", "Status", "Clip"].map((name) => (
                  <th
                    className={`${CELL_CLASS} border-b-4 border-ink font-normal`}
                    key={name}
                    scope="col"
                  >
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-3 divide-dotted divide-crease">
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className={CELL_CLASS}>{entry.rank}</td>
                  <td className={`${CELL_CLASS} font-medium wrap-anywhere`}>
                    {entry.profileUrl === null ? (
                      entry.name
                    ) : (
                      <a
                        className="text-ink no-underline hover:underline"
                        href={entry.profileUrl}
                        rel="nofollow noreferrer"
                      >
                        {entry.name}
                      </a>
                    )}
                  </td>
                  <td className={`${CELL_CLASS} font-bold tabular-nums`}>
                    {entry.length}
                  </td>
                  <td className={CELL_CLASS}>
                    <span className="flex flex-col items-center gap-x-3 max-sm:text-xs sm:flex-row">
                      <Image
                        alt=""
                        className="h-8.5 w-10 object-contain [image-rendering:pixelated]"
                        height={34}
                        src={STATUS_ICONS[entry.status]}
                        unoptimized
                        width={40}
                      />
                      {STATUS_TEXT[entry.status]}
                    </span>
                  </td>
                  <td className={CELL_CLASS}>
                    {entry.videoUrl !== null && (
                      <a href={entry.videoUrl} rel="nofollow noreferrer">
                        Watch
                      </a>
                    )}
                    {isModerator && entry.player !== user.id && (
                      <Link
                        aria-label={`Edit the streak of ${entry.name}`}
                        className="block text-sm sm:text-base"
                        href={`/review/edit/${entry.id}`}
                      >
                        Edit
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {entries?.some(({ isImported }) => isImported) === true && (
          <p className="mt-6 text-faded sm:px-3">
            Some of these streaks are from{" "}
            <ExternalLink href={SPREADSHEET_URL}>the spreadsheet</ExternalLink>,
            so their status might be out of date.
          </p>
        )}
      </div>
    </main>
  );
}
