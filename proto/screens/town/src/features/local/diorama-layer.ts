import type { Map as LibreMap } from "maplibre-gl";
import manifest from "../../../public/assets/diorama/manifest.json";

export type TownLv = 1 | 2 | 3 | 4 | 5;
export interface DioramaAnchor {
  id: string;
  lng: number;
  lat: number;
  kind: "cottage" | "dome" | "eco" | "townhouse" | "station" | "tree" | "flowers";
}

type Bin = Omit<DioramaAnchor, "kind">;
type Point = Omit<Bin, "id">;
type Kind = DioramaAnchor["kind"];
const slots = { ...manifest.buildings, ...manifest.nature, ...manifest.actors };
const images = new Map<string, HTMLImageElement>();
const ink = "#5A5368";
const cream = "#fff6da";
const mint = "#91dcbc";
const leaf = "#498c70";
const honey = "#ffc965";
const coral = "#f48e80";
const sky = "#91c9ea";
const wood = "#ac7156";
const binColors = [sky, mint, honey, coral];

function offset(p: Point, east: number, north: number): Point {
  return { lng: p.lng + east / (111320 * Math.cos(p.lat * Math.PI / 180)), lat: p.lat + north / 111320 };
}

function nearest(p: Point, bins: Bin[]) {
  const cos = Math.cos(p.lat * Math.PI / 180);
  const distance = (b: Bin) => ((b.lng - p.lng) * cos) ** 2 + (b.lat - p.lat) ** 2;
  return bins.slice().sort((a, b) => distance(a) - distance(b) || a.id.localeCompare(b.id)).slice(0, 4);
}

function overlay(container: HTMLElement, label: string, draw: (ms: number, motion: boolean) => void) {
  const root = document.createElement("div");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", label);
  root.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:clip";
  container.append(root);
  const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
  function tick(ms: number) {
    frame = requestAnimationFrame(tick);
    draw(ms, !preference.matches);
  }
  let frame = requestAnimationFrame(tick);
  return {
    root,
    visible(on: boolean) {
      if (on === !root.hidden) return;
      root.hidden = !on;
      if (on) frame = requestAnimationFrame(tick);
      else cancelAnimationFrame(frame);
    },
    destroy() {
      cancelAnimationFrame(frame);
      root.remove();
    },
  };
}

function brush(c: CanvasRenderingContext2D) {
  function oval(x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    c.fill();
  }
  function box(x: number, y: number, w: number, h: number, r: number, color: string | CanvasGradient) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function shade(light: string, dark: string) {
    const g = c.createLinearGradient(25, 15, 65, 90);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    return g;
  }
  return { oval, box, shade };
}

function sprite(key: keyof typeof slots, label: string) {
  const { file, w, h, anchorY } = slots[key];
  let image = images.get(file);
  if (!image) {
    image = new Image();
    images.set(file, image);
    image.src = `${import.meta.env.BASE_URL}assets/diorama/${file}`;
  }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  canvas.width = 2 * w;
  canvas.height = 3 * h;
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${1.5 * h}px;pointer-events:none;transform-origin:50% ${(anchorY + .5) * h}px`;
  const c = canvas.getContext("2d")!;
  c.scale(w / 50, h / 50);
  c.translate(0, 50);
  const paint = brush(c);
  return {
    canvas, c, paint, w, h,
    place(x: number, y: number, scale: number) {
      canvas.style.transform = `translate(${x - w / 2}px,${y - (anchorY + .5) * h}px) scale(${scale})`;
      canvas.style.zIndex = String(Math.round(y * 10));
    },
    start() {
      c.clearRect(0, -50, 100, 150);
      c.globalAlpha = .22;
      paint.oval(50, 92, 43, 7, ink);
      c.globalAlpha = 1;
    },
    get image() { return image.complete && image.naturalWidth ? image : null; },
  };
}

let center: Point | undefined;
export const townScene = {
  overlay, sprite, offset, nearest, ink, cream, mint, leaf, honey, coral, sky, wood, binColors,
  center: () => center,
  scale: (map: LibreMap) => Math.min(2, 2 ** (map.getZoom() - 16.5)),
};

const decor = {
  cottage: ["sage-gable", "세이지 지붕 오두막"], dome: ["honey-dome", "꿀빛 돔 집"],
  eco: ["cozy-eco", "햇빛 발전소"], townhouse: ["pastel-townhouse", "옥상 정원 연립주택"],
  station: ["bin-station", "분리수거 정거장"], tree: ["cloud-tree", "구름 나무"], flowers: ["flower-bed", "꽃밭"],
} as const;

function illustration(s: ReturnType<typeof sprite>, kind: Kind) {
  const { oval, box, shade } = s.paint;
  const green = shade("#ceeb9a", leaf);
  if (kind === "tree") {
    box(42, 50, 16, 42, 8, wood);
    oval(31, 47, 28, 24, green);
    oval(68, 46, 29, 25, green);
    oval(47, 31, 31, 29, green);
    oval(32, 21, 7, 4, "#def4ad");
  } else if (kind === "flowers") {
    oval(50, 78, 46, 15, green);
    for (const [x, y] of [[21, 51], [49, 34], [78, 54]]) {
      box(x - 3, y, 6, 80 - y, 3, leaf);
      for (let i = 0; i < 5; i++) oval(x + 10 * Math.sin(i * 1.257), y + 13 * Math.cos(i * 1.257), 7, 10, x === 49 ? coral : cream);
      oval(x, y, 6, 8, honey);
    }
  } else if (kind === "station") {
    box(10, 25, 80, 65, 10, shade(cream, "#eac297"));
    box(3, 17, 94, 23, 11, green);
    binColors.forEach((color, i) => {
      box(13 + i * 19, 51, 17, 35, 5, color);
      box(16 + i * 19, 56, 11, 6, 3, ink);
    });
  } else {
    const tall = kind === "townhouse";
    box(13, tall ? 23 : 38, 74, tall ? 69 : 54, 12, shade(cream, tall ? "#eeac99" : "#ecc291"));
    if (tall) {
      for (const x of [28, 49, 69]) oval(x, 16, 13, 11, green);
      box(8, 21, 84, 10, 5, cream);
      for (const x of [24, 45, 66]) box(x, 38, 11, 14, 4, sky);
    } else if (kind === "dome") {
      oval(50, 45, 44, 36, shade("#ffe892", "#da8444"));
      box(6, 45, 88, 36, 6, cream);
    } else {
      box(65, 12, 12, 31, 3, wood);
      const c = s.c;
      c.fillStyle = kind === "eco" ? green : shade(mint, "#447d71");
      c.beginPath();
      c.moveTo(6, 42);
      c.quadraticCurveTo(50, -27, 94, 42);
      c.quadraticCurveTo(101, 57, 50, 53);
      c.quadraticCurveTo(-1, 57, 6, 42);
      c.fill();
      if (kind === "eco") for (const x of [30, 44, 58]) box(x, 28, 12, 17, 2, "#5888a1");
      else oval(50, 32, 8, 8, cream);
    }
    box(40, 60, 20, 32, 10, wood);
    oval(55, 78, 2, 2, honey);
    for (const x of [27, 73]) {
      box(x - 8, 60, 16, 19, 6, cream);
      box(x - 6, 62, 12, 15, 5, sky);
      box(x - 1, 62, 2, 15, 1, cream);
    }
  }
}

const layout: [Kind, TownLv, number, number][] = [
  ["cottage", 1, -56, 34], ["cottage", 1, 57, 43], ["tree", 1, -78, -24],
  ["flowers", 2, 43, -24], ["dome", 3, -8, 82], ["eco", 3, 86, -12],
  ["townhouse", 4, -41, -61], ["cottage", 5, 26, -81], ["tree", 5, 70, -53],
];

function building(anchor: DioramaAnchor, unlock: TownLv) {
  const [key, label] = decor[anchor.kind];
  const s = sprite(key, label);
  let painted: HTMLImageElement | null | undefined;
  let animated = false;
  return { anchor, unlock, ...s, draw(time: number, smoke: boolean, motion: boolean) {
    const effects = motion && (smoke || anchor.kind === "flowers");
    if (!effects && !animated && painted === s.image) return;
    animated = effects;
    painted = s.image;
    s.start();
    if (painted) s.c.drawImage(painted, 0, 0, 100, 100);
    else illustration(s, anchor.kind);
    if (smoke && motion) {
      const t = time % 1800 / 1800;
      s.c.globalAlpha = 1 - t;
      s.paint.oval(71 + 10 * t, 7 - 38 * t, 4 + t * 6, 4 + t * 6, cream);
      s.c.globalAlpha = 1;
    }
    if (anchor.kind === "flowers") {
      const t = motion ? time / 500 : 0;
      const x = 50 + Math.sin(t) * 32, y = -14 + Math.cos(t * 2) * 10;
      for (const side of [-1, 1]) s.paint.oval(x + side * 8, y, 7 + 3 * Math.sin(t * 9), 12, honey);
      s.paint.oval(x, y, 2, 9, wood);
    }
  } };
}

let layer: ReturnType<typeof overlay> | undefined;
let buildings: ReturnType<typeof building>[] = [];
let level: TownLv = 1;
const unlocked = new Map<TownLv, number>();

export function initDioramaLayer(map: LibreMap, opts: { container: HTMLElement }): void {
  destroyDioramaLayer();
  layer = overlay(opts.container, "우리 동네 집과 정원", (ms, motion) => {
    const scale = townScene.scale(map);
    for (const b of buildings) {
      b.canvas.hidden = b.unlock > level;
      if (b.canvas.hidden) continue;
      const { x, y } = map.project([b.anchor.lng, b.anchor.lat]);
      const elapsed = (ms - (unlocked.get(b.unlock) ?? -Infinity)) / 1000;
      const spring = motion && elapsed < 1 ? 1 - Math.exp(-7 * elapsed) * Math.cos(12 * elapsed) : 1;
      b.place(x, y, scale * spring);
      b.draw(ms, level >= 3 && b === buildings[0], motion);
    }
  });
  const p = map.getCenter();
  setDioramaCenter(p.lng, p.lat, []);
}

export function setDioramaVisible(on: boolean): void { layer?.visible(on); }

export function setDioramaLevel(lv: TownLv): void {
  for (const [, gate] of layout) if (gate > level && gate <= lv) unlocked.set(gate, performance.now());
  level = lv;
}

export function setDioramaCenter(lng: number, lat: number, bins: Bin[]): void {
  const p = { lng, lat };
  center = p;
  buildings = layout.map(([kind, gate, east, north], i) =>
    building({ id: `${kind}-${i}`, kind, ...offset(p, east, north) }, gate));
  for (const bin of nearest(p, bins)) buildings.push(building({ ...bin, kind: "station" }, 4));
  layer?.root.replaceChildren(...buildings.map(b => b.canvas));
}

export function destroyDioramaLayer(): void {
  layer?.destroy();
  layer = undefined;
  center = undefined;
  buildings = [];
  unlocked.clear();
  level = 1;
}
