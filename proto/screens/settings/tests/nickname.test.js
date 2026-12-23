import test from 'node:test';
import assert from 'node:assert/strict';
import { claim, register, MESSAGES } from '../nickname.js';
import { PROFILE_KEY, readProfile } from '../profile.js';
import { DEVICE_KEY, OUTBOX_KEY, removeAll } from '../../home/sync.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const answer = (status, calls = []) => async (url, o) => { calls.push([o.method, url, o.body && JSON.parse(o.body)]); if (!status) throw new TypeError('Failed to fetch'); return { status }; };
const saved = (s) => JSON.parse(s.getItem(PROFILE_KEY));

test('별명 등록: 서버가 받으면 이 기기에도 저장한다', async () => {
  const s = memory(), calls = [];
  assert.equal(await claim('  연재 ', s, answer(200, calls)), 'ok');
  assert.deepEqual(calls, [['POST', '/api/profile', { device: s.getItem(DEVICE_KEY), name: '연재' }]]);
  assert.deepEqual(saved(s), { name: '연재', saved: true });
});

test('이미 쓰는 별명이나 쓸 수 없는 별명은 저장하지 않고 알려 준다', async () => {
  const s = memory({ [PROFILE_KEY]: '{"name":"전이름","saved":true}' });
  assert.equal(await claim('연재', s, answer(409)), 'taken');
  assert.equal(await claim('연재', s, answer(400)), 'bad');
  assert.equal(await claim('   ', s, answer(200)), 'empty');
  assert.equal(readProfile(s).name, '전이름');
  for (const r of ['taken', 'bad', 'empty']) assert.ok(MESSAGES[r]);
});

test('인터넷이나 서버가 안 되면 일단 쓰고, 다음에 앱을 열 때 등록한다', async () => {
  for (const status of [0, 404, 500]) {
    const s = memory();
    assert.equal(await claim('연재', s, answer(status)), 'later');
    assert.deepEqual(saved(s), { name: '연재', saved: false });
    assert.equal(await register(s, answer(409)), 'taken');
    assert.equal(await register(s, answer(200)), 'ok');
    assert.equal(await register(s, answer(200)), null); // 등록한 별명은 다시 보내지 않는다
  }
});

test('이름을 서버로 보내지 않는다고 안내하던 때 적은 이름은 저절로 보내지 않는다', async () => {
  const calls = [];
  assert.equal(await register(memory({ [PROFILE_KEY]: '{"name":"연재"}' }), answer(200, calls)), null);
  assert.equal(await register(memory(), answer(200, calls)), null);
  assert.deepEqual(calls, []);
});

test('저장이 막힌 휴대폰에서도 다음 단계로 갈 수 있다', async () => {
  const s = { getItem: () => null, setItem() { throw new Error('막힘'); } };
  assert.equal(await claim('연재', s, answer(200)), 'later');
});

test('데이터 지우기: 등록한 별명도 서버에서 지워 다른 사람이 쓸 수 있게 한다', async () => {
  const s = memory(), calls = [];
  await claim('연재', s, answer(200));
  const device = s.getItem(DEVICE_KEY);
  assert.equal(await removeAll(['r1'], s, answer(0)), 2);
  assert.equal(await removeAll([], s, answer(200, calls)), 0);
  assert.deepEqual(calls.map(([m, u]) => `${m} ${u}`).sort(), [`DELETE /api/profile?device=${device}`, `DELETE /api/records?device=${device}&id=r1`]);
  assert.equal(s.getItem(OUTBOX_KEY), '[]');
});
