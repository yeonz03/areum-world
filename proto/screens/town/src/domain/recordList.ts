import type { AwRecord } from "./awData";

/** 전체 배출내역에 쓰는 글. 홈의 최근 배출기록(home/records.js)과 같은 모양으로 적는다. */
export const recordTitle = ({ items }: AwRecord): string =>
  items.length > 1 ? `${items[0].name} 외 ${items.length - 1}개` : items[0].name;

export function recordDate({ at }: AwRecord): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")} (${"일월화수목금토"[d.getDay()]})`;
}

export const recordsSum = (records: AwRecord[]): string =>
  `모두 ${records.length}번, 물건 ${records.reduce((n, r) => n + r.items.length, 0)}개를 버렸어요.`;

/** 홈의 배출 현황에서 [전체 배출내역 보기]를 누르고 왔는지 (`?view=records`) */
export const wantsRecords = (search: string): boolean => new URLSearchParams(search).get("view") === "records";
