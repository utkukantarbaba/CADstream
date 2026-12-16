"use client";
import Link from "next/link";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useSession } from "@/lib/useSession";

/** Top bar on every page: logo on the left (goes to the start page), profile menu or sign-in on the right */
export function TopBar({ children }: { children?: React.ReactNode }) {
  const session = useSession();
  return (
    <nav className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900 text-white">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2.5" title="Home">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-black text-slate-900">CS</span>
          <span className="font-bold tracking-tight">CADstream</span>
        </Link>
        {children && <div className="ml-2 flex min-w-0 items-center gap-2">{children}</div>}
        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <>
              <Link href="/projects" className="hidden rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white md:inline">
                My projects
              </Link>
              <ProfileMenu session={session} />
            </>
          ) : session === null ? (
            <>
              <Link href="/login" className="rounded-lg px-3 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white">Sign in</Link>
              <Link href="/login?mode=signup" className="rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 hover:bg-slate-200">
                Get started
              </Link>
            </>
          ) : null}
        </div>
      </div>
    </nav>
  );
}
