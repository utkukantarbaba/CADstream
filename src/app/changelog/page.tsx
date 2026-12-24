import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Changelog", description: "What's new in CadOn." };

const ENTRIES: { date: string; title: string; items: string[] }[] = [
  {
    date: "December 24, 2026",
    title: "The robot page starts with your day",
    items: [
      "The start page has one button to your projects when you are already signed in.",
      "A project shows its robot's picture right away while the 3D model loads.",
      "The new Today tab shows your tasks, notes waiting for you and what changed, next to the robot.",
      "Counters and controls most members never need are gone.",
    ],
  },
  {
    date: "December 24, 2026",
    title: "Tasks with due dates",
    items: [
      "Give a teammate a task with a due date, a priority and a project on the new Tasks page.",
      "Your own tasks come first, grouped by overdue, today, this week and later.",
      "Whoever gave the task can edit it; the person doing it marks it in progress or done.",
    ],
  },
  {
    date: "December 24, 2026",
    title: "CadOn is now private to X-SHARC",
    items: [
      "New accounts need the team's invite code, and only team members can open projects.",
      "The public demo, pricing and product pages are gone, and the site asks search engines not to list it.",
      "The setup guide moved to the Help page.",
      "The start page is now the team's own: every project in one place, open to every member.",
      "Communities are gone. New members get all projects with one invite code.",
    ],
  },
  {
    date: "December 18, 2026",
    title: "Move the robot's joints",
    items: [
      "Parts with a revolute, slider or cylindrical mate in Onshape can be moved in the 3D view with the new Joints panel.",
      "Joints that ride on other joints move with them; hovering a joint highlights what it moves.",
      "Only on screen: nothing changes in Onshape. Joints are read with each model update (1 extra API call).",
    ],
  },
  {
    date: "December 17, 2026",
    title: "CAD tools in the 3D viewer",
    items: [
      "Click a part to see its name, sub-assembly and size, highlighted in green.",
      "Part tree with search: select, zoom to, hide or isolate any part or sub-assembly.",
      "Standard views (front, top, right, iso…), orthographic camera and fit to selection.",
      "Part edge lines, a section plane on X, Y or Z, and a distance measuring tool.",
      "Keyboard shortcuts: H hide, I isolate, A show all, F fit, M measure, E edges.",
    ],
  },
  {
    date: "December 17, 2026",
    title: "Better notes, project logos and a live demo",
    items: [
      "Team notes: search, filters (Open, Mine, @Me), sorting, @mentions, threaded replies and editing.",
      "Pin to model is much faster on large robots, and the pin shows up the moment you place it.",
      "Project logos on project cards, the project page and the project switcher.",
      "Live demo: explore a real FRC robot without an account.",
      "Forgot password, instant sign-up, and a step-by-step setup guide.",
      "Only the latest five models per assembly are kept, so storage stays small.",
      "New About, Pricing, Security, Help, Privacy and Terms pages.",
    ],
  },
  {
    date: "December 16, 2026",
    title: "First public version",
    items: [
      "Live 3D view of an Onshape assembly, updated through webhooks and at most once a day to save API calls.",
      "View any assembly in the linked document.",
      "See who is viewing a project now and when members were last seen.",
      "Recent Onshape edits and a version timeline.",
      "Notes, questions and suggestions pinned to parts.",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <InfoPage eyebrow="Changelog" title="What's new" intro="New features and fixes, newest first.">
      <ol className="relative space-y-10 border-l border-neutral-200 pl-6">
        {ENTRIES.map((e) => (
          <li key={e.date} className="relative">
            <span className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-[var(--accent)] ring-1 ring-neutral-300" />
            <time className="text-xs font-semibold uppercase tracking-wide text-neutral-400">{e.date}</time>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-neutral-900">{e.title}</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
              {e.items.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </li>
        ))}
      </ol>
    </InfoPage>
  );
}
