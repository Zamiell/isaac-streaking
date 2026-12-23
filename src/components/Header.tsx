import { signIn, signOut } from "@/lib/actions";
import { canModerate, getAuth, getUserIfAvailable } from "@/lib/auth";
import { DISCORD_URL } from "@/lib/links";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink } from "./ExternalLink";
import { DiscordIcon, GitHubIcon } from "./Icons";
import { LeaderboardsMenu } from "./LeaderboardsMenu";
import { NavLink } from "./NavLink";

export async function Header() {
  const user = await getUserIfAvailable();

  return (
    <nav aria-label="Main" className="text-lg">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-4 py-4 sm:px-6 xl:px-0">
        <Link
          className="flex items-center gap-3 font-bold text-ink no-underline"
          href="/"
        >
          <Image
            alt=""
            className="[image-rendering:pixelated]"
            height={32}
            src="/soul-of-eden.png"
            unoptimized
            width={26}
          />
          Isaac Streaking
        </Link>

        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <LeaderboardsMenu />
          <NavLink href="/about">About</NavLink>
          {user !== undefined && (
            <>
              <NavLink href="/submit">Submit</NavLink>
              <NavLink href="/profile">Profile</NavLink>
            </>
          )}
          {user !== undefined && canModerate(user) && (
            <NavLink href="/review">Review</NavLink>
          )}
        </div>

        <div className="flex items-center gap-6 sm:ml-auto">
          <ExternalLink
            className="flex items-center gap-2 text-ink no-underline hover:text-blood"
            href={DISCORD_URL}
          >
            <DiscordIcon className="size-6" />
            Discord
          </ExternalLink>
          <ExternalLink
            className="flex items-center gap-2 text-ink no-underline hover:text-blood"
            href="https://github.com/Zamiell/isaac-streaking"
          >
            <GitHubIcon className="size-6" />
            GitHub
          </ExternalLink>
          {getAuth() !== undefined && (
            <form action={user === undefined ? signIn : signOut}>
              <button className="cursor-pointer hover:text-blood" type="submit">
                {user === undefined ? "Sign in" : "Sign out"}
              </button>
            </form>
          )}
        </div>
      </div>
    </nav>
  );
}
