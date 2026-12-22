import type { AwItem, AwRecord } from "./awData";

/** 날짜 모양은 홈의 최근 배출기록(home/records.js)과 같다. */
function dateOf(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "날짜 모름";
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")} (${"일월화수목금토"[d.getDay()]})`;
}

export interface DayGroup { key: string; date: string; items: AwItem[] }

/** 같은 날 버린 물건을 한 묶음으로 모은다. 기록은 최근 것이 앞이다. */
export function byDate(records: AwRecord[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const { id, at, items } of records) {
    const date = dateOf(at), last = groups.at(-1);
    if (last?.date === date) last.items.push(...items);
    else groups.push({ key: id, date, items: [...items] });
  }
  return groups;
}

export const recordsSum = (records: AwRecord[]): string =>
  `모두 ${records.length}번, 물건 ${records.reduce((n, r) => n + r.items.length, 0)}개를 버렸어요.`;

/** 전체 배출내역 화면의 주소: `?view=records` */
export const wantsRecords = (search: string): boolean => new URLSearchParams(search).get("view") === "records";

/** 뒤로 가기가 갈 곳. 홈의 배출 현황에서 왔으면 거기로, 아니면 우리 동네로 간다. */
export function recordsBack(referrer: string): { href: string; label: string; cameFrom: boolean } {
  if (referrer.includes("/home/stats/")) return { href: "../../home/stats/", label: "배출 현황으로", cameFrom: true };
  return { href: "./", label: "우리 동네로", cameFrom: referrer.includes("/town/dist/") };
}
