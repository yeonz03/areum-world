import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRecord, parseDelete, MAX_PHOTO } from './records.js';

const DEV = '3f2a9c1e-4b7d-4e2a-9c1f-0a1b2c3d4e5f';
const ok = { device: DEV, id: '1797580000000-ab12cd', at: '2026-12-18T09:00:00.000Z', region: 'dongdaemun:장안1동', items: [{ name: '투명 페트병', cat: 'pet', bin: '투명 페트병' }] };
const now = new Date('2026-12-18T10:00:00Z');

test('기록: 올바른 값은 그대로, 품목은 이름·분류·수거통만 남긴다', () => {
  const r = parseRecord({ ...ok, items: [{ name: ' 투명 페트병 ', cat: 'pet', bin: '투명 페트병', material: 'PET', spr: 'x' }] }, now);
  assert.deepEqual(r.items, [{ name: '투명 페트병', cat: 'pet', bin: '투명 페트병', rate: null, guess: null, guessBin: null, photo: null }]);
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

test('맞아요·틀려요: 고른 품목에만 남기고, 모르는 값은 거절한다', () => {
  const rate = (v) => parseRecord({ ...ok, items: [{ ...ok.items[0], rate: v }] }, now).items[0].rate;
  assert.equal(rate('good'), 'good');
  assert.equal(rate('fixed'), 'fixed');
  assert.equal(rate(undefined), null); // 고치기 전 앱이 보낸 기록도 받는다
  assert.throws(() => rate('great'), /요청/);
});

test('틀려요: 고치기 전 AI 판별을 함께 남긴다', () => {
  const one = (x) => { const { rate, guess, guessBin } = parseRecord({ ...ok, items: [{ ...ok.items[0], ...x }] }, now).items[0]; return [rate, guess, guessBin]; };
  assert.deepEqual(one({ rate: 'fixed', guess: ' 색깔 페트병 ', guessBin: '플라스틱류' }), ['fixed', '색깔 페트병', '플라스틱류']);
  assert.deepEqual(one({ rate: 'fixed' }), ['fixed', null, null]); // 고치기 전 앱이 보낸 기록도 받는다
  assert.deepEqual(one({ rate: 'good', guess: '색깔 페트병', guessBin: '플라스틱류' }), ['good', null, null]); // 맞았으면 품목과 같으니 남기지 않는다
  assert.deepEqual(one({ guess: '색깔 페트병' }), [null, null, null]);
  assert.throws(() => one({ rate: 'fixed', guess: 'x'.repeat(41) }), /요청/);
  assert.throws(() => one({ rate: 'fixed', guess: { a: 1 } }), /요청/);
});

test('틀려요 사진: 고친 물건의 작은 JPEG만 받고, 이상한 사진은 사진만 버린다', () => {
  const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  const photo = (x) => parseRecord({ ...ok, items: [{ ...ok.items[0], rate: 'fixed', ...x }] }, now).items[0].photo;
  assert.equal(photo({ photo: JPEG }), JPEG);
  assert.equal(photo({}), null);
  for (const rate of ['good', null]) assert.equal(photo({ rate, photo: JPEG }), null); // 고치지 않은 물건의 사진은 저장하지 않는다
  for (const bad of ['data:image/png;base64,iVBORw0KGgo=', 'data:text/html;base64,/9j/4AAQ', 'https://example.com/a.jpg', 'data:image/jpeg;base64,/9j/<script>', JPEG + '\n', 7, {}, 'data:image/jpeg;base64,/9j/' + 'A'.repeat(MAX_PHOTO)]) assert.equal(photo({ photo: bad }), null);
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

import { statCat, countByCat } from './records.js';
test('집계: 유리병 통에 버린 것은 캔이 아니라 유리병으로 센다', () => {
  // 홈은 유리병을 '캔·유리병' 통 그림에 묶으려고 cat을 can으로 보낸다. 실제 분류는 bin으로 구별한다
  assert.equal(statCat({ cat: 'can', bin: '유리병' }), 'glass');
  assert.equal(statCat({ cat: 'can', bin: '캔류' }), 'can');
  assert.equal(statCat({ cat: 'can', bin: '고철' }), 'can');
  assert.equal(statCat({ cat: 'can', bin: null }), 'can');
});

test('집계: 분류별로 합치고 많은 순서로 돌려준다', () => {
  const rows = [
    { cat: 'can', bin: '유리병', n: 2 }, { cat: 'can', bin: '캔류', n: 2 }, { cat: 'can', bin: '고철', n: 1 },
    { cat: 'pet', bin: '투명 페트병', n: 1 },
  ];
  assert.deepEqual(countByCat(rows), [{ cat: 'can', n: 3 }, { cat: 'glass', n: 2 }, { cat: 'pet', n: 1 }]);
  assert.deepEqual(countByCat([]), []);
});

import { parseRegion } from './records.js';
import { REGIONS } from '../../proto/screens/home/schedule.js';
test('동네: 앱에서 고를 수 있는 모든 동네의 기록을 받고, 그 동네로 집계한다', () => {
  // '용신동 (용두·신설)'처럼 띄어쓰기가 있는 동네 14곳을 거절하던 문제(2026-12-23)
  const zones = REGIONS.flatMap((g) => g.zones.map((z) => z.id));
  assert.ok(zones.length > 100);
  for (const id of zones) {
    assert.equal(parseRecord({ ...ok, region: id }, now).region, id);
    assert.deepEqual(parseRegion(id), { region: id, gu: null, zone: id });
  }
  for (const g of REGIONS) assert.deepEqual(parseRegion(g.id), { region: g.id, gu: g.id, zone: null });
});

test('동네: 모르는 형식은 거절하고, 집계에서는 서울 전체로 본다', () => {
  for (const bad of ["dobong:a'b", 'dobong:a;b', 'dobong:a\nb', 'dobong:', `dobong:${'가'.repeat(31)}`, '도봉:all', 'DROP TABLE']) {
    assert.throws(() => parseRecord({ ...ok, region: bad }, now), /요청/);
    assert.deepEqual(parseRegion(bad), { region: null, gu: null, zone: null });
  }
  assert.deepEqual(parseRegion(undefined), { region: null, gu: null, zone: null });
});
