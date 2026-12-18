"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { ProfileMenu } from "@/components/ProfileMenu";
import { TeamLogo } from "@/components/TeamLogo";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/lib/useSession";

const NAV = [
  { href: "/#why", label: "Why CadOn" },
  { href: "/#features", label: "Features" },
  { href: "/demo", label: "Live demo" },
  { href: "/#how", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
];

const navCls = (active: boolean) =>
  `rounded-full px-3 py-1.5 text-sm font-medium transition ${
    active ? "bg-neutral-100 text-neutral-900" : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
  }`;

/** Top bar on every page: logo (goes to the start page), site sections, projects, profile or sign-in */
export function TopBar({ children }: { children?: React.ReactNode }) {
  const session = useSession();
  const path = usePathname();
  const inApp = path.startsWith("/t/") || path.startsWith("/projects") || path.startsWith("/profile") || path.startsWith("/communities") || path.startsWith("/c/");
  return (
    <nav className="sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" title="Home">
          <LogoMark />
          <span className="font-display text-lg font-semibold tracking-tight text-neutral-900">
            Cad<span className="text-[var(--accent-ink)]">On</span>
          </span>
        </Link>
        {children && <div className="ml-1 flex min-w-0 items-center gap-2">{children}</div>}

        {!inApp && (
          <div className="ml-6 hidden items-center gap-1 lg:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={navCls(path === n.href)}>{n.label}</Link>
            ))}
          </div>
        )}

        <div className="ml-auto flex items-center gap-2">
          {session ? (
            <>
              <Link href="/projects" className={`hidden md:inline-flex ${navCls(path.startsWith("/projects"))}`}>
                My projects
              </Link>
              <Link href="/communities" className={`hidden md:inline-flex ${navCls(path.startsWith("/communities") || path.startsWith("/c/"))}`}>
                Communities
              </Link>
              {!path.startsWith("/projects") && <Link href="/projects?new=1" className="btn hidden py-1.5 text-sm sm:inline-flex" title="Create a new project">
                + New project
              </Link>}
              <span className="mx-1 hidden h-6 w-px bg-neutral-200 sm:block" />
              <ProfileMenu session={session} />
            </>
          ) : session === null ? (
            <>
              <Link href="/login" className={navCls(false)}>Sign in</Link>
              <Link href="/login?mode=signup" className="btn-primary py-1.5">Get started</Link>
            </>
          ) : null}
        </div>
      </div>
    </nav>
  );
}

/** Breadcrumb dropdown in the workspace: shows the current project and switches to another */
type TeamLite = { name: string; slug: string; logo_url?: string | null };

export function ProjectSwitcher({ current }: { current: TeamLite }) {
  const [open, setOpen] = useState(false);
  const [teams, setTeams] = useState<TeamLite[] | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (teams === null) {
      supabase().from("teams").select("*").order("created_at", { ascending: false })
        .then(({ data }) => setTeams((data as TeamLite[]) ?? []));
    }
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open, teams]);

  return (
    <div className="relative flex items-center gap-2" ref={ref}>
      <span className="hidden text-neutral-300 sm:inline">/</span>
      <button onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        className="flex max-w-56 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold text-neutral-800 hover:bg-neutral-100">
        <TeamLogo name={current.name} url={current.logo_url} size={22} className="rounded-md" />
        <span className="truncate">{current.name}</span>
        <span className="text-neutral-400">▾</span>
      </button>
      {open && (
        <div role="menu" className="absolute left-4 top-full mt-2 w-64 overflow-hidden rounded-xl border border-neutral-200 bg-white py-1 shadow-xl">
          <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Switch project</p>
          {teams === null ? (
            <p className="px-3 py-2 text-sm text-neutral-400">Loading…</p>
          ) : (
            teams.map((t) => (
              <Link key={t.slug} href={`/t/${t.slug}`} onClick={() => setOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 text-sm hover:bg-neutral-50 ${t.slug === current.slug ? "font-semibold text-neutral-900" : "text-neutral-700"}`}>
                <TeamLogo name={t.name} url={t.slug === current.slug ? current.logo_url : t.logo_url} size={24} className="rounded-md" />
                <span className="truncate">{t.name}</span>
                {t.slug === current.slug && <span className="ml-auto text-xs text-neutral-400">current</span>}
              </Link>
            ))
          )}
          <div className="mt-1 border-t border-neutral-100 pt-1">
            <Link href="/projects" className="block px-3 py-2 text-sm text-neutral-700 hover:bg-neutral-50">All projects</Link>
            <Link href="/projects?new=1" className="block px-3 py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-neutral-50">+ New project</Link>
          </div>
        </div>
      )}
    </div>
  );
}
