import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, Section } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Help", description: "Answers and troubleshooting for CADstream." };

const L = "font-medium text-[var(--accent-ink)] underline";

const TROUBLE: [string, React.ReactNode][] = [
  ["The model takes a long time to appear", <>A full robot can be over a thousand parts. The first export from Onshape takes about a minute, and opening a large model can take 20 to 40 seconds on a slow connection. Later visits are faster.</>],
  ["The model doesn't show my latest change", <>To save API calls, automatic updates run at most once a day. Create a version in Onshape or press <b>Update now</b> in the project to refresh right away.</>],
  ["My assembly isn't in the Assembly menu", <>Press the <b>↻</b> button next to the menu to refresh the list from Onshape (1 API call). Only assemblies in the linked document are shown.</>],
  ["Saving the Onshape connection fails", <>Make sure you copied the link of an <b>assembly tab</b>, and that the API key has read and write access. Create a new key if the secret was not copied when it was shown.</>],
  ["The part looks scattered or in the wrong place", <>Try the <b>Z up</b> switch above the viewer. If parts are missing, check that they are not hidden in Onshape: hidden parts are left out.</>],
  ["I can't post a pin", <>Press <b>📍 Pin to model</b>, click a point on a part (not the background), then write your note and press <b>Post</b>.</>],
  ["I forgot my password", <>Use <Link href="/login?mode=forgot" className={L}>Forgot password</Link> on the sign-in page.</>],
];

const KEYS: [string, string][] = [
  ["N", "Write a new note"],
  ["P", "Pin to model (on or off)"],
  ["Esc", "Cancel pinning, measuring or the selection"],
  ["Click / Shift + click", "Select a part / add parts to the selection"],
  ["H", "Hide the selected parts"],
  ["I", "Show only the selected parts (isolate)"],
  ["A", "Show all parts again"],
  ["F", "Fit the view (to the selection, if any)"],
  ["M", "Measure the distance between two points"],
  ["E", "Show or hide part edges"],
  ["Arrow keys", "Drive the robot on the field (🏟 Field, then ✥ Move robot)"],
  ["Ctrl / ⌘ + Enter", "Post the note"],
  ["@", "Mention a teammate"],
];

export default function HelpPage() {
  return (
    <InfoPage eyebrow="Help" title="Help and troubleshooting" intro="Quick answers to the most common questions.">
      <Section title="Getting started">
        <p>
          New here? Follow the <Link href="/#how" className={L}>step-by-step setup guide</Link>, or look around the{" "}
          <Link href="/demo" className={L}>live demo</Link> first.
        </p>
      </Section>
      <Section title="Troubleshooting">
        <div className="space-y-3">
          {TROUBLE.map(([q, a]) => (
            <details key={q} className="group rounded-xl border border-neutral-200 p-4 open:bg-neutral-50">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-neutral-900">
                {q}<span className="text-neutral-400 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm text-neutral-600">{a}</p>
            </details>
          ))}
        </div>
      </Section>
      <Section title="Keyboard shortcuts in a project">
        <table className="w-full overflow-hidden rounded-xl border border-neutral-200 text-sm">
          <tbody>
            {KEYS.map(([k, v]) => (
              <tr key={k} className="border-b border-neutral-100 last:border-0">
                <td className="w-48 p-3"><kbd className="rounded-md border border-neutral-300 bg-neutral-50 px-2 py-0.5 font-mono text-xs shadow-sm">{k}</kbd></td>
                <td className="p-3 text-neutral-700">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Still stuck?">
        <p>
          <Link href="/contact" className={L}>Contact us</Link>. Please never send API keys or passwords.
        </p>
      </Section>
    </InfoPage>
  );
}
