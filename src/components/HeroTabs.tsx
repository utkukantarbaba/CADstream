"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { SCREENS } from "@/components/screens";

const TABS = [
  { title: "Live 3D assembly", body: "The latest Onshape assembly, every part in place. Rotate and zoom in the browser.", img: SCREENS.heroGearbox },
  { title: "Notes pinned to parts", body: "Click a spot on the model to leave a note, question or suggestion for the team.", img: SCREENS.heroBracket },
  { title: "Who edited what", body: "See who is on the project and who last changed the CAD in Onshape.", img: SCREENS.heroPulley },
  { title: "Design history", body: "Scrub back through earlier snapshots to see how the design evolved.", img: SCREENS.heroGearbox2 },
];
const INTERVAL = 6000;

/** Example UI shown over each hero image, so the hero looks like the product in use */
const DEMO = [
  { pin: [64, 32], kind: "Question", color: "#f59e0b", who: "Deniz", text: "Is there enough clearance on the 36T gear?", status: "Updated from Onshape · just now" },
  { pin: [53, 51], kind: "Suggestion", color: "#10b981", who: "Ece", text: "Two more rivets on this gusset would stiffen it.", status: "Pinned to Drive module" },
  { pin: [76, 53], kind: "Note", color: "#0ea5e9", who: "Mert", text: "Belt tension is set, ready to print the plate.", status: "Mert edited Belt drive · 3 min ago" },
  { pin: [62.5, 30], kind: "Note", color: "#0ea5e9", who: "Deniz", text: "Compare with last week: gear ratio changed.", status: "Snapshot 13 of 13 · Version created" },
];
const VIEWERS = [
  { i: "DK", c: "#4aff28", fg: "#0a0a0a" },
  { i: "EC", c: "#f5f5f5", fg: "#171717" },
  { i: "MT", c: "#6b7280", fg: "#fff" },
];

function HeroOverlay({ active }: { active: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 hidden xl:block" aria-hidden="true">
      {/* pins sit in the same box as the image so they stay on the part */}
      <div className="absolute right-0 top-0 aspect-[2/1] h-full translate-x-[14%] 2xl:translate-x-0">
        {DEMO.map((d, i) => (
          <span key={i} className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center transition-opacity duration-700 ${i === active ? "opacity-100" : "opacity-0"}`}
            style={{ left: `${d.pin[0]}%`, top: `${d.pin[1]}%` }}>
            <span className="absolute h-full w-full animate-ping rounded-full opacity-60" style={{ background: d.color }} />
            <span className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-neutral-950 shadow-lg" style={{ background: d.color }}>1</span>
          </span>
        ))}
      </div>
      {/* product UI cards on the right */}
      <div className="absolute right-[3%] top-[12%] flex w-64 flex-col items-end gap-3">
        <div className="hero-float relative w-64">
          {DEMO.map((d, i) => (
            <div key={i} className={`rounded-xl border border-white/10 bg-neutral-950/75 p-3.5 text-left shadow-2xl backdrop-blur-md transition-opacity duration-700 ${i === active ? "opacity-100" : "absolute inset-x-0 top-0 opacity-0"}`}>
              <div className="flex items-center gap-2 text-[11px]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-neutral-950" style={{ background: d.color }}>1</span>
                <span className="font-semibold" style={{ color: d.color }}>{d.kind}</span>
                <span className="font-medium text-white">{d.who}</span>
                <span className="ml-auto text-neutral-400">just now</span>
              </div>
              <p className="mt-1.5 text-sm leading-snug text-neutral-100">{d.text}</p>
              <div className="mt-2.5 flex gap-3 text-[11px] font-medium text-neutral-400">
                <span>Reply</span><span>Mark resolved</span>
              </div>
            </div>
          ))}
        </div>
        <div className="hero-float-slow flex items-center gap-3 rounded-full border border-white/10 bg-neutral-950/75 py-1.5 pl-1.5 pr-4 shadow-2xl backdrop-blur-md">
          <div className="flex -space-x-2">
            {VIEWERS.map((v) => (
              <span key={v.i} className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-neutral-900 text-[10px] font-bold" style={{ background: v.c, color: v.fg }}>{v.i}</span>
            ))}
          </div>
          <span className="flex items-center gap-1.5 text-xs font-medium text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent)]" />3 viewing now
          </span>
        </div>
        <div className="relative h-8 w-64">
          {DEMO.map((d, i) => (
            <div key={i} className={`absolute right-0 top-0 flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-neutral-950/70 px-3 py-1.5 text-xs text-neutral-200 shadow-xl backdrop-blur-md transition-opacity duration-700 ${i === active ? "opacity-100" : "opacity-0"}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />{d.status}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Hero background images, cross-fading between tabs */
function HeroImage({ active }: { active: number }) {
  return (
    <>
      {TABS.map((t, i) => (
        <Image key={t.title} src={t.img.src} width={t.img.w} height={t.img.h} priority={i === 0} sizes="100vw" alt=""
          className={`absolute right-0 top-0 h-full w-auto max-w-none translate-x-[14%] transition-opacity duration-700 2xl:translate-x-0 ${i === active ? "opacity-100" : "opacity-0"}`} />
      ))}
      {/* On narrow screens the text sits over the model: darken it so the copy stays readable */}
      <div className="absolute inset-0 bg-gradient-to-b from-neutral-900/85 via-neutral-900/75 to-neutral-900/90 lg:hidden" />
    </>
  );
}

export function HeroTabs({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % TABS.length), INTERVAL);
    return () => clearTimeout(t);
  }, [active, paused]);

  return (
    <section className="relative overflow-hidden bg-[linear-gradient(to_bottom,#5c5f66_0%,#4c4d52_25%,#37383c_55%,#2a2b2f_75%,#1a1b1f_100%)] text-white">
      <HeroImage active={active} />
      {/* faint CAD grid */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:linear-gradient(to_right,black,transparent_55%)]" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-black/20 to-transparent" />
      <HeroOverlay active={active} />
      <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-20 sm:pt-28">
        {children}
        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4" role="tablist"
          onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          {TABS.map((t, i) => (
            <button key={t.title} type="button" role="tab" aria-selected={i === active} onClick={() => setActive(i)}
              className="group cursor-pointer text-left">
              <div className={`pb-2 text-sm font-medium transition-colors ${i === active ? "text-white" : "text-neutral-400 group-hover:text-white"}`}>
                {t.title}
              </div>
              <div className="relative h-0.5 overflow-hidden bg-white/30">
                {i === active && (
                  <div key={`${active}-${paused}`} className="absolute inset-y-0 left-0 bg-[var(--accent)]"
                    style={{ width: paused ? "100%" : undefined, animation: paused ? undefined : `herofill ${INTERVAL}ms linear forwards` }} />
                )}
              </div>
              <p className={`mt-2 text-xs leading-relaxed text-neutral-300 transition-opacity ${i === active ? "opacity-100" : "opacity-0 sm:opacity-0"}`}>
                {t.body}
              </p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
