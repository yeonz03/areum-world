import { describe, expect, it } from "vitest";
import { spriteScale } from "../living-actors";

describe("spriteScale", () => {
  it("한 단계 확대하면 건물처럼 두 배로 커진다", () => {
    expect(spriteScale(17.5) / spriteScale(16.5)).toBeCloseTo(2);
  });
  it("세 배에서 멈춘다", () => {
    expect(spriteScale(19)).toBe(3);
    expect(spriteScale(20)).toBe(3);
  });
  it("축소할 때의 크기는 전과 같다", () => {
    expect(spriteScale(16.5)).toBe(1);
    expect(spriteScale(15.5)).toBeCloseTo(0.78);
    expect(spriteScale(12)).toBe(0.52);
  });
});
