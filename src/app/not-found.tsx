import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="paper mx-auto max-w-xl text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-4">
        <Link href="/">Go to the leaderboards</Link>
      </p>
    </main>
  );
}
