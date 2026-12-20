import type * as gl from "maplibre-gl";
import type { AllPaintProperties, ExpressionSpecification } from "@maplibre/maplibre-gl-style-spec";
import type { TownLevel } from "@/domain/townLevel";
import { buildCleanVectorStyle } from "./mapStyles";

export type MapViewMode = "basic" | "cozy3d";

export const COZY_PALETTE = {
  base: "#C99A74",
  body: ["#FFF7E8", "#FCE9B8", "#FAD9C8", "#DDF0E2", "#DCEEFF", "#EFE3F8"],
  roof: ["#6CA67B", "#D9825B", "#D4A46A", "#7BAFD4"],
  rooftop: "#6EC178",
  sun: "#FFF4DC",
  road: "#F2DFBA",
  grass: "#95D16B",
  water: "#7ED3D8",
  muted: {
    base: "#B8B6B0",
    body: ["#D5D4D0", "#C8C7C3", "#DEDDD8"],
    road: "#9DA2AA",
    grass: "#C4CCC0",
    water: "#B5C7D3",
  },
} as const;

const h: ExpressionSpecification = ["coalesce", ["to-number", ["get", "render_height"]], 12];
const plinth: ExpressionSpecification = ["min", 3, ["*", h, 0.22]];
const eaves: ExpressionSpecification = ["max", 4.5, ["*", h, 0.72]];
const hash: ExpressionSpecification = ["abs", ["round", ["+", ["coalesce", ["to-number", ["id"]], 0], h]]];

function swatch(colors: readonly string[]): ExpressionSpecification {
  const branches = colors.slice(1).flatMap((color, i) => [i + 1, color]);
  return ["match", ["%", hash, colors.length], 0, colors[0], ...branches, colors[0]];
}

type PaintChange = {
  [K in keyof AllPaintProperties]-?: [string, K, AllPaintProperties[K]]
}[keyof AllPaintProperties];

function levelPaint(level: TownLevel): PaintChange[] {
  const p = COZY_PALETTE;
  const ground = level === 1 ? p.muted : p;
  const pastel = swatch(p.body);
  const gray = swatch(p.muted.body);
  const caps = swatch(p.roof);
  const small: ExpressionSpecification = ["<=", h, level === 2 ? 12 : 24];
  const body: ExpressionSpecification = level === 1 ? gray : level >= 4 ? pastel : ["case", small, pastel, gray];
  const roof: string | ExpressionSpecification = level === 1 ? p.muted.base
    : ["case", small, caps, level >= 4 ? p.rooftop : p.muted.base];
  const i = level - 1;
  const casing = ["#898F98", "#C9B596", "#D7B784", "#DBB77C", "#E0B46A"][i];
  return [
    ["background", "background-color", ["#E2E2DE", "#EAE9CF", "#E1EFC1", "#D5EFB0", "#CAF4A3"][i]],
    ["landuse-residential", "fill-color", ["#D5D4D0", "#F6EAD6", "#F9EACB", "#F7EFCB", "#FFF4DC"][i]],
    ["park", "fill-color", ground.grass],
    ["landcover-wood", "fill-color", ["#C4CCC0", "#94C585", "#82C975", "#74C972", "#6EC178"][i]],
    ["water", "fill-color", ground.water],
    ["waterway", "line-color", ground.water],
    ["road-path", "line-color", level >= 3 ? "#FFF7E8" : ground.road],
    ["road-path", "line-dasharray", level >= 3 ? [2, 2] : [1, 0]],
    ["road-minor", "line-color", ground.road],
    ["road-major-casing", "line-color", casing],
    ["road-major-inner", "line-color", level < 3 ? ground.road : "#FFEAC3"],
    ["road-motorway-casing", "line-color", casing],
    ["road-motorway-inner", "line-color", level < 3 ? ground.road : "#FFDCA2"],
    ["cozy-bldg-base", "fill-extrusion-color", ground.base],
    ["cozy-bldg-body", "fill-extrusion-color", body],
    ["cozy-bldg-roof", "fill-extrusion-color", roof],
    ["cozy-flow-lines", "line-opacity", level < 4 ? 0 : level === 4 ? 0.5 : 0.75],
  ];
}

export function applyCozyLevelPaint(map: gl.Map, level: TownLevel): void {
  for (const [id, key, value] of levelPaint(level)) map.setPaintProperty(id, key, value);
}

export function buildCozy3DStyle(
  level: TownLevel, centerLat: number, centerLon: number, accuracyM = 0, localFont?: string,
): gl.StyleSpecification {
  const style = buildCleanVectorStyle("minimal", "minimal", centerLat, centerLon, accuracyM, localFont);
  style.name = "areum-cozy3d";
  style.light = { anchor: "viewport", color: COZY_PALETTE.sun, intensity: 0.45, position: [1.3, 210, 48] };
  style.transition = { duration: 0 };
  for (const id of ["cozy-decor-points", "cozy-flow-lines"]) {
    style.sources[id] = { type: "geojson", data: { type: "FeatureCollection", features: [] } };
  }
  const building = {
    type: "fill-extrusion", source: "openmaptiles", "source-layer": "building", minzoom: 13,
  } as const;
  style.layers = style.layers.filter(layer => layer.id !== "building");
  style.layers.push(
    { ...building, id: "cozy-bldg-base", paint: {
      "fill-extrusion-base": 0, "fill-extrusion-height": plinth,
    } },
    { ...building, id: "cozy-bldg-body", paint: {
      "fill-extrusion-base": plinth, "fill-extrusion-height": eaves, "fill-extrusion-vertical-gradient": true,
    } },
    { ...building, id: "cozy-bldg-roof", paint: {
      "fill-extrusion-base": eaves, "fill-extrusion-height": ["+", eaves, 1.8],
    } },
    {
      id: "cozy-flow-lines", type: "line", source: "cozy-flow-lines", minzoom: 15,
      paint: { "line-color": ["get", "color"], "line-width": 2, "line-dasharray": [3, 2] },
    },
    {
      id: "cozy-decor-symbol", type: "symbol", source: "cozy-decor-points", minzoom: 15,
      layout: {
        "icon-image": ["get", "sprite"], "icon-anchor": "bottom", "icon-ignore-placement": true,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 15, 0.5, 17, 1],
      },
    },
  );
  const layers = new Map(style.layers.map(layer => [layer.id, layer]));
  for (const [id, key, value] of levelPaint(level)) {
    const paint = layers.get(id)?.paint;
    if (paint) Object.assign(paint, { [key]: value });
  }
  return style;
}
