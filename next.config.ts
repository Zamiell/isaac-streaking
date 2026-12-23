import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // eslint-disable-next-line @typescript-eslint/require-await
  redirects: async () => [
    {
      destination: "/leaderboards/eden",
      permanent: false,
      source: "/",
    },
  ],
};

export default nextConfig;
