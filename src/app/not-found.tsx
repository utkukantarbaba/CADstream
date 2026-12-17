import Link from "next/link";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <TopBar />
      <main className="relative flex flex-1 items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,#4a4c51_0%,#2a2b2f_55%,#18191b_100%)] px-6 py-24 text-center text-white">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="relative">
          <p className="font-mono text-sm text-[var(--accent)]">ERROR 404 · PART NOT FOUND</p>
          <h1 className="mt-3 text-5xl font-semibold tracking-tight sm:text-6xl">This page isn&apos;t in the assembly</h1>
          <p className="mx-auto mt-4 max-w-md text-neutral-300">
            The link may be wrong, or the project was removed or renamed. If it was a project link, ask your team for a fresh invite.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/" className="btn-primary">Back to home</Link>
            <Link href="/projects" className="btn-ghost-dark">My projects</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
