"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface Props {
  readonly href: string;
  readonly children: ReactNode;
}

export function getNavItemClass(isCurrent: boolean): string {
  return `border-b-2 py-1 text-sm font-medium ${
    isCurrent
      ? "border-indigo-500 text-gray-900"
      : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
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
