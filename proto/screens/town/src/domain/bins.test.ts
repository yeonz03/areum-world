import { describe, expect, it } from "vitest";
import { parseBinCsv } from "./binCsv";
import {
  DISTRIBUTION_RADIUS_M,
  DROPOFF_KIND_META,
  formatBinRadiusSummary,
  MAX_BINS,
  nearestBins,
  SEARCH_RADIUS_M,
  summarizeBinRadius,
  type BinRow,
  type DropoffKind,
  type OfficialDirectory,
  type Point,
} from "./bins";

const EARTH_RADIUS_M = 6371000;
const HERE: Point = { lat: 37.56, lon: 127.02 };
const ALL_KINDS = new Set<DropoffKind>(["recycle", "battery", "clothes", "medicine"]);

function north(meters: number, origin: Point = HERE): Point {
  return { lat: origin.lat + (meters / EARTH_RADIUS_M) * (180 / Math.PI), lon: origin.lon };
}

function row(type: BinRow[0], point: Point, name: string, sub = ""): BinRow {
  return [type, point.lat, point.lon, name, "서울특별시 중구 세종대로 110", name, sub, "기관", "", "2026-01-01"];
}

describe("반경 500m 등록 지점 분포", () => {
  it("검색 반경 1500m와 목록 상한은 그대로 두고, 500m 수는 상한 없이 센다", () => {
    expect(SEARCH_RADIUS_M).toBe(1500);
    expect(DISTRIBUTION_RADIUS_M).toBe(500);
    const rows = Array.from({ length: MAX_BINS + 5 }, (_, index) => {
      const point = north((index + 1) * 10);
      return row("trash", point, `분리수거 ${index + 1}`, "recycle");
    });
    expect(nearestBins(rows, HERE, ALL_KINDS)).toHaveLength(MAX_BINS);
    const summary = summarizeBinRadius(rows, HERE, ALL_KINDS);
    expect(summary.exact).toBe(MAX_BINS + 5);
    expect(summary.approximate).toBe(0);
    expect(summary.nearest).toBeNull();
    expect(summary.byKind).toEqual([
      { kind: "recycle", label: DROPOFF_KIND_META.recycle.label, count: MAX_BINS + 5 },
      { kind: "battery", label: DROPOFF_KIND_META.battery.label, count: 0 },
      { kind: "clothes", label: DROPOFF_KIND_META.clothes.label, count: 0 },
      { kind: "medicine", label: DROPOFF_KIND_META.medicine.label, count: 0 },
    ]);
  });

  it("고른 종류만 세고, 500m 밖이지만 검색 반경 안이면 가장 가까운 거리를 남긴다", () => {
    const rows = [
      row("battery", north(120), "건전지함"),
      row("trash", north(200), "분리수거", "recycle"),
      row("clothes", north(800), "의류함"),
      row("medicine", north(1600), "약국"),
      row("trash", north(50), "일반쓰레기", "general"),
    ];
    const summary = summarizeBinRadius(rows, HERE, new Set<DropoffKind>(["battery", "clothes"]));
    expect(summary.exact).toBe(1);
    expect(summary.nearest).toBeNull();
    expect(summary.byKind.map(item => item.label)).toEqual(["폐건전지·형광등", "의류수거함"]);
    expect(summary.byKind.map(item => item.count)).toEqual([1, 0]);

    const copy = formatBinRadiusSummary(summary, false, "직접 선택");
    expect(copy.center).toBe("기준 위치 · 직접 선택");
    expect(copy.total).toBe("반경 500m 등록 지점 1곳");
    expect(copy.kinds.map(item => item.text)).toEqual(["폐건전지·형광등 1곳", "의류수거함 0곳"]);
    expect(copy.empty).toBeNull();
    expect(copy.note).toBeNull();

    const noneNear = summarizeBinRadius(rows, HERE, new Set<DropoffKind>(["clothes"]));
    expect(noneNear.nearest?.name).toBe("의류함");
    expect(noneNear.nearest?.distance).toBeCloseTo(800, 0);
    const emptyCopy = formatBinRadiusSummary(noneNear, false, "직접 선택");
    expect(emptyCopy.total).toBe("반경 500m 등록 지점 0곳");
    expect(emptyCopy.empty).toBe("반경 500m 안에는 없어요. 가장 가까운 곳은 800m예요.");
  });

  it("위치 오차가 크면 기준점과 가장 가까운 거리를 대략으로 밝힌다", () => {
    const summary = summarizeBinRadius([row("trash", north(900), "먼 수거함", "recycle")], HERE, new Set<DropoffKind>(["recycle"]));
    const copy = formatBinRadiusSummary(summary, true, "IP 추정 · 정확도 약 5000 m — 정확한 위치가 아니에요");
    expect(copy.center).toBe("기준 위치 · IP 추정 · 정확도 약 5000 m — 정확한 위치가 아니에요");
    expect(copy.note).toBe("위치 오차가 커서 500m 반경은 참고용이에요.");
    expect(copy.empty).toBe("반경 500m 안에는 없어요. 가장 가까운 곳은 대략 900m예요.");
  });

  it("역·도로 중심은 등록 수에서 빼고, 같은 좌표는 한 곳으로 센다", () => {
    const station = north(100);
    const road = north(180);
    const official: OfficialDirectory = {
      source: "서울 열린데이터광장 OA-15069",
      file: "fixture",
      baseDate: "2025-11",
      coordsNote: "station과 road는 대략 위치예요.",
      rowsKept: 3,
      rowsExact: 0,
      rowsStation: 2,
      rows: [
        ["중구", "세종대로", "같은 좌표", "지하철역", "recycle", station.lat, station.lon, "station"],
        ["중구", "세종대로", "도로 중심", "도로", "recycle", road.lat, road.lon, "road"],
        ["중구", "세종대로", "꽁초", "상가", "cigarette", station.lat, station.lon, "station"],
      ],
    };
    const rows = [row("trash", station, "같은 좌표", "recycle")];
    const summary = summarizeBinRadius(rows, HERE, new Set<DropoffKind>(["recycle"]), official);
    expect(summary.exact).toBe(1);
    expect(summary.approximate).toBe(1);
    expect(summary.byKind).toEqual([{ kind: "recycle", label: "분리수거통", count: 1 }]);
    const copy = formatBinRadiusSummary(summary, false, "기기 고정밀 요청(GPS 등) · 정확도 약 12 m");
    expect(copy.total).toBe("반경 500m 등록 지점 1곳 · 대략 위치 1곳");
    expect(copy.note).toBe("종류별 수는 정확히 찍힌 등록 지점만 세어요.");
    expect(copy.empty).toBeNull();

    const far = north(800);
    const onlyStation: OfficialDirectory = {
      ...official,
      rows: [["중구", "세종대로", "먼 역", "지하철역", "recycle", far.lat, far.lon, "station"]],
    };
    const beyond = summarizeBinRadius([], HERE, new Set<DropoffKind>(["recycle"]), onlyStation);
    expect(formatBinRadiusSummary(beyond, true, "IP 추정").empty)
      .toBe("반경 500m 안에는 없어요. 가장 가까운 곳은 약 800m예요.");
  });

  it("검색 반경 안에도 없으면 가까운 거리를 만들지 않는다", () => {
    const summary = summarizeBinRadius(
      [row("medicine", north(1600), "먼 약국")],
      HERE,
      new Set<DropoffKind>(["medicine"]),
    );
    expect(summary.exact).toBe(0);
    expect(summary.nearest).toBeNull();
    expect(formatBinRadiusSummary(summary, false, "직접 선택").empty).toBe("반경 500m 안에는 없어요.");
  });

  it("CSV 원문의 종류 이름을 쓰고, 500m 밖 CSV 행은 세지 않는다", () => {
    const rows = parseBinCsv([
      "type,lat,lon,name,address,detail,sub,agency,phone,baseDate",
      "battery,37.586829,127.000523,혜화동주민센터,서울특별시 종로구 혜화로 12,,형광등+건전지,서울특별시 종로구청,02-2148-2393,2026-09-15",
      "medicine,37.56412,126.99801,중구청,서울특별시 중구 창경궁로 17,1층 후문,,서울특별시 중구,02-3396-5486,2026-01-26",
    ].join("\n"));
    const summary = summarizeBinRadius(rows, { lat: 37.586829, lon: 127.000523 }, ALL_KINDS);
    expect(rows).toHaveLength(2);
    expect(summary.exact).toBe(1);
    expect(summary.nearest).toBeNull();
    expect(summary.byKind.find(item => item.kind === "battery")).toEqual({
      kind: "battery",
      label: "폐건전지·형광등",
      count: 1,
    });
    expect(summary.byKind.find(item => item.kind === "medicine")?.count).toBe(0);
  });
});
