import Image from "next/image";
import Link from "next/link";
import { LandingCta } from "@/components/LandingCta";
import { TopBar } from "@/components/TopBar";
import { SCREENS } from "@/components/screens";

const HIGHLIGHTS = ["Live 3D assembly", "Notes pinned to parts", "Who edited what", "Design history"];

const FEATURES = [
  {
    title: "Live 3D assembly",
    body: "Every time the design changes in Onshape, the latest assembly shows up here automatically. Rotate, zoom and inspect it in the browser.",
  },
  {
    title: "Notes pinned to parts",
    body: "Click a spot on the model to leave a note, question or suggestion. Teammates reply, and you mark it resolved when it is done.",
  },
  {
    title: "Who edited what",
    body: "See who is on the project and who last changed the CAD in Onshape, right next to the model.",
  },
  {
    title: "Design history",
    body: "Scrub back through earlier snapshots to see how the design evolved over the build season.",
  },
];

const GALLERY = [
  { label: "Competition robot", note: "1,300+ parts", img: SCREENS.model },
  { label: "Gearbox", note: "Plates, gears, shafts", img: SCREENS.gearbox },
  { label: "Drive module", note: "Tube, gusset, wheel", img: SCREENS.bracket },
  { label: "Belt drive", note: "Pulleys and belt", img: SCREENS.pulley },
];

const STEPS = [
  { n: "01", title: "Create a project", body: "Sign up and create a project for your robot, mechanism or part." },
  { n: "02", title: "Connect Onshape", body: "Paste your assembly link and Onshape API keys once." },
  { n: "03", title: "Invite your team", body: "Share the invite code so everyone sees the same model, live." },
];

export function Landing() {
  return (
    <div className="min-h-full bg-white">
      <TopBar />
      <main>
        {/* Hero: full-width dark image with the robot, text on the left */}
        <section className="relative overflow-hidden bg-neutral-950 text-white">
          <Image src={SCREENS.gearbox.src} width={SCREENS.gearbox.w} height={SCREENS.gearbox.h} priority alt=""
            className="absolute right-0 top-0 h-full w-auto max-w-none object-cover opacity-90 md:w-[62%]" />
          <div className="absolute inset-0 bg-gradient-to-r from-neutral-950 via-neutral-950/85 to-neutral-950/10" />
          <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-20 sm:pt-28">
            <h1 className="max-w-2xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
              The live 3D view of your team&apos;s CAD
            </h1>
            <p className="mt-5 max-w-xl text-base text-neutral-300 sm:text-lg">
              CADstream turns any Onshape assembly, from a competition robot to a single gearbox, into a live 3D view
              for the whole team. Explore it without opening Onshape and leave notes right on the parts.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LandingCta dark />
            </div>
            <div className="mt-20 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              {HIGHLIGHTS.map((h, i) => (
                <div key={h} className={`border-b-2 pb-2 text-sm font-medium ${i === 0 ? "border-[var(--accent)]" : "border-white/40"}`}>
                  {h}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* White split section */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your whole team, on the same design</h2>
            <p className="mt-4 text-neutral-600">
              Programmers, builders and mentors rarely open the CAD, but they all need to see it. CADstream puts the
              model, the people working on it and the conversation about it on one page.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-neutral-700">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                  <span><b className="text-neutral-900">{f.title}.</b> {f.body}</span>
                </li>
              ))}
            </ul>
          </div>
          <Frame>
            <Image src={SCREENS.panels.src} width={SCREENS.panels.w} height={SCREENS.panels.h}
              alt="Project members, recent Onshape edits and team notes" className="h-auto w-full" />
          </Frame>
        </section>


        {/* Gallery: any assembly, not only robots */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">From full robots to a single bracket</h2>
              <p className="mt-3 max-w-2xl text-neutral-600">
                Drivetrains, gearboxes, intakes, belt runs or one gusset: if it is an assembly in Onshape, your team can
                see it here.
              </p>
            </div>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {GALLERY.map((g) => (
              <figure key={g.label} className="group overflow-hidden rounded-xl border border-neutral-200 bg-neutral-900">
                <Image src={g.img.src} width={g.img.w} height={g.img.h} alt={g.label}
                  className="aspect-[4/3] h-auto w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <figcaption className="flex items-center justify-between bg-white px-4 py-3 text-sm">
                  <span className="font-medium text-neutral-900">{g.label}</span>
                  <span className="text-xs text-neutral-500">{g.note}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Accent strip */}
        <section className="bg-[var(--accent)] text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-4 px-6 py-4 text-center text-sm sm:flex-row">
            <span>Free for student robotics teams. Works with a free Onshape account.</span>
            <Link href="/login?mode=signup" className="btn-ghost-dark py-1.5">Create your project</Link>
          </div>
        </section>

        {/* Dark charcoal section with the product */}
        <section className="bg-gradient-to-b from-neutral-800 to-neutral-900 text-white">
          <div className="mx-auto max-w-6xl px-6 py-20 text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">See every part, right where it sits</h2>
            <p className="mx-auto mt-3 max-w-2xl text-neutral-400">
              The assembly comes straight from Onshape with every part in place. Members and recent edits on the left,
              team notes on the right.
            </p>
            <Frame dark className="mt-12">
              <Image src={SCREENS.workspace.src} width={SCREENS.workspace.w} height={SCREENS.workspace.h}
                alt="A CADstream project page with a robot in the middle" className="h-auto w-full" />
            </Frame>
          </div>
        </section>

        {/* Steps */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ready in three steps</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="border-t-2 border-neutral-900 pt-5">
                <div className="font-display text-3xl font-semibold text-[var(--accent)]">{s.n}</div>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-neutral-600">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Black CTA strip */}
        <section className="bg-black text-white">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-4 px-6 py-6 text-center sm:flex-row">
            <span className="text-sm">Bring your CAD to every teammate&apos;s screen.</span>
            <div className="flex gap-3"><LandingCta dark /></div>
          </div>
        </section>
      </main>
      <footer className="bg-neutral-950 py-8 text-center text-xs text-neutral-500">
        CADstream · Built for robotics and engineering teams. Onshape is a trademark of PTC Inc.; CADstream is an independent project.
      </footer>
    </div>
  );
}

function Frame({ children, className = "", dark = false }: { children: React.ReactNode; className?: string; dark?: boolean }) {
  return (
    <div className={`overflow-hidden rounded-xl border shadow-2xl ${dark ? "border-white/10 shadow-black/50" : "border-neutral-200 shadow-neutral-900/15"} ${className}`}>
      {children}
    </div>
  );
}
