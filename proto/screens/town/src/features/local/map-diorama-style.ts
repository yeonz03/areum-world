import type {
  AllPaintProperties,
  ExpressionSpecification,
  FilterSpecification,
  LineLayerSpecification,
} from "maplibre-gl";
import {
  groundPixelPattern,
  parkPixelPattern,
  waterPixelPattern,
  type TownLv,
} from "./hibits-atlas";

const PLINTH_M = 2.2;
const BUILDINGS = ["cozy-bldg-base", "cozy-bldg-body", "cozy-bldg-roof"] as const;
const BODY = ["#FFF6E5", "#FCEBC4", "#FADAD0", "#DBF2E3", "#DCEEFF", "#EBE1F7"] as const;
const ROOF = ["#74C08A", "#EF977A", "#F2CC66", "#79B7E6", "#B89BE3", "#DF8865"] as const;

const styleWait = new WeakMap<import("maplibre-gl").Map, () => void>();

function bodyTop(): ExpressionSpecification {
  return [
    "max",
    4.5,
    ["min", 15, ["*", ["coalesce", ["to-number", ["get", "render_height"]], 12], 0.36]],
  ];
}

function roofTop(): ExpressionSpecification {
  return ["+", bodyTop(), 1.1];
}

function hash(mod: number): ExpressionSpecification {
  return [
    "%",
    [
      "round",
      [
        "abs",
        [
          "+",
          ["round", ["*", ["coalesce", ["to-number", ["get", "render_height"]], 12], 10]],
          ["abs", ["to-number", ["coalesce", ["get", "osm_id"], ["id"], 0]]],
        ],
      ],
    ],
    mod,
  ];
}

function tone(colors: readonly string[]): ExpressionSpecification {
  const last = colors[colors.length - 1] ?? "#DF8865";
  const expr: unknown[] = ["match", hash(colors.length)];
  for (let i = 0; i < colors.length - 1; i += 1) expr.push(i, colors[i]);
  expr.push(last);
  return expr as ExpressionSpecification;
}

function desaturate(hex: string, amount: number): string {
  if (amount <= 0) return hex;
  const n = Number.parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const channel = (c: number) => {
    const mixed = Math.round(c + (y - c) * amount);
    return Math.max(0, Math.min(255, mixed)).toString(16).padStart(2, "0");
  };
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

function forLevel(colors: readonly string[], level: TownLv): string[] {
  const amount = ((5 - level) / 4) * 0.48;
  return colors.map((color) => desaturate(color, amount));
}

function paint<K extends keyof AllPaintProperties>(
  map: import("maplibre-gl").Map,
  layerId: string,
  name: K,
  value: AllPaintProperties[K],
): void {
  if (!map.getLayer(layerId)) return;
  try {
    map.setPaintProperty(layerId, name, value);
  } catch {
    // one rejected property must not drop the rest of the diorama
  }
}

function visibility(map: import("maplibre-gl").Map, layerId: string, value: "visible" | "none"): void {
  if (!map.getLayer(layerId)) return;
  try {
    map.setLayoutProperty(layerId, "visibility", value);
  } catch {
    // missing layout is not fatal
  }
}

function register(map: import("maplibre-gl").Map, id: string, image: ImageData): void {
  try {
    if (map.hasImage(id)) map.updateImage(id, image);
    else map.addImage(id, image, { pixelRatio: 1 });
  } catch {
    // style image slot can reject a duplicate during a style swap
  }
}

function clearExtrusionPattern(map: import("maplibre-gl").Map, layerId: string): void {
  if (!map.getLayer(layerId)) return;
  try {
    const current = map.getPaintProperty(layerId, "fill-extrusion-pattern");
    if (current == null) return;
    // A set fill-extrusion-pattern hides fill-extrusion-color for the whole layer.
    const unset = map.setPaintProperty as (id: string, name: string, value: unknown) => void;
    unset(layerId, "fill-extrusion-pattern", undefined);
  } catch {
    // keep the previous paint if this style build rejects the unset
  }
}

function applyPattern(map: import("maplibre-gl").Map, layerId: string, image: string): void {
  const type = map.getStyle()?.layers?.find((layer) => layer.id === layerId)?.type;
  if (type === "fill") paint(map, layerId, "fill-pattern", image);
  else if (type === "background") paint(map, layerId, "background-pattern", image);
  else if (type === "line") paint(map, layerId, "line-pattern", image);
}

function registerPatterns(map: import("maplibre-gl").Map, level: TownLv): void {
  register(map, "pat-ground-pixel", groundPixelPattern());
  register(map, "pat-park-pixel", parkPixelPattern(level));
  register(map, "pat-water-pixel", waterPixelPattern());
}

function paintGround(map: import("maplibre-gl").Map): void {
  applyPattern(map, "background", "pat-ground-pixel");
  applyPattern(map, "park", "pat-park-pixel");
  applyPattern(map, "landcover-wood", "pat-park-pixel");
  applyPattern(map, "water", "pat-water-pixel");
  applyPattern(map, "waterway", "pat-water-pixel");
  for (const layer of map.getStyle()?.layers ?? []) {
    if (layer.type === "line" || layer.type === "symbol") continue;
    if (!layer.id.toLowerCase().includes("residential")) continue;
    applyPattern(map, layer.id, "pat-ground-pixel");
  }
}

function roadKind(id: string): "major" | "minor" | "skip" {
  if (id === "cozy-road-center" || id === "cozy-flow-lines") return "skip";
  const name = id.toLowerCase();
  if (/label|shield|oneway|arrow|flow/.test(name)) return "skip";
  if (/major|motorway|trunk|primary/.test(name)) return "major";
  if (/minor|path|service|track|tertiary|street|link|residential/.test(name)) return "minor";
  return "skip";
}

function paintRoads(map: import("maplibre-gl").Map): void {
  for (const layer of map.getStyle()?.layers ?? []) {
    if (layer.type !== "line") continue;
    const kind = roadKind(layer.id);
    if (kind === "skip") continue;
    const casing = /casing|edge|outline/.test(layer.id);
    const color = kind === "major" ? (casing ? "#F5F0E3" : "#7B8996") : casing ? "#DEC29D" : "#F4E0C2";
    paint(map, layer.id, "line-color", color);
  }
}

function centerFilter(
  major: LineLayerSpecification,
  motor: LineLayerSpecification | undefined,
): FilterSpecification | undefined {
  if (major.filter && motor?.filter) return ["any", major.filter, motor.filter] as FilterSpecification;
  return major.filter;
}

function addCenterLine(map: import("maplibre-gl").Map): void {
  const layers = map.getStyle()?.layers ?? [];
  const major = layers.find((layer) => layer.id === "road-major-inner");
  const motor = layers.find((layer) => layer.id === "road-motorway-inner");
  if (!major || major.type !== "line") return;
  const filter = centerFilter(major, motor && motor.type === "line" ? motor : undefined);
  if (map.getLayer("cozy-road-center")) {
    paint(map, "cozy-road-center", "line-color", "#FFFFFF");
    paint(map, "cozy-road-center", "line-width", 1.2);
    paint(map, "cozy-road-center", "line-dasharray", [1.5, 2.5]);
    if (filter) {
      try {
        map.setFilter("cozy-road-center", filter);
      } catch {
        // keep the dash that is already on the road
      }
    }
    return;
  }
  const at = layers.findIndex((layer) => layer.id === "road-major-inner");
  const spec: LineLayerSpecification = {
    id: "cozy-road-center",
    type: "line",
    source: major.source,
    paint: {
      "line-color": "#FFFFFF",
      "line-width": 1.2,
      "line-dasharray": [1.5, 2.5],
    },
  };
  if (major["source-layer"]) spec["source-layer"] = major["source-layer"];
  if (filter) spec.filter = filter;
  if (major.minzoom !== undefined) spec.minzoom = major.minzoom;
  if (major.maxzoom !== undefined) spec.maxzoom = major.maxzoom;
  const before = layers[at + 1]?.id;
  if (before) map.addLayer(spec, before);
  else map.addLayer(spec);
}

function restyle(map: import("maplibre-gl").Map, level: TownLv): void {
  registerPatterns(map, level);
  for (const id of BUILDINGS) {
    visibility(map, id, "visible");
    clearExtrusionPattern(map, id);
  }
  paint(map, "cozy-bldg-base", "fill-extrusion-base", 0);
  paint(map, "cozy-bldg-base", "fill-extrusion-height", PLINTH_M);
  paint(map, "cozy-bldg-base", "fill-extrusion-color", "#E4DCD0");
  paint(map, "cozy-bldg-body", "fill-extrusion-base", PLINTH_M);
  paint(map, "cozy-bldg-body", "fill-extrusion-height", bodyTop());
  paint(map, "cozy-bldg-body", "fill-extrusion-color", tone(forLevel(BODY, level)));
  paint(map, "cozy-bldg-roof", "fill-extrusion-base", bodyTop());
  paint(map, "cozy-bldg-roof", "fill-extrusion-height", roofTop());
  paint(map, "cozy-bldg-roof", "fill-extrusion-color", tone(forLevel(ROOF, level)));
  paintGround(map);
  paintRoads(map);
  addCenterLine(map);
  visibility(map, "cozy-flow-lines", "none");
  try {
    map.setLight({ anchor: "viewport", color: "#FFF6E6", intensity: 0.48, position: [1.15, 210, 40] });
  } catch {
    // light is optional if the style rejects the call
  }
}

export function applyMapDiorama(map: import("maplibre-gl").Map, level: TownLv): void {
  const pending = styleWait.get(map);
  if (pending) {
    map.off("idle", pending);
    styleWait.delete(map);
  }
  if (!map.isStyleLoaded()) {
    const resume = () => {
      styleWait.delete(map);
      applyMapDiorama(map, level);
    };
    styleWait.set(map, resume);
    map.once("idle", resume);
    return;
  }
  if (!map.getLayer("cozy-bldg-body")) return;
  try {
    restyle(map, level);
  } catch {
    // keep the previous style instead of throwing into the map
  }
}
