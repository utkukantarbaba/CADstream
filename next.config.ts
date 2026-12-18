import type { NextConfig } from "next";

const env = process.env;
// The Supabase integration on Vercel has used several variable names over time; accept any of them so the
// browser bundle never ships without the project URL and public key (both are public, not secrets).
const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL || "https://battoqzcozmblfgbtryf.supabase.co";
const supabaseKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || "";

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_SUPABASE_URL: supabaseUrl, NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey },
  /* config options here */
  cacheComponents: true,
  // 90 is used for the large product screenshots on the start page, so text and edges stay sharp
  images: { qualities: [75, 90] },
  partialPrefetching: true,
  // Only getcadon.com should appear in Google. The vercel.app address and preview deploys still work,
  // but tell crawlers not to index them.
  async headers() {
    return [
      {
        source: "/:path*",
        missing: [{ type: "host", value: "(www\\.)?getcadon\\.com" }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
