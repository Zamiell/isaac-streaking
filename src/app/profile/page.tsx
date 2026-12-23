import { PageHeading } from "@/components/PageHeading";
import { WithdrawForm } from "@/components/WithdrawForm";
import { requireUser } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { formatDate, formatSubmission } from "@/lib/format";
import { getUserSubmissions } from "@/lib/submissions";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Profile" };

const STATUS_TEXT = {
  approved: "Approved",
  pending: "Waiting for review",
  rejected: "Rejected",
} as const;

export default async function ProfilePage() {
  const { db, user } = await requireUser();
  const submissions = await getUserSubmissions(db, user.id);

  return (
    <main className="mx-auto max-w-3xl px-4">
      <PageHeading>{user.username}</PageHeading>
      <h2 className="mb-4 text-xl font-medium">Your submissions</h2>

      {submissions.length === 0 ? (
        <p className="text-gray-700">
          You have not submitted anything yet.{" "}
          <Link href="/submit">Submit your wins</Link>.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {submissions.map((submission) => {
            const isRevoked =
              submission.revokedAt !== null && submission.status === "approved";
            const note = isRevoked
              ? submission.revokeNote
              : submission.reviewNote;
            return (
              <li className="py-4" key={submission.id}>
                <p className="font-medium">
                  {getCategory(submission.category).name}:{" "}
                  {formatSubmission(submission.numRuns, submission.endsStreak)}
                </p>
                <p className="text-sm text-gray-600">
                  {isRevoked
                    ? "Streak revoked"
                    : STATUS_TEXT[submission.status]}
                  , submitted on {formatDate(submission.createdAt)}
                </p>
                {submission.status === "pending" && (
                  <WithdrawForm submissionId={submission.id} />
                )}
                {note !== null && (
                  <p className="mt-1 text-sm">Moderator note: {note}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
