"use client";
import Link from "next/link";
import { ProfileMenu } from "@/components/ProfileMenu";
import { useSession } from "@/lib/useSession";

/** Tüm sayfalarda üst çubuk: solda logo, sağda profil menüsü ya da giriş düğmeleri */
export function TopBar({ children }: { children?: React.ReactNode }) {
  const session = useSession();
  return (
    <nav className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="brand-mark h-8 w-8 text-xs">CS</span>
          <span className="font-bold tracking-tight">CADstream</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {children}
          {session ? (
            <ProfileMenu session={session} />
          ) : session === null ? (
            <>
              <Link href="/login" className="btn border-transparent">Giriş yap</Link>
              <Link href="/login?mode=signup" className="btn-primary py-1.5">Ücretsiz başla</Link>
            </>
          ) : null}
        </div>
      </div>
    </nav>
  );
}
