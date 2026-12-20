import { z } from "zod";
import type { AwSummary } from "./awData";
import { CATS } from "./kb";
import { CategoryIdSchema, type CategoryId } from "./schemas";

export interface CategoryStatBar {
  cat: CategoryId;
  label: string;
  color: string;
  n: number;
  pct: number;
}

export interface CommunityStatsSnapshot {
  source: "api" | "local";
  sourceLabel: string;
  records: number;
  items: number;
  devices: number;
  byCat: CategoryStatBar[];
  topItems: { name: string; cat: CategoryId; n: number }[];
  effectiveDisposals: number;
}

const count = z.number().int().nonnegative().safe();
const category = z.object({ cat: CategoryIdSchema, n: count });
const summary = z.object({
  total: z.object({ items: count, records: count, devices: count }),
  byCat: z.array(category),
  topItems: z.array(category.extend({ name: z.string().trim().min(1) })),
});

function snapshot(source: CommunityStatsSnapshot["source"], data: z.infer<typeof summary>): CommunityStatsSnapshot {
  const { total, byCat, topItems } = data;
  return {
    source,
    sourceLabel: source === "api" ? "우리 동네 기록" : "이 기기 기록",
    ...total,
    byCat: byCat.map(({ cat, n }) => ({
      cat, n, label: CATS[cat].name, color: CATS[cat].color,
      pct: total.items ? Math.round(n * 100 / total.items) : 0,
    })).sort((a, b) => b.n - a.n),
    topItems: topItems.sort((a, b) => b.n - a.n),
    effectiveDisposals: total.records,
  };
}

export function buildLocalCommunityStats(aw: AwSummary): CommunityStatsSnapshot {
  const totals = new Map<string, CommunityStatsSnapshot["topItems"][number]>();
  for (const { cat, name } of aw.items) {
    const key = `${cat}:${name}`;
    const item = totals.get(key);
    if (item) item.n++;
    else totals.set(key, { name, cat, n: 1 });
  }
  return snapshot("local", {
    total: { records: aw.disposals, items: aw.items.length, devices: aw.disposals ? 1 : 0 },
    byCat: Array.from(aw.categoryCounts, ([cat, n]) => ({ cat, n })),
    topItems: [...totals.values()],
  });
}

export function parseApiRecordsSummary(raw: unknown): CommunityStatsSnapshot | null {
  const parsed = summary.safeParse(raw);
  return parsed.success ? snapshot("api", parsed.data) : null;
}

export function canQueryRemoteRecordsApi(): boolean {
  if (typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return false;
  const host = location.hostname.toLowerCase().replace(/\.$/, "");
  return !!host && !/(^|\.)localhost$|^127\.|^\[::1\]$|^0\.0\.0\.0$/.test(host);
}

export async function fetchCommunityStats(aw: AwSummary, opts: {
  region?: string | null;
  days?: number | null;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
  enableRemote?: boolean;
} = {}): Promise<CommunityStatsSnapshot> {
  if (!(opts.enableRemote ?? canQueryRemoteRecordsApi()) || opts.signal?.aborted) return buildLocalCommunityStats(aw);
  const params = new URLSearchParams();
  if (opts.region) params.set("region", opts.region);
  if (opts.days != null) params.set("days", String(opts.days));
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 4000);
  opts.signal?.addEventListener("abort", abort, { once: true });
  try {
    const query = params.toString();
    const response = await (opts.fetchImpl ?? fetch)(`/api/records${query ? `?${query}` : ""}`, { signal: controller.signal });
    const stats = response.ok ? parseApiRecordsSummary(await response.json()) : null;
    if (stats && !controller.signal.aborted) {
      return { ...stats, effectiveDisposals: Math.max(aw.disposals, stats.records) };
    }
  } catch {
    return buildLocalCommunityStats(aw);
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", abort);
  }
  return buildLocalCommunityStats(aw);
}
