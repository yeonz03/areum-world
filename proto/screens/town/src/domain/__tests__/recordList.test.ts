import { describe, expect, it } from "vitest";
import type { AwItem, AwRecord } from "@/domain/awData";
import { byDate, recordsBack, recordsSum, wantsRecords } from "@/domain/recordList";

const item = (name: string): AwItem => ({ name, material: "유리", cat: "glass", bin: "유리병", spr: null });
const record = (at: string, ...names: string[]): AwRecord => ({ id: at + names[0], at, items: names.map(item) });
const on = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

describe("전체 배출내역", () => {
  it("같은 날 버린 물건은 한 묶음으로, 최근 날짜부터 보여 준다", () => {
    const groups = byDate([record(on(20, 21), "유리병", "우산"), record(on(20, 9), "맥주 캔"), record(on(5, 9), "건전지")]);
    expect(groups.map(g => [g.date, g.items.map(i => i.name)])).toEqual([
      ["12.20 (일)", ["유리병", "우산", "맥주 캔"]],
      ["12.05 (토)", ["건전지"]],
    ]);
  });

  it("날짜를 읽을 수 없는 기록도 빠뜨리지 않는다", () => {
    expect(byDate([record("", "유리병")])).toMatchObject([{ date: "날짜 모름", items: [{ name: "유리병" }] }]);
  });

  it("몇 번, 물건 몇 개를 버렸는지 센다", () => {
    expect(recordsSum([record("a", "유리병", "우산"), record("b", "맥주 캔")])).toBe("모두 2번, 물건 3개를 버렸어요.");
  });

  it("주소에 view=records가 있을 때만 전체 배출내역을 연다", () => {
    expect(wantsRecords("?view=records")).toBe(true);
    expect(wantsRecords("")).toBe(false);
    expect(wantsRecords("?view=atlas")).toBe(false);
  });

  it("뒤로 가기는 누르고 온 화면으로 돌아간다", () => {
    expect(recordsBack("https://a.app/proto/screens/home/stats/")).toEqual({ href: "../../home/stats/", label: "배출 현황으로", cameFrom: true });
    expect(recordsBack("https://a.app/proto/screens/town/dist/")).toEqual({ href: "./", label: "우리 동네로", cameFrom: true });
    expect(recordsBack("")).toEqual({ href: "./", label: "우리 동네로", cameFrom: false });
  });
});
