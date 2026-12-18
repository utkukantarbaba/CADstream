// The public address of the site. Search engines are pointed here; other hosts (the *.vercel.app
// address, preview deploys) answer normally but tell crawlers not to index them.
export const SITE_URL = "https://getcadon.com";
export const SITE_HOST = "getcadon.com";

// Public pages that should show up in search results.
export const PUBLIC_PATHS = [
  "/",
  "/demo",
  "/pricing",
  "/help",
  "/about",
  "/changelog",
  "/security",
  "/contact",
  "/privacy",
  "/terms",
  "/login",
] as const;
