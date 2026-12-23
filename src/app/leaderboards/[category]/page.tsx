import { ExternalLink } from "@/components/ExternalLink";
import { PageHeading } from "@/components/PageHeading";
import { getDB } from "@/db";
import { signIn } from "@/lib/actions";
import { getAuth, getUserIfAvailable } from "@/lib/auth";
import type { CategorySlug } from "@/lib/categories";
import { findCategory } from "@/lib/categories";
import { getLeaderboard } from "@/lib/leaderboard";
import { SPREADSHEET_URL } from "@/lib/links";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

const STATUS_TEXT = {
  alive: "Alive",
  dead: "Dead",
  dropped: "Dropped",
  on_pause: "On pause",
  unknown: "Unknown",
} as const;

type Props = PageProps<"/leaderboards/[category]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const category = findCategory(slug);
  return category === undefined
    ? {}
    : { title: `${category.character} Leaderboard` };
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

  return (
    <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <PageHeading>
        <Image
          alt=""
          className="h-12 w-auto"
          height={48}
          src={category.image}
          unoptimized
          width={40}
        />
        {category.character} Leaderboard
      </PageHeading>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium">{category.goal}</h2>
          <p className="text-sm text-gray-700">{category.goalDescription}</p>
        </div>
        {user !== undefined && (
          <Link className="button hover:text-white" href="/submit">
            Add your streak
          </Link>
        )}
        {user === undefined && getAuth() !== undefined && (
          <form action={signIn}>
            <button className="button" type="submit">
              Sign in to add your streak
            </button>
          </form>
        )}
      </div>

      {entries === undefined || entries.length === 0 ? (
        <p className="rounded-lg bg-gray-50 px-6 py-12 text-center text-gray-700">
          {entries === undefined
            ? "The leaderboard is not available right now."
            : "No streaks have been approved yet."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg shadow ring-1 ring-black/5">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>
                {["Rank", "Name", "Streak", "Status", "VOD"].map((name) => (
                  <th className="px-6 py-3.5 font-bold" key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr className="even:bg-gray-50" key={entry.id}>
                  <td className="px-6 py-4">{entry.rank}</td>
                  <td className="px-6 py-4 font-medium">
                    {entry.profileUrl === null ? (
                      entry.name
                    ) : (
                      <a href={entry.profileUrl} rel="nofollow noreferrer">
                        {entry.name}
                      </a>
                    )}
                  </td>
                  <td className="px-6 py-4">{entry.length}</td>
                  <td className="px-6 py-4">{STATUS_TEXT[entry.status]}</td>
                  <td className="px-6 py-4">
                    {entry.videoUrl !== null && (
                      <a href={entry.videoUrl} rel="nofollow noreferrer">
                        Watch
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {entries?.some(({ profileUrl }) => profileUrl !== null) === true && (
        <p className="mt-4 text-sm text-gray-600">
          Players with a linked name are from{" "}
          <ExternalLink href={SPREADSHEET_URL}>
            the old spreadsheet
          </ExternalLink>
          . Their status might be out of date.
        </p>
      )}
    </main>
  );
}
