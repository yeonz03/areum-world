import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLES } from '../examples.js';
import { ACTIONS, TAB_ORDER, tabsOf, tabOf, stepsOf, startIndex, practiceRedirect } from '../catalog-logic.js';

const at = (name) => EXAMPLES.find((e) => e.item === name);

test('분류 탭은 몸통 분류 기준, 물건이 없는 분류는 뺀다', () => {
  const tabs = tabsOf(EXAMPLES);
  assert.deepEqual(Object.fromEntries(tabs.map((t) => [t.category, t.items])), {
    플라스틱: [2, 4], '투명 페트병': [0], 비닐류: [6], 캔류: [1], 종이: [5, 8], 종이팩: [3], 유리병: [7],
  });
  const order = tabs.map((t) => TAB_ORDER.indexOf(t.category));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test('물건이 속한 탭', () => {
  assert.equal(tabOf(EXAMPLES, 2), '플라스틱');
  assert.equal(tabOf(EXAMPLES, 7), '유리병');
});

test('페트병: 비우기 → 라벨 뜯기 → 뚜껑은 닫아서 함께 → 몸통 찌그러뜨리기', () => {
  const s = stepsOf(at('투명 페트병'));
  assert.deepEqual(s.map((x) => `${x.partId}:${x.action}`), ['null:empty', 'label:peel', 'cap:keep', 'body:crush']);
  assert.deepEqual(s.map((x) => x.no), [1, 2, 3, 4]);
  assert.equal(s[0].name, '내용물 비우기');
});

test('뚜껑을 먼저 열어야 비울 수 있다: 소주병·아이스 커피', () => {
  assert.deepEqual(stepsOf(at('소주병')).map((x) => x.action), ['unscrew', 'empty', 'keep', 'drop']);
  assert.deepEqual(stepsOf(at('테이크아웃 아이스 커피')).map((x) => x.partId), ['lid', 'straw', null, 'sleeve', 'body']);
});

test('내용물이 없는 과자 봉지는 한 단계', () => {
  assert.deepEqual(stepsOf(at('과자 봉지')).map((x) => x.partId), ['body']);
});

test('모든 예시: 동작이 정해져 있고 몸통은 맨 마지막', () => {
  for (const e of EXAMPLES) {
    const s = stepsOf(e);
    for (const x of s) assert.ok(ACTIONS.includes(x.action), `${e.item} ${x.name}: ${x.action}`);
    assert.equal(s.at(-1).partId, 'body', e.item);
  }
});

test('몸통 정보가 없어도 단계를 만든다', () => {
  const s = stepsOf({ item: '뚜껑만', parts: [{ id: 'cap', name: '뚜껑', category: '플라스틱', action: 'unscrew' }] });
  assert.deepEqual(s.map((x) => x.partId), ['cap']);
});

test('동작이 비어 있으면 그냥 넣기(drop)', () => {
  const s = stepsOf({ item: 'x', parts: [{ id: 'body', name: '몸통', role: 'body', category: '종이' }] });
  assert.equal(s[0].action, 'drop');
});

test('홈이 넘긴 부품 단계부터, 없는 부품이면 처음부터', () => {
  const s = stepsOf(at('투명 페트병'));
  assert.equal(startIndex(s, 'label'), 1);
  assert.equal(startIndex(s, 'nope'), 0);
  assert.equal(startIndex(s, null), 0);
});

test('예전 분리 연습 주소는 도감으로 그대로 넘긴다', () => {
  assert.equal(practiceRedirect('?i=3&from=home'), 'catalog.html?i=3&from=home');
  assert.equal(practiceRedirect(''), 'catalog.html');
});

test('배출 방법의 부품 그림은 모든 부품에 있고, 32×32 도트다', () => {
  for (const e of EXAMPLES) for (const p of e.parts) {
    const png = readFileSync(new URL(`../parts/${e.img}-${p.id}.png`, import.meta.url));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [32, 32], `${e.item} ${p.name}`);
  }
});
