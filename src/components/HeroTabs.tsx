"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { SCREENS } from "@/components/screens";

const TABS = [
  { title: "Live 3D assembly", body: "The latest Onshape assembly, every part in place. Rotate and zoom in the browser.", img: SCREENS.gearbox },
  { title: "Notes pinned to parts", body: "Click a spot on the model to leave a note, question or suggestion for the team.", img: SCREENS.bracket },
  { title: "Who edited what", body: "See who is on the project and who last changed the CAD in Onshape.", img: SCREENS.pulley },
  { title: "Design history", body: "Scrub back through earlier snapshots to see how the design evolved.", img: SCREENS.model },
];
const INTERVAL = 6000;

/** Hero background image plus clickable feature tabs that also rotate on their own */
export function HeroImage({ active }: { active: number }) {
  return (
    <>
      {TABS.map((t, i) => (
        <Image key={t.title} src={t.img.src} width={t.img.w} height={t.img.h} priority={i === 0} alt=""
          className={`absolute right-0 top-0 h-full w-auto max-w-none object-cover transition-opacity duration-700 md:w-[62%] ${i === active ? "opacity-90" : "opacity-0"}`} />
      ))}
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
    <section className="relative overflow-hidden bg-neutral-950 text-white">
      <HeroImage active={active} />
      <div className="absolute inset-0 bg-gradient-to-r from-neutral-950 via-neutral-950/85 to-neutral-950/10" />
      <div className="relative mx-auto max-w-6xl px-6 pb-10 pt-20 sm:pt-28">
        {children}
        <div className="mt-20 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4" role="tablist"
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
