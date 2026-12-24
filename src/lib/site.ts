// The public address of the site.
export const SITE_URL = "https://getcadon.com";

/** The team this site belongs to */
export const TEAM_NAME = "X-SHARC";
export const TEAM_NUMBER = 6838;

/**
 * Slug of the team's main project. Its invite code (or its community's) is what lets people in.
 * Read once by the database update that closes the site; kept to slug characters because it goes into SQL.
 */
export const SITE_TEAM_SLUG = (process.env.SITE_TEAM_SLUG || process.env.DEMO_TEAM_SLUG || "6838-x-sharc").replace(/[^a-z0-9-]/g, "");
