import { Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Contact", description: "Report a bug, ask a question or suggest a feature." };

const REPO = "https://github.com/utkukantarbaba/CADstream";
const EMAIL = "utkukantar7474@gmail.com";

const CARDS = [
  { title: "Report a bug", body: "Something broken or confusing? Tell us what you did and what you expected.", href: `${REPO}/issues/new?labels=bug`, cta: "Open a bug report" },
  { title: "Suggest a feature", body: "An idea that would help your team? We read every suggestion.", href: `${REPO}/issues/new?labels=enhancement`, cta: "Suggest a feature" },
  { title: "Browse open issues", body: "See what is already reported and what is being worked on.", href: `${REPO}/issues`, cta: "View issues" },
];

export default function ContactPage() {
  return (
    <InfoPage eyebrow="Contact" title="Get in touch"
      intro="Questions, feedback or help with setup? Email us, or use GitHub to report a bug.">
      <a href={`mailto:${EMAIL}?subject=CADstream`}
        className="group flex flex-col gap-4 rounded-2xl border-2 border-[var(--accent)] bg-neutral-50 p-6 transition hover:shadow-lg sm:flex-row sm:items-center">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral-900 text-xl text-[var(--accent)]"><Mail className="h-5 w-5" strokeWidth={1.75} aria-hidden /></span>
        <span className="flex-1">
          <span className="block text-sm font-semibold uppercase tracking-wide text-neutral-500">Email</span>
          <span className="block text-lg font-semibold text-neutral-900 break-all">{EMAIL}</span>
          <span className="block text-sm text-neutral-600">For questions, partnerships, account or data requests. We usually reply within a few days.</span>
        </span>
        <span className="btn-primary self-start sm:self-center">Send an email</span>
      </a>
      <div className="grid gap-4 sm:grid-cols-3">
        {CARDS.map((c) => (
          <a key={c.title} href={c.href} target="_blank" rel="noreferrer"
            className="group flex flex-col rounded-xl border border-neutral-200 p-5 transition hover:border-neutral-900 hover:shadow-lg">
            <h2 className="font-semibold text-neutral-900">{c.title}</h2>
            <p className="mt-2 flex-1 text-sm text-neutral-600">{c.body}</p>
            <span className="mt-4 text-sm font-medium text-[var(--accent-ink)]">{c.cta} <span className="inline-block transition group-hover:translate-x-0.5">→</span></span>
          </a>
        ))}
      </div>
      <p className="text-sm text-neutral-500">
        Having trouble connecting Onshape? Check the <Link href="/#how" className="font-medium text-[var(--accent-ink)] underline">step-by-step setup guide</Link> first.
        Please never post your Onshape API keys or passwords in an issue.
      </p>
    </InfoPage>
  );
}
