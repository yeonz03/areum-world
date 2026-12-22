import { describe, expect, it, vi } from "vitest";
import { loadWalkRoute, walkText } from "../walkRoute";

const from = { lat: 37.5547, lon: 126.9707 }, to = { lat: 37.5663, lon: 126.9779 };
const reply = (body: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => body }) as Response);
const good = { code: "Ok", routes: [{ distance: 1844.1, duration: 1476.7, geometry: { coordinates: [[126.970693, 37.555058], [126.9779, 37.5662]] } }] };

describe("걸어가는 길", () => {
  it("받은 길을 내 위치에서 수거함까지 이어서 돌려준다", async () => {
    const route = await loadWalkRoute(from, to, undefined, reply(good));
    expect(route).toMatchObject({ meters: 1844.1, seconds: 1476.7, straight: false });
    expect(route.line[0]).toEqual([from.lon, from.lat]);
    expect(route.line.at(-1)).toEqual([to.lon, to.lat]);
    expect(route.line).toHaveLength(4);
  });
  it("출발과 도착만 경도,위도 순서로 보낸다", async () => {
    const request = reply(good);
    await loadWalkRoute(from, to, undefined, request);
    const url = String((request.mock.calls as unknown[][])[0][0]);
    expect(url).toContain("/foot/126.97070,37.55470;126.97790,37.56630?");
  });
  it.each([
    ["서버 오류", reply({}, false)],
    ["길이 없음", reply({ code: "NoRoute", routes: [] })],
    ["이상한 답", reply({ code: "Ok", routes: [{ distance: "멀다" }] })],
    ["연결 안 됨", vi.fn(async () => { throw new TypeError("offline"); })],
  ])("%s이면 직선으로 대신한다", async (_name, request) => {
    const route = await loadWalkRoute(from, to, undefined, request as unknown as typeof fetch);
    expect(route.straight).toBe(true);
    expect(route.line).toEqual([[from.lon, from.lat], [to.lon, to.lat]]);
    expect(route.meters).toBeGreaterThan(1300);
    expect(route.meters).toBeLessThan(1600);
  });
  it("다른 수거함을 누르면 앞의 요청은 버린다", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    await expect(loadWalkRoute(from, to, ctrl.signal, reply(good))).rejects.toThrow();
  });
});

describe("안내 문구", () => {
  it("분은 올려서, 거리는 10m나 0.1km로 적는다", () => {
    expect(walkText({ meters: 352, seconds: 282, straight: false })).toBe("걸어서 약 5분 · 350m");
    expect(walkText({ meters: 1844, seconds: 1476, straight: false })).toBe("걸어서 약 25분 · 1.8km");
    expect(walkText({ meters: 4, seconds: 3, straight: false })).toBe("걸어서 약 1분 · 10m");
  });
  it("직선이면 걷는 시간을 지어내지 않는다", () => {
    expect(walkText({ meters: 352, seconds: 0, straight: true })).toBe("직선으로 350m");
  });
});
