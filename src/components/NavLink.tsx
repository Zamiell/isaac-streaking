"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface Props {
  readonly href: string;
  readonly children: ReactNode;
}

export function getNavItemClass(isCurrent: boolean): string {
  return `border-b-4 py-1 text-ink no-underline hover:text-ink ${
    isCurrent ? "border-blood" : "border-transparent hover:border-ink"
  }`;
}

export function NavLink({ href, children }: Props) {
  const isCurrent = usePathname() === href;

  return (
    <Link
      aria-current={isCurrent ? "page" : undefined}
      className={getNavItemClass(isCurrent)}
      href={href}
    >
      {children}
    </Link>
  );
}
