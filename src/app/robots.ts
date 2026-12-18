import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Private team pages, share links and the API stay out of search results.
      disallow: ["/api/", "/t/", "/c/", "/view/", "/admin", "/profile", "/projects", "/communities", "/reset-password"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
