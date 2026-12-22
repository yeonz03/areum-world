import { describe, expect, it } from "vitest";
import type { AwItem, AwRecord } from "@/domain/awData";
import { recordDate, recordsSum, recordTitle, wantsRecords } from "@/domain/recordList";

const item = (name: string): AwItem => ({ name, material: "유리", cat: "glass", bin: "유리병", spr: null });
const record = (at: string, ...names: string[]): AwRecord => ({ id: at + names[0], at, items: names.map(item) });

describe("전체 배출내역", () => {
  it("여러 개를 버린 기록은 첫 물건 이름과 나머지 개수로 적는다", () => {
    expect(recordTitle(record("x", "유리병"))).toBe("유리병");
    expect(recordTitle(record("x", "유리병", "맥주 캔", "우산"))).toBe("유리병 외 2개");
  });

  it("날짜는 홈과 같은 모양으로 적고, 읽을 수 없으면 비운다", () => {
    expect(recordDate(record(new Date(2026, 11, 5, 9).toISOString(), "유리병"))).toBe("12.05 (토)");
    expect(recordDate(record("", "유리병"))).toBe("");
  });

  it("몇 번, 물건 몇 개를 버렸는지 센다", () => {
    expect(recordsSum([record("a", "유리병", "우산"), record("b", "맥주 캔")])).toBe("모두 2번, 물건 3개를 버렸어요.");
  });

  it("홈의 [전체 배출내역 보기]로 왔을 때만 목록을 바로 연다", () => {
    expect(wantsRecords("?view=records")).toBe(true);
    expect(wantsRecords("")).toBe(false);
    expect(wantsRecords("?view=atlas")).toBe(false);
  });
});
