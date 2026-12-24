import type { Metadata } from "next";
import { Communities } from "@/components/Communities";
import { TeamGate } from "@/components/TeamGate";

export const metadata: Metadata = { title: "Communities" };

export default function CommunitiesPage() {
  return <TeamGate><Communities /></TeamGate>;
}
