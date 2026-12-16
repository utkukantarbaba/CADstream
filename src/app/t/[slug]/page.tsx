import { Suspense } from "react";
import { Workspace } from "@/components/workspace/Workspace";

export default function TeamPage() {
  return (
    <Suspense fallback={<p className="p-6 text-neutral-400">Loading…</p>}>
      <Workspace />
    </Suspense>
  );
}
