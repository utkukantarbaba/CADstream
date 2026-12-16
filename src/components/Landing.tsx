import Image from "next/image";
import { LandingCta } from "@/components/LandingCta";
import { TopBar } from "@/components/TopBar";
import { SCREENS } from "@/components/screens";

const FEATURES = [
  {
    title: "Live 3D assembly",
    body: "Every time the robot changes in Onshape, the latest assembly shows up here automatically. Rotate, zoom and inspect it in the browser.",
  },
  {
    title: "Notes pinned to parts",
    body: "Click a spot on the model to leave a note, question or suggestion. Teammates reply, and you mark it resolved when it is done.",
  },
  {
    title: "Members and recent edits",
    body: "See who is on the project and who last edited the CAD in Onshape, right next to the robot.",
  },
  {
    title: "Design history",
    body: "Scrub back through earlier snapshots to see how the robot evolved over the build season.",
  },
];

const STEPS = [
  { n: "1", title: "Create a project", body: "Sign up and create a project for your robot." },
  { n: "2", title: "Connect Onshape", body: "Paste your assembly link and Onshape API keys once." },
  { n: "3", title: "Invite your team", body: "Share the invite code so everyone sees the same robot, live." },
];

export function Landing() {
  return (
    <div className="min-h-full">
      <TopBar />
      <main>
        <section className="bg-slate-900 text-white">
          <div className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-20">
            <span className="inline-flex rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
              Built for FRC teams
            </span>
            <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight sm:text-5xl">
              Your robot&apos;s CAD, on every teammate&apos;s screen.
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-400 sm:text-lg">
              CADstream turns your Onshape robot assembly into a live 3D view. Teammates explore the robot without
              opening Onshape, and leave notes and questions right on the parts.
            </p>
            <div className="mt-8 flex justify-center gap-3">
              <LandingCta dark />
            </div>
            <Frame className="mx-auto mt-14 max-w-5xl">
              <Image src={SCREENS.workspace.src} width={SCREENS.workspace.w} height={SCREENS.workspace.h} priority
                alt="A CADstream project: members on the left, the live 3D robot in the middle, team notes on the right"
                className="h-auto w-full" />
            </Frame>
          </div>
        </section>

        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f) => (
              <div key={f.title}>
                <h3 className="font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-2xl font-bold tracking-tight">See it in action</h2>
          <p className="mt-2 text-center text-sm text-slate-500">Screenshots of a real FRC robot in CADstream.</p>
          <div className="mt-10 grid items-start gap-8 lg:grid-cols-2">
            <figure>
              <Frame>
                <Image src={SCREENS.model.src} width={SCREENS.model.w} height={SCREENS.model.h}
                  alt="Close-up of the robot assembly in 3D" className="h-auto w-full" />
              </Frame>
              <figcaption className="mt-3 text-sm text-slate-500">The assembly appears exactly as it is positioned in Onshape.</figcaption>
            </figure>
            <figure>
              <Frame>
                <Image src={SCREENS.panels.src} width={SCREENS.panels.w} height={SCREENS.panels.h}
                  alt="Project members, recent Onshape edits and team notes" className="h-auto w-full" />
              </Frame>
              <figcaption className="mt-3 text-sm text-slate-500">Members, who last edited the CAD, and team notes, side by side with the robot.</figcaption>
            </figure>
          </div>
        </section>

        <section className="border-t border-slate-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16">
            <h2 className="text-center text-2xl font-bold tracking-tight">Ready in three steps</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.n} className="card p-6">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">{s.n}</span>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{s.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 flex justify-center gap-3">
              <LandingCta />
            </div>
          </div>
        </section>
      </main>
      <footer className="bg-slate-900 py-8 text-center text-xs text-slate-500">
        CADstream · An Onshape viewer for FRC teams. Onshape is a trademark of PTC Inc.; CADstream is an independent project.
      </footer>
    </div>
  );
}

function Frame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-slate-700/40 bg-white shadow-2xl shadow-slate-950/30 ${className}`}>
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-100 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
      </div>
      {children}
    </div>
  );
}
