"use client";
import Link from "next/link";
import { useSession } from "@/lib/useSession";

/** Sign-up buttons for visitors, a shortcut to projects for signed-in users */
export function LandingCta({ dark = false }: { dark?: boolean }) {
  const session = useSession();
  const primary = dark
    ? "rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-200"
    : "btn-primary px-5 py-2.5";
  const secondary = dark
    ? "rounded-lg border border-white/20 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10"
    : "btn px-5 py-2.5";
  if (session) {
    return <Link href="/projects" className={primary}>Go to my projects →</Link>;
  }
  return (
    <>
      <Link href="/login?mode=signup" className={primary}>Get started free</Link>
      <Link href="/login" className={secondary}>Sign in</Link>
    </>
  );
}
