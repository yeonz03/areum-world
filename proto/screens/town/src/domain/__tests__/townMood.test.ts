import { describe, expect, it } from "vitest";
import { MOOD, moodTone, scatter } from "../townMood";

const LEVELS = [1, 2, 3, 4, 5] as const;
const spread = (hex: string) => { const n = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...n) - Math.min(...n); };

describe("townMood", () => {
  it("단계가 오를수록 꽃과 동물은 늘고 쓰레기는 준다", () => {
    for (const lv of [2, 3, 4, 5] as const) {
      const before = MOOD[(lv - 1) as 1 | 2 | 3 | 4];
      expect(MOOD[lv].flowers).toBeGreaterThan(before.flowers);
      expect(MOOD[lv].animals).toBeGreaterThan(before.animals);
      expect(MOOD[lv].litter).toBeLessThanOrEqual(before.litter);
    }
    expect(MOOD[1].litter).toBeGreaterThan(0);
    expect(MOOD[3].litter).toBe(0);
  });
  it("Lv.1 색은 거의 회색이고 Lv.5는 원래 색 그대로다", () => {
    expect(spread(moodTone("#EF977A", 1))).toBeLessThan(16);
    expect(moodTone("#EF977A", 5)).toBe("#EF977A");
  });
  it("색은 단계마다 점점 또렷해진다", () => {
    const seen = LEVELS.map(lv => spread(moodTone("#EF977A", lv)));
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
  });
  it("막힌 자리는 피하고, 수가 늘어도 먼저 놓은 자리는 그대로다", () => {
    const west = (spot: { east: number }) => spot.east < 0;
    const few = scatter(8, 1, west, 10, 9), many = scatter(30, 1, west, 10, 9);
    expect(few).toHaveLength(8);
    expect(many.slice(0, 8)).toEqual(few);
    expect(many.every(spot => spot.east >= 0)).toBe(true);
    expect(many.every(spot => Math.hypot(spot.east, spot.north) >= 10)).toBe(true);
  });
});
