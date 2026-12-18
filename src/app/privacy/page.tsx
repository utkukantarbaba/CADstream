import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, Section } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Privacy policy", description: "What data CADstream stores and why." };

export default function PrivacyPage() {
  return (
    <InfoPage eyebrow="Legal" title="Privacy policy" updated="December 17, 2026"
      intro="CADstream stores only what it needs to show your team's model and notes. No ads, no third-party tracking, no selling of data.">
      <Section title="What we store">
        <ul className="list-disc space-y-2 pl-5">
          <li><b>Account:</b> your email address, your display name and a securely hashed password.</li>
          <li><b>Projects:</b> project names, logos, invite codes, members and their roles, and when members last viewed a project.</li>
          <li><b>Notes:</b> the notes, questions, suggestions and replies you write, and where they are pinned on the model.</li>
          <li><b>Usage counts:</b> which CADstream pages are opened, when, a random visitor number kept in your browser, your account if you are signed in, the country (from our host, not your IP address) and the website that linked here. We do not store IP addresses.</li>
          <li><b>Onshape connection:</b> the document link, the project owner&apos;s Onshape API keys (encrypted), recent Onshape edit history and a few recent 3D snapshots of the assembly.</li>
        </ul>
      </Section>
      <Section title="How we use it">
        <p>
          Only to run CADstream: to sign you in, show your team&apos;s model and notes to project members, and fetch
          updates from Onshape. Project content is visible only to members of that project, and to anyone the
          owner gives a read-only link. The site administrator can see account emails, project names, member counts
          and usage counts to run and improve the service, but not the text of your notes. API keys are encrypted
          on the server and never shown to anyone, including project members.
        </p>
      </Section>
      <Section title="Service providers">
        <p>
          CADstream runs on <b>Vercel</b> (hosting) and <b>Supabase</b> (database, sign-in and file storage). 3D models
          are fetched from <b>Onshape</b> using the keys the project owner provides. These providers process data on
          our behalf only to run the service.
        </p>
      </Section>
      <Section title="Cookies">
        <p>CADstream uses only essential browser storage: your sign-in session and small settings such as whether you have seen the cookie notice. The page counter described above uses a random number stored in your browser, only for our own statistics. There are no advertising or third-party tracking cookies, and nothing is shared with ad networks.</p>
        <p>When you are signed in, we count the minutes you actively use CADstream (per day, nothing about which pages) so your profile can show your total time worked. Only you can see these numbers.</p>
      </Section>
      <Section title="Retention and deletion">
        <p>
          Older 3D snapshots are deleted automatically; each assembly keeps only its latest few. A project owner can
          disconnect Onshape at any time, which removes the stored keys. To delete your account and the data tied to
          it, email <a href="mailto:utkukantar7474@gmail.com" className="font-medium text-[var(--accent-ink)] underline">utkukantar7474@gmail.com</a> or <Link href="/contact" className="font-medium text-[var(--accent-ink)] underline">contact us</Link>.
        </p>
      </Section>
      <Section title="Children and students">
        <p>
          Many users are students. We ask only for a name and email, and we never show your email to other users.
          Teams should follow their school&apos;s or organization&apos;s rules for online tools.
        </p>
      </Section>
      <Section title="Changes">
        <p>If this policy changes, we will update this page and the date above.</p>
      </Section>
    </InfoPage>
  );
}
