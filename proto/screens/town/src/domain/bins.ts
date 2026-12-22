import { z } from "zod";
import { BIN_TIMEOUT_MS, loadBinCsv, SEOUL_BBOX } from "./binCsv";
import { formatNearbyDistance, type LocateFix } from "./locateUser";

// A neighborhood walk, not a city-wide trip.
export const SEARCH_RADIUS_M = 1500;
// Short-walk counts. The list and map keep searching SEARCH_RADIUS_M.
export const DISTRIBUTION_RADIUS_M = 500;
// Bound the nearby list on a phone. The map clusters every coordinated point.
export const MAX_BINS = 20;
// Bound mobile downloads so a stalled request always exposes retry.
export { BIN_TIMEOUT_MS };
// Merge consecutive map taps before starting a regional download.
export const PIN_DEBOUNCE_MS = 180;

export const DROPOFF_KIND_META = {
  recycle: { label: "분리수거통", short: "재활용", color: "#087058", icon: "recycle" },
  battery: { label: "폐건전지·형광등", short: "건전지·등", color: "#a35809", icon: "battery" },
  clothes: { label: "의류수거함", short: "의류", color: "#744597", icon: "clothes" },
  medicine: { label: "폐의약품", short: "의약품", color: "#b23349", icon: "medicine" },
} as const;
export type DropoffKind = keyof typeof DROPOFF_KIND_META;
export const DEFAULT_KIND = "recycle";
// Within the same walking-distance band, favor surveyed points over station centers.
export const DISTANCE_BAND_M = 50;
export type Point = { lat: number; lon: number };
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const shardMeta = z.object({
  code: z.literal("서울"),
  bbox: z.tuple([latitude, longitude, latitude, longitude]),
});
const indexSchema = z.object({ version: z.literal(1), shards: z.tuple([shardMeta]) });
const text = z.string();
const rowSchema = z.tuple([
  z.enum(["trash", "battery", "clothes", "medicine"]), latitude, longitude,
  text, text, text, text, text, text, text,
]);
const shardSchema = z.object({ rows: z.array(rowSchema) });
export type BinRow = z.infer<typeof rowSchema>;
export type BinResults = { status: "ready"; rows: BinRow[] } | { status: "outside" | "failed" };
export interface NearbyBin extends Point {
  precision: "exact" | "station" | "road";
  kind: DropoffKind;
  name: string;
  address: string;
  detail: string;
  sub: string;
  agency: string;
  phone: string;
  baseDate: string;
  distance: number;
}

const EARTH_RADIUS_M = 6371000;
const RAD = Math.PI / 180;

export function binDistance(bin: NearbyBin, coarse: boolean) {
  return bin.precision === "exact" ? formatNearbyDistance(bin.distance, coarse) : `약 ${formatNearbyDistance(bin.distance, false)}`;
}

export function nearestBins(rows: BinRow[], point: Point, kinds: ReadonlySet<DropoffKind> = new Set([DEFAULT_KIND]),
  { radius = SEARCH_RADIUS_M, limit = MAX_BINS, official }: {
    radius?: number; limit?: number; official?: OfficialDirectory;
  } = {}): NearbyBin[] {
  const results: NearbyBin[] = [];
  const seen = new Set<string>();
  function include(bin: Omit<NearbyBin, "distance">) {
    const { lat, lon } = bin;
    const a = Math.sin((lat - point.lat) * RAD / 2) ** 2 +
      Math.cos(point.lat * RAD) * Math.cos(lat * RAD) * Math.sin((lon - point.lon) * RAD / 2) ** 2;
    const distance = 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
    if (distance > radius) return;
    const key = `${bin.kind}:${lat}:${lon}:${(bin.detail || bin.name).replace(/\s+/g, "")}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ ...bin, distance });
  }
  for (const [type, lat, lon, name, address, detail, sub, agency, phone, baseDate] of rows) {
    if (type === "trash" && sub !== "recycle" && sub !== "both") continue;
    const kind = type === "trash" ? "recycle" : type;
    if (kinds.has(kind)) include({ kind, lat, lon, name, address, detail, sub, agency, phone, baseDate, precision: "exact" });
  }
  if (official && kinds.has("recycle")) {
    for (const [gu, road, detail, , sub, lat, lon, precision] of official.rows) {
      if ((precision !== "station" && precision !== "road") || lat === null || lon === null || sub === "cigarette") continue;
      include({ kind: "recycle", lat, lon, name: detail || road, address: `서울특별시 ${gu} ${road}`,
        detail, sub, agency: "", phone: "", baseDate: official.baseDate, precision });
    }
  }
  const band = (bin: NearbyBin) => Math.floor(bin.distance / DISTANCE_BAND_M);
  return results.sort((a, b) => band(a) - band(b) ||
    Number(a.precision === "station") - Number(b.precision === "station") || a.distance - b.distance).slice(0, limit);
}

export interface BinKindCount {
  kind: DropoffKind;
  label: string;
  count: number;
}

export interface BinRadiusSummary {
  radiusM: number;
  exact: number;
  approximate: number;
  byKind: BinKindCount[];
  nearest: NearbyBin | null;
}

export interface BinRadiusCopy {
  center: string;
  total: string;
  kinds: { kind: DropoffKind; text: string }[];
  note: string | null;
  empty: string | null;
}

export function summarizeBinRadius(
  rows: BinRow[],
  point: Point,
  kinds: ReadonlySet<DropoffKind>,
  official?: OfficialDirectory,
): BinRadiusSummary {
  const ranked = nearestBins(rows, point, kinds, {
    radius: SEARCH_RADIUS_M,
    limit: Number.MAX_SAFE_INTEGER,
    official,
  });
  const within = ranked.filter(bin => bin.distance <= DISTRIBUTION_RADIUS_M);
  const byKind = (Object.keys(DROPOFF_KIND_META) as DropoffKind[])
    .filter(kind => kinds.has(kind))
    .map(kind => ({
      kind,
      label: DROPOFF_KIND_META[kind].label,
      count: within.filter(bin => bin.kind === kind && bin.precision === "exact").length,
    }));
  const nearest = within.length > 0 ? null : ranked[0] ?? null;
  return {
    radiusM: DISTRIBUTION_RADIUS_M,
    exact: byKind.reduce((sum, item) => sum + item.count, 0),
    approximate: within.filter(bin => bin.precision !== "exact").length,
    byKind,
    nearest,
  };
}

export function formatBinRadiusSummary(summary: BinRadiusSummary, coarse: boolean, center: string): BinRadiusCopy {
  const radiusLabel = formatNearbyDistance(summary.radiusM, false);
  const notes = [
    coarse ? `위치 오차가 커서 ${radiusLabel} 반경은 참고용이에요.` : "",
    summary.approximate > 0 ? "종류별 수는 정확히 찍힌 등록 지점만 세어요." : "",
  ].filter(Boolean);
  const empty = summary.exact + summary.approximate > 0 ? null
    : summary.nearest
      ? `반경 ${radiusLabel} 안에는 없어요. 가장 가까운 곳은 ${binDistance(summary.nearest, coarse)}예요.`
      : `반경 ${radiusLabel} 안에는 없어요.`;
  return {
    center: `기준 위치 · ${center}`,
    total: summary.approximate > 0
      ? `반경 ${radiusLabel} 등록 지점 ${summary.exact}곳 · 대략 위치 ${summary.approximate}곳`
      : `반경 ${radiusLabel} 등록 지점 ${summary.exact}곳`,
    kinds: summary.byKind.map(item => ({ kind: item.kind, text: `${item.label} ${item.count}곳` })),
    note: notes.length ? notes.join(" ") : null,
    empty,
  };
}

function cachedJson<T>(code: string, schema: z.ZodType<T>, request: typeof fetch) {
  let pending: Promise<T> | undefined;
  return () => {
    if (pending) return pending;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BIN_TIMEOUT_MS);
    const data = (async () => {
      const res = await request(`${import.meta.env.BASE_URL}data/bins/${code}.json`, { signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      return schema.parse(await res.json());
    })();
    const timeout = new Promise<never>((_, reject) =>
      controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true }));
    pending = Promise.race([data, timeout]).catch(error => {
      pending = undefined;
      throw error;
    }).finally(() => clearTimeout(timer));
    return pending;
  };
}

export function createBinLoader(request: typeof fetch = fetch) {
  const index = cachedJson("index", indexSchema, request);
  const shard = cachedJson("서울", shardSchema, request);
  let merged: Promise<BinRow[]> | undefined;
  async function loadRows() {
    const [json, csv] = await Promise.all([shard().catch(() => null), loadBinCsv(request)]);
    if (!json && !csv.length) throw new Error("수거함 자료를 불러오지 못했어요.");
    const seen = new Set<string>();
    return [...(json?.rows ?? []), ...csv].filter(([type, lat, lon, name, , detail, sub]) => {
      const key = `${type}:${lat}:${lon}:${(detail || name).replace(/\s+/g, "")}:${sub}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  return async (point: Point, signal: AbortSignal, publish: (result: BinResults) => void) => {
    let result: BinResults;
    try {
      const [south, west, north, east] = await index().then(data => data.shards[0].bbox, () => SEOUL_BBOX);
      if (signal.aborted) return;
      result = point.lat >= south && point.lat <= north && point.lon >= west && point.lon <= east
        ? { status: "ready", rows: await (merged ??= loadRows()) }
        : { status: "outside" };
    } catch {
      merged = undefined;
      result = { status: "failed" };
    }
    if (!signal.aborted) publish(result);
  };
}

export const loadBins = createBinLoader();

const officialRow = z.tuple([text, text, text, text,
  z.enum(["recycle", "cigarette", "recycle+cigarette"]), latitude.nullable(), longitude.nullable(),
  z.enum(["exact", "station", "road", ""])]);
const directory = z.object({
  source: text, file: text, baseDate: text, coordsNote: text,
  rowsKept: z.number(), rowsExact: z.number(), rowsStation: z.number(),
  rowsRoad: z.number().optional(), rowsUnplaced: z.number().optional(), rows: z.array(officialRow),
});
export type OfficialDirectory = z.infer<typeof directory>;
export type OfficialRow = z.infer<typeof officialRow>;
export type DirectoryFilter = "all" | "recycle" | "cigarette";
export type OfficialMarker = Point & { kind: OfficialRow[4]; title: string; precision: "exact" | "station" | "road" };
export const loadDirectory = cachedJson("seoul-official", directory, fetch);

export function defaultDistrict(districts: string[], address = "") {
  const district = address.split(/\s+/)[1];
  return districts.includes(district) ? district : districts[0];
}

export function filterDirectory(rows: OfficialRow[], district: string, filter: DirectoryFilter, query: string) {
  const needle = query.trim().replace(/\s+/g, "").toLowerCase();
  return rows.filter(([gu, road, detail, , kind]) => gu === district &&
    (filter === "all" || kind.split("+").includes(filter)) &&
    [road, detail].some(value => value.replace(/\s+/g, "").toLowerCase().includes(needle)));
}

export function officialMarker([gu, road, detail, , kind, lat, lon, precision]: OfficialRow): OfficialMarker | null {
  return !precision || lat === null || lon === null ? null : { lat, lon, kind, precision, title: `${gu} ${road} ${detail}` };
}

const pinSchema = z.object({ source: z.literal("manual"), lat: latitude, lon: longitude });
const PIN_KEY = "areum.seoul.pin";
export type BinPosition = LocateFix | z.infer<typeof pinSchema>;
export type PinState = { current: BinPosition | null; previous?: BinPosition | null };

export function restorePin(): PinState {
  try {
    const raw = sessionStorage.getItem(PIN_KEY);
    return { current: raw ? pinSchema.parse(JSON.parse(raw)) : null };
  } catch {
    return { current: null };
  }
}

export function movePin(state: PinState, next: BinPosition | "undo"): PinState {
  const current = next === "undo" ? state.previous ?? null : next;
  try {
    if (current?.source === "manual") sessionStorage.setItem(PIN_KEY, JSON.stringify(current));
    else sessionStorage.removeItem(PIN_KEY);
  } catch {
    // In private mode the current view still supports manual correction.
  }
  return next !== "undo" && next.source === "manual" ? { current, previous: state.current } : { current };
}
