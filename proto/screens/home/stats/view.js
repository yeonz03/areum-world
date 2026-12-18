// [배출 현황] 서버 집계(/api/records GET)를 화면용 값으로 바꾼다
import { CATS } from '../items.js';

export function statsView({ total, byCat = [], topItems = [] }) {
  const cats = [...byCat].sort((a, b) => b.n - a.n);
  const max = cats[0]?.n || 1;
  return {
    records: total?.records ?? 0, devices: total?.devices ?? 0, empty: !total?.items,
    cats: cats.map(({ cat, n }) => ({ name: CATS[cat]?.[0] ?? cat, n, pct: Math.round((n / max) * 100) })),
    top: topItems.slice(0, 5).map(({ name, n }) => ({ name, n })),
  };
}
