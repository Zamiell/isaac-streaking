import { AddStreakForm } from "@/components/AddStreakForm";
import { PageHeading } from "@/components/PageHeading";
import { requireModerator } from "@/lib/auth";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Add a streak" };

export default async function AddStreakPage({
  searchParams,
}: PageProps<"/review/add">) {
  await requireModerator();
  const { category } = await searchParams;

  return (
    <main className="paper mx-auto max-w-4xl">
      <PageHeading>Add a streak</PageHeading>
      <p className="mb-6">
        This is for players who did not submit their streak here. It goes on the
        leaderboard right away. The leaderboards only show the longest streak of
        each player.
      </p>
      <AddStreakForm
        category={typeof category === "string" ? category : undefined}
      />
    </main>
  );
}
