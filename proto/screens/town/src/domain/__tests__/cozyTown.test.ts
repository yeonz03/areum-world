import { describe, expect, it, vi } from "vitest";
import { parseRecords, SEOUL_DISTRICTS, summarizeRecords } from "../awData";
import { parseBinCsv } from "../binCsv";
import { createBinLoader } from "../bins";
import {
  applyCommunityStatsResult, buildLocalCommunityStats, canQueryRemoteRecordsApi, communityStatsFallback,
  extraTiedText, fetchCommunityStats, initialCommunityStatsView, parseApiRecordsSummary, rankCategoryBars,
  reconcileCommunityStatsView, statsNoticeText, topItemInsight, townProgressDisposals, visibleDistrictRanking,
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

  it("서울 전체 조회는 region 없이 요청하고 실패 시 기존 스냅샷을 유지한다", async () => {
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(api))
      .mockRejectedValueOnce(new Error("offline"));
    const seoul = await fetchCommunityStats(aw, { enableRemote: true, fetchImpl, region: null });
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/records");
    expect(seoul).toMatchObject({ source: "api", sourceLabel: "서울 전체 기록", records: 5, items: 8 });
    expect(seoul.effectiveDisposals).toBe(aw.disposals);
    const kept = await fetchCommunityStats(aw, { enableRemote: true, fetchImpl, region: null, fallback: seoul });
    expect(kept).toEqual(seoul);
  });

  it("0건 응답은 기기 기록으로 바꾸지 않고, 실패·중단은 넘긴 스냅샷을 유지한다", async () => {
    const fallback = buildLocalCommunityStats(aw);
    const zero = { total: { items: 0, records: 0, devices: 0 }, byCat: [], topItems: [], byGu: [] };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(zero))
      .mockResolvedValueOnce(new Response("no", { status: 500 }));
    const cleared = await fetchCommunityStats(aw, { enableRemote: true, fetchImpl, region: "dobong", fallback });
    expect(cleared).toMatchObject({ source: "api", records: 0, items: 0, byGu: [] });
    expect(cleared).not.toBe(fallback);
    expect(await fetchCommunityStats(aw, { enableRemote: true, fetchImpl, region: "dobong", fallback })).toBe(fallback);
    const controller = new AbortController();
    controller.abort();
    expect(await fetchCommunityStats(aw, { enableRemote: true, fetchImpl, signal: controller.signal, fallback })).toBe(fallback);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("품목 동률·숫자 이름·숫자 개수를 읽고 구 상위는 한글 3곳만 고른다", () => {
    const parsed = parseApiRecordsSummary({
      total: { items: "10", records: "4", devices: "2" },
      byCat: [{ cat: "paper", n: "3" }, { cat: "pet", n: "7" }, { cat: "can", n: "0" }],
      topItems: [
        { name: "캔", cat: "can", n: "4" },
        { name: "500ml", cat: "pet", n: "4" },
        { name: "상자", cat: "paper", n: "2" },
      ],
      byGu: [
        { gu: "gangnam", n: "3" },
        { gu: "Dobong:all", n: "9" },
        { gu: "unknown", n: "8" },
        { gu: "mapo", n: "9" },
        { gu: "jongno", n: 1 },
        { gu: "bad", n: "x" },
      ],
    }, "서울 전체 기록");
    const leaders = parsed?.topItems.filter(item => item.n === 4).map(item => item.name).sort();
    expect(leaders).toEqual(["500ml", "캔"]);
    expect(parsed?.topItems[2]).toMatchObject({ name: "상자", n: 2 });
    const insight = topItemInsight(parsed?.topItems ?? []);
    expect(insight.lines.filter(line => line.n === 4).map(line => [line.rank, line.unit])).toEqual([[1, "개"], [1, "개"]]);
    expect(insight.lines[2]).toMatchObject({ rank: 3, name: "상자", n: 2, unit: "개" });
    expect(insight.lines.every(line => line.name !== String(line.n))).toBe(true);
    expect(parsed?.byGu.map(district => `${district.name}:${district.n}`)).toEqual(["도봉구:9", "마포구:9", "강남구:3", "종로구:1"]);
    expect(visibleDistrictRanking(parsed!, "seoul").map(district => district.name)).toEqual(["도봉구", "마포구", "강남구"]);
    expect(visibleDistrictRanking(parsed!, "district")).toEqual([]);
    expect(rankCategoryBars(parsed?.byCat ?? []).map(bar => [bar.label, bar.n, bar.barPct, bar.color])).toEqual([
      ["투명 페트병", 7, 100, "#2f86cc"],
      ["종이류", 3, 43, "#a86d33"],
    ]);
  });

  it("분류 막대는 고정 색으로 많은 순 5개까지, 길이는 0에서 최댓값이다", () => {
    const local = buildLocalCommunityStats(aw);
    expect(rankCategoryBars([...local.byCat].reverse()).map(bar => [bar.cat, bar.barPct, bar.color])).toEqual([
      ["pet", 100, "#2f86cc"],
      ["can", 50, "#6b778a"],
    ]);
    const crowded = rankCategoryBars([
      { cat: "glass", label: "잘못", color: "#000", n: 1, pct: 1 },
      { cat: "can", label: "잘못", color: "#000", n: 5, pct: 1 },
      { cat: "plastic", label: "잘못", color: "#000", n: 6, pct: 1 },
      { cat: "vinyl", label: "잘못", color: "#000", n: 7, pct: 1 },
      { cat: "paper", label: "잘못", color: "#000", n: 8, pct: 1 },
      { cat: "pet", label: "잘못", color: "#000", n: 9, pct: 1 },
    ]);
    expect(crowded.map(bar => bar.cat)).toEqual(["pet", "paper", "vinyl", "plastic", "can"]);
    expect(crowded[0].color).toBe("#2f86cc");
    expect(crowded[1].barPct).toBe(89);
    const tied = topItemInsight([
      { name: "품목6", cat: "pet", n: 2 },
      { name: "품목0", cat: "pet", n: 2 },
      { name: "품목1", cat: "pet", n: 2 },
      { name: "품목2", cat: "pet", n: 2 },
      { name: "품목3", cat: "pet", n: 2 },
      { name: "품목4", cat: "pet", n: 2 },
      { name: "품목5", cat: "pet", n: 2 },
    ]);
    expect(tied.lines).toHaveLength(5);
    expect(tied.extraTied).toBe(2);
    expect(tied.lines.every(line => line.rank === 1 && line.unit === "개")).toBe(true);
    expect(extraTiedText(2, 2)).toBe("같은 2개가 2종 더 있어요.");
    expect(statsNoticeText("zero", "local")).toBe("아직 배출 기록이 없어요.");
    expect(statsNoticeText("zero", "api")).toBe("이 범위에는 아직 기록이 없어요.");
    expect(statsNoticeText("offline", "local")).toBe("서버에 연결하지 않아 이 기기 기록만 보여요.");
    expect(statsNoticeText("refresh-failed", "api")).toBe("새로고침하지 못했어요. 이전 기록을 그대로 보여요.");
  });

  it("서울 기록과 늦은 응답은 내 동네 진행도를 바꾸지 않는다", () => {
    const districtApi = parseApiRecordsSummary({
      total: { items: 20, records: 11, devices: 4 },
      byCat: [{ cat: "pet", n: 20 }],
      topItems: [{ name: "물병", cat: "pet", n: 20 }],
    })!;
    const seoulApi = parseApiRecordsSummary({
      total: { items: 80, records: 40, devices: 10 },
      byCat: [{ cat: "paper", n: 80 }],
      topItems: [{ name: "상자", cat: "paper", n: 80 }],
      byGu: [{ gu: "songpa", n: 80 }, { gu: "gangnam", n: 20 }, { gu: "mapo", n: 10 }],
    }, "서울 전체 기록")!;
    const start = initialCommunityStatsView(aw, "dobong", true);
    expect(reconcileCommunityStatsView(start, aw, "dobong", true)).toBe(start);
    expect(initialCommunityStatsView(aw, "dobong", false).notices.district).toBe("offline");
    expect(initialCommunityStatsView(summarizeRecords([]), null, true).notices.district).toBe("zero");

    const district = applyCommunityStatsResult(start, {
      scope: "district", districtId: "dobong", aw, fallback: start.district, result: districtApi,
      remoteEnabled: true, requestId: 1, currentRequestId: 1, aborted: false,
    });
    expect(district.districtRecords).toBe(11);
    expect(townProgressDisposals(aw.disposals, district.districtRecords)).toBe(11);
    const withSeoul = applyCommunityStatsResult(district, {
      scope: "seoul", districtId: "dobong", aw, fallback: district.seoul, result: seoulApi,
      remoteEnabled: true, requestId: 2, currentRequestId: 2, aborted: false,
    });
    expect(withSeoul.districtRecords).toBe(11);
    expect(withSeoul.district).toBe(district.district);
    expect(computeTownLevel(townProgressDisposals(aw.disposals, withSeoul.districtRecords)).level).toBe(computeTownLevel(11).level);
    expect(communityStatsFallback(withSeoul, "district", aw, "dobong")).toBe(withSeoul.district);
    expect(communityStatsFallback(withSeoul, "seoul", aw, "dobong")).toBe(withSeoul.seoul);
    expect(communityStatsFallback(withSeoul, "district", aw, "mapo").source).toBe("local");
    expect(applyCommunityStatsResult(withSeoul, {
      scope: "seoul", districtId: "dobong", aw, fallback: withSeoul.seoul, result: districtApi,
      remoteEnabled: true, requestId: 2, currentRequestId: 3, aborted: false,
    })).toBe(withSeoul);
    expect(applyCommunityStatsResult(withSeoul, {
      scope: "district", districtId: "dobong", aw, fallback: withSeoul.district, result: seoulApi,
      remoteEnabled: true, requestId: 3, currentRequestId: 3, aborted: true,
    })).toBe(withSeoul);

    const failed = applyCommunityStatsResult(withSeoul, {
      scope: "seoul", districtId: "dobong", aw, fallback: withSeoul.seoul, result: withSeoul.seoul,
      remoteEnabled: true, requestId: 4, currentRequestId: 4, aborted: false,
    });
    expect(failed.notices.seoul).toBe("refresh-failed");
    expect(failed.districtRecords).toBe(11);
    expect(reconcileCommunityStatsView(failed, aw, "dobong", true).notices.seoul).toBe("refresh-failed");
    const moved = reconcileCommunityStatsView(failed, aw, "mapo", true);
    expect(moved.districtRecords).toBe(0);
    expect(moved.district.source).toBe("local");
    expect(moved.seoul.records).toBe(40);
    expect(townProgressDisposals(aw.disposals, moved.districtRecords)).toBe(aw.disposals);
    expect(reconcileCommunityStatsView(moved, aw, "mapo", true)).toBe(moved);

    const local = buildLocalCommunityStats(aw);
    const offline = applyCommunityStatsResult(start, {
      scope: "district", districtId: "dobong", aw, fallback: local, result: local,
      remoteEnabled: true, requestId: 1, currentRequestId: 1, aborted: false,
    });
    expect(offline.notices.district).toBe("offline");
    expect(offline.districtRecords).toBe(0);
    const zero = parseApiRecordsSummary({ total: { items: 0, records: 0, devices: 0 }, byCat: [], topItems: [] })!;
    const cleared = applyCommunityStatsResult(start, {
      scope: "seoul", districtId: "dobong", aw, fallback: local, result: zero,
      remoteEnabled: true, requestId: 1, currentRequestId: 1, aborted: false,
    });
    expect(cleared.seoul).toMatchObject({ source: "api", records: 0, items: 0 });
    expect(cleared.notices.seoul).toBe("zero");
    expect(cleared.district.source).toBe("local");
    expect(cleared.districtRecords).toBe(0);

    const unsetRegion = applyCommunityStatsResult(initialCommunityStatsView(aw, null, true), {
      scope: "district", districtId: null, aw, fallback: local, result: seoulApi,
      remoteEnabled: true, requestId: 1, currentRequestId: 1, aborted: false,
    });
    expect(unsetRegion.districtRecords).toBe(0);
    expect(initialCommunityStatsView(summarizeRecords([]), null, false).notices.seoul).toBe("offline");
  });
});
