import test from 'node:test';
import assert from 'node:assert/strict';
import { SEOUL } from '../seoul-data.js';
import { splitPlace, dayCells } from '../rule-card.js';

const RULES = SEOUL.flatMap((g) => g.zones).flatMap((z) => Object.values(z.rules));

test('장소: 어디에 / 담는 법으로 나눈다', () => {
  assert.deepEqual(splitPlace('집 앞 (투명 비닐봉투에)'), { place: '집 앞', how: '투명 비닐봉투에' });
  assert.deepEqual(splitPlace('재활용품과 같은 곳, 비닐·페트병은 따로 담아'), { place: '재활용품과 같은 곳', how: '비닐·페트병은 따로 담아' });
  assert.deepEqual(splitPlace('내 집(대문)·상가 앞'), { place: '내 집(대문)·상가 앞', how: '' });
  assert.deepEqual(splitPlace('내 집(대문)·상가 앞 (품목별로)'), { place: '내 집(대문)·상가 앞', how: '품목별로' });
});

test('요일: 일요일부터 7칸으로 펼치고 내놓는 요일을 켠다', () => {
  assert.deepEqual(dayCells('화·목·일').map((d) => (d.on ? d.day : '-')).join(''), '일-화-목--');
  assert.equal(dayCells('매일').every((d) => d.on), true);
});

test('서울 모든 구역: 나눠도 빠지는 글자가 없다', () => {
  for (const r of RULES) {
    const { place, how } = splitPlace(r.place);
    assert.ok([`${place} (${how})`, `${place}, ${how}`, place].includes(r.place), r.place);
    const on = dayCells(r.days).filter((d) => d.on).map((d) => d.day);
    assert.deepEqual(r.days === '매일' ? on.length : [...on].sort(), r.days === '매일' ? 7 : r.days.split('·').sort(), r.days);
  }
});
