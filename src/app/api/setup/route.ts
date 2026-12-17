import { connection } from "next/server";
import { ensureSchema, SCHEMA_VERSION } from "@/lib/migrate";

/** Health check: applies the app's own small schema updates if needed and reports the version. No secrets are returned. */
export async function GET() {
  await connection();
  try {
    const version = await ensureSchema();
    if (version === false) return Response.json({ ok: false, reason: "no database URL in env" });
    return Response.json({ ok: version >= SCHEMA_VERSION, version, expected: SCHEMA_VERSION });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
