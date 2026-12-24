"use client";
import { formatTime, TRIGGER_LABEL, type Snapshot } from "@/lib/types";

type Props = {
  snapshots: Snapshot[]; // eskiden yeniye
  selectedId: string | null;
  followLatest: boolean;
  onSelect: (id: string) => void;
  onFollowLatest: () => void;
};

export function Timeline({ snapshots, selectedId, followLatest, onSelect, onFollowLatest }: Props) {
  const ready = snapshots.filter((s) => s.status === "ready");
  if (ready.length === 0) return null;
  const idx = Math.max(0, ready.findIndex((s) => s.id === selectedId));
  const current = ready[idx];

  return (
    <div className="flex items-center gap-3 border-t border-neutral-200 bg-white px-4 py-2.5 text-sm">
      <span className="shrink-0 font-medium text-neutral-500">History</span>
      <input type="range" min={0} max={ready.length - 1} value={idx} className="min-w-0 flex-1 accent-neutral-800"
        onChange={(e) => onSelect(ready[Number(e.target.value)].id)} aria-label="Model history" />
      <span className="shrink-0 whitespace-nowrap text-right text-xs text-neutral-600 sm:w-60 sm:text-sm">
        {idx + 1}/{ready.length} · {formatTime(current.ready_at ?? current.created_at)}
        <span className="max-sm:hidden"> · {TRIGGER_LABEL[current.trigger]}</span>
      </span>
      <button onClick={onFollowLatest}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${followLatest ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-600 hover:bg-neutral-50"}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${followLatest ? "bg-[var(--accent)]" : "bg-neutral-400"}`} /> Live
      </button>
    </div>
  );
}
