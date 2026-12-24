import { Suspense } from "react";
import { TeamGate } from "@/components/TeamGate";
import { Workspace, WorkspaceSkeleton } from "@/components/workspace/Workspace";

export default function TeamPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton staticBar />}>
      <TeamGate><Workspace /></TeamGate>
    </Suspense>
  );
}
