import { describe, expect, it } from "vitest";
import { growStep, MAX_PLANTS, plantSpots, seenFrom } from "../townGrowth";

describe("배출 1번에 나무 1그루", () => {
  it("배출한 만큼 자리가 생기고, 먼저 심은 자리는 바뀌지 않는다", () => {
    expect(plantSpots(0)).toEqual([]);
    expect(plantSpots(5)).toHaveLength(5);
    expect(plantSpots(14).slice(0, 5)).toEqual(plantSpots(5));
  });
  it("5번과 14번의 동네가 다르다", () => {
    expect(plantSpots(14).length).toBeGreaterThan(plantSpots(5).length);
  });
  it("아주 많이 버려도 정해 둔 수까지만 그린다", () => {
    expect(plantSpots(999)).toHaveLength(MAX_PLANTS);
  });
  it("막힌 자리(큰길·건물)는 건너뛰고 수는 그대로 채운다", () => {
    const [first] = plantSpots(1);
    const spots = plantSpots(3, spot => spot.east === first.east && spot.north === first.north);
    expect(spots).toHaveLength(3);
    expect(spots).not.toContainEqual(first);
  });
  it("내 위치 핀을 가리지 않게 떨어져서 심고, 나무끼리 겹치지 않는다", () => {
    const spots = plantSpots(30);
    for (const [i, a] of spots.entries()) {
      expect(Math.hypot(a.east, a.north)).toBeGreaterThanOrEqual(18);
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.east - b.east, a.north - b.north)).toBeGreaterThan(14);
    }
  });
});

describe("지난번에 본 뒤로 자란 만큼 보여 준다", () => {
  it("처음 오면 0에서, 다시 오면 지난번 수에서 시작한다", () => {
    expect(seenFrom(null, 3)).toBe(0);
    expect(seenFrom("2", 3)).toBe(2);
  });
  it("되돌리기나 데이터 지우기로 기록이 줄면 지금 수에 맞춘다", () => {
    expect(seenFrom("9", 3)).toBe(3);
  });
  it("이상한 값은 처음으로 본다", () => {
    for (const bad of ["", "abc", "-1", "1.5", "NaN"]) expect(seenFrom(bad, 3)).toBe(0);
  });
  it("조금이면 하나씩, 많으면 묶어서 여섯 번 안에 자란다", () => {
    expect(growStep(4, 5, 1)).toBe(5);
    let shown = 0, times = 0;
    while (shown < 40) { shown = growStep(shown, 40, 40); times++; }
    expect(shown).toBe(40);
    expect(times).toBeLessThanOrEqual(6);
  });
});
