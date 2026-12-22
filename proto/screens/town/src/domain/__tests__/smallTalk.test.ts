import { describe, expect, it } from "vitest";
import { chatGap, covered, pickSpeaker } from "../smallTalk";

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });

describe("smallTalk", () => {
  it("방금 말한 캐릭터는 연달아 고르지 않는다", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) expect(pickSpeaker(["개구리", "여우", "트럭"], "여우", () => r)).not.toBe("여우");
  });
  it("혼자뿐이면 다시 말한다", () => {
    expect(pickSpeaker(["여우"], "여우", () => 0)).toBe("여우");
  });
  it("말할 캐릭터가 없으면 아무도 고르지 않는다", () => {
    expect(pickSpeaker([], undefined, () => 0)).toBeUndefined();
  });
  it("무작위 값에 따라 누구나 고를 수 있다", () => {
    const all = ["개구리", "여우", "트럭"];
    expect(new Set([0, 0.34, 0.99].map(r => pickSpeaker(all, undefined, () => r)))).toEqual(new Set(all));
  });
  it("다음 말풍선까지 1초에서 3초 사이로 쉰다", () => {
    expect(chatGap(() => 0)).toBe(1000);
    expect(chatGap(() => 0.999)).toBeLessThan(3000);
  });
  it("지도 밖으로 잘리거나 버튼에 가리는 말풍선을 알아낸다", () => {
    const map = box(0, 0, 350, 360), button = box(270, 60, 320, 150);
    expect(covered(box(100, 100, 200, 124), map, [button])).toBe(false);
    expect(covered(box(-5, 100, 90, 124), map, [button])).toBe(true);
    expect(covered(box(200, 100, 280, 124), map, [button])).toBe(true);
  });
});
