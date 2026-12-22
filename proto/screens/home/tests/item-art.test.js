import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS } from '../items.js';
import { ART, artOf, thumbOf } from '../item-art.js';

test('홈 품목은 모두 쓰레기 그림이 있다', () => {
  const none = Object.values(ITEMS).filter((it) => !it.ai && !artOf(it)).map((it) => it.name);
  assert.deepEqual(none, []);
});

test('그림은 12×12칸이고, 쓰는 글자는 모두 색이 정해져 있다', () => {
  for (const [name, { rows, pal }] of Object.entries(ART)) {
    assert.deepEqual([rows.length, ...new Set(rows.map((r) => r.length))], [12, 12], name);
    for (const c of rows.join('')) assert.ok(c === '.' || pal[c], `${name}: ${c}`);
  }
});

test('예전 기록처럼 그림 이름이 없어도 이름과 재질로 찾는다', () => {
  assert.equal(artOf({ name: '유리병', material: '유리', cat: 'can', spr: null }), 'glass');
  assert.equal(artOf({ name: '종이컵', material: '양면 코팅', cat: 'general', spr: null }), 'papercup-coated');
  assert.equal(artOf({ name: '투명 페트병', material: '투명 페트', cat: 'pet', spr: 'pet' }), 'pet');
});

test('AI가 부른 이름은 같은 통에 버리는 품목의 다른 이름과 맞으면 그 그림을 쓴다', () => {
  assert.equal(artOf({ name: '생수병', material: '플라스틱', cat: 'pet' }), 'pet');
  assert.equal(artOf({ name: '참치 캔', material: '금속', cat: 'can' }), 'canfood');
  assert.equal(artOf({ name: '간장병', material: '유리', cat: 'can' }), null); // 다른 이름은 플라스틱인 색깔 페트병뿐이다
});

test('그림이 없는 쓰레기는 쓰레기통 대신 ? 칸으로 보여 준다', () => {
  assert.equal(artOf({ name: '리모컨', material: '혼합 재질', cat: 'general' }), null);
  const html = thumbOf({ name: '리모컨', material: '혼합 재질', cat: 'general' });
  assert.match(html, /unknown.*<svg/);
  assert.doesNotMatch(html, /bin/);
  assert.doesNotMatch(thumbOf(ITEMS.glass), /unknown/);
  assert.match(thumbOf(ITEMS.glass), /<svg/);
});
