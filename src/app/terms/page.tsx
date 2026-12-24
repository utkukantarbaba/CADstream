import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, Section } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Terms of use", description: "The rules for using CadOn." };

export default function TermsPage() {
  return (
    <InfoPage eyebrow="Legal" title="Terms of use" updated="December 24, 2026"
      intro="Short and plain: use CadOn for your team's work, respect other people's designs, and keep your keys safe.">
      <Section title="Using CadOn">
        <p>
          CadOn is the private workspace of FRC team 6838 X-SHARC, only for its members, and is offered as is. By creating an account you agree to these terms and to our{" "}
          <Link href="/privacy" className="font-medium text-[var(--accent-ink)] underline">privacy policy</Link>.
        </p>
      </Section>
      <Section title="Your content">
        <p>
          You keep all rights to your CAD, notes and logos. You give CadOn permission to store and display them to
          the members of your project, only so the service can work. Only connect Onshape documents you are allowed to
          share with your team.
        </p>
      </Section>
      <Section title="Your account and keys">
        <ul className="list-disc space-y-2 pl-5">
          <li>Keep your password and your Onshape API keys private. You are responsible for activity in your account.</li>
          <li>Onshape API calls made for your project count toward your own Onshape plan&apos;s limits.</li>
          <li>Share invite codes only with people who should see the project.</li>
        </ul>
      </Section>
      <Section title="Acceptable use">
        <p>
          Don&apos;t use CadOn to break the law, harass others, upload harmful files, or try to access projects or
          data that are not yours. We may suspend accounts that do.
        </p>
      </Section>
      <Section title="Availability and liability">
        <p>
          We work to keep CadOn running and your data safe, but we can&apos;t guarantee it will always be available
          or error free. Keep your source of truth in Onshape. To the extent allowed by law, CadOn is not liable for
          losses from using the service.
        </p>
      </Section>
      <Section title="Third parties">
        <p>Onshape is a trademark of PTC Inc. CadOn is independent and not affiliated with or endorsed by PTC.</p>
      </Section>
      <Section title="Changes">
        <p>We may update these terms. The date above shows the latest version.</p>
      </Section>
    </InfoPage>
  );
}
