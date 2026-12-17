import Link from "next/link";
import { LogoMark } from "@/components/Logo";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "Product", links: [["Why CADstream", "/#why"], ["Features", "/#features"], ["Live demo", "/demo"], ["Pricing", "/pricing"], ["Changelog", "/changelog"]] },
  { title: "Resources", links: [["Setup guide", "/#how"], ["Help", "/help"], ["Security", "/security"], ["Create an account", "/login?mode=signup"], ["Sign in", "/login"]] },
  { title: "Company", links: [["About", "/about"], ["Contact", "/contact"], ["Privacy policy", "/privacy"], ["Terms of use", "/terms"]] },
];

/** Site-wide footer for public pages */
export function SiteFooter() {
  return (
    <footer className="border-t-2 border-[var(--accent)] bg-neutral-950 text-neutral-400">
      <div className="mx-auto grid max-w-6xl gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-2">
            <LogoMark />
            <span className="font-display text-lg font-semibold tracking-tight text-white">
              CAD<span className="text-[var(--accent)]">stream</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            The live 3D view of your team&apos;s Onshape design, with feedback pinned right on the parts.
            Built for robotics and engineering teams.
          </p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-200">{c.title}</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {c.links.map(([label, href]) => (
                <li key={label}><Link href={href} className="transition hover:text-white">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-5 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {2026} CADstream. All rights reserved.</span>
          <span>Onshape is a trademark of PTC Inc. CADstream is an independent project and is not affiliated with PTC.</span>
        </div>
      </div>
    </footer>
  );
}
