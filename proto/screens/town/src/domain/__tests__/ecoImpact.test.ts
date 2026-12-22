import { describe, expect, it } from "vitest";
import { computeEcoImpact } from "@/domain/villageGrowth";

describe("환경 효과 무게 환산", () => {
  it("배출이 없으면 감축량과 페트 개수 환산이 0이다", () => {
    const impact = computeEcoImpact([], 0);
    expect(impact.co2SavedKg).toBe(0);
    expect(impact.landfillSavedG).toBe(0);
    expect(impact.energySavedWh).toBe(0);
    expect(impact.petItemMassEq).toBe(0);
    expect(impact.petItemWeightG).toBeGreaterThan(0);
  });

  it("페트 한 개의 매립 무게는 그 품목 평균 무게 1개와 같다", () => {
    const impact = computeEcoImpact(["pet"], 1);
    expect(impact.landfillSavedG).toBe(impact.petItemWeightG);
    expect(impact.petItemMassEq).toBe(1);
    expect(impact.co2SavedKg).toBeGreaterThan(0);
    expect(impact.energySavedWh).toBeGreaterThan(0);
  });

  it("품목을 더하면 개수 환산은 매립 무게를 페트 평균 무게로 나눈 소수 한 자리다", () => {
    const pet = computeEcoImpact(["pet"], 1);
    const mixed = computeEcoImpact(["pet", "glass"], 1);
    expect(mixed.landfillSavedG).toBeGreaterThan(pet.landfillSavedG);
    expect(mixed.petItemWeightG).toBe(pet.petItemWeightG);
    expect(mixed.petItemMassEq).toBe(
      Math.round((mixed.landfillSavedG / mixed.petItemWeightG) * 10) / 10,
    );
  });
});
