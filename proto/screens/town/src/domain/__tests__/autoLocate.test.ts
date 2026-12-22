import { describe, expect, it } from "vitest";
import { autoLocate } from "../autoLocate";

const phone = { isPhone: true, permission: "prompt", agreed: false, later: false, hasPosition: false } as const;

describe("들어오자마자 내 위치 찾기", () => {
  it("이미 허용했으면 묻지 않고 바로 찾는다", () => {
    expect(autoLocate({ ...phone, permission: "granted" })).toBe("measure");
  });
  it("휴대폰에서 처음이면 까닭을 먼저 설명한다", () => {
    expect(autoLocate(phone)).toBe("ask");
    expect(autoLocate({ ...phone, permission: "unknown" })).toBe("ask");
  });
  it("이번 방문에 허용했거나 '나중에'를 골랐으면 다시 묻지 않는다", () => {
    expect(autoLocate({ ...phone, agreed: true })).toBe("measure");
    expect(autoLocate({ ...phone, later: true })).toBe("none");
  });
  it("막아 두었거나 이미 고른 위치가 있으면 아무것도 하지 않는다", () => {
    expect(autoLocate({ ...phone, permission: "denied", agreed: true })).toBe("none");
    expect(autoLocate({ ...phone, permission: "granted", hasPosition: true })).toBe("none");
  });
  it("컴퓨터에서는 브라우저가 직접 묻는다", () => {
    expect(autoLocate({ ...phone, isPhone: false })).toBe("measure");
  });
});
