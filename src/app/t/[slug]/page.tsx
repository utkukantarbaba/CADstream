import { Suspense } from "react";
import { TeamGate } from "@/components/TeamGate";
import { Workspace } from "@/components/workspace/Workspace";
import { WorkspaceSkeleton } from "@/components/workspace/WorkspaceSkeleton";

export default function TeamPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton staticBar />}>
      <TeamGate waiting={<WorkspaceSkeleton />}><Workspace /></TeamGate>
    </Suspense>
  );
}
