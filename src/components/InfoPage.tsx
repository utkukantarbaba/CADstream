import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";

/** Layout for Help, Contact, Security, Privacy and Terms */
export function InfoPage({ eyebrow, title, intro, updated, children }: {
  eyebrow: string; title: string; intro?: React.ReactNode; updated?: string; children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <TopBar />
      <header className="border-b border-neutral-200 bg-neutral-50">
        <div className="mx-auto max-w-3xl px-6 py-14">
          <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-ink)]">{eyebrow}</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">{title}</h1>
          {intro && <p className="mt-4 text-lg text-neutral-600">{intro}</p>}
          {updated && <p className="mt-4 text-xs text-neutral-400">Last updated {updated}</p>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <div className="prose-info space-y-8 text-[15px] leading-relaxed text-neutral-700">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold tracking-tight text-neutral-900">{title}</h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}
