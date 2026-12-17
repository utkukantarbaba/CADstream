"use client";
import { useEffect, useState } from "react";

/** Logo of the team shown in the live demo (the logo the project owner uploaded), with the team number as a fallback */
export function DemoTeamBadge() {
  const [logo, setLogo] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/demo/team").then((r) => r.json()).then((d) => setLogo(d.logo_url ?? null)).catch(() => {});
  }, []);
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt="X-SHARC logo" width={44} height={44} className="h-11 w-11 rounded-lg object-contain" />;
  }
  return (
    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-neutral-900 font-display text-[10px] font-bold text-[var(--accent)]">6838</span>
  );
}
