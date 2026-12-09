import type { NextConfig } from "next";

/**
 * Static export (`next build` → `out/`), so the site can be hosted on any
 * static host such as GitHub Pages.
 *
 * For a GitHub Pages project site (https://<user>.github.io/<repo>/) build with
 * NEXT_PUBLIC_BASE_PATH=/<repo>; leave it unset for a root domain.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  output: "export",
  // Emit /games/ladder/index.html so plain static hosts resolve folder URLs.
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
};

export default nextConfig;
