import { PageHeading } from "@/components/PageHeading";
import { SubmitForm } from "@/components/SubmitForm";
import { requireUser } from "@/lib/auth";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Submit" };

export default async function SubmitPage() {
  await requireUser();

  return (
    <main className="mx-auto max-w-3xl px-4">
      <PageHeading>Submit your wins</PageHeading>
      <p className="mb-6 text-gray-700">
        If you already have a streak going in the category, these wins are added
        to the end of it. A moderator will check them against{" "}
        <Link href="/about">the rules</Link> before they count.
      </p>
      <p className="mb-6 text-gray-700">
        Were you on the old spreadsheet? Ask a moderator on{" "}
        <a
          href="https://discord.gg/GwhUeQjHTF"
          rel="noopener noreferrer"
          target="_blank"
        >
          Discord
        </a>{" "}
        to link your old streaks to this account.
      </p>
      <SubmitForm />
    </main>
  );
}
