import { z } from "zod";
import { metersBetween } from "./binMarkers";
import type { Point } from "./bins";

// 오픈스트리트맵 독일 지부(FOSSGIS)의 무료 도보 길찾기. 수거함을 눌렀을 때만 출발·도착 좌표를 보낸다.
const WALK_API = "https://routing.openstreetmap.de/routed-foot/route/v1/foot/";
const TIMEOUT_MS = 8_000;

export interface WalkRoute {
  line: [number, number][];
  meters: number;
  seconds: number;
  /** 길을 못 받아 직선으로 대신했는지 */
  straight: boolean;
}

const reply = z.object({
  code: z.literal("Ok"),
  routes: z.array(z.object({
    distance: z.number(),
    duration: z.number(),
    geometry: z.object({ coordinates: z.array(z.tuple([z.number(), z.number()])).min(2) }),
  })).min(1),
});

const pair = ({ lat, lon }: Point) => `${lon.toFixed(5)},${lat.toFixed(5)}`;

export async function loadWalkRoute(from: Point, to: Point, signal?: AbortSignal, request: typeof fetch = fetch): Promise<WalkRoute> {
  const start: [number, number] = [from.lon, from.lat], end: [number, number] = [to.lon, to.lat];
  signal?.throwIfAborted();
  const ctrl = new AbortController();
  const stop = () => ctrl.abort();
  signal?.addEventListener("abort", stop);
  const timer = setTimeout(stop, TIMEOUT_MS);
  try {
    const res = await request(`${WALK_API}${pair(from)};${pair(to)}?overview=full&geometries=geojson`, { signal: ctrl.signal });
    if (!res.ok) throw new Error("walk route failed");
    const { distance, duration, geometry } = reply.parse(await res.json()).routes[0];
    return { line: [start, ...geometry.coordinates, end], meters: distance, seconds: duration, straight: false };
  } catch {
    signal?.throwIfAborted();
    return { line: [start, end], meters: metersBetween(from, to), seconds: 0, straight: true };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

export function walkText({ meters, seconds, straight }: Pick<WalkRoute, "meters" | "seconds" | "straight">): string {
  const far = meters >= 1000 ? `${(meters / 1000).toFixed(1)}km` : `${Math.max(10, Math.round(meters / 10) * 10)}m`;
  return straight ? `직선으로 ${far}` : `걸어서 약 ${Math.max(1, Math.ceil(seconds / 60))}분 · ${far}`;
}
