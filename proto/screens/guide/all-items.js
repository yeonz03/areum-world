// 가이드에서 품목 이름으로 찾기: 입체 도감 품목(examples.js) + 홈 품목(home/items.js).
// 홈 목록을 복사하지 않고 그대로 읽는다. 홈에서 품목을 고치면 가이드 검색에도 바로 반영된다.
import { ITEMS, SOURCES, searchItems } from '../home/items.js';

const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
const uniq = (xs) => [...new Set(xs)];

// 도감 품목: 부품별 안내가 있는 배출 방법으로 연다
const exampleRow = (e, i) => ({ name: e.item, material: null, bin: uniq(e.parts.map((p) => p.category)).join(' · '), index: i, url: `disposal.html?i=${i}` });
// 홈 품목: 도감에 있으면 그 품목으로, 없으면 수거통·버리는 법을 주소에 실어 간단 카드로
function homeRow(it, examples) {
  const name = it.guide ?? it.name;
  const i = examples.findIndex((e) => norm(e.item) === norm(name));
  if (i >= 0) return exampleRow(examples[i], i);
  return { name, material: it.material, bin: it.bin, index: null, url: `disposal.html?${new URLSearchParams({ item: name, bin: it.bin, how: it.how })}` };
}

export function findItems(query, examples) {
  const q = norm(query);
  if (!q) return [];
  const rows = [
    ...examples.map(exampleRow).filter((r) => norm(r.name).includes(q)),
    ...searchItems(query).map((key) => homeRow(ITEMS[key], examples)),
  ];
  return rows.filter((r, k) => rows.findIndex((x) => x.url === r.url) === k);
}

// 공식 안내에서 확인한 품목이면 그 출처
export function sourceOf(name, bin) {
  const it = Object.values(ITEMS).find((x) => norm(x.guide ?? x.name) === norm(name) && norm(x.bin) === norm(bin));
  return SOURCES[it?.source] ?? null;
}
