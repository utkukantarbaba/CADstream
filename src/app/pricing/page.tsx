import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Pricing", description: "CADstream is free for robotics and engineering teams." };

const INCLUDED = [
  "Unlimited projects and team members",
  "Live 3D view of every assembly in your Onshape document",
  "Notes, questions and suggestions pinned to parts",
  "Replies, @mentions, filters and resolve",
  "Who is viewing now and recent Onshape edits",
  "Recent version history (latest 5 per assembly)",
  "Works with a free Onshape plan",
];

const FAQ = [
  ["Is it really free?", "Yes. CADstream runs on free hosting tiers and is built by a student robotics team for other teams. There is no paid plan today."],
  ["What does Onshape cost?", "Nothing extra. CADstream uses your own Onshape API keys. Free and education accounts get 2,500 API calls a year, and CADstream is built to use only a few per update."],
  ["Will it stay free?", "That is the plan for teams. If that ever changes, existing teams will be told well in advance and nothing will be removed without notice."],
];

export default function PricingPage() {
  return (
    <InfoPage eyebrow="Pricing" title="Free for teams" intro="Everything CADstream does, for every member of your team, at no cost.">
      <div className="overflow-hidden rounded-2xl border-2 border-[var(--accent)] shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4 bg-neutral-900 p-6 text-white">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent)]">Team</p>
            <p className="mt-1 font-display text-5xl font-semibold">$0</p>
            <p className="text-sm text-neutral-400">per team, per month. No credit card.</p>
          </div>
          <Link href="/login?mode=signup" className="btn-primary px-6 py-2.5">Get started free</Link>
        </div>
        <ul className="grid gap-3 bg-white p-6 text-sm sm:grid-cols-2">
          {INCLUDED.map((t) => (
            <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-ink)]" strokeWidth={2} aria-hidden />{t}</li>
          ))}
        </ul>
      </div>
      <div className="space-y-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group rounded-xl border border-neutral-200 p-4 open:bg-neutral-50">
            <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-neutral-900">
              {q}<span className="text-neutral-400 transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-sm text-neutral-600">{a}</p>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
