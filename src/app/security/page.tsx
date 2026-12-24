import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, Section } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Security", description: "How CadOn protects your keys, models and notes." };

const POINTS = [
  ["Encrypted API keys", "Onshape keys are encrypted with AES-256-GCM before they are stored, decrypted only on the server when an update runs, and never sent to any browser."],
  ["Team members only", "The site is private to X-SHARC. Accounts without the team's invite code cannot open anything, and every table is protected by row-level security: models, notes and member lists are readable only by members of that project."],
  ["Private model files", "3D snapshots live in a private storage bucket and are opened with short-lived signed links."],
  ["Verified webhooks", "Onshape update notifications carry a per-project secret that the server checks before doing anything."],
  ["HTTPS everywhere", "All traffic between your browser, CadOn, Supabase and Onshape is encrypted in transit."],
  ["Minimal data", "We store only what the service needs. No ads, analytics or tracking cookies."],
];

export default function SecurityPage() {
  return (
    <InfoPage eyebrow="Security" title="Your CAD and keys, kept safe"
      intro="Mentors and sponsors often ask how team data is handled. Here is exactly how CadOn works.">
      <div className="grid gap-4 sm:grid-cols-2">
        {POINTS.map(([t, b]) => (
          <div key={t} className="rounded-xl border border-neutral-200 p-5">
            <h2 className="flex items-center gap-2 font-semibold text-neutral-900">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-neutral-900 text-xs text-[var(--accent)]"><Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden /></span>{t}
            </h2>
            <p className="mt-2 text-sm text-neutral-600">{b}</p>
          </div>
        ))}
      </div>
      <Section title="What the project owner controls">
        <ul className="list-disc space-y-2 pl-5">
          <li>Who joins: new accounts need the team&apos;s invite code. Anyone with a read-only share link can see that one project, until the owner turns the link off.</li>
          <li>Which Onshape document is shown, and disconnecting it at any time, which deletes the stored keys.</li>
          <li>Removing notes and replies in the project.</li>
        </ul>
      </Section>
      <Section title="Good practice for teams">
        <ul className="list-disc space-y-2 pl-5">
          <li>Create a separate Onshape API key just for CadOn so you can revoke it on its own.</li>
          <li>Share the invite code only inside your team.</li>
          <li>Never paste API keys or passwords into notes, chats or issues.</li>
        </ul>
      </Section>
      <Section title="Report a problem">
        <p>
          Found a security issue? Please email{" "}
          <a href="mailto:utkukantar7474@gmail.com?subject=CadOn%20security" className="font-medium text-[var(--accent-ink)] underline">utkukantar7474@gmail.com</a>{" "}
          instead of opening a public issue. See also our <Link href="/privacy" className="font-medium text-[var(--accent-ink)] underline">privacy policy</Link>.
        </p>
      </Section>
    </InfoPage>
  );
}
