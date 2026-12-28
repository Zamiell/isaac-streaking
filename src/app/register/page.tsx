import { PageHeading } from "@/components/PageHeading";
import { RegisterForm } from "@/components/RegisterForm";
import { getUser } from "@/lib/auth";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Register" };

/** Everyone is sent here after signing in. */
export default async function RegisterPage() {
  const user = await getUser();
  if (user === undefined) {
    redirect("/");
  }

  if (typeof user.username === "string") {
    redirect("/profile");
  }

  return (
    <main className="paper mx-auto max-w-xl">
      <PageHeading>Pick a username</PageHeading>
      <p className="mb-6">
        This is the name shown on the leaderboards. To change it later, enter a
        new name when you submit a streak, or ask a moderator.
      </p>
      <RegisterForm defaultUsername={user.name} />
    </main>
  );
}
