"use client";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/browser";
import { displayNameOf } from "@/lib/useSession";

export function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toLocaleUpperCase("tr"))
    .join("");
}

/** Round profile photo, or the person's initials when they have none */
export function UserAvatar({ name, url, size = 28, className = "" }: { name: string; url?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(9, size * 0.36) };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} style={style} className={`shrink-0 rounded-full bg-neutral-200 object-cover ${className}`} />;
  }
  return (
    <span style={style} className={`flex shrink-0 items-center justify-center rounded-full bg-neutral-800 font-bold text-white ${className}`}>
      {initialsOf(name) || "?"}
    </span>
  );
}

export function avatarOf(session: Session): string | null {
  const u = session.user.user_metadata?.avatar_url;
  return typeof u === "string" && u ? u : null;
}

/** Profile button and dropdown at the top right */
export function ProfileMenu({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const name = displayNameOf(session);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/");
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full border border-neutral-200 bg-white py-1 pl-1 pr-3 text-sm font-medium text-neutral-800 transition hover:bg-neutral-50"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <UserAvatar name={name} url={avatarOf(session)} size={28} />
        <span className="hidden max-w-32 truncate sm:inline">{name}</span>
        <span className="text-neutral-400">▾</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 text-sm text-neutral-900 shadow-xl"
        >
          <div className="flex items-center gap-3 border-b border-neutral-100 px-4 py-3">
            <UserAvatar name={name} url={avatarOf(session)} size={36} />
            <div className="min-w-0">
              <div className="truncate font-semibold text-neutral-900">{name}</div>
              <div className="truncate text-xs text-neutral-500">{session.user.email}</div>
            </div>
          </div>
          <Link href="/projects" className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50" onClick={() => setOpen(false)}>
            My projects
          </Link>
          <Link href="/tasks" className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50" onClick={() => setOpen(false)}>
            Tasks
          </Link>
          <Link href="/communities" className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50" onClick={() => setOpen(false)}>
            Communities
          </Link>
          <Link href="/profile" className="block px-4 py-2 text-neutral-700 hover:bg-neutral-50" onClick={() => setOpen(false)}>
            Profile & settings
          </Link>
          <button onClick={signOut} className="block w-full border-t border-neutral-100 px-4 py-2 text-left text-red-600 hover:bg-red-50">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
