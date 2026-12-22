import type { Map as LibreMap, MapGeoJSONFeature } from "maplibre-gl";
import { MOOD, scatter } from "../../domain/townMood";
import { CHAT_MS, chatGap, covered, pickSpeaker } from "../../domain/smallTalk";
import {
  animalSprite,
  balloonSprite,
  binSprite,
  birdSprite,
  bubbleSprite,
  cloudSprite,
  colorTreeSprite,
  landmarkSprite,
  mascotSprite,
  propSprite,
  stationVariant,
  truckSprite,
  type Frames,
  type TownLv,
} from "./hibits-atlas";

type Bin = { id: string; lng: number; lat: number };
type Waypoint = { lng: number; lat: number; station: boolean };
type LL = { lng: number; lat: number };
type EN = { x: number; y: number };
type BinColor = "blue" | "green" | "yellow" | "red";
type PropKind = "flowers" | "bush" | "bench" | "lamp";
type TreeColor = 0 | 1 | 2 | 3;
type Variant4 = 0 | 1 | 2 | 3;
type SpriteKind =
  | { kind: "station"; variant: Variant4 }
  | { kind: "tree"; color: TreeColor }
  | { kind: "prop"; prop: PropKind }
  | { kind: "frog" }
  | { kind: "fox" }
  | { kind: "duck" }
  | { kind: "bin"; color: BinColor }
  | { kind: "truck" }
  | { kind: "landmark"; variant: Variant4 }
  | { kind: "cloud"; variant: 0 | 1 }
  | { kind: "bird" }
  | { kind: "balloon" }
  | { kind: "mascot" }
  | { kind: "spark" };

type Actor = {
  sprite: SpriteKind;
  points: Waypoint[];
  seg: number;
  traveled: number;
  faceLeft: boolean;
  pauseUntil: number;
  clickUntil: number;
  frame: number;
  frameAt: number;
  drawn: string;
  walk: Frames;
  alt: Frames | null;
  node: HTMLButtonElement | HTMLDivElement;
  canvas: HTMLCanvasElement;
  icon: HTMLImageElement;
  text: HTMLSpanElement;
  slot: number;
};

type Scene = { roads: EN[][]; buildings: EN[][] };
type Hit = { d: number; nx: number; ny: number };

const M_PER_DEG = 111_320;
const WALK_MPS = 0.55;
const TRUCK_MPS = 0.85;
const PAUSE_MS = 2500;
const CLICK_MS = 2200;
const FRAME_MS = 180;
const RADIUS_M = 220;
const PROP_GAP_M = 18;
const CLEAR_M = 20;
const ZOOM_AT = 16.5;
const ZOOM_IN_MAX = 3;
const ZOOM_STREET = 16;
const STREET_BIRDS = 3;
const FLOCK_BIRDS = 8;
const CENTER_STEP = 0.0002;
const FILL: readonly PropKind[] = ["bush", "bench", "lamp"];
const ANIMALS = ["frog", "fox", "duck"] as const;

const images = new Map<string, HTMLImageElement>();
let bubbleUrls: { recycle: string; heart: string } | null = null;

let mapRef: LibreMap | null = null;
let root: HTMLDivElement | null = null;
// 말풍선은 나무와 핀보다 앞에 보이도록 따로 둔다
let talks: HTMLDivElement | null = null;
let actors: Actor[] = [];
let bins: Bin[] = [];
let built = "";
let level: TownLv = 1;
let visible = true;
let running = false;
let frameId = 0;
let lastTick = 0;
let chatAt = 0;
let lastSpeaker: Actor | undefined;
type SkyPlan = { clouds: number; birds: number; balloons: number; sparkles: number };
const SKY: Record<TownLv, SkyPlan> = {
  1: { clouds: 4, birds: 6, balloons: 0, sparkles: 2 },
  2: { clouds: 4, birds: 6, balloons: 0, sparkles: 4 },
  3: { clouds: 5, birds: 7, balloons: 1, sparkles: 6 },
  4: { clouds: 5, birds: 8, balloons: 1, sparkles: 9 },
  5: { clouds: 5, birds: 8, balloons: 2, sparkles: 12 },
};
let themes: Record<string, { sky?: SkyPlan }> | null = null;

function skyFor(lv: TownLv): SkyPlan {
  const row = themes?.[String(lv)]?.sky;
  if (!row) return SKY[lv];
  return {
    clouds: row.clouds ?? SKY[lv].clouds,
    birds: row.birds ?? SKY[lv].birds,
    balloons: row.balloons ?? SKY[lv].balloons,
    sparkles: row.sparkles ?? SKY[lv].sparkles,
  };
}

function loadThemes(): void {
  if (themes) return;
  themes = {};
  void fetch(`${import.meta.env.BASE_URL}data/level-themes.json`)
    .then(res => res.ok ? res.json() : null)
    .then(data => { if (data) themes = data; })
    .catch(() => undefined);
}

function bubbles(): { recycle: string; heart: string } {
  if (!bubbleUrls) bubbleUrls = { recycle: bubbleSprite("recycle"), heart: bubbleSprite("heart") };
  return bubbleUrls;
}

function imageFor(url: string): HTMLImageElement {
  const cached = images.get(url);
  if (cached) return cached;
  const img = new Image();
  img.decoding = "sync";
  img.src = url;
  images.set(url, img);
  return img;
}

function mix(n: number): number {
  let x = Math.trunc(n) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function quant(n: number): number {
  return Math.round(n / CENTER_STEP);
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function spriteScale(zoom: number): number {
  // 확대하면 건물·길과 같은 비율로 커진다
  if (zoom >= ZOOM_AT) return Math.min(ZOOM_IN_MAX, 2 ** (zoom - ZOOM_AT));
  return clamp(1 - (ZOOM_AT - zoom) * 0.22, 0.52, 1);
}

function lineFor(sprite: SpriteKind): string {
  switch (sprite.kind) {
    case "station":
      return "여기가 수거 정류장이야.";
    case "frog":
      return "같이 분리배출하자.";
    case "fox":
      return "오늘 골목 깨끗하다.";
    case "duck":
      return "물가 쪽은 조심해.";
    case "truck":
      return "수거하고 나갈게.";
    case "tree":
    case "prop":
    case "landmark":
    case "cloud":
    case "bird":
    case "balloon":
    case "mascot":
    case "spark":
      return "";
    case "bin":
      if (sprite.color === "blue") return "플라스틱은 비우고 헹궈 줘.";
      if (sprite.color === "green") return "유리병은 깨끗이 헹궈 줘.";
      if (sprite.color === "yellow") return "캔은 헹궈서 버려 줘.";
      return "일반쓰레기는 종량제 봉투에.";
    default: {
      const unreachable: never = sprite;
      return unreachable;
    }
  }
}

function framesFor(sprite: SpriteKind): { walk: Frames; alt: Frames | null } {
  switch (sprite.kind) {
    case "station":
      return { walk: stationVariant(sprite.variant), alt: null };
    case "tree":
      return { walk: colorTreeSprite(sprite.color), alt: null };
    case "prop":
      return { walk: propSprite(sprite.prop), alt: null };
    case "landmark":
      return { walk: landmarkSprite(sprite.variant), alt: null };
    case "cloud":
      return { walk: cloudSprite(sprite.variant), alt: null };
    case "bird":
      return { walk: birdSprite(), alt: null };
    case "balloon":
      return { walk: balloonSprite(), alt: null };
    case "mascot":
      return { walk: mascotSprite(), alt: null };
    case "spark":
      return { walk: sparkleFrames(), alt: null };
    case "frog":
    case "fox":
    case "duck": {
      const animal = animalSprite(sprite.kind);
      return { walk: animal.walk, alt: animal.react };
    }
    case "bin": {
      const bin = binSprite(sprite.color);
      return { walk: bin.walk, alt: bin.jump };
    }
    case "truck":
      return { walk: truckSprite(), alt: null };
    default: {
      const unreachable: never = sprite;
      return unreachable;
    }
  }
}

function enOf(origin: LL, point: LL): EN {
  const cos = Math.cos((origin.lat * Math.PI) / 180) || 1;
  return {
    x: (point.lng - origin.lng) * cos * M_PER_DEG,
    y: (point.lat - origin.lat) * M_PER_DEG,
  };
}

function llOf(origin: LL, east: number, north: number, station: boolean): Waypoint {
  const cos = Math.cos((origin.lat * Math.PI) / 180) || 1;
  return {
    lng: origin.lng + east / (M_PER_DEG * cos),
    lat: origin.lat + north / M_PER_DEG,
    station,
  };
}

function meters(a: Waypoint, b: Waypoint): number {
  const lat = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const east = (b.lng - a.lng) * Math.cos(lat) * M_PER_DEG;
  const north = (b.lat - a.lat) * M_PER_DEG;
  return Math.hypot(east, north);
}

function treeColor(lv: TownLv, n: number, seed: number): TreeColor {
  if (lv >= 5) return (n % 4) as TreeColor;
  if (lv < 3) return (mix(seed + n * 17) % 2) as TreeColor;
  return (mix(seed + n * 17 + lv) % 4) as TreeColor;
}

function between(seed: number, salt: number, min: number, max: number): number {
  if (max <= min) return min;
  return min + (mix(seed + salt) % (max - min + 1));
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function variant4(n: number): Variant4 {
  const v = n % 4;
  if (v === 1) return 1;
  if (v === 2) return 2;
  if (v === 3) return 3;
  return 0;
}

type Census = { bins: number; trucks: number; trees: number; flowers: number; animals: number };

function census(lv: TownLv, seed: number): Census {
  if (lv === 1) {
    return { bins: 7, trucks: between(seed, 11, 3, 4), trees: between(seed, 12, 3, 4), flowers: 2, animals: 1 };
  }
  if (lv === 2) {
    return { bins: 5, trucks: between(seed, 21, 2, 3), trees: 10, flowers: 8, animals: 2 };
  }
  if (lv === 3) {
    return { bins: between(seed, 31, 3, 4), trucks: 2, trees: 18, flowers: 16, animals: between(seed, 32, 4, 5) };
  }
  if (lv === 4) return { bins: 2, trucks: 1, trees: 26, flowers: 26, animals: 7 };
  return {
    bins: between(seed, 51, 1, 2),
    trucks: between(seed, 52, 0, 1),
    trees: 36 + (mix(seed + 53) % 4),
    flowers: 35 + (mix(seed + 54) % 4),
    animals: 10,
  };
}

function cellPoint(cell: number, seed: number, salt: number): EN {
  const col = cell % 4;
  const row = Math.floor(cell / 4);
  const cellSize = (RADIUS_M * 2) / 4;
  const margin = 8;
  const span = cellSize - margin * 2;
  const u = (mix(seed ^ mix(cell * 97 + salt * 13 + 1)) % 1000) / 999;
  const v = (mix(seed ^ mix(cell * 53 + salt * 29 + 8)) % 1000) / 999;
  return {
    x: -RADIUS_M + col * cellSize + margin + u * span,
    y: -RADIUS_M + row * cellSize + margin + v * span,
  };
}

function clampRadius(p: EN, radius: number): EN {
  const d = Math.hypot(p.x, p.y);
  if (d <= radius || d === 0) return p;
  const s = radius / d;
  return { x: p.x * s, y: p.y * s };
}

function segment(px: number, py: number, ax: number, ay: number, bx: number, by: number): Hit {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 < 1e-6 ? 0 : ((px - ax) * abx + (py - ay) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  const d = Math.hypot(dx, dy);
  if (d < 0.001) {
    const h = Math.hypot(abx, aby) || 1;
    return { d, nx: -aby / h, ny: abx / h };
  }
  return { d, nx: dx / d, ny: dy / d };
}

function nearest(p: EN, lines: EN[][]): Hit | null {
  let best: Hit | null = null;
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1];
      const b = line[i];
      if (!a || !b) continue;
      const hit = segment(p.x, p.y, a.x, a.y, b.x, b.y);
      if (!best || hit.d < best.d) best = hit;
    }
  }
  return best;
}

function inside(p: EN, ring: EN[]): boolean {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b || a.y === b.y) continue;
    const cross = (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (cross) on = !on;
  }
  return on;
}

function clearBins(p: EN, spots: EN[]): EN {
  let cur = p;
  for (const spot of spots) {
    const dx = cur.x - spot.x;
    const dy = cur.y - spot.y;
    const d = Math.hypot(dx, dy);
    if (d >= CLEAR_M) continue;
    if (d < 0.01) {
      cur = { x: spot.x + CLEAR_M, y: spot.y };
      continue;
    }
    const s = CLEAR_M / d;
    cur = { x: spot.x + dx * s, y: spot.y + dy * s };
  }
  return cur;
}

function clearRoads(p: EN, roads: EN[][]): EN {
  const hit = nearest(p, roads);
  if (!hit || hit.d >= CLEAR_M) return p;
  const push = CLEAR_M - hit.d;
  return { x: p.x + hit.nx * push, y: p.y + hit.ny * push };
}

function clearBuildings(p: EN, buildings: EN[][]): EN {
  let cur = p;
  for (const ring of buildings) {
    if (ring.length < 3 || !inside(cur, ring)) continue;
    const hit = nearest(cur, [ring]);
    if (!hit) continue;
    const push = hit.d + 12;
    cur = { x: cur.x - hit.nx * push, y: cur.y - hit.ny * push };
  }
  return cur;
}

function buildingGap(p: EN, buildings: EN[][]): number {
  if (buildings.length === 0) return Infinity;
  if (buildings.some((ring) => inside(p, ring))) return 0;
  return nearest(p, buildings)?.d ?? Infinity;
}

function safe(p: EN, others: EN[], spots: EN[], scene: Scene, beside: boolean): boolean {
  if (Math.hypot(p.x, p.y) > RADIUS_M - 8) return false;
  if (spots.some((spot) => Math.hypot(p.x - spot.x, p.y - spot.y) < CLEAR_M)) return false;
  if (others.some((other) => Math.hypot(p.x - other.x, p.y - other.y) < PROP_GAP_M)) return false;
  const road = nearest(p, scene.roads);
  if (road && road.d < CLEAR_M) return false;
  if (buildingGap(p, scene.buildings) < 8) return false;
  if (!beside) return true;
  if (scene.roads.length === 0 && scene.buildings.length === 0) return true;
  const nearRoad = road != null && road.d <= 36;
  const nearBuilding = buildingGap(p, scene.buildings) <= 34;
  return nearRoad || nearBuilding;
}

function settle(p: EN, spots: EN[], scene: Scene): EN {
  let cur = clearBins(p, spots);
  cur = clearRoads(cur, scene.roads);
  cur = clearBuildings(cur, scene.buildings);
  return clampRadius(cur, RADIUS_M - 10);
}

function placeSet(count: number, seed: number, salt0: number, scene: Scene, spots: EN[], taken: EN[]): EN[] {
  const out: EN[] = [];
  const occupy = () => taken.concat(out);
  for (const beside of [true, false]) {
    let salt = 0;
    while (out.length < count && salt < count * 28) {
      const cell = (salt + out.length * 3) % 16;
      const p = settle(cellPoint(cell, seed, salt0 + salt), spots, scene);
      salt += 1;
      if (!safe(p, occupy(), spots, scene, beside)) continue;
      out.push(p);
    }
  }
  let extra = 0;
  while (out.length < count && extra < 480) {
    const radius = 52 + (extra % 8) * 18;
    const angle = extra * 2.399963;
    const p = settle({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }, spots, scene);
    extra += 1;
    if (!safe(p, occupy(), spots, scene, false)) continue;
    out.push(p);
  }
  for (const point of out) taken.push(point);
  return out;
}

function placeExact(count: number, seed: number, salt0: number, scene: Scene, spots: EN[], taken: EN[]): EN[] {
  const out = placeSet(count, seed, salt0, scene, spots, taken);
  let n = out.length;
  while (out.length < count && n < count + 80) {
    const angle = n * 2.399963;
    const radius = 24 + (n % 14) * 12;
    const point = clampRadius({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius }, RADIUS_M - 12);
    out.push(point);
    taken.push(point);
    n += 1;
  }
  return out;
}

function coordsOf(line: number[][]): EN[] {
  const out: EN[] = [];
  for (const coord of line) {
    const lng = coord[0];
    const lat = coord[1];
    if (lng == null || lat == null) continue;
    out.push({ x: lng, y: lat });
  }
  return out;
}

function isRoadLayer(id: string): boolean {
  const name = id.toLowerCase();
  if (/label|shield|arrow|flow|oneway/.test(name)) return false;
  return /road|path|street|track/.test(name);
}

function isBuildingLayer(id: string): boolean {
  return /bldg|building/i.test(id);
}

function pushLine(origin: LL, roads: EN[][], line: number[][]): void {
  const raw = coordsOf(line);
  if (raw.length < 2) return;
  roads.push(raw.map((point) => enOf(origin, { lng: point.x, lat: point.y })));
}

function pushRing(origin: LL, buildings: EN[][], ring: number[][]): void {
  const raw = coordsOf(ring);
  if (raw.length < 3) return;
  buildings.push(raw.map((point) => enOf(origin, { lng: point.x, lat: point.y })));
}

function readScene(map: LibreMap, origin: LL): Scene {
  const roads: EN[][] = [];
  const buildings: EN[][] = [];
  let features: MapGeoJSONFeature[] = [];
  try {
    features = map.queryRenderedFeatures();
  } catch {
    return { roads, buildings };
  }
  for (const feature of features) {
    if (roads.length >= 240 && buildings.length >= 120) break;
    const id = feature.layer?.id ?? "";
    const geometry = feature.geometry;
    if (!geometry) continue;
    if (geometry.type === "LineString" && isRoadLayer(id) && roads.length < 240) {
      pushLine(origin, roads, geometry.coordinates);
    } else if (geometry.type === "MultiLineString" && isRoadLayer(id) && roads.length < 240) {
      for (const line of geometry.coordinates) {
        if (roads.length >= 240) break;
        pushLine(origin, roads, line);
      }
    } else if (geometry.type === "Polygon" && isBuildingLayer(id) && buildings.length < 120) {
      for (const ring of geometry.coordinates) pushRing(origin, buildings, ring);
    } else if (geometry.type === "MultiPolygon" && isBuildingLayer(id) && buildings.length < 120) {
      for (const polygon of geometry.coordinates) {
        const ring = polygon[0];
        if (ring) pushRing(origin, buildings, ring);
      }
    }
  }
  return { roads, buildings };
}

function quadrant(p: EN): 0 | 1 | 2 | 3 {
  if (p.x >= 0 && p.y >= 0) return 0;
  if (p.x < 0 && p.y >= 0) return 1;
  if (p.x < 0 && p.y < 0) return 2;
  return 3;
}

function nudgePoint(origin: LL, p: EN, spots: EN[], scene: Scene): Waypoint {
  let cur = clearBins(p, spots);
  cur = clearRoads(cur, scene.roads);
  cur = clearBuildings(cur, scene.buildings);
  cur = clampRadius(cur, RADIUS_M - 10);
  return llOf(origin, cur.x, cur.y, false);
}

function loopAround(origin: LL, bin: Bin, spots: EN[], scene: Scene): Waypoint[] {
  const en = enOf(origin, bin);
  const deltas = [
    { x: 22, y: 8 },
    { x: 0, y: 0 },
    { x: -18, y: 12 },
    { x: -8, y: -20 },
  ];
  return deltas.map((delta, index) => {
    if (index === 1) return { lng: bin.lng, lat: bin.lat, station: true };
    return nudgePoint(origin, { x: en.x + delta.x, y: en.y + delta.y }, spots, scene);
  });
}

function loopInQuadrant(origin: LL, q: 0 | 1 | 2 | 3, lap: number, spots: EN[], scene: Scene): Waypoint[] {
  const sx = q === 0 || q === 3 ? 1 : -1;
  const sy = q === 0 || q === 1 ? 1 : -1;
  const dist = 88 + lap * 64;
  const cx = sx * dist * 0.74;
  const cy = sy * dist * 0.74;
  const span = 18;
  const raw = [
    { x: cx - span, y: cy },
    { x: cx + 6, y: cy + span },
    { x: cx + span, y: cy - 4 },
    { x: cx, y: cy - span },
  ];
  return raw.map((point) => nudgePoint(origin, point, spots, scene));
}

function makeLoops(origin: LL, seed: number, spots: EN[], scene: Scene): Waypoint[][] {
  const loopCount = 5 + (mix(seed + 3) % 2);
  const loops: Waypoint[][] = [];
  const tally: [number, number, number, number] = [0, 0, 0, 0];
  const near = bins
    .map((bin) => ({ bin, en: enOf(origin, bin) }))
    .filter((item) => Math.hypot(item.en.x, item.en.y) <= RADIUS_M)
    .slice(0, 4);
  for (const item of near) {
    if (loops.length >= loopCount) break;
    const q = quadrant(item.en);
    loops.push(loopAround(origin, item.bin, spots, scene));
    tally[q] += 1;
  }
  let guard = 0;
  while (loops.length < loopCount && guard < 8) {
    guard += 1;
    let q: 0 | 1 | 2 | 3 = 0;
    if (tally[1] < tally[q]) q = 1;
    if (tally[2] < tally[q]) q = 2;
    if (tally[3] < tally[q]) q = 3;
    const lap = tally[q];
    loops.push(loopInQuadrant(origin, q, lap, spots, scene));
    tally[q] += 1;
  }
  return loops;
}

function makeNode(sprite: SpriteKind, line: string, iconSrc: string): Pick<Actor, "node" | "canvas" | "icon" | "text"> {
  const clickable = sprite.kind === "station" || sprite.kind === "frog" || sprite.kind === "fox" || sprite.kind === "duck" || sprite.kind === "bin" || sprite.kind === "truck";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;image-rendering:pixelated;pointer-events:none";
  const icon = document.createElement("img");
  icon.alt = "";
  icon.draggable = false;
  icon.addEventListener("error", () => {
    icon.dataset.broken = "1";
    icon.style.display = "none";
  });
  icon.src = iconSrc;
  icon.style.cssText = "position:absolute;left:50%;bottom:100%;width:36px;height:36px;transform:translate(-50%,-2px);image-rendering:pixelated;pointer-events:none;display:none";
  const text = document.createElement("span");
  text.textContent = line;
  text.style.cssText = "position:absolute;transform:translate(-50%,calc(-100% - 4px));padding:3px 7px;border-radius:10px;background:#fff7dc;color:#364958;border:2px solid #7EAD89;font:700 12px/1.4 sans-serif;white-space:nowrap;pointer-events:none;display:none";
  const node = clickable ? document.createElement("button") : document.createElement("div");
  node.style.cssText = "position:absolute;left:0;top:0;margin:0;padding:0;border:0;background:transparent;pointer-events:none";
  if (node instanceof HTMLButtonElement) {
    node.type = "button";
    node.style.pointerEvents = "auto";
    node.style.cursor = "pointer";
    if (line) node.setAttribute("aria-label", line);
  }
  node.append(canvas, icon, text);
  return { node, canvas, icon, text };
}

function createActor(sprite: SpriteKind, points: Waypoint[], seg: number, iconAt: number, slot = 0): Actor {
  const line = lineFor(sprite);
  const { walk, alt } = framesFor(sprite);
  const iconSrc = iconAt % 2 === 0 ? bubbles().recycle : bubbles().heart;
  const parts = makeNode(sprite, line, iconSrc);
  const actor: Actor = {
    sprite,
    points,
    seg,
    traveled: 0,
    faceLeft: false,
    pauseUntil: 0,
    clickUntil: 0,
    frame: 0,
    frameAt: 0,
    drawn: "",
    walk,
    alt,
    slot,
    ...parts,
  };
  if (actor.node instanceof HTMLButtonElement) {
    actor.node.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    actor.node.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      actor.clickUntil = performance.now() + CLICK_MS;
    });
  }
  actor.canvas.width = walk.w;
  actor.canvas.height = walk.h;
  return actor;
}

function buildActors(): void {
  if (!root || !mapRef) return;
  root.replaceChildren();
  actors = [];
  let center: LL;
  try {
    const raw = mapRef.getCenter();
    center = { lng: quant(raw.lng) * CENTER_STEP, lat: quant(raw.lat) * CENTER_STEP };
  } catch {
    return;
  }
  const seed = mix(quant(center.lng)) ^ mix(quant(center.lat) ^ 0x9e3779b9);
  const scene = readScene(mapRef, center);
  const spots = bins.map((bin) => enOf(center, bin));
  const taken: EN[] = [];
  const count = census(level, seed);
  bins.slice(0, 4).forEach((bin, index) => {
    actors.push(createActor(
      { kind: "station", variant: variant4(hashId(bin.id)) },
      [{ lng: bin.lng, lat: bin.lat, station: true }],
      0,
      index,
      index,
    ));
  });
  const trees = placeExact(count.trees, seed, 100, scene, spots, taken);
  trees.forEach((point, index) => {
    const color = treeColor(level, index, seed);
    actors.push(createActor({ kind: "tree", color }, [llOf(center, point.x, point.y, false)], 0, index, index));
  });
  const flowers = placeExact(count.flowers, seed, 400, scene, spots, taken);
  flowers.forEach((point, index) => {
    actors.push(createActor({ kind: "prop", prop: "flowers" }, [llOf(center, point.x, point.y, false)], 0, index, index));
  });
  const fill = placeSet(FILL.length, seed, 700, scene, spots, taken);
  fill.forEach((point, index) => {
    const prop = FILL[index] ?? "bush";
    actors.push(createActor({ kind: "prop", prop }, [llOf(center, point.x, point.y, false)], 0, index, index));
  });
  const walkers: SpriteKind[] = [];
  const binColors: BinColor[] = ["blue", "green", "yellow", "red"];
  for (let i = 0; i < count.bins; i += 1) {
    const color = binColors[i % binColors.length] ?? "blue";
    walkers.push({ kind: "bin", color });
  }
  for (let i = 0; i < count.trucks; i += 1) walkers.push({ kind: "truck" });
  const loops = makeLoops(center, seed, spots, scene);
  if (loops.length === 0) {
    loops.push([
      llOf(center, 12, 0, false),
      llOf(center, 0, 12, true),
      llOf(center, -12, 0, false),
    ]);
  }
  walkers.forEach((sprite, index) => {
    const loop = loops[index % loops.length];
    if (!loop || loop.length === 0) return;
    const actor = createActor(sprite, loop, index % loop.length, index, index);
    actor.traveled = (index * 5) % 12;
    actors.push(actor);
  });
  // 동물은 내 주변을 돌아다녀야 화면에 보인다
  scatter(MOOD[level].animals, 2, (spot) => buildingGap({ x: spot.east, y: spot.north }, scene.buildings) < 6, 26, 15).forEach((spot, index) => {
    const loop = [[-9, 0], [3, 9], [9, -2], [0, -9]].map(([dx, dy]) => nudgePoint(center, { x: spot.east + dx, y: spot.north + dy }, spots, scene));
    const actor = createActor({ kind: ANIMALS[index % ANIMALS.length] ?? "frog" }, loop, index % loop.length, index, index);
    actor.traveled = (index * 5) % 12;
    actors.push(actor);
  });
  const sky: Waypoint = { lng: center.lng, lat: center.lat, station: false };
  for (let i = 0; i < 5; i += 1) {
    actors.push(createActor({ kind: "landmark", variant: variant4(i) }, [sky], 0, i, i));
  }
  for (let i = 0; i < 5; i += 1) {
    const variant: 0 | 1 = i % 2 === 0 ? 0 : 1;
    actors.push(createActor({ kind: "cloud", variant }, [sky], 0, i, i));
  }
  for (let i = 0; i < FLOCK_BIRDS; i += 1) {
    actors.push(createActor({ kind: "bird" }, [sky], 0, i, i));
  }
  for (let i = 0; i < 2; i += 1) actors.push(createActor({ kind: "balloon" }, [sky], 0, i, i));
  for (let i = 0; i < 12; i += 1) actors.push(createActor({ kind: "spark" }, [sky], 0, i, i));
  if (level >= 4) actors.push(createActor({ kind: "mascot" }, [sky], 0, 0, 0));
  for (const actor of actors) root.append(actor.node);
  talks?.replaceChildren(...actors.filter((actor) => actor.text.textContent).map((actor) => actor.text));
}

function viewKey(): string {
  let where = "0,0";
  if (mapRef) {
    try {
      const center = mapRef.getCenter();
      where = `${quant(center.lng)},${quant(center.lat)}`;
    } catch {
      where = "0,0";
    }
  }
  const placed = bins.map((bin) => `${bin.id}@${bin.lng.toFixed(5)},${bin.lat.toFixed(5)}`).join(";");
  return `${level}|${where}|${placed}`;
}

function step(actor: Actor, now: number, dt: number): void {
  if (isSky(actor.sprite.kind) || actor.points.length < 2 || now < actor.pauseUntil) return;
  const from = actor.points[actor.seg];
  const to = actor.points[(actor.seg + 1) % actor.points.length];
  if (!from || !to) return;
  const leg = meters(from, to);
  if (leg < 0.05) {
    actor.seg = (actor.seg + 1) % actor.points.length;
    actor.traveled = 0;
    return;
  }
  if (to.lng !== from.lng) actor.faceLeft = to.lng < from.lng;
  actor.traveled += (actor.sprite.kind === "truck" ? TRUCK_MPS : WALK_MPS) * dt;
  if (actor.traveled < leg) return;
  actor.traveled = 0;
  actor.seg = (actor.seg + 1) % actor.points.length;
  const arrived = actor.points[actor.seg];
  if (!arrived?.station) return;
  actor.pauseUntil = now + PAUSE_MS;
}

function pose(actor: Actor, now: number, moving: boolean): Frames {
  const animal = actor.sprite.kind === "frog" || actor.sprite.kind === "fox" || actor.sprite.kind === "duck";
  const jumping = actor.sprite.kind === "bin" && now < actor.pauseUntil && actor.alt !== null;
  const reacting = animal && now < actor.clickUntil && actor.alt !== null;
  if ((jumping || reacting) && actor.alt) return actor.alt;
  if (moving && now - actor.frameAt > FRAME_MS) {
    actor.frame = (actor.frame + 1) % actor.walk.urls.length;
    actor.frameAt = now;
  }
  return actor.walk;
}

function fitSprite(actor: Actor, frames: Frames): void {
  const canvas = actor.canvas;
  if (canvas.width === frames.w && canvas.height === frames.h) return;
  canvas.width = frames.w;
  canvas.height = frames.h;
  actor.drawn = "";
}

function drawSprite(actor: Actor, frames: Frames, frame: number): void {
  fitSprite(actor, frames);
  const url = frames.urls[frame];
  if (!url) return;
  const key = `${url}:${actor.faceLeft ? "l" : "r"}`;
  if (actor.drawn === key) return;
  const img = imageFor(url);
  if (!img.complete || img.naturalWidth === 0) return;
  const ctx = actor.canvas.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, frames.w, frames.h);
  ctx.save();
  if (actor.faceLeft) {
    ctx.translate(frames.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  ctx.restore();
  actor.drawn = key;
}

function sparkleFrames(): Frames {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = "#fff4b0";
    pen.fillRect(3, 1, 2, 2);
    pen.fillStyle = "#ffd0e0";
    pen.fillRect(1, 5, 2, 2);
  }
  return { urls: [canvas.toDataURL()], w: 8, h: 8 };
}

function isSky(kind: SpriteKind["kind"]): boolean {
  return kind === "landmark" || kind === "cloud" || kind === "bird" || kind === "balloon" || kind === "mascot" || kind === "spark";
}

function hideActor(actor: Actor): void {
  actor.node.style.display = "none";
  actor.icon.style.display = "none";
  actor.text.style.display = "none";
}

function castVisible(actor: Actor, zoom: number): boolean {
  const kind = actor.sprite.kind;
  if (zoom < ZOOM_STREET) {
    const sky = skyFor(level);
    if (kind === "cloud") return actor.slot < sky.clouds;
    if (kind === "bird") return actor.slot < sky.birds;
    if (kind === "balloon") return actor.slot < sky.balloons;
    if (kind === "spark") return actor.slot < sky.sparkles;
    return false;
  }
  // 마지막 단계는 열기구와 반짝이로 축하한다
  if (level === 5 && (kind === "balloon" || kind === "spark")) return true;
  if (kind === "landmark" || kind === "cloud" || kind === "balloon" || kind === "mascot" || kind === "spark") return false;
  if (kind === "bird") return actor.slot < STREET_BIRDS;
  return true;
}

function readZoom(): number | null {
  if (!mapRef) return null;
  try {
    return mapRef.getZoom();
  } catch {
    return null;
  }
}

function placeSky(actor: Actor, now: number, zoom: number): void {
  const box = root;
  if (!box) {
    hideActor(actor);
    return;
  }
  const width = Math.max(1, box.clientWidth);
  const height = Math.max(1, box.clientHeight);
  const moving = actor.sprite.kind === "bird" || actor.sprite.kind === "balloon" || actor.sprite.kind === "mascot";
  const frames = pose(actor, now, moving);
  const count = Math.max(1, frames.urls.length);
  const frame = frames === actor.walk ? actor.frame % count : Math.floor(now / 140) % count;
  drawSprite(actor, frames, frame);
  const w = frames.w;
  const h = frames.h;
  actor.canvas.style.width = `${w}px`;
  actor.canvas.style.height = `${h}px`;
  const slot = actor.slot;
  let x = 0;
  let y = 0;
  if (actor.sprite.kind === "cloud") {
    const shown = skyFor(level).clouds;
    const span = width + w + 32;
    const gap = span / Math.max(1, shown);
    x = ((now / 1000) * 14 + slot * gap) % span - w;
    y = 6 + (slot % 3) * 18;
    actor.canvas.style.filter = "drop-shadow(0 34px 0 rgba(186, 214, 232, 0.45))";
  } else if (actor.sprite.kind === "bird") {
    const shown = zoom < ZOOM_STREET ? skyFor(level).birds : STREET_BIRDS;
    const span = width + 48;
    const speed = zoom < ZOOM_STREET ? 22 : 40;
    x = ((now / 1000) * speed + slot * (span / Math.max(1, shown))) % span - 24;
    y = 20 + (slot % 4) * 14 + Math.sin(now / 420 + slot) * 5;
  } else if (actor.sprite.kind === "spark") {
    const span = width + 24;
    x = ((now / 1000) * 16 + slot * 48) % span - 12;
    y = 30 + (slot % 5) * 22 + Math.sin(now / 500 + slot) * 6;
    actor.node.style.opacity = String(0.45 + 0.55 * Math.abs(Math.sin(now / 280 + slot)));
  } else if (actor.sprite.kind === "balloon") {
    const span = width + 48;
    x = ((now / 1000) * 12 + slot * (span / 2)) % span - 24;
    y = 16 + slot * 36 + Math.sin(now / 900 + slot) * 8;
  } else {
    x = width * 0.06;
    y = height * 0.58 + Math.sin(now / 700) * 4;
  }
  actor.node.style.display = "block";
  actor.node.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  actor.node.style.zIndex = actor.sprite.kind === "cloud" ? "2" : String(2000 + Math.round(y));
  actor.text.style.display = "none";
  actor.icon.style.display = "none";
}

function placeNode(actor: Actor, now: number, zoom: number): void {
  const map = mapRef;
  if (!map || !visible || !castVisible(actor, zoom)) {
    hideActor(actor);
    return;
  }
  if (isSky(actor.sprite.kind)) {
    placeSky(actor, now, zoom);
    return;
  }
  actor.node.style.display = "block";
  const from = actor.points[actor.seg] ?? actor.points[0];
  if (!from) return;
  const to = actor.points[(actor.seg + 1) % actor.points.length] ?? from;
  const leg = meters(from, to);
  const t = actor.points.length < 2 || leg === 0 ? 0 : Math.min(1, actor.traveled / leg);
  let point: { x: number; y: number };
  let scale = 1;
  try {
    point = map.project([from.lng + (to.lng - from.lng) * t, from.lat + (to.lat - from.lat) * t]);
    scale = spriteScale(zoom);
  } catch {
    hideActor(actor);
    return;
  }
  const moving = actor.points.length > 1 && now >= actor.pauseUntil;
  const frames = pose(actor, now, moving);
  const frame = frames === actor.walk ? actor.frame % frames.urls.length : Math.floor(now / 140) % frames.urls.length;
  drawSprite(actor, frames, frame);
  const w = frames.w * scale;
  const h = frames.h * scale;
  actor.canvas.style.width = `${w}px`;
  actor.canvas.style.height = `${h}px`;
  const bounce = moving && actor.sprite.kind !== "truck" ? (Math.sin(now / 160) > 0 ? -1 : 0) : 0;
  actor.node.style.transform = `translate3d(${Math.round(point.x - w / 2)}px, ${Math.round(point.y - h + bounce)}px, 0)`;
  const talking = now < actor.clickUntil && actor.text.textContent !== "";
  actor.node.style.zIndex = String(Math.round(point.y));
  actor.text.style.display = talking ? "block" : "none";
  actor.text.style.left = `${Math.round(point.x)}px`;
  actor.text.style.top = `${Math.round(point.y - h + bounce)}px`;
  const here = actor.points[actor.seg];
  const pausedAtBin = !talking && now < actor.pauseUntil && actor.points.length > 1 && here?.station === true;
  actor.icon.style.display = pausedAtBin && actor.icon.dataset.broken !== "1" ? "block" : "none";
}

// 누르지 않아도 화면에 잘 보이는 캐릭터가 한 명씩 말을 건다
function smallTalk(now: number): void {
  if (!root || now < chatAt || actors.some((actor) => now < actor.clickUntil)) return;
  const frame = root.getBoundingClientRect();
  const wrap = root.closest(".bin-map-wrap") ?? root;
  const things = [...wrap.querySelectorAll("button, .town-strip, .walk-goal")]
    .filter((node) => !root?.contains(node))
    .map((node) => node.getBoundingClientRect())
    .filter((rect) => rect.width > 0);
  const ready = actors.filter((actor) => {
    if (!actor.text.textContent || actor.node.style.display === "none") return false;
    const body = actor.node.getBoundingClientRect();
    if (body.right < frame.left || body.left > frame.right || body.top > frame.bottom || body.bottom < frame.top) return false;
    actor.text.style.display = "block";
    const bubble = actor.text.getBoundingClientRect();
    actor.text.style.display = "none";
    return !covered(bubble, frame, things);
  });
  const speaker = pickSpeaker(ready, lastSpeaker);
  if (!speaker) {
    chatAt = now + 500;
    return;
  }
  lastSpeaker = speaker;
  speaker.clickUntil = now + CHAT_MS;
  chatAt = speaker.clickUntil + chatGap();
}

function tick(now: number): void {
  if (!running) return;
  const dt = lastTick === 0 ? 0 : Math.min(0.05, (now - lastTick) / 1000);
  lastTick = now;
  const next = viewKey();
  if (next !== built) {
    built = next;
    buildActors();
  }
  const zoom = readZoom();
  if (root) root.style.display = visible ? "block" : "none";
  if (!visible || zoom === null) {
    for (const actor of actors) hideActor(actor);
  } else {
    for (const actor of actors) step(actor, now, dt);
    for (const actor of actors) placeNode(actor, now, zoom);
    smallTalk(now);
  }
  if (!running) return;
  frameId = requestAnimationFrame(tick);
}

export function initLivingActors(map: LibreMap, container: HTMLElement): void {
  const keptBins = bins.slice();
  const keptLevel = level;
  const keptVisible = visible;
  destroyLivingActors();
  bins = keptBins;
  level = keptLevel;
  visible = keptVisible;
  mapRef = map;
  running = true;
  lastTick = 0;
  loadThemes();
  root = document.createElement("div");
  root.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;isolation:isolate;z-index:4";
  root.style.display = visible ? "block" : "none";
  container.append(root);
  talks = document.createElement("div");
  talks.setAttribute("aria-hidden", "true");
  talks.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:58";
  (container.parentElement ?? container).append(talks);
  built = "";
  frameId = requestAnimationFrame(tick);
}

export function setActorsLevel(lv: TownLv): void {
  level = lv;
}

export function setActorsVisible(on: boolean): void {
  visible = on;
  if (root) root.style.display = on ? "block" : "none";
  if (!on) {
    for (const actor of actors) hideActor(actor);
  }
}

export function setActorBins(next: Bin[]): void {
  bins = next.map((bin) => ({ id: bin.id, lng: bin.lng, lat: bin.lat }));
}

export function destroyLivingActors(): void {
  running = false;
  if (frameId !== 0) cancelAnimationFrame(frameId);
  frameId = 0;
  lastTick = 0;
  root?.remove();
  root = null;
  talks?.remove();
  talks = null;
  lastSpeaker = undefined;
  mapRef = null;
  actors = [];
  bins = [];
  built = "";
  level = 1;
  visible = true;
}
