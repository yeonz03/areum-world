import type * as gl from "maplibre-gl";
import type { MergedDropoff } from "@/domain/binMarkers";
import type { Point } from "@/domain/bins";
import type { TownLevel } from "@/domain/townLevel";

const bins = ["green", "orange", "purple", "blue"] as const;
const colors = ["#46A96B", "#ED8746", "#A378CB", "#549EDD"];
const tree = [
  "    ####    ",
  "  ##++gg##  ",
  " #+++ggggg# ",
  " #++gggggg# ",
  "#++gggggggs#",
  "#ggggggggss#",
  "#gggggggsss#",
  " #ssssssss# ",
  "  ###bb###  ",
  "    #bb#    ",
  "    ####    ",
];
const bin = ["  ####  ", "########", "#cccccc#", "########", "#cwwwwc#", "#cccccc#", "#ccccc# ", " ###### "];

export function registerCozySprites(map: gl.Map): void {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  function draw(name: string, rows: string[], accent = "#FF91AB") {
    if (!ctx || map.hasImage(name)) return;
    const palette: Record<string, string> = {
      "#": "#393743", "+": "#C1EF82", g: "#79CA68", s: "#48975D", b: "#BA8158",
      w: "#FFF7E8", c: accent, y: "#FFD451", f: "#FFC8A0",
    };
    canvas.width = rows[0].length * 3;
    canvas.height = rows.length * 3;
    rows.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel === " ") return;
      ctx.fillStyle = palette[pixel];
      ctx.fillRect(x * 3, y * 3, 3, 3);
    }));
    map.addImage(name, ctx.getImageData(0, 0, canvas.width, canvas.height));
  }
  draw("cozy-tree", tree);
  draw("cozy-flower-tree", tree.map((row, i) => i === 3 ? " #+cwggccg# " : i === 5 ? "#ggggwcggss#" : row));
  draw("cozy-flower", [" cc  ", "ccyc ", " cc  ", " gs g", "  ss ", "  s  "]);
  bins.forEach((name, i) => draw(`cozy-bin-${name}`, bin, colors[i]));
  draw("cozy-walker", ["  ###  ", " #yyy# ", " #yyyy#", " #ff#f ", "  #ff# ", " #ccc# ", " fcwc# ", "  ###  ", " #  #  ", " ## ## "], colors[3]);
  draw("cozy-rooftop", ["     ##   ", " ## #++#  ", "#+g##ggg# ", "#ggggsssg#", " ######## ", " #bbbbbb# ", "  ######  "]);
}

export function buildCozyDecorData(markers: readonly MergedDropoff[], center: Point, level: TownLevel) {
  const points: GeoJSON.FeatureCollection<GeoJSON.Point> = { type: "FeatureCollection", features: [] };
  const flows: GeoJSON.FeatureCollection<GeoJSON.LineString> = { type: "FeatureCollection", features: [] };
  if (level === 1) return { points, flows };
  const lonScale = 111320 * Math.cos(center.lat * Math.PI / 180);
  const anchors: Point[] = markers.map(marker => ({
    lat: marker.lat, lon: marker.lon,
    d: Math.hypot((marker.lon - center.lon) * lonScale, (marker.lat - center.lat) * 111320),
  })).sort((a, b) => a.d - b.d).map(({ lat, lon }) => ({ lat, lon }));
  // Ensure cozy neighborhood trees, walkers, and flow lines appear even on quiet blocks.
  const fallbackAngles = [0.4, 1.95, 3.55, 5.1];
  for (let k = anchors.length; k < 4; k++) {
    const a = fallbackAngles[k];
    const r = 48 + k * 14;
    anchors.push({
      lat: center.lat + r * Math.sin(a) / 111320,
      lon: center.lon + r * Math.cos(a) / lonScale,
    });
  }
  for (const [i, marker] of anchors.entries()) {
    if (points.features.length >= 120) break;
    const sprites = [level === 5 ? "cozy-flower-tree" : "cozy-tree", "cozy-flower"];
    if (level >= 3) sprites.push(sprites[0], `cozy-bin-${bins[i % 4]}`, "cozy-walker");
    if (level >= 4) sprites.push("cozy-rooftop");
    if (level === 5) sprites.push("cozy-flower", "cozy-flower");
    const angle = Math.round((marker.lat + marker.lon) * 100000);
    const offset = (a: number, radius: number) => [
      marker.lon + radius * Math.cos(a) / lonScale, marker.lat + radius * Math.sin(a) / 111320,
    ];
    for (const [j, sprite] of sprites.entries()) {
      points.features.push({
        type: "Feature", properties: { sprite },
        geometry: { type: "Point", coordinates: offset(angle + j * 2.4, 25 + (j * 23) % 70) },
      });
    }
    if (level < 4) continue;
    for (let j = 0; j < (level === 5 ? 2 : 1) && flows.features.length < 32; j++) {
      const coordinates = Array.from({ length: 13 }, (_, step) => {
        const t = step / 12;
        return offset(angle + j * Math.PI + (1 - t) * 0.9, 92 * t);
      });
      flows.features.push({
        type: "Feature", properties: { color: colors[flows.features.length % 4] },
        geometry: { type: "LineString", coordinates },
      });
    }
  }
  return { points, flows };
}
