import { Header } from "@/components/Header";
import "@fontsource/grandstander/400.css";
import "@fontsource/grandstander/500.css";
import "@fontsource/grandstander/700.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Isaac Streaking",
    template: "%s | Isaac Streaking",
  },
  description: "Streaking leaderboards for The Binding of Isaac: Repentance.",
};

interface Props {
  readonly children: ReactNode;
}

export default function RootLayout({ children }: Props) {
  return (
    <html lang="en">
      <body className="bg-desk text-ink">
        <Header />
        <div className="px-3 pt-4 pb-16 sm:px-6">{children}</div>
      </body>
    </html>
  );
}
