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
    <main className="mx-auto max-w-md px-4">
      <PageHeading>Pick a username</PageHeading>
      <p className="mb-6 text-gray-700">
        This is the name shown on the leaderboards. You cannot change it later.
      </p>
      <RegisterForm defaultUsername={user.name} />
    </main>
  );
}
