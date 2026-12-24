import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { TEAM_NAME, TEAM_NUMBER } from "@/lib/site";

const LINKS: [string, string][] = [
  ["Setup guide", "/help#setup"], ["Help", "/help"], ["Changelog", "/changelog"], ["Security", "/security"],
  ["Contact", "/contact"], ["Privacy policy", "/privacy"], ["Terms of use", "/terms"],
];

/** Site-wide footer for public pages */
export function SiteFooter() {
  return (
    <footer className="border-t-2 border-[var(--accent)] bg-neutral-950 text-neutral-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <LogoMark />
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            Cad<span className="text-[var(--accent)]">On</span>
          </span>
          <span className="ml-2 text-sm">{TEAM_NAME} · FRC {TEAM_NUMBER}</span>
        </Link>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {LINKS.map(([label, href]) => (
            <li key={label}><Link href={href} className="transition hover:text-white">{label}</Link></li>
          ))}
        </ul>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-5 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          <span>© {2026} CadOn. All rights reserved.</span>
          <span>Onshape is a trademark of PTC Inc. CadOn is an independent project and is not affiliated with PTC.</span>
        </div>
      </div>
    </footer>
  );
}
