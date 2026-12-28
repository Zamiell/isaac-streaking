import { ClaimForm } from "@/components/ClaimForm";
import { LinkPlayerForm } from "@/components/LinkPlayerForm";
import { PageHeading } from "@/components/PageHeading";
import { ReviewForm } from "@/components/ReviewForm";
import { RevokeForm } from "@/components/RevokeForm";
import { release, unlink } from "@/lib/actions";
import { requireModerator } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { formatDate, formatSubmission, formatTimeAgo } from "@/lib/format";
import {
  findMatchingPlayer,
  getLinkedPlayers,
  getUnlinkedPlayers,
} from "@/lib/importedStreaks";
import { getApprovedStreaks, getPendingSubmissions } from "@/lib/submissions";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewPage() {
  const { db, user } = await requireModerator();
  const submissions = await getPendingSubmissions(db);
  const approvedStreaks = await getApprovedStreaks(db);
  const unlinkedPlayers = await getUnlinkedPlayers(db);
  const linkedPlayers = await getLinkedPlayers(db);
  const linkedUserIds = new Set(linkedPlayers.map(({ userId }) => userId));

  return (
    <main className="paper mx-auto max-w-4xl">
      <PageHeading>Review submissions</PageHeading>
      {submissions.length === 0 && <p>Nothing is waiting for review.</p>}
      <ul className="space-y-8">
        {submissions.map((submission) => {
          const players = linkedUserIds.has(submission.userId)
            ? []
            : unlinkedPlayers;
          return (
            <li
              className="border-2 border-crease p-4 sm:p-6"
              key={submission.id}
            >
              <h2 className="text-lg font-medium">
                {submission.username}, {getCategory(submission.category).name}
              </h2>
              <p className="text-faded">
                {formatSubmission(
                  submission.length,
                  submission.endsStreak,
                  submission.previousLength,
                )}
                , submitted on {formatDate(submission.createdAt)}
              </p>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
                {submission.claimerId !== null
                  && submission.claimedAt !== null && (
                    <p className="font-medium">
                      {submission.claimerId === user.id
                        ? "You"
                        : submission.claimerUsername}{" "}
                      started reviewing this{" "}
                      {formatTimeAgo(submission.claimedAt)}.
                    </p>
                  )}
                {submission.claimerId === user.id && (
                  <form action={release}>
                    <input
                      name="submissionId"
                      type="hidden"
                      value={submission.id}
                    />
                    <button className="text-button" type="submit">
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
              <dl className="mt-4 space-y-1">
                {submission.newUsername !== null && (
                  <div>
                    <dt className="inline font-medium">
                      New name on the leaderboards:{" "}
                    </dt>
                    <dd className="inline wrap-anywhere">
                      {submission.newUsername}
                    </dd>
                  </div>
                )}
                {submission.channelUrl !== null && (
                  <div>
                    <dt className="inline font-medium">Channel: </dt>
                    <dd className="inline">
                      <a
                        className="wrap-anywhere"
                        href={submission.channelUrl}
                        rel="nofollow noreferrer"
                      >
                        {submission.channelUrl}
                      </a>
                    </dd>
                  </div>
                )}
                {submission.clipUrl !== null && (
                  <div>
                    <dt className="inline font-medium">Clip: </dt>
                    <dd className="inline">
                      <a
                        className="wrap-anywhere"
                        href={submission.clipUrl}
                        rel="nofollow noreferrer"
                      >
                        {submission.clipUrl}
                      </a>
                    </dd>
                  </div>
                )}
                {submission.comment !== null && (
                  <div>
                    <dt className="inline font-medium">Comment: </dt>
                    <dd className="inline wrap-anywhere whitespace-pre-line">
                      {submission.comment}
                    </dd>
                  </div>
                )}
              </dl>
              {submission.userId === user.id ? (
                <p className="mt-4">
                  Another moderator has to review your submission.
                </p>
              ) : (
                <ReviewForm
                  matchingPlayer={findMatchingPlayer(
                    players,
                    submission.channelUrl,
                    [submission.username, submission.newUsername],
                  )}
                  players={players}
                  submissionId={submission.id}
                />
              )}
            </li>
          );
        })}
      </ul>

      <section className="mt-16">
        <h2 className="mb-4 text-xl font-medium">Other players</h2>
        <p className="mb-6">
          You can add a streak for someone who did not submit it here. To edit a
          streak, use the links on the leaderboards.
        </p>
        <Link className="button" href="/review/add">
          Add a streak
        </Link>
      </section>

      <section className="mt-16">
        <h2 className="mb-4 text-xl font-medium">Approved streaks</h2>
        <p className="mb-6">
          If any win in a streak turns out to be fraudulent, revoke the streak.
          All of it is removed from the leaderboard, including any part from
          before the player used this website. You cannot undo this.
        </p>
        {approvedStreaks.length === 0 ? (
          <p>No streaks have been approved yet.</p>
        ) : (
          <ul className="divide-y divide-crease">
            {approvedStreaks.map((streak) => (
              <li className="py-3" key={streak.id}>
                <p className="font-medium">
                  {streak.username}, {getCategory(streak.category).name}
                </p>
                <p className="text-faded">
                  {formatSubmission(streak.length, !streak.isAlive)}
                </p>
                {streak.userId !== user.id && (
                  <details className="mt-1">
                    <summary className="text-button">Revoke</summary>
                    <RevokeForm streakId={streak.id} />
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-16">
        <h2 className="mb-4 text-xl font-medium">Link players to accounts</h2>
        <p className="mb-6">
          Before you link a player, check that they own the channel. For
          example, their Discord profile can show a verified Twitch or YouTube
          account. If their streak was alive or on pause, their next submission
          continues it.
        </p>
        <LinkPlayerForm players={unlinkedPlayers} />
        <ul className="mt-6 divide-y divide-crease">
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
                    className="text-button"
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
