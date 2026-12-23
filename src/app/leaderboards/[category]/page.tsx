import { PageHeading } from "@/components/PageHeading";
import { getDB } from "@/db";
import { signIn } from "@/lib/actions";
import { getAuth, getUser } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { getLeaderboard } from "@/lib/streaks";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

type Props = PageProps<"/leaderboards/[category]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category: slug } = await params;
  const category = getCategory(slug);
  return category === undefined
    ? {}
    : { title: `${category.character} Leaderboard` };
}

/** Returns undefined if the database is not configured or not working. */
async function getEntries(category: string) {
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
  const category = getCategory(slug);
  if (category === undefined) {
    notFound();
  }

  const user = await getUser();
  const entries = await getEntries(slug);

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
                <tr className="even:bg-gray-50" key={entry.streakId}>
                  <td className="px-6 py-4">{entry.rank}</td>
                  <td className="px-6 py-4 font-medium">{entry.username}</td>
                  <td className="px-6 py-4">{entry.length}</td>
                  <td className="px-6 py-4">
                    {entry.isAlive ? "Alive" : "Dead"}
                  </td>
                  <td className="px-6 py-4">
                    <a href={entry.vodUrl} rel="nofollow noreferrer">
                      Latest win
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
