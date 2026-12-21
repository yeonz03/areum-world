import { describe, expect, it, vi } from "vitest";
import { parseRecords, SEOUL_DISTRICTS, summarizeRecords } from "../awData";
import { parseBinCsv } from "../binCsv";
import { createBinLoader } from "../bins";
import {
  buildLocalCommunityStats, canQueryRemoteRecordsApi, fetchCommunityStats, parseApiRecordsSummary,
} from "../communityStats";
import { computeTownLevel, getDistrictCenter, getTownLevelMeta } from "../townLevel";

describe("마을 성장", () => {
  it.each([
    [0, 1, "회색 블록 동네", 1],
    [1, 2, "새싹 골목 동네", 5],
    [5, 3, "파스텔 이웃 동네", 15],
    [15, 4, "옥상정원 순환 동네", 30],
    [30, 5, "꽃길 완전체 동네", null],
  ] as const)("%i회부터 단계가 바뀐다", (minDisposals, level, title, nextMinDisposals) => {
    expect(computeTownLevel(minDisposals)).toMatchObject({ level, title, minDisposals, nextMinDisposals });
    if (nextMinDisposals) expect(computeTownLevel(nextMinDisposals - 1).level).toBe(level);
  });

  it("다음 단계까지의 진행률은 0~100%다", () => {
    expect(computeTownLevel(-1).progressPct).toBe(0);
    expect(computeTownLevel(3).progressPct).toBe(50);
    expect(getTownLevelMeta(4).progressPct).toBe(0);
    expect(computeTownLevel(100)).toMatchObject({ progressPct: 100, cleanlinessPct: 100 });
  });

  it("25개 구는 서로 다른 서울 좌표를 사용하고 미지정 지역은 관악구다", () => {
    const centers = Object.keys(SEOUL_DISTRICTS).map(getDistrictCenter);
    expect(new Set(centers.map(p => `${p.lat}:${p.lon}`)).size).toBe(25);
    for (const { lat, lon } of centers) {
      expect(lat).toBeGreaterThan(37.4);
      expect(lat).toBeLessThan(37.71);
      expect(lon).toBeGreaterThan(126.75);
      expect(lon).toBeLessThan(127.2);
    }
    for (const id of [null, "constructor", "gwanak"]) {
      expect(getDistrictCenter(id)).toEqual({ lat: 37.4784, lon: 126.9516 });
    }
  });
});

const header = "type,lat,lon,name,address,detail,sub,agency,phone,baseDate";
const row = 'trash,37.5,127,"역, ""정문""",서울,"왼쪽\r\n입구",recycle,,,';
const csv = `${header}\r\n${row}`;

describe("수거함 자료", () => {
  it("따옴표 안의 쉼표·줄바꿈은 유지하고 잘못된 행만 건너뛴다", () => {
    const rows = parseBinCsv(`\uFEFF${header}\r\nbad,37.5,127,a,b,,,,,\r\nbattery,,127,a,b,,,,,\r\nclothes,91,127,a,b,,,,,\r\n${row}`);
    expect(rows).toEqual([["trash", 37.5, 127, '역, "정문"', "서울", "왼쪽\r\n입구", "recycle", "", "", ""]]);
  });

  it.each([true, false])("JSON 성공 여부(%s)와 관계없이 CSV 위치를 한 번만 제공한다", async ok => {
    const loader = createBinLoader(async url => {
      if (String(url).endsWith("index.json")) {
        return Response.json({ version: 1, shards: [{ code: "서울", bbox: [37, 126, 38, 128] }] });
      }
      if (String(url).endsWith("seoul-extra.csv")) return new Response(csv);
      return ok ? Response.json({ rows: parseBinCsv(csv) }) : new Response(null, { status: 503 });
    });
    const publish = vi.fn();
    await loader({ lat: 37.5, lon: 127 }, new AbortController().signal, publish);
    expect(publish).toHaveBeenCalledWith({ status: "ready", rows: [
      ["trash", 37.5, 127, '역, "정문"', "서울", "왼쪽\r\n입구", "recycle", "", "", ""],
    ] });
  });
});

const aw = summarizeRecords(parseRecords(JSON.stringify([
  { id: "a", items: [{ cat: "pet", name: "물병" }, { cat: "can", name: "캔" }] },
  { id: "b", items: [{ cat: "pet", name: "물병" }] },
])));
const api = {
  total: { items: 8, records: 5, devices: 3 },
  byCat: [{ cat: "pet", n: 8 }],
  topItems: [{ cat: "pet", name: "물병", n: 8 }],
};

describe("동네 배출 통계", () => {
  it("기기 기록에서 배출 횟수와 품목 개수를 구분한다", () => {
    const local = buildLocalCommunityStats(aw);
    expect(local).toMatchObject({ source: "local", records: 2, items: 3, devices: 1, effectiveDisposals: 2 });
    expect(local.byCat[0]).toMatchObject({ cat: "pet", label: "투명 페트병", n: 2, pct: 67 });
    expect(local.topItems[0]).toEqual({ cat: "pet", name: "물병", n: 2 });
  });

  it("서버 통계를 읽고 잘못된 응답을 거른다", () => {
    expect(parseApiRecordsSummary(api)).toMatchObject({ source: "api", ...api.total, effectiveDisposals: 5, topItems: api.topItems });
    expect(parseApiRecordsSummary({ ...api, total: { ...api.total, items: -1 } })).toBeNull();
    expect(parseApiRecordsSummary(null)).toBeNull();
  });

  it("로컬 서버와 파일에서는 기본적으로 요청하지 않는다", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    try {
      for (const url of ["http://localhost:8003", "http://127.0.0.1", "file:///town"]) {
        vi.stubGlobal("location", new URL(url));
        expect((await fetchCommunityStats(aw, { fetchImpl })).source).toBe("local");
      }
      expect(fetchImpl).not.toHaveBeenCalled();
      vi.stubGlobal("location", new URL("https://example.org"));
      expect(canQueryRemoteRecordsApi()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("지역과 기간을 전송하고 실패하면 기기 기록을 사용한다", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(api)).mockRejectedValueOnce(new Error());
    const opts = { enableRemote: true, fetchImpl, region: "dobong", days: 7 };
    expect((await fetchCommunityStats(aw, opts)).source).toBe("api");
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/records?region=dobong&days=7");
    expect(await fetchCommunityStats(aw, opts)).toMatchObject({ source: "local", records: 2, items: 3 });
  });
});
