"use client";
import Link from "next/link";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useSession } from "@/lib/useSession";

/** Top bar on every page: logo on the left (goes to the start page), profile menu or sign-in on the right */
export function TopBar({ children }: { children?: React.ReactNode }) {
  const session = useSession();
  return (
    <nav className="sticky top-0 z-40 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2" title="Home">
          <span className="font-display flex h-8 w-8 items-center justify-center rounded-md bg-[var(--accent)] text-xs font-bold text-white">CS</span>
          <span className="font-display text-lg font-semibold tracking-tight text-neutral-900">
            CAD<span className="text-[var(--accent)]">stream</span>
          </span>
        </Link>
        {children && <div className="ml-2 flex min-w-0 items-center gap-2">{children}</div>}
        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <>
              <Link href="/projects" className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 md:inline">
                My projects
              </Link>
              <ProfileMenu session={session} />
            </>
          ) : session === null ? (
            <>
              <Link href="/login" className="rounded-full px-3 py-1.5 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900">Sign in</Link>
              <Link href="/login?mode=signup" className="btn-primary py-1.5">Get started</Link>
            </>
          ) : null}
        </div>
      </div>
    </nav>
  );
}
