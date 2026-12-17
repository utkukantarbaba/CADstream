import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Contact", description: "Report a bug, ask a question or suggest a feature." };

const REPO = "https://github.com/utkukantarbaba/CADstream";

const CARDS = [
  { title: "Report a bug", body: "Something broken or confusing? Tell us what you did and what you expected.", href: `${REPO}/issues/new?labels=bug`, cta: "Open a bug report" },
  { title: "Suggest a feature", body: "An idea that would help your team? We read every suggestion.", href: `${REPO}/issues/new?labels=enhancement`, cta: "Suggest a feature" },
  { title: "Browse open issues", body: "See what is already reported and what is being worked on.", href: `${REPO}/issues`, cta: "View issues" },
];

export default function ContactPage() {
  return (
    <InfoPage eyebrow="Contact" title="Get in touch"
      intro="CADstream is developed in the open. The fastest way to reach us is through GitHub issues.">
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
