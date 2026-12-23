import type { ReactNode } from "react";

interface Props {
  readonly children: ReactNode;
}

export function PageHeading({ children }: Props) {
  return (
    <h1 className="mb-8 flex items-center gap-4 text-3xl font-bold tracking-tight">
      {children}
    </h1>
  );
}
