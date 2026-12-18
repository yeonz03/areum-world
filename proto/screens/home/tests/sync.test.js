import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceId, recordPayload, DEVICE_KEY } from '../sync.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('기기 번호: 한 번 만들면 계속 같은 값, 형식이 깨졌으면 새로 만든다', () => {
  const s = memory();
  const a = deviceId(s);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(deviceId(s), a);
  s.setItem(DEVICE_KEY, 'broken');
  assert.notEqual(deviceId(s), 'broken');
});

test('보내는 기록: 이름·분류·수거통만, 재질·그림은 빼고 동네를 붙인다', () => {
  const rec = { id: 'r1', at: '2026-12-18T09:00:00.000Z', items: [{ name: '흰 우유팩', material: '종이팩', cat: 'carton', bin: '종이팩', spr: 'milk' }] };
  assert.deepEqual(recordPayload(rec, 'dobong:all', 'D'), { device: 'D', id: 'r1', at: rec.at, region: 'dobong:all', items: [{ name: '흰 우유팩', cat: 'carton', bin: '종이팩' }] });
  assert.equal(recordPayload(rec, null, 'D').region, null);
});
