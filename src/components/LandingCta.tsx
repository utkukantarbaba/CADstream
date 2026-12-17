"use client";
import Link from "next/link";
import { useSession } from "@/lib/useSession";

/** Sign-up buttons for visitors, a shortcut to projects for signed-in users */
export function LandingCta({ dark = false, demo = false }: { dark?: boolean; demo?: boolean }) {
  const session = useSession();
  const secondary = dark ? "btn-ghost-dark px-6 py-2.5" : "btn px-6 py-2.5";
  const demoBtn = (
    <Link href="/demo" className={`${secondary} gap-2`}>
      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] text-neutral-950">▶</span>
      Try the live demo
    </Link>
  );
  if (session) {
    return (
      <>
        <Link href="/projects" className="btn-primary px-6 py-2.5">Go to my projects</Link>
        {demo && demoBtn}
      </>
    );
  }
  return (
    <>
      <Link href="/login?mode=signup" className="btn-primary px-6 py-2.5">Get started free</Link>
      {demo ? demoBtn : <Link href="/login" className={secondary}>Sign in</Link>}
    </>
  );
}
