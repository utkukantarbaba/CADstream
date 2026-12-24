import { Suspense } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { TeamEntry } from "@/components/TeamEntry";
import { TopBar } from "@/components/TopBar";

export function TeamEntryPage() {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <TopBar />
      <main className="flex flex-1 justify-center bg-[radial-gradient(ellipse_at_top,#4a4c51_0%,#2a2b2f_55%,#18191b_100%)] px-4 py-16">
        <Suspense>
          <TeamEntry />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
