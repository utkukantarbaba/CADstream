import { Suspense } from "react";
import { Workspace } from "@/components/workspace/Workspace";

export default function TeamPage() {
  return (
    <Suspense fallback={<p className="p-6 text-slate-400">Yükleniyor…</p>}>
      <Workspace />
    </Suspense>
  );
}
