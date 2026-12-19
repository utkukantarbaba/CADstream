import Image from "next/image";
import Link from "next/link";
import { DemoTeamBadge } from "@/components/DemoTeamBadge";
import { HeroTabs } from "@/components/HeroTabs";
import { LandingCta } from "@/components/LandingCta";
import { RevealOnScroll } from "@/components/RevealOnScroll";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";
import TeamDemo from "./TeamDemo";
import { SCREENS } from "@/components/screens";

const FEATURES = [
  {
    title: "Notes pinned to parts",
    body: "Click the part that needs work and leave a note, question or suggestion. No screenshots, no guessing which part.",
  },
  {
    title: "One list of what to fix",
    body: "Open items, priorities, who it is assigned to and what is resolved, all in one place.",
  },
  {
    title: "Live 3D assembly",
    body: "The latest Onshape design shows up by itself, so feedback is always on the current robot.",
  },
  {
    title: "Who edited what",
    body: "See who is on the project and who last changed the CAD, right next to the model.",
  },
]

const WHY = [
  { title: "Open one link", body: "The latest robot in 3D. No Onshape needed.",
    icon: <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg> },
  { title: "Pin a note", body: "Click the part. Ask, note or suggest.",
    icon: <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg> },
  { title: "Team replies", body: "Everyone sees it. @mention who fixes it.",
    icon: <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a8 8 0 0 1-11.8 7L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg> },
  { title: "Mark it done", body: "Resolve it. The model updates itself.",
    icon: <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg> },
];

const GALLERY = [
  { label: "Competition robot", note: "1,100+ parts", img: SCREENS.model },
  { label: "Gearbox", note: "Plates, gears, shafts", img: SCREENS.gearbox },
  { label: "Drive module", note: "Tube, gusset, wheel", img: SCREENS.bracket },
  { label: "Belt drive", note: "Pulleys and belt", img: SCREENS.pulley },
];

const STEPS = [
  { n: "01", title: "Create a project", body: "Sign up and create a project for your robot, mechanism or part." },
  { n: "02", title: "Connect Onshape", body: "Paste your assembly link and Onshape API keys once." },
  { n: "03", title: "Invite your team", body: "Share the invite code so everyone sees the same model, live." },
];

/** Detailed setup guide shown under the three steps */
const GUIDE: { title: string; items: React.ReactNode[] }[] = [
  {
    title: "Create your account",
    items: [
      <>Press <b>Get started</b> at the top right and sign up with your name, email and a password.</>,
      <>Your name is what teammates see next to your notes.</>,
    ],
  },
  {
    title: "Create a project",
    items: [
      <>Go to <b>My projects</b> and press <b>+ New project</b>.</>,
      <>Give it your team or robot name, for example &ldquo;X-SHARC 2027 Robot&rdquo;. You become the project owner.</>,
    ],
  },
  {
    title: "Create your Onshape API keys",
    items: [
      <>Sign in to Onshape and open the <a className="font-medium text-[var(--accent-ink)] underline" href="https://dev-portal.onshape.com/keys" target="_blank" rel="noreferrer">Onshape Developer Portal → API keys</a>.</>,
      <>Press <b>Create new API key</b> and tick <b>read</b> and <b>write</b> for your documents. CadOn uses write only to start 3D exports and set up change alerts. It never edits your CAD.</>,
      <>Copy the <b>access key</b> and the <b>secret key</b> right away. Onshape shows the secret only once.</>,
    ],
  },
  {
    title: "Connect your assembly",
    items: [
      <>In Onshape, open your robot&apos;s <b>assembly tab</b> and copy the link from the address bar.</>,
      <>In your CadOn project press <b>Onshape settings</b>, paste the link and both keys, then <b>Save and connect</b>.</>,
      <>The first 3D export takes about a minute. Every assembly in the document then shows up in the <b>Assembly</b> menu.</>,
    ],
  },
  {
    title: "Invite your team",
    items: [
      <>Open the <b>Team</b> tab on the right of your project and send the <b>invite code</b>.</>,
      <>Teammates sign up, go to <b>My projects → Join with invite code</b> and land on the same live model.</>,
    ],
  },
];

const FAQ = [
  {
    q: "Does it use up my Onshape API quota?",
    a: "Free and education Onshape accounts get 2,500 API calls a year. CadOn updates automatically at most once a day and an update costs about 5 calls, so a season fits easily. Creating a version in Onshape or pressing Update now refreshes right away.",
  },
  {
    q: "Will we run out of Onshape API calls?",
    a: "No. Each project uses its own Onshape keys, and CadOn plans at most 2,000 of the 2,500 yearly calls, spread over the year. Auto-updates pause if a project gets ahead of pace, and you can always upload a .glb by hand with no API calls at all.",
  },
  {
    q: "Who can see my keys?",
    a: "Nobody. Keys are encrypted on the server, never shown to members and only used to export and watch your own document. CadOn never edits your CAD.",
  },
  {
    q: "Is my CAD stored forever?",
    a: "No. CadOn keeps the latest few 3D snapshots of each assembly and deletes older files automatically.",
  },
];

export function Landing() {
  return (
    <div className="min-h-full bg-white">
      <TopBar />
      <main>
        {/* Hero: full-width dark image with the robot, text on the left */}
        <HeroTabs>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-neutral-200 backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-70" />
                <span className="relative h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              Team feedback on live CAD · Built for robotics teams
            </div>
            <h1 className="max-w-2xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
              No more CAD screenshots in the group chat
            </h1>
            <p className="mt-5 max-w-xl text-base text-neutral-300 sm:text-lg">
              Pin notes, questions and to-dos right on the part in your live Onshape model. Everyone sees what needs
              work, who is on it and what is already fixed.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <LandingCta dark demo />
              <a href="#how" className="px-2 text-sm font-medium text-neutral-300 underline-offset-4 hover:text-white hover:underline">See how it works ↓</a>
            </div>
            <dl className="mt-10 flex max-w-xl flex-wrap gap-x-10 gap-y-4">
              {[["1,100+", "parts in one live view"], ["Free", "with a free Onshape plan"]].map(([v, l]) => (
                <div key={l}>
                  <dt className="font-display text-2xl font-semibold text-white">{v}</dt>
                  <dd className="text-xs text-neutral-400">{l}</dd>
                </div>
              ))}
            </dl>
        </HeroTabs>

        {/* Real team using it */}
        <div className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6 py-5 text-sm text-neutral-500">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">In use by</span>
            <span className="flex items-center gap-2 font-semibold text-neutral-900">
              <DemoTeamBadge />
              FRC Team 6838 · X-SHARC
            </span>
            <span className="hidden h-4 w-px bg-neutral-200 sm:block" />
            <Link href="/demo" className="font-medium text-[var(--accent-ink)] hover:underline">Explore their robot in the live demo →</Link>
          </div>
        </div>

        {/* Why: short visual flow */}
        <section id="why" className="border-b border-neutral-200 bg-neutral-50">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-ink)]">Why CadOn</p>
            <h2 data-reveal className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">
              Feedback that lands on the right part
            </h2>
            <p className="mt-3 max-w-xl text-neutral-600">Your team sees the robot live and talks about it right on the part.</p>

            <div data-reveal className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {WHY.map((w, i) => (
                <div key={w.title} className="relative rounded-2xl border border-neutral-200 bg-white p-5">
                  <div className="flex items-center justify-between">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-900 text-[var(--accent)]">{w.icon}</span>
                    <span className="font-mono text-xs text-neutral-400">0{i + 1}</span>
                  </div>
                  <h3 className="mt-4 font-semibold text-neutral-900">{w.title}</h3>
                  <p className="mt-1 text-sm text-neutral-500">{w.body}</p>
                  {i < WHY.length - 1 && (
                    <span className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full border border-neutral-200 bg-white text-xs text-neutral-400 lg:grid">→</span>
                  )}
                </div>
              ))}
            </div>

            <div data-reveal className="mt-6 grid gap-3 text-sm md:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 text-neutral-500">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-neutral-200 text-xs">✕</span>
                <span><b className="font-medium text-neutral-700">Before:</b> screenshot → group chat → lost</span>
              </div>
              <div className="flex items-center gap-3 rounded-xl border-2 border-[var(--accent)] bg-white px-4 py-3 text-neutral-700">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-xs text-neutral-950">✓</span>
                <span><b className="font-medium text-neutral-900">Now:</b> note on the part → fixed → resolved</span>
              </div>
            </div>
          </div>
        </section>

        {/* White split section */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-16 px-6 py-20">
          <div data-reveal className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-end">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Every fix, in one shared list</h2>
              <p className="mt-4 text-neutral-600">
                Builders, programmers and mentors spot problems but rarely open the CAD. Here they leave feedback on the
                part, and the designers get a clear list of what to fix. Try it below.
              </p>
            </div>
            <ul className="grid gap-3 text-sm text-neutral-700 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <li key={f.title} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />
                  <span><b className="text-neutral-900">{f.title}.</b> {f.body}</span>
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal className="mt-10">
            <TeamDemo />
          </div>
        </section>


        {/* Gallery: any assembly, not only robots */}
        <section id="gallery" className="mx-auto max-w-6xl scroll-mt-16 px-6 py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">From full robots to a single bracket</h2>
              <p className="mt-3 max-w-2xl text-neutral-600">
                Drivetrains, gearboxes, intakes, belt runs or one gusset: if it is an assembly in Onshape, your team can
                see it here.
              </p>
            </div>
          </div>
          <div data-reveal className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {GALLERY.map((g) => (
              <figure key={g.label} className="group overflow-hidden rounded-xl border border-neutral-200 bg-neutral-900">
                <Image src={g.img.src} width={g.img.w} height={g.img.h} alt={g.label} sizes="(min-width: 1024px) 25vw, 50vw"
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
        <section className="bg-[var(--accent)] text-[var(--accent-fg)]">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-4 px-6 py-4 text-center text-sm sm:flex-row">
            <span>Free for student robotics teams. Works with a free Onshape account.</span>
            <Link href="/login?mode=signup" className="inline-flex items-center rounded-full bg-neutral-950 px-5 py-1.5 text-sm font-semibold text-white transition hover:bg-neutral-800">Create your project</Link>
          </div>
        </section>

        {/* Dark charcoal section with the product */}
        <section id="viewer" className="scroll-mt-14 bg-gradient-to-b from-neutral-800 to-neutral-900 text-white">
          <div className="mx-auto max-w-6xl px-6 py-20 text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">See every part, right where it sits</h2>
            <p className="mx-auto mt-3 max-w-2xl text-neutral-400">
              The assembly comes straight from Onshape with every part in place. Search the parts tree, pick a part to
              preview it, hide or isolate it, cut a section or measure between parts.
            </p>
            <Frame dark className="mt-12" reveal>
              <Image src={SCREENS.tools.src} width={SCREENS.tools.w} height={SCREENS.tools.h} quality={90}
                sizes="(min-width: 1200px) 1100px, 100vw"
                alt="The CadOn viewer with the parts tree open and a selected pulley shown on its own in 3D" className="h-auto w-full" />
            </Frame>
          </div>
        </section>

        {/* Field view with a short drive video */}
        <section id="field" className="scroll-mt-14 bg-neutral-950 text-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 lg:grid-cols-2">
            <div data-reveal>
              <span className="text-xs font-semibold uppercase tracking-widest text-[var(--accent)]">Field view</span>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Put your robot on the field</h2>
              <p className="mt-4 text-neutral-400">
                Turn on Field and your robot drops onto the 2026 REBUILT competition field at true scale. Drag it around
                or drive it with the arrow keys to check reach, clearances and paths before anything is built.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-neutral-300">
                <li className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />Real field model, robot at true size</li>
                <li className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />Drag or drive with the arrow keys</li>
                <li className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" />Robot stays inside the field walls</li>
              </ul>
            </div>
            <div>
              <Frame dark reveal>
                <video autoPlay muted loop playsInline preload="metadata" poster={SCREENS.fieldPoster.src}
                  width={SCREENS.fieldPoster.w} height={SCREENS.fieldPoster.h} className="h-auto w-full"
                  aria-label="The V3 robot turning and climbing a bump on the 2026 REBUILT field">
                  <source src="/video/field-drive-v2.webm" type="video/webm" />
                  <source src="/video/field-drive-v2.mp4" type="video/mp4" />
                </video>
              </Frame>
            </div>
          </div>
        </section>

        {/* Steps */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-16 px-6 py-20">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Ready in three steps</h2>
          <div data-reveal className="mt-10 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.n} className="border-t-2 border-neutral-900 pt-5">
                <div className="font-display text-3xl font-semibold text-[var(--accent-ink)]">{s.n}</div>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-neutral-600">{s.body}</p>
              </div>
            ))}
          </div>

          <div data-reveal className="mt-16 grid gap-10 lg:grid-cols-[1fr_340px]">
            <div>
              <h3 className="text-xl font-semibold tracking-tight">Step-by-step setup</h3>
              <p className="mt-1 text-sm text-neutral-500">About five minutes, no installs. Only the project owner needs Onshape API keys.</p>
              <ol className="mt-6 space-y-3">
                {GUIDE.map((g, i) => (
                  <li key={g.title} className="flex gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-bold text-[var(--accent)]">{i + 1}</span>
                    <div>
                      <h4 className="font-semibold text-neutral-900">{g.title}</h4>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-neutral-600 marker:text-neutral-300">
                        {g.items.map((it, j) => <li key={j}>{it}</li>)}
                      </ul>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <aside className="space-y-3">
              <h3 className="text-xl font-semibold tracking-tight">Good to know</h3>
              {FAQ.map((f) => (
                <details key={f.q} className="group rounded-xl border border-neutral-200 p-4 open:bg-neutral-50">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-neutral-900">
                    {f.q}
                    <span className="text-neutral-400 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm text-neutral-600">{f.a}</p>
                </details>
              ))}
              <Link href="/login?mode=signup" className="btn-primary mt-2 w-full justify-center">Start your project</Link>
            </aside>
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
      <SiteFooter />
      <RevealOnScroll />
    </div>
  );
}

function Frame({ children, className = "", dark = false, reveal = false }: { children: React.ReactNode; className?: string; dark?: boolean; reveal?: boolean }) {
  return (
    <div data-reveal={reveal || undefined} className={`overflow-hidden rounded-xl border shadow-2xl ${dark ? "border-white/10 shadow-black/50" : "border-neutral-200 shadow-neutral-900/15"} ${className}`}>
      {children}
    </div>
  );
}
