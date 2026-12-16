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
    <div className="flex items-center gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-sm">
      <span className="shrink-0 font-medium text-slate-500">Gelişim</span>
      <input type="range" min={0} max={ready.length - 1} value={idx} className="flex-1 accent-blue-600"
        onChange={(e) => onSelect(ready[Number(e.target.value)].id)} aria-label="Model geçmişi" />
      <span className="w-52 shrink-0 truncate text-right text-slate-600">
        {idx + 1}/{ready.length} · {formatTime(current.ready_at ?? current.created_at)} ·{" "}
        {current.label ?? TRIGGER_LABEL[current.trigger]}
      </span>
      <button onClick={onFollowLatest}
        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${followLatest ? "bg-red-500 text-white shadow-md shadow-red-500/30" : "border border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
        ● CANLI
      </button>
    </div>
  );
}
