import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, Section } from "@/components/InfoPage";

export const metadata: Metadata = { title: "About", description: "Why CADstream exists and who it is for." };

export default function AboutPage() {
  return (
    <InfoPage eyebrow="About" title="Built by a robotics team, for teams"
      intro="CADstream started inside an FRC team that was tired of sharing CAD through screenshots in a group chat.">
      <Section title="The problem">
        <p>
          On most teams only a few people design in Onshape, while programmers, builders, mentors and sponsors
          want to follow the robot as it takes shape. Feedback ends up as screenshots and long chat threads,
          it is hard to tell which part a message is about, and nobody knows if an issue was fixed.
        </p>
      </Section>
      <Section title="What CADstream does">
        <ul className="list-disc space-y-2 pl-5">
          <li>Shows the latest version of your Onshape assembly as a live 3D model anyone on the team can open in a browser.</li>
          <li>Lets everyone pin notes, questions and suggestions to the exact part, reply, mention teammates and mark them resolved.</li>
          <li>Shows who changed what in Onshape and who is looking at the model right now.</li>
          <li>Keeps a short history so you can step back through recent versions of the design.</li>
        </ul>
      </Section>
      <Section title="Who it is for">
        <p>
          FRC, FTC, VEX and other robotics teams, student engineering projects and small hardware teams that design
          in Onshape. It is free to use with a free Onshape plan.
        </p>
      </Section>
      <Section title="Independent project">
        <p>
          CADstream is an independent project. It uses the public Onshape API and is not affiliated with or endorsed
          by PTC or Onshape.
        </p>
        <p>
          Questions or ideas? <Link href="/contact" className="font-medium text-[var(--accent-ink)] underline">Get in touch</Link>.
        </p>
      </Section>
    </InfoPage>
  );
}
