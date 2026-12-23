import test from 'node:test';
import assert from 'node:assert/strict';
import { PROFILE_KEY, DEFAULT_NAME, readProfile, cleanName, writeProfile, AVATAR } from '../profile.js';
import { ALARM_KEY, readAlarm, writeAlarm, dueKinds, isDue } from '../alarm.js';
import { findZone } from '../../home/schedule.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const ZONE = findZone('dongdaemun:장안1동').zone;
// 장안1동 배출일 하루 찾기 (요일표에서 고른다)
const onDay = (h, m, s = 0) => { const d = new Date(2026, 11, 14, h, m, s); while (!dueKinds(ZONE, d).length) d.setDate(d.getDate() + 1); return d; };

test('이름: 처음엔 하윤, 깨진 값도 하윤', () => {
  assert.equal(readProfile(memory()).name, DEFAULT_NAME);
  assert.equal(DEFAULT_NAME, '하윤');
  assert.equal(readProfile(memory({ [PROFILE_KEY]: '{깨짐' })).name, '하윤');
  assert.equal(readProfile(memory({ [PROFILE_KEY]: '{"name":""}' })).name, '하윤');
});

test('이름: 앞뒤 공백을 빼고 10자까지, 빈 이름은 저장하지 않는다', () => {
  assert.equal(cleanName('  지구지킴이  '), '지구지킴이');
  assert.equal(cleanName('가나다라마바사아자차카'), '가나다라마바사아자차');
  const s = memory();
  assert.equal(writeProfile(s, '   '), false);
  assert.equal(readProfile(s).name, '하윤');
  assert.equal(writeProfile(s, ' 연재 '), true);
  assert.deepEqual(JSON.parse(s.getItem(PROFILE_KEY)), { name: '연재' });
});

test('프로필 사진: 12×12 도트', () => {
  assert.equal(AVATAR.length, 12);
  assert.ok(AVATAR.every((r) => r.length === 12));
});

test('알림: 처음엔 꺼짐·저녁 7시, 이상한 값은 기본값', () => {
  assert.deepEqual(readAlarm(memory()), { on: false, time: '19:00' });
  assert.deepEqual(readAlarm(memory({ [ALARM_KEY]: '{깨짐' })), { on: false, time: '19:00' });
  assert.deepEqual(readAlarm(memory({ [ALARM_KEY]: '{"on":"yes","time":"25:99"}' })), { on: false, time: '19:00' });
  const s = memory();
  writeAlarm(s, { on: true, time: '07:30' });
  assert.deepEqual(readAlarm(s), { on: true, time: '07:30' });
});

test('알림: 배출일 정한 시각부터 1분 안에만 울린다', () => {
  const a = { on: true, time: '19:00' };
  assert.equal(isDue(a, ZONE, onDay(18, 59, 59)), null);
  assert.ok(isDue(a, ZONE, onDay(19, 0, 30)).length > 0);
  assert.equal(isDue(a, ZONE, onDay(19, 1, 0)), null);
});

test('알림: 꺼져 있거나 동네가 없거나 배출일이 아니면 울리지 않는다', () => {
  const now = onDay(19, 0, 10);
  assert.equal(isDue({ on: false, time: '19:00' }, ZONE, now), null);
  assert.equal(isDue({ on: true, time: '19:00' }, null, now), null);
  const d = new Date(2026, 11, 14, 19, 0, 10);
  while (dueKinds(ZONE, d).length) d.setDate(d.getDate() + 1);
  assert.equal(isDue({ on: true, time: '19:00' }, ZONE, d), null);
});

test('알림: 공휴일 등 쉬는 날은 그 종류를 뺀다', () => {
  // 크리스마스(12/25)는 공휴일. 공휴일에 쉬는 규칙이 있는 종류는 빠진다
  const xmas = new Date(2026, 11, 25, 19, 0, 0);
  const rested = Object.entries(ZONE.rules).filter(([, r]) => r.exceptions.some((x) => /·공휴일은 배출 금지/.test(x))).map(([k]) => k);
  assert.ok(dueKinds(ZONE, xmas).every((k) => !rested.includes(k.id)));
});

/* ---------- 우리 건물 규칙 · 데이터 지우기 ---------- */
import { BUILDING_KEY, readBuilding, writeBuilding, setBuildingOn, buildingSummary, clearAw, recordIds } from '../building.js';
const mem2 = (init = {}) => { const m = new Map(Object.entries(init)); return {
  getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k),
  key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };

test('건물 규칙: 이름이 없으면 저장하지 않고, 깨진 값은 등록 안 함', () => {
  const s = mem2();
  assert.equal(readBuilding(s), null);
  assert.equal(writeBuilding(s, { name: '  ' }), false);
  assert.equal(readBuilding(mem2({ [BUILDING_KEY]: '{깨짐' })), null);
});

test('건물 규칙: 저장·요약·적용 끄기', () => {
  const s = mem2();
  assert.equal(writeBuilding(s, { name: ' ○○오피스텔 ', place: '지하 1층', from: '18:00', to: '24:00', food: '' }), true);
  const b = readBuilding(s);
  assert.equal(b.name, '○○오피스텔');
  assert.equal(b.from, '', '24:00은 시각이 아니라서 시간 둘 다 비운다');
  assert.equal(buildingSummary(b), '지하 1층');
  writeBuilding(s, { name: 'A', from: '18:00', to: '23:59', food: '1층' });
  assert.equal(buildingSummary(readBuilding(s)), '분리수거장 위치 미입력 · 18:00~23:59 · 음식물 1층');
  assert.equal(readBuilding(s).on, true);
  setBuildingOn(s, false);
  assert.equal(readBuilding(s).on, false);
});

test('데이터 지우기: aw. 값만 지우고, 서버에서 지울 기록 번호를 먼저 알려 준다', () => {
  const s = mem2({ 'aw.region': 'x', 'aw.records': '[{"id":"r1"},{"id":"r2"},{}]', 'aw.device': 'd', other: 'keep' });
  assert.deepEqual(recordIds(s), ['r1', 'r2']);
  assert.equal(clearAw(s), 3);
  assert.equal(s.getItem('other'), 'keep');
  assert.equal(s.getItem('aw.region'), null);
  assert.deepEqual(recordIds(mem2({ 'aw.records': '깨짐' })), []);
  // 서버에서 아직 못 지운 기록의 보관함은 남긴다
  const t = mem2({ 'aw.region': 'x', 'aw.outbox': '[1]' });
  assert.equal(clearAw(t, ['aw.outbox']), 1);
  assert.equal(t.getItem('aw.outbox'), '[1]');
});
