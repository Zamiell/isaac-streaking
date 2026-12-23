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

  return (
    <div className="relative flex" ref={containerRef}>
      <button
        aria-controls="leaderboards-menu"
        aria-expanded={isOpen}
        className={`flex cursor-pointer items-center gap-1 ${getNavItemClass(pathname.startsWith("/leaderboards/"))}`}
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
        className="absolute top-full left-0 z-10 mt-2 min-w-40 rounded-md bg-white py-1 shadow-lg ring-1 ring-black/5"
        hidden={!isOpen}
        id="leaderboards-menu"
      >
        {CATEGORIES.map(({ slug, character }) => {
          const href = `/leaderboards/${slug}`;
          const isCurrent = pathname === href;

          return (
            <li key={slug}>
              <Link
                aria-current={isCurrent ? "page" : undefined}
                className={`block px-4 py-2 text-sm hover:bg-gray-50 hover:text-gray-900 ${
                  isCurrent ? "font-medium text-gray-900" : "text-gray-600"
                }`}
                href={href}
                onClick={() => {
                  setIsOpen(false);
                }}
              >
                {character}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
