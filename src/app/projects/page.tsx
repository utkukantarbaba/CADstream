import type { Metadata } from "next";
import { Projects } from "@/components/Projects";
import { TeamGate } from "@/components/TeamGate";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage() {
  return <TeamGate><Projects /></TeamGate>;
}
