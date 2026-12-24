import type { MetadataRoute } from "next";

/**
 * The site is private to the team. Pages stay crawlable on purpose: search engines have to open a page
 * to see its noindex header (next.config.ts) and drop it from their results.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" } };
}
