import { ClaimForm } from "@/components/ClaimForm";
import { LinkPlayerForm } from "@/components/LinkPlayerForm";
import { PageHeading } from "@/components/PageHeading";
import { ReviewForm } from "@/components/ReviewForm";
import { release, unlink } from "@/lib/actions";
import { requireModerator } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { formatDate, formatSubmission, formatTimeAgo } from "@/lib/format";
import { getLinkedPlayers, getUnlinkedPlayers } from "@/lib/importedStreaks";
import { formatSeed } from "@/lib/runs";
import { getPendingSubmissions } from "@/lib/submissions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewPage() {
  const { db, user } = await requireModerator();
  const submissions = await getPendingSubmissions(db);
  const unlinkedPlayers = await getUnlinkedPlayers(db);
  const linkedPlayers = await getLinkedPlayers(db);

  return (
    <main className="mx-auto max-w-3xl px-4">
      <PageHeading>Review submissions</PageHeading>
      {submissions.length === 0 && (
        <p className="text-gray-700">Nothing is waiting for review.</p>
      )}
      <ul className="space-y-8">
        {submissions.map((submission) => (
          <li
            className="rounded-lg border border-gray-200 p-6"
            key={submission.id}
          >
            <h2 className="text-lg font-medium">
              {submission.username},{" "}
              {getCategory(submission.category).character}
            </h2>
            <p className="text-sm text-gray-600">
              {formatSubmission(
                submission.runs.length,
                submission.endsStreak,
                submission.importedLength,
              )}
              , submitted on {formatDate(submission.createdAt)}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm">
              {submission.claimerId !== null
                && submission.claimedAt !== null && (
                  <p className="font-medium">
                    {submission.claimerId === user.id
                      ? "You"
                      : submission.claimerUsername}{" "}
                    started reviewing this {formatTimeAgo(submission.claimedAt)}
                    .
                  </p>
                )}
              {submission.claimerId === user.id && (
                <form action={release}>
                  <input
                    name="submissionId"
                    type="hidden"
                    value={submission.id}
                  />
                  <button
                    className="cursor-pointer font-medium text-indigo-600 hover:text-indigo-800"
                    type="submit"
                  >
                    Release
                  </button>
                </form>
              )}
              {submission.claimerId !== user.id
                && submission.userId !== user.id && (
                  <ClaimForm
                    isTakeover={submission.claimerId !== null}
                    submissionId={submission.id}
                  />
                )}
            </div>
            <ol className="mt-4 max-h-96 list-decimal space-y-1 overflow-y-auto pl-10 text-sm">
              {submission.runs.map((run) => (
                <li key={run.id}>
                  <span className="mr-3 font-mono">{formatSeed(run.seed)}</span>
                  <a
                    className="break-all"
                    href={run.vodUrl}
                    rel="nofollow noreferrer"
                  >
                    {run.vodUrl}
                  </a>
                </li>
              ))}
            </ol>
            {submission.userId === user.id ? (
              <p className="mt-4 text-sm text-gray-700">
                Another moderator has to review your submission.
              </p>
            ) : (
              <ReviewForm submissionId={submission.id} />
            )}
          </li>
        ))}
      </ul>

      <section className="mt-16">
        <h2 className="mb-4 text-xl font-medium">
          Link players from the old spreadsheet
        </h2>
        <p className="mb-6 text-gray-700">
          Before you link a player, check that they own the channel. For
          example, their Discord profile can show a verified Twitch or YouTube
          account. If their streak was alive or on pause, their new wins are
          added to it.
        </p>
        <LinkPlayerForm players={unlinkedPlayers} />
        <ul className="mt-6 divide-y divide-gray-200">
          {linkedPlayers.map(({ playerName, profileUrl, userId, username }) => (
            <li
              className="flex items-center justify-between gap-4 py-3"
              key={profileUrl}
            >
              <span>
                <a href={profileUrl} rel="nofollow noreferrer">
                  {playerName}
                </a>{" "}
                is linked to {username}
              </span>
              {userId !== user.id && (
                <form action={unlink}>
                  <input name="profileUrl" type="hidden" value={profileUrl} />
                  <button
                    aria-label={`Unlink ${playerName}`}
                    className="cursor-pointer text-sm font-medium text-red-700 hover:text-red-900"
                    type="submit"
                  >
                    Unlink
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
