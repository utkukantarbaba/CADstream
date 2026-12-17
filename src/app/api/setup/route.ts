import { connection } from "next/server";
import { ensureSchema, hasLogoColumn, waitForLogoColumn } from "@/lib/migrate";

/** Health check: reports (and if needed applies) the app's own small schema updates. No secrets are returned. */
export async function GET() {
  await connection();
  try {
    if (await hasLogoColumn()) return Response.json({ logoColumn: true, migrated: false });
    const ran = await ensureSchema();
    if (!ran) return Response.json({ logoColumn: false, migrated: false, reason: "no database URL in env" });
    return Response.json({ logoColumn: await waitForLogoColumn(), migrated: true });
  } catch (e) {
    return Response.json({ logoColumn: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
