import { TEAM_NAME, TEAM_NUMBER } from "@/lib/site";

/** Dark band with the team's robot behind it. `plain` leaves the robot out, for pages with content in the band. */
export function TeamHero({ children, className = "", plain = false }: { children: React.ReactNode; className?: string; plain?: boolean }) {
  return (
    <section className={`relative isolate overflow-hidden border-b-2 border-[var(--accent)] bg-[#1b1c1f] text-white ${className}`}>
      {!plain && <>
      <div aria-hidden className="absolute inset-0 -z-10 bg-[url(/screens/team-robot-v2.jpg)] bg-cover bg-[position:center_40%]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(20,21,24,0.94)_0%,rgba(20,21,24,0.72)_45%,rgba(20,21,24,0.35)_100%)]" />
      </>}
      {children}
    </section>
  );
}

export function TeamName({ big = false }: { big?: boolean }) {
  return (
    <>
      <p className="font-mono text-sm text-[var(--accent)]">FRC TEAM {TEAM_NUMBER}</p>
      <h1 className={`mt-1 font-bold tracking-tight ${big ? "text-6xl sm:text-7xl" : "text-4xl sm:text-5xl"}`}>{TEAM_NAME}</h1>
    </>
  );
}

/** Shown while the site finds out who is visiting, so the first thing on screen is never an empty page */
export function TeamSplash() {
  return (
    <TeamHero className="flex min-h-screen items-center justify-center border-b-0">
      <div className="px-6 text-center" role="status">
        <TeamName big />
        <span className="mx-auto mt-6 block h-1 w-40 overflow-hidden rounded-full bg-white/15">
          <span className="block h-full w-full animate-pulse rounded-full bg-[var(--accent)]" />
        </span>
        <span className="sr-only">Loading</span>
      </div>
    </TeamHero>
  );
}
