import { ExternalLink } from "@/components/ExternalLink";
import { PageHeading } from "@/components/PageHeading";
import { SubmitForm } from "@/components/SubmitForm";
import { requireUser } from "@/lib/auth";
import { DISCORD_URL } from "@/lib/links";
import { getChannelUrl } from "@/lib/submissions";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Submit" };

export default async function SubmitPage() {
  const { db, user, username } = await requireUser();
  const channelUrl = await getChannelUrl(db, user.id);

  return (
    <main className="paper mx-auto max-w-4xl">
      <PageHeading>Submit your streak</PageHeading>
      <p className="mb-6">
        A moderator will check your streak against{" "}
        <Link href="/about">the rules</Link> before it counts. They can ask you
        for the seed and the VOD of any run, so submit updates as you go, while
        your VODs still exist.
      </p>
      <p className="mb-6">
        Are you already on a leaderboard? Ask a moderator on{" "}
        <ExternalLink href={DISCORD_URL}>Discord</ExternalLink> to link your old
        streaks to this account.
      </p>
      <SubmitForm channelUrl={channelUrl} username={username} />
    </main>
  );
}
