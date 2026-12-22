import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES } from '../examples.js';
import { ITEMS } from '../../home/items.js';
import { findItems, sourceOf } from '../all-items.js';
import { openItem } from '../handoff.js';

const names = (list) => list.map((r) => r.name);
const open = (r) => openItem(new URL(r.url, 'http://x/').searchParams, EXAMPLES);

test('검색: 입체 도감에 있는 품목은 그 품목으로 연다', () => {
  const [first] = findItems('페트', EXAMPLES);
  assert.equal(first.name, '투명 페트병');
  assert.equal(open(first).missing, null);
  assert.equal(EXAMPLES[open(first).index].item, '투명 페트병');
});

test('검색: 도감에 없는 홈 품목도 찾고 수거통·버리는 법을 함께 넘긴다', () => {
  const r = findItems('건전지', EXAMPLES)[0];
  assert.equal(r.name, '건전지');
  const o = open(r);
  assert.equal(o.missing, '건전지');
  assert.equal(o.bin, '전지류 수거함');
  assert.ok(o.how);
  assert.equal(o.fromHome, false); // 가이드에서 찾은 것이라 [홈으로 돌아가기]를 보이지 않는다
});

test('검색: 같은 품목을 두 번 보여 주지 않는다', () => {
  assert.equal(names(findItems('우유팩', EXAMPLES)).filter((n) => /우유팩/.test(n)).length, 1);
  assert.equal(names(findItems('음료 캔', EXAMPLES)).filter((n) => n === '음료 캔').length, 1);
});

test('검색: 이름이 같은 품목은 재질로 구분한다', () => {
  const two = findItems('옷걸이', EXAMPLES);
  assert.deepEqual(two.map((r) => r.material).sort(), ['전체 금속', '플라스틱+금속']);
});

test('검색: 홈에 없는 도감 품목도 찾고, 빈 글자·모르는 이름은 빈 목록', () => {
  assert.equal(findItems('컵라면', EXAMPLES)[0].name, '컵라면 용기');
  assert.deepEqual(findItems('  ', EXAMPLES), []);
  assert.deepEqual(findItems('우주선', EXAMPLES), []);
});

test('홈 품목은 빠짐없이 이름으로 찾을 수 있다', () => {
  for (const it of Object.values(ITEMS)) assert.ok(names(findItems(it.name, EXAMPLES)).includes(it.guide ?? it.name), it.name);
});

test('출처: 이름과 수거통이 맞는 홈 품목의 공식 안내', () => {
  assert.equal(sourceOf('옷걸이', '종량제봉투').name, '서울시 분리배출 안내');
  assert.equal(sourceOf('옷걸이', '고철'), null); // 공식 출처를 확인하지 못한 품목
  assert.equal(sourceOf('소파', '대형폐기물'), null);
});
