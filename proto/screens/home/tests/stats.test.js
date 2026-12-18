import test from 'node:test';
import assert from 'node:assert/strict';
import { statsView } from '../stats/view.js';

const data = { total: { items: 6, records: 4, devices: 2 }, byCat: [{ cat: 'paper', n: 2 }, { cat: 'plastic', n: 4 }], topItems: [{ name: '택배 상자', cat: 'paper', n: 2 }], byGu: [] };

test('배출 현황: 분류는 많은 순, 한글 이름, 막대 길이는 가장 많은 것 기준', () => {
  const v = statsView(data);
  assert.equal(v.records, 4);
  assert.equal(v.devices, 2);
  assert.deepEqual(v.cats.map((c) => [c.name, c.n, c.pct]), [['플라스틱류', 4, 100], ['종이류', 2, 50]]);
  assert.deepEqual(v.top, [{ name: '택배 상자', n: 2 }]);
  assert.equal(v.empty, false);
});

test('배출 현황: 기록이 없으면 비어 있음', () => {
  assert.equal(statsView({ total: { items: 0, records: 0, devices: 0 }, byCat: [], topItems: [] }).empty, true);
});
