import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord, parseDelete } from './records.js';

const DEV = '3f2a9c1e-4b7d-4e2a-9c1f-0a1b2c3d4e5f';
const ok = { device: DEV, id: '1797580000000-ab12cd', at: '2026-12-18T09:00:00.000Z', region: 'dongdaemun:장안1동', items: [{ name: '투명 페트병', cat: 'pet', bin: '투명 페트병' }] };
const now = new Date('2026-12-18T10:00:00Z');

test('기록: 올바른 값은 그대로, 품목은 이름·분류·수거통만 남긴다', () => {
  const r = parseRecord({ ...ok, items: [{ name: ' 투명 페트병 ', cat: 'pet', bin: '투명 페트병', material: 'PET', spr: 'x' }] }, now);
  assert.deepEqual(r.items, [{ name: '투명 페트병', cat: 'pet', bin: '투명 페트병' }]);
  assert.equal(r.region, 'dongdaemun:장안1동');
  assert.equal(r.at.toISOString(), '2026-12-18T09:00:00.000Z');
});

test('기록: 동네가 없어도 받는다', () => {
  assert.equal(parseRecord({ ...ok, region: null }, now).region, null);
});

test('기록: 이상한 값은 거절한다', () => {
  const bad = [
    { ...ok, device: 'abc' },
    { ...ok, id: '' },
    { ...ok, id: 'x'.repeat(41) },
    { ...ok, at: 'not a date' },
    { ...ok, at: '2027-01-05T00:00:00Z' }, // 하루 넘게 미래
    { ...ok, region: 'DROP TABLE' },
    { ...ok, items: [] },
    { ...ok, items: Array(9).fill(ok.items[0]) },
    { ...ok, items: [{ name: '', cat: 'pet' }] },
    { ...ok, items: [{ name: '병', cat: 'rocket' }] },
    { ...ok, items: [{ name: 'x'.repeat(41), cat: 'pet' }] },
  ];
  for (const b of bad) assert.throws(() => parseRecord(b, now), /요청/);
  assert.throws(() => parseRecord(null, now), /요청/);
});

test('지우기: 기기 번호와 기록 id가 맞아야 한다', () => {
  assert.deepEqual(parseDelete({ device: DEV, id: ok.id }), { device: DEV, id: ok.id });
  assert.throws(() => parseDelete({ device: 'x', id: ok.id }), /요청/);
});

import { parseDays } from './records.js';
test('기간: 1~365일 정수만, 아니면 전체 기간', () => {
  assert.equal(parseDays('7'), 7);
  assert.equal(parseDays(undefined), null);
  assert.equal(parseDays('0'), null);
  assert.equal(parseDays('400'), null);
  assert.equal(parseDays('7; DROP'), null);
});
