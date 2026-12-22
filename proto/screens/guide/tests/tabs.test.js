import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS } from '../rules-data.js';
import { KINDS as HOME_KINDS } from '../../home/schedule.js';
import { tabAfterKey } from '../tabs.js';

test('종류 탭 이름은 홈의 짧은 이름과 같다', () => {
  assert.deepEqual(KINDS.map((k) => [k.id, k.short]), HOME_KINDS.map((k) => [k.id, k.short]));
});

test('탭 키보드 이동: 좌우 화살표는 끝에서 처음으로 돌고, Home·End는 양 끝으로 간다', () => {
  assert.deepEqual([tabAfterKey('ArrowRight', 0, 5), tabAfterKey('ArrowRight', 4, 5)], [1, 0]);
  assert.deepEqual([tabAfterKey('ArrowLeft', 2, 5), tabAfterKey('ArrowLeft', 0, 5)], [1, 4]);
  assert.deepEqual([tabAfterKey('Home', 3, 5), tabAfterKey('End', 1, 5)], [0, 4]);
});

test('탭 키보드 이동: 다른 키는 그대로 둔다', () => {
  assert.equal(tabAfterKey('Enter', 1, 5), null);
  assert.equal(tabAfterKey('Tab', 1, 5), null);
});
