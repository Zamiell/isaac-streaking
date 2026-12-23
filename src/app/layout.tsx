import { Header } from "@/components/Header";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/700.css";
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
      <body className="bg-white text-gray-900">
        <Header />
        <div className="py-10">{children}</div>
      </body>
    </html>
  );
}
