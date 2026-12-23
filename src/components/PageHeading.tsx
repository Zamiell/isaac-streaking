import type { ReactNode } from "react";

interface Props {
  readonly children: ReactNode;
}

export function PageHeading({ children }: Props) {
  return (
    <h1 className="mb-6 text-3xl font-bold wrap-anywhere sm:text-4xl">
      {children}
    </h1>
  );
}
