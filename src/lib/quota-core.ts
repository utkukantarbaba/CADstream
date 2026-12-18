/**
 * Onshape API budget per project. A free Onshape account gets 2,500 calls a year for its keys,
 * so the site plans to use at most YEARLY_BUDGET of them and spreads them over the year:
 * automatic updates may only use the share of the budget that matches the time passed,
 * manual updates may use the rest, and nothing is called once the budget is spent.
 */
export const YEARLY_BUDGET = Math.max(100, Number(process.env.NEXT_PUBLIC_ONSHAPE_YEARLY_BUDGET ?? 2000));
/** Calls one model update costs at most: start export, moving joints, check result, download, edit history */
export const EXPORT_COST = 5;
/** Manual "Update now" presses per project per day */
export const MANUAL_PER_DAY = Math.max(1, Number(process.env.MANUAL_SYNC_PER_DAY ?? 6));
/** Head start so a new project can load its first models before the pace allows more */
const PACE_HEADROOM = 120;

export type Usage = {
  used: number;
  budget: number;
  /** What automatic updates may have used by today */
  paced: number;
  windowStart: string;
  windowEnd: string;
  autoOk: boolean;
  manualOk: boolean;
};

export type UsageRow = { calls_year?: number | null; calls_year_start?: string | null; api_calls_used?: number | null };

export function usageOf(row: UsageRow, now = Date.now()): Usage {
  const day = 86_400_000;
  let start = row.calls_year_start ? Date.parse(row.calls_year_start) : now;
  let used = row.calls_year ?? row.api_calls_used ?? 0;
  if (now - start >= 365 * day) { start = now; used = 0; }
  const frac = Math.min(1, Math.max(0, (now - start) / (365 * day)));
  const paced = Math.min(YEARLY_BUDGET, Math.round(PACE_HEADROOM + YEARLY_BUDGET * frac));
  return {
    used,
    budget: YEARLY_BUDGET,
    paced,
    windowStart: new Date(start).toISOString().slice(0, 10),
    windowEnd: new Date(start + 365 * day).toISOString().slice(0, 10),
    autoOk: used + EXPORT_COST <= paced,
    manualOk: used + EXPORT_COST <= YEARLY_BUDGET,
  };
}

