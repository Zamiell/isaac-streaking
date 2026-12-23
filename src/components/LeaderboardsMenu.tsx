"use client";

import { CATEGORIES } from "@/lib/categories";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDownIcon } from "./Icons";
import { getNavItemClass } from "./NavLink";

export function LeaderboardsMenu() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function closeIfOutside({ target }: Event) {
      if (
        target instanceof Node
        && containerRef.current?.contains(target) !== true
      ) {
        setIsOpen(false);
      }
    }

    function closeOnEscape({ key }: KeyboardEvent) {
      if (key !== "Escape") {
        return;
      }

      setIsOpen(false);
      buttonRef.current?.focus();
    }

    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const isOnLeaderboard = pathname.startsWith("/leaderboards/");
  if (isOnLeaderboard) {
    // The page already has a link to every leaderboard.
    return (
      <Link className={getNavItemClass(true)} href={pathname}>
        Leaderboards
      </Link>
    );
  }

  return (
    <div className="relative flex" ref={containerRef}>
      <button
        aria-controls="leaderboards-menu"
        aria-expanded={isOpen}
        className={`flex cursor-pointer items-center gap-1 ${getNavItemClass(false)}`}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        ref={buttonRef}
        type="button"
      >
        Leaderboards
        <ChevronDownIcon className="size-4" />
      </button>
      <ul
        className="absolute top-full left-0 z-10 mt-2 w-max border-3 border-ink bg-sheet py-1"
        hidden={!isOpen}
        id="leaderboards-menu"
      >
        {CATEGORIES.map(({ slug, name }) => (
          <li key={slug}>
            <Link
              className="block px-4 py-2 text-ink no-underline hover:bg-desk"
              href={`/leaderboards/${slug}`}
              onClick={() => {
                setIsOpen(false);
              }}
            >
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
