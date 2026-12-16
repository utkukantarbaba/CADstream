"use client";
import Link from "next/link";
import { useSession } from "@/lib/useSession";

/** Sign-up buttons for visitors, a shortcut to projects for signed-in users */
export function LandingCta({ dark = false }: { dark?: boolean }) {
  const session = useSession();
  const secondary = dark ? "btn-ghost-dark px-6 py-2.5" : "btn px-6 py-2.5";
  if (session) {
    return <Link href="/projects" className="btn-primary px-6 py-2.5">Go to my projects</Link>;
  }
  return (
    <>
      <Link href="/login?mode=signup" className="btn-primary px-6 py-2.5">Get started free</Link>
      <Link href="/login" className={secondary}>Sign in</Link>
    </>
  );
}
