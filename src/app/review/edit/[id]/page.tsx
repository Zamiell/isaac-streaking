import { EditStreakForm } from "@/components/EditStreakForm";
import { PageHeading } from "@/components/PageHeading";
import { requireModerator } from "@/lib/auth";
import { getCategory } from "@/lib/categories";
import { getEditableStreak } from "@/lib/editStreak";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Edit streak" };

export default async function EditStreakPage({
  params,
}: PageProps<"/review/edit/[id]">) {
  const { db } = await requireModerator();
  const { id } = await params;
  const streak = await getEditableStreak(db, id);
  if (streak === undefined) {
    notFound();
  }

  return (
    <main className="paper mx-auto max-w-4xl">
      <PageHeading>Edit streak</PageHeading>
      <p className="mb-6 text-lg font-medium">
        {streak.name}, {getCategory(streak.category).name}
      </p>
      <EditStreakForm streak={streak} />
    </main>
  );
}
