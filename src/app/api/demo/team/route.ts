import { connection } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

const DEMO_SLUG = process.env.DEMO_TEAM_SLUG ?? "6838-x-sharc";

/** Public name, number and logo of the demo team, for the "In use by" strip on the home page */
export async function GET() {
  await connection();
  const { data } = await supabaseAdmin().from("teams").select("name, team_number, logo_url").eq("slug", DEMO_SLUG).maybeSingle();
  return Response.json(
    { name: data?.name ?? null, number: data?.team_number ?? null, logo_url: data?.logo_url ?? null },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600" } },
  );
}
