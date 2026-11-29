import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Build the site as plain HTML/CSS/JS files in `out/`, so GitHub Pages can host it.
  output: "export",
  // Write each page as <name>/index.html, so /cv and /cv/ both work on GitHub Pages.
  trailingSlash: true,
  // Images are prepared ahead of time (see public/images); no image server is needed.
  images: { unoptimized: true },
};

export default nextConfig;
