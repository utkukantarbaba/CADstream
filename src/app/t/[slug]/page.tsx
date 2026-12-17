import { Suspense } from "react";
import { Workspace, WorkspaceSkeleton } from "@/components/workspace/Workspace";

export default function TeamPage() {
  return (
    <Suspense fallback={<WorkspaceSkeleton staticBar />}>
      <Workspace />
    </Suspense>
  );
}
