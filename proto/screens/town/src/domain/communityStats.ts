import { z } from "zod";
import { SEOUL_DISTRICTS, type AwSummary } from "./awData";
import { CATS } from "./kb";
import { CategoryIdSchema, type CategoryId } from "./schemas";

export interface CategoryStatBar {
  cat: CategoryId;
  label: string;
  color: string;
  n: number;
  pct: number;
}

export interface TopItemStat {
  name: string;
  cat: CategoryId;
  n: number;
}

export interface DistrictStat {
  id: string;
  name: string;
  n: number;
}

export interface CommunityStatsSnapshot {
  source: "api" | "local";
  sourceLabel: string;
  records: number;
  items: number;
  devices: number;
  byCat: CategoryStatBar[];
  topItems: TopItemStat[];
  byGu: DistrictStat[];
  effectiveDisposals: number;
}

const count = z.preprocess((value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value)) return Number(value);
  return value;
}, z.number().int().nonnegative().safe());
const category = z.object({ cat: CategoryIdSchema, n: count });
const summary = z.object({
  total: z.object({ items: count, records: count, devices: count }),
  byCat: z.array(category),
  topItems: z.array(category.extend({ name: z.string().trim().min(1) })),
});
const guRow = z.object({ gu: z.string().trim().min(1), n: count });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function byCountThenName(a: { n: number; name?: string; label?: string; cat?: string }, b: { n: number; name?: string; label?: string; cat?: string }): number {
  const aName = a.name ?? a.label ?? "";
  const bName = b.name ?? b.label ?? "";
  return b.n - a.n || aName.localeCompare(bName, "ko") || (a.cat ?? "").localeCompare(b.cat ?? "");
}

function readDistricts(raw: unknown): DistrictStat[] {
  if (!Array.isArray(raw)) return [];
  const totals = new Map<string, number>();
  for (const row of raw) {
    const parsed = guRow.safeParse(row);
    if (!parsed.success) continue;
    const id = parsed.data.gu.split(":")[0].trim().toLowerCase();
    if (!Object.hasOwn(SEOUL_DISTRICTS, id) || parsed.data.n <= 0) continue;
    totals.set(id, (totals.get(id) ?? 0) + parsed.data.n);
  }
  return [...totals].map(([id, n]) => ({ id, name: SEOUL_DISTRICTS[id], n }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, "ko") || a.id.localeCompare(b.id));
}

function snapshot(
  source: CommunityStatsSnapshot["source"],
  data: z.infer<typeof summary>,
  byGu: DistrictStat[],
  apiLabel = "우리 동네 기록",
): CommunityStatsSnapshot {
  const { total, byCat, topItems } = data;
  return {
    source,
    sourceLabel: source === "api" ? apiLabel : "이 기기 기록",
    ...total,
    byCat: byCat.map(({ cat, n }) => ({
      cat, n, label: CATS[cat].name, color: CATS[cat].color,
      pct: total.items ? Math.round(n * 100 / total.items) : 0,
    })).sort(byCountThenName),
    topItems: topItems.map(({ name, cat, n }) => ({ name, cat, n })).sort(byCountThenName),
    byGu,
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
  }, []);
}

export function parseApiRecordsSummary(raw: unknown, apiLabel = "우리 동네 기록"): CommunityStatsSnapshot | null {
  const parsed = summary.safeParse(raw);
  if (!parsed.success) return null;
  return snapshot("api", parsed.data, readDistricts(isRecord(raw) ? raw.byGu : []), apiLabel);
}

export interface CategoryBarView {
  cat: CategoryId;
  label: string;
  color: string;
  n: number;
  barPct: number;
}

/** 분류 막대는 많은 순 최대 5개. 길이는 0부터 그 묶음의 최댓값까지다. 색은 순위가 아니라 분류 색이다. */
export function rankCategoryBars(byCat: CategoryStatBar[], limit = 5): CategoryBarView[] {
  const ranked = byCat.filter(bar => bar.n > 0).sort(byCountThenName).slice(0, limit);
  const max = ranked[0]?.n ?? 0;
  return ranked.map(bar => ({
    cat: bar.cat,
    label: CATS[bar.cat].name,
    color: CATS[bar.cat].color,
    n: bar.n,
    barPct: max ? Math.round(bar.n * 100 / max) : 0,
  }));
}

export interface TopItemLine {
  rank: number;
  name: string;
  cat: CategoryId;
  n: number;
  unit: "개";
}

export interface TopItemInsight {
  lines: TopItemLine[];
  extraTied: number;
}

/** 품목 이름은 그대로 두고 개수는 `개`로 센다. 같은 개수는 같은 순위이고, 5개 밖에 남은 동률은 extraTied다. */
export function topItemInsight(items: TopItemStat[], limit = 5): TopItemInsight {
  const sorted = items.filter(item => item.name.trim() && item.n > 0).sort(byCountThenName);
  const lines: TopItemLine[] = [];
  for (let i = 0; i < sorted.length && lines.length < limit; i++) {
    const rank = i > 0 && sorted[i].n === sorted[i - 1].n ? lines[i - 1].rank : i + 1;
    lines.push({ rank, name: sorted[i].name, cat: sorted[i].cat, n: sorted[i].n, unit: "개" });
  }
  const boundary = lines[lines.length - 1]?.n ?? 0;
  const extraTied = boundary ? sorted.slice(lines.length).filter(item => item.n === boundary).length : 0;
  return { lines, extraTied };
}

export function extraTiedText(count: number, extra: number): string | null {
  if (extra <= 0 || count <= 0) return null;
  return `같은 ${count}개가 ${extra}종 더 있어요.`;
}

export type StatsScope = "district" | "seoul";

/** 구 순위는 서울 전체의 서버 기록에서만, 한글 이름 상위 3곳이다. */
export function visibleDistrictRanking(snapshot: CommunityStatsSnapshot, scope: StatsScope): DistrictStat[] {
  if (scope !== "seoul" || snapshot.source !== "api") return [];
  return snapshot.byGu.filter(district => district.n > 0).slice(0, 3);
}

export type StatsNotice = "offline" | "refresh-failed" | "zero" | null;

export function statsNoticeFor(snapshot: CommunityStatsSnapshot, remoteEnabled: boolean): StatsNotice {
  if (snapshot.source === "local" && !remoteEnabled) return "offline";
  if (snapshot.records === 0 && snapshot.items === 0) return "zero";
  return null;
}

export function statsNoticeText(notice: StatsNotice, source: CommunityStatsSnapshot["source"]): string | null {
  if (notice === "refresh-failed") return "새로고침하지 못했어요. 이전 기록을 그대로 보여요.";
  if (notice === "offline") return "서버에 연결하지 않아 이 기기 기록만 보여요.";
  if (notice === "zero") return source === "local" ? "아직 배출 기록이 없어요." : "이 범위에는 아직 기록이 없어요.";
  return null;
}

/** 마을 단계는 내 배출과, 마지막으로 받은 내 동네 서버 기록만 쓴다. 서울 전체 건수는 넣지 않는다. */
export function townProgressDisposals(awDisposals: number, districtRecords: number): number {
  return Math.max(0, awDisposals, districtRecords);
}

export interface CommunityStatsView {
  district: CommunityStatsSnapshot;
  seoul: CommunityStatsSnapshot;
  districtRecords: number;
  districtId: string | null;
  notices: Record<StatsScope, StatsNotice>;
}

function sameSnapshot(a: CommunityStatsSnapshot, b: CommunityStatsSnapshot): boolean {
  const sameRows = (left: { n: number }[], right: { n: number }[], id: (row: { n: number }) => string) =>
    left.length === right.length && left.every((row, index) => row.n === right[index].n && id(row) === id(right[index]));
  return a.source === b.source
    && a.sourceLabel === b.sourceLabel
    && a.records === b.records
    && a.items === b.items
    && a.devices === b.devices
    && a.effectiveDisposals === b.effectiveDisposals
    && sameRows(a.byCat, b.byCat, row => (row as CategoryStatBar).cat)
    && sameRows(a.topItems, b.topItems, row => `${(row as TopItemStat).cat}:${(row as TopItemStat).name}`)
    && sameRows(a.byGu, b.byGu, row => (row as DistrictStat).id);
}

function localSlot(current: CommunityStatsSnapshot, aw: AwSummary, replace: boolean): CommunityStatsSnapshot {
  if (!replace && current.source === "api") return current;
  const local = buildLocalCommunityStats(aw);
  return sameSnapshot(current, local) ? current : local;
}

function noticeKept(
  previous: StatsNotice,
  previousSnapshot: CommunityStatsSnapshot,
  nextSnapshot: CommunityStatsSnapshot,
  remoteEnabled: boolean,
): StatsNotice {
  if (nextSnapshot === previousSnapshot && (previous === "refresh-failed" || previous === "offline")) return previous;
  return statsNoticeFor(nextSnapshot, remoteEnabled);
}

export function initialCommunityStatsView(
  aw: AwSummary,
  districtId: string | null,
  remoteEnabled: boolean,
): CommunityStatsView {
  const local = buildLocalCommunityStats(aw);
  const notice = statsNoticeFor(local, remoteEnabled);
  return { district: local, seoul: local, districtRecords: 0, districtId, notices: { district: notice, seoul: notice } };
}

export function reconcileCommunityStatsView(
  view: CommunityStatsView,
  aw: AwSummary,
  districtId: string | null,
  remoteEnabled: boolean,
): CommunityStatsView {
  const districtChanged = view.districtId !== districtId;
  const district = localSlot(view.district, aw, districtChanged || view.district.source !== "api");
  const seoul = localSlot(view.seoul, aw, view.seoul.source !== "api");
  const districtRecords = districtChanged ? 0 : view.districtRecords;
  const notices = {
    district: noticeKept(view.notices.district, view.district, district, remoteEnabled),
    seoul: noticeKept(view.notices.seoul, view.seoul, seoul, remoteEnabled),
  };
  if (
    district === view.district
    && seoul === view.seoul
    && districtRecords === view.districtRecords
    && districtId === view.districtId
    && notices.district === view.notices.district
    && notices.seoul === view.notices.seoul
  ) return view;
  return { district, seoul, districtRecords, districtId, notices };
}

export function communityStatsFallback(
  view: CommunityStatsView,
  scope: StatsScope,
  aw: AwSummary,
  districtId: string | null,
): CommunityStatsSnapshot {
  const local = buildLocalCommunityStats(aw);
  if (scope === "seoul") return view.seoul.source === "api" ? view.seoul : local;
  if (view.districtId !== districtId || view.district.source !== "api") return local;
  return view.district;
}

export interface StatsResultEvent {
  scope: StatsScope;
  districtId: string | null;
  aw: AwSummary;
  fallback: CommunityStatsSnapshot;
  result: CommunityStatsSnapshot;
  remoteEnabled: boolean;
  requestId: number;
  currentRequestId: number;
  aborted: boolean;
}

function place(
  view: CommunityStatsView,
  scope: StatsScope,
  districtId: string | null,
  snapshot: CommunityStatsSnapshot,
  notice: StatsNotice,
  districtRecords: number,
): CommunityStatsView {
  if (scope === "seoul") {
    if (view.seoul === snapshot && view.notices.seoul === notice && view.districtRecords === districtRecords) return view;
    return { ...view, seoul: snapshot, districtRecords, notices: { ...view.notices, seoul: notice } };
  }
  if (
    view.district === snapshot
    && view.notices.district === notice
    && view.districtRecords === districtRecords
    && view.districtId === districtId
  ) return view;
  return {
    ...view,
    district: snapshot,
    districtId,
    districtRecords,
    notices: { ...view.notices, district: notice },
  };
}

export function applyCommunityStatsResult(view: CommunityStatsView, event: StatsResultEvent): CommunityStatsView {
  if (event.aborted || event.requestId !== event.currentRequestId) return view;
  if (!event.remoteEnabled) return reconcileCommunityStatsView(view, event.aw, event.districtId, false);
  if (event.result === event.fallback) {
    const kept = event.scope === "seoul" ? view.seoul : view.district;
    const sameDistrict = event.scope === "seoul" || view.districtId === event.districtId;
    if (kept.source === "api" && kept === event.fallback && sameDistrict) {
      if (view.notices[event.scope] === "refresh-failed") return view;
      return { ...view, notices: { ...view.notices, [event.scope]: "refresh-failed" } };
    }
    const local = buildLocalCommunityStats(event.aw);
    const snapshot = event.scope === "seoul"
      ? (sameSnapshot(view.seoul, local) ? view.seoul : local)
      : (sameSnapshot(view.district, local) ? view.district : local);
    const districtRecords = event.scope === "district" && view.districtId !== event.districtId ? 0 : view.districtRecords;
    return place(view, event.scope, event.districtId, snapshot, statsNoticeFor(snapshot, false), districtRecords);
  }
  const districtRecords = event.scope === "district" && event.districtId !== null && event.result.source === "api"
    ? event.result.records
    : (event.scope === "district" && event.districtId === null ? 0 : view.districtRecords);
  return place(
    view,
    event.scope,
    event.districtId,
    event.result,
    statsNoticeFor(event.result, true),
    districtRecords,
  );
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
  fallback?: CommunityStatsSnapshot;
} = {}): Promise<CommunityStatsSnapshot> {
  const fallback = opts.fallback ?? buildLocalCommunityStats(aw);
  if (!(opts.enableRemote ?? canQueryRemoteRecordsApi()) || opts.signal?.aborted) return fallback;
  const params = new URLSearchParams();
  if (opts.region) params.set("region", opts.region);
  if (opts.days != null) params.set("days", String(opts.days));
  const apiLabel = opts.region ? "우리 동네 기록" : "서울 전체 기록";
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, 4000);
  opts.signal?.addEventListener("abort", abort, { once: true });
  try {
    const query = params.toString();
    const response = await (opts.fetchImpl ?? fetch)(`/api/records${query ? `?${query}` : ""}`, { signal: controller.signal });
    const stats = response.ok ? parseApiRecordsSummary(await response.json(), apiLabel) : null;
    if (stats && !controller.signal.aborted) {
      return {
        ...stats,
        effectiveDisposals: opts.region ? Math.max(aw.disposals, stats.records) : aw.disposals,
      };
    }
  } catch {
    return fallback;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener("abort", abort);
  }
  return fallback;
}
