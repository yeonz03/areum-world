import type { LocationPermission } from "./locateUser";

/** 우리 동네에 들어왔을 때 내 위치를 바로 찾을지, 먼저 설명할지, 그대로 둘지 정한다. */
export function autoLocate({ isPhone, permission, agreed, later, hasPosition }: {
  isPhone: boolean; permission: LocationPermission; agreed: boolean; later: boolean; hasPosition: boolean;
}): "measure" | "ask" | "none" {
  if (hasPosition || permission === "denied") return "none";
  if (permission === "granted" || agreed || !isPhone) return "measure";
  return later ? "none" : "ask";
}
