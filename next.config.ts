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
  partialPrefetching: true,
  // /projects was the project list before it became the start page
  async redirects() {
    return [
      { source: "/projects", destination: "/", permanent: false },
      { source: "/communities", destination: "/", permanent: false },
      { source: "/c/:slug", destination: "/", permanent: false },
    ];
  },
  // The site is private to the team: no page belongs in search results, on any address
  async headers() {
    return [
      {
        source: "/:path*",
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
