import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityPage } from "@/components/Community";
import { TeamGate } from "@/components/TeamGate";

export const metadata: Metadata = { title: "Community" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <TeamGate><CommunityPage /></TeamGate>
    </Suspense>
  );
}
