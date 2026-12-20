import { describe, expect, it } from "vitest";
import { buildCleanVectorStyle } from "@/features/local/mapStyles";
import { buildCozy3DStyle } from "@/features/local/cozy3dStyle";
import { createExpression, validateStyleMin } from "@maplibre/maplibre-gl-style-spec";

describe("vector map styles", () => {

  it("strips all symbol text layers in default label-free mode and keeps 1 sparse layer in minimal mode", () => {
    const labelFree = buildCleanVectorStyle("terrain", "none", 37.4812, 126.9527);
    expect(labelFree.layers.filter((l) => l.type === "symbol")).toHaveLength(0);
    expect(labelFree.glyphs).toBeUndefined();

    const minimalLabels = buildCleanVectorStyle("minimal", "minimal", 37.4812, 126.9527);
    const symLayers = minimalLabels.layers.filter((l) => l.type === "symbol");
    expect(symLayers).toHaveLength(1);
    expect(minimalLabels.glyphs).toContain("tiles.openfreemap.org/fonts");
  });

  it("lights the plinth, body and cap with warm sunlight", () => {
    const style = buildCozy3DStyle(5, 37.4812, 126.9527);
    expect(style.light?.color).toBe("#FFF4DC");
    expect(style.layers.filter(l => l.type === "fill-extrusion").map(l => l.id))
      .toEqual(["cozy-bldg-base", "cozy-bldg-body", "cozy-bldg-roof"]);
  });

  it.each([1, 2, 3, 4, 5] as const)("renders streets and caps at level %i", level => {
    const style = buildCozy3DStyle(level, 37.4812, 126.9527);
    expect(validateStyleMin(style)).toEqual([]);
    const road = style.layers.find(l => l.id === "road-minor");
    expect(road?.type === "line" && road.paint?.["line-color"]).toBe(level === 1 ? "#9DA2AA" : "#F2DFBA");
    const roof = style.layers.find(l => l.id === "cozy-bldg-roof");
    const expr = createExpression(roof?.type === "fill-extrusion" && roof.paint?.["fill-extrusion-color"], "roof");
    if (expr.result !== "success") throw new Error(expr.value.join(", "));
    for (const height of [12, 13, 24, 25]) {
      const color = expr.value.evaluate({ zoom: 17 }, { type: 3, id: 1, properties: { render_height: height } });
      if (height > 24 && level >= 4) expect(color).toBe("#6EC178");
      else if (level === 1 || height > (level === 2 ? 12 : 24)) expect(color).toBe("#B8B6B0");
      else expect(["#6CA67B", "#D9825B", "#D4A46A", "#7BAFD4"]).toContain(color);
    }
  });
});
