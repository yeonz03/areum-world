import test from 'node:test';
import assert from 'node:assert/strict';
import { deviceId, recordPayload, DEVICE_KEY } from '../sync.js';
import { marksOf, newSession, correct, undoCorrect } from '../records.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

const KINDS = { a: { name: '맥주 캔', bin: '캔류' }, b: { name: '유리병', bin: '유리병' }, c: { name: '옷걸이', bin: '고철' }, d: { name: '우유팩', bin: '종이팩' } };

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

test('사진 판별에서 고른 맞아요·틀려요를 품목마다 함께 보낸다. 안 고른 품목에는 붙이지 않는다', () => {
  const found = [{ key: 'a', good: true }, { key: 'b', before: 'c', good: false }, { key: 'd' }];
  const marks = [{ rate: 'good' }, { rate: 'fixed', guess: '옷걸이', guessBin: '고철' }, null];
  assert.deepEqual(marksOf({ kind: 'photo', found }, KINDS), marks);
  assert.deepEqual(marksOf({ kind: 'photo', demo: true, found }, KINDS), [null, null, null]); // 시연용 예시는 AI가 판별한 것이 아니다
  assert.deepEqual(marksOf({ kind: 'search', found }, KINDS), [null, null, null]);
  const rec = { id: 'r1', at: '2026-12-18T09:00:00.000Z', items: ['a', 'b', 'd'].map((name) => ({ name, cat: 'can', bin: '캔' })) };
  assert.deepEqual(recordPayload(rec, null, 'D', marks).items, [
    { name: 'a', cat: 'can', bin: '캔', rate: 'good' }, { name: 'b', cat: 'can', bin: '캔', rate: 'fixed', guess: '옷걸이', guessBin: '고철' }, { name: 'd', cat: 'can', bin: '캔' },
  ]);
});
test('틀려요: 여러 번 고쳐도 AI의 첫 판별을 보내고, 첫 판별로 되돌아오면 고치지 않은 것으로 본다', () => {
  const s = newSession('photo', [{ key: 'c' }]), twice = correct(correct(s, 0, 'a'), 0, 'b');
  assert.deepEqual(marksOf(twice, KINDS), [{ rate: 'fixed', guess: '옷걸이', guessBin: '고철' }]);
  assert.equal(undoCorrect(twice, 0).found[0].key, 'c');
  assert.deepEqual(marksOf(correct(twice, 0, 'c'), KINDS), [null]);
});
test('틀려요: 첫 판별의 품목 정보를 못 찾아도 틀려요는 센다', () => {
  assert.deepEqual(marksOf({ kind: 'photo', found: [{ key: 'a', before: '없는품목' }] }, KINDS), [{ rate: 'fixed' }]);
});

/* ---------- 못 보낸 일 보관함 (aw.outbox) ---------- */
import { OUTBOX_KEY, sendRecord, removeRecord, removeAll, resend, flush } from '../sync.js';
const box = (s) => JSON.parse(s.getItem(OUTBOX_KEY) ?? 'null');
const rec = (id, at = '2026-12-20T09:00:00.000Z') => ({ id, at, items: [{ name: '맥주 캔', material: '알루미늄', cat: 'can', bin: '캔류' }] });
// 가짜 서버: answer가 숫자면 그 상태로 답하고, 'off'면 인터넷이 끊긴 것처럼 실패한다
const server = (answer = 200) => {
  const s = { answer, calls: [], saved: new Set() };
  s.fetch = async (url, { method, body }) => {
    const id = method === 'POST' ? JSON.parse(body).id : new URL(url, 'http://x').searchParams.get('id');
    s.calls.push(`${method} ${id}`);
    if (s.gate) await s.gate;
    if (s.answer === 'off') throw new TypeError('Failed to fetch');
    if (s.answer < 300) s.saved[method === 'POST' ? 'add' : 'delete'](id);
    return { status: s.answer };
  };
  return s;
};

test('배출 완료: 서버가 받으면 보관함을 비운다', async () => {
  const s = memory(), sv = server(201);
  assert.equal(await sendRecord(rec('a'), 'dobong:all', [{ rate: 'good' }], s, sv.fetch), 0);
  assert.deepEqual([...sv.saved], ['a']);
  assert.deepEqual(box(s), []);
});

test('인터넷이 끊겼으면 보관했다가 다시 연결되면 보낸다', async () => {
  const s = memory(), sv = server('off');
  assert.equal(await sendRecord(rec('a'), 'dobong:all', [{ rate: 'fixed', guess: '유리병', guessBin: '유리병' }], s, sv.fetch), 1);
  await sendRecord(rec('b'), 'dobong:all', [], s, sv.fetch);
  assert.deepEqual(box(s).map((e) => e.id), ['a', 'b']);
  assert.deepEqual([box(s)[0].body.items[0].rate, box(s)[0].body.items[0].guess], ['fixed', '유리병']); // 맞아요·틀려요와 첫 판별도 잃지 않는다
  sv.answer = 201;
  assert.equal(await flush(s, sv.fetch), 0);
  assert.deepEqual([...sv.saved], ['a', 'b']);
});

test('서버 오류(5xx·429)면 남겨 두고, 형식이 틀려 거절당하면(400) 버린다', async () => {
  for (const [status, left] of [[500, 1], [503, 1], [429, 1], [400, 0], [404, 0], [501, 0]]) {
    const s = memory();
    assert.equal(await sendRecord(rec('a'), null, [], s, server(status).fetch), left, String(status));
  }
});

test('저장이 끝나기 전에 되돌려도 서버에 남지 않는다', async () => {
  const s = memory(), sv = server(200);
  let open; sv.gate = new Promise((r) => { open = r; });
  const sending = sendRecord(rec('a'), null, [], s, sv.fetch);
  removeRecord('a', s, sv.fetch);
  open(); await sending;
  assert.deepEqual(sv.calls, ['POST a', 'DELETE a']);
  assert.equal(sv.saved.size, 0);
  assert.deepEqual(box(s), []);
});

test('되돌리기가 실패하면 보관했다가 다시 지운다. 아직 안 보낸 기록은 보내지 않는다', async () => {
  const s = memory(), sv = server(201);
  await sendRecord(rec('a'), null, [], s, sv.fetch);
  sv.answer = 'off';
  await removeRecord('a', s, sv.fetch);
  await sendRecord(rec('b'), null, [], s, sv.fetch);
  await removeRecord('b', s, sv.fetch);
  assert.deepEqual(box(s).map((e) => `${e.op} ${e.id}`), ['remove a', 'remove b']);
  sv.answer = 200; sv.calls.length = 0;
  await flush(s, sv.fetch);
  assert.deepEqual(sv.calls, ['DELETE a', 'DELETE b']);
  assert.equal(sv.saved.size, 0);
});

test('전에 못 보낸 기록은 앱을 열 때 한 번만 다시 보낸다', async () => {
  const s = memory(), sv = server(201), list = [rec('new'), rec('old', '2026-12-10T00:00:00.000Z'), { id: 'x' }, { ...rec('y'), items: [null] }, null];
  await resend(list, 'dobong:all', s, sv.fetch);
  assert.deepEqual(sv.calls, ['POST new']); // 서버가 생기기 전(12-18) 기록과 깨진 기록은 보내지 않는다
  await resend(list, 'dobong:all', s, sv.fetch);
  assert.deepEqual(sv.calls, ['POST new']);
  const empty = memory();
  await resend([], null, empty, sv.fetch);
  assert.equal(empty.getItem(DEVICE_KEY), null); // 보낼 것이 없으면 기기 번호도 만들지 않는다
});

test('데이터 지우기: 서버 기록을 모두 지우고, 못 보낸 기록은 보내지 않는다', async () => {
  const s = memory(), sv = server(201);
  await sendRecord(rec('a'), null, [], s, sv.fetch);
  sv.answer = 'off';
  await sendRecord(rec('b'), null, [], s, sv.fetch);
  assert.equal(await removeAll(['a'], s, sv.fetch), 2);
  s.setItem(DEVICE_KEY, ''); // 기기 번호를 지운 뒤에도 보관함에 적힌 번호로 지운다
  sv.answer = 200;
  assert.equal(await flush(s, sv.fetch), 0);
  assert.equal(sv.saved.size, 0);
  const clean = memory();
  await removeAll([], clean, sv.fetch);
  assert.equal(clean.getItem(DEVICE_KEY), null);
});

test('저장 공간이 없어 보관하지 못해도 한 번은 보낸다', async () => {
  const sv = server(201), s = memory(), set = s.setItem;
  s.setItem = (k, v) => { if (k === OUTBOX_KEY) throw new Error('full'); set(k, v); };
  await sendRecord(rec('a'), null, [], s, sv.fetch);
  assert.deepEqual([...sv.saved], ['a']);
});

/* ---------- 고친 물건 사진 ---------- */
import { cropArea, MAX_SHOT } from '../camera.js';
import { MAX_PHOTO } from '../../../../api/_lib/records.js';
const SHOT = 'data:image/jpeg;base64,/9j/AAAA';
test('사진: 틀려요로 고친 물건에만 붙인다', () => {
  const found = [{ key: 'a', good: true }, { key: 'b', before: 'c' }, { key: 'd' }], asked = [];
  const marks = marksOf({ kind: 'photo', found }, KINDS, (f) => { asked.push(f.key); return SHOT; });
  assert.deepEqual(marks.map((m) => m?.photo), [undefined, SHOT, undefined]);
  assert.deepEqual(asked, ['b']); // 고치지 않은 물건은 자르지도 않는다
  assert.equal('photo' in marksOf({ kind: 'photo', found }, KINDS, () => null)[1], false);
});
test('사진: 물건 상자에 여백을 조금 두고, 사진 밖으로 나가지 않게 자른다', () => {
  assert.deepEqual(cropArea([20, 30, 50, 40], 1000, 500), { x: 150, y: 130, w: 600, h: 240 }); // 상자 크기의 10%씩 여백
  assert.deepEqual(cropArea([0, 0, 100, 100], 1000, 500), { x: 0, y: 0, w: 1000, h: 500 });
  assert.deepEqual(cropArea([90, 90, 10, 10], 1000, 500), { x: 890, y: 445, w: 110, h: 55 });
});
test('사진: 앱이 보내는 크기는 서버가 받는 크기 안이다', () => assert.ok(MAX_SHOT <= MAX_PHOTO));
test('사진이 든 큰 요청은 keepalive 없이 보낸다 (keepalive는 64KB까지만 보낼 수 있다)', async () => {
  const seen = [], ok = async (url, o) => { seen.push(o.keepalive); return { status: 201 }; };
  await sendRecord(rec('a'), null, [{ rate: 'fixed' }], memory(), ok);
  await sendRecord(rec('b'), null, [{ rate: 'fixed', photo: SHOT + 'A'.repeat(70000) }], memory(), ok);
  assert.deepEqual(seen, [true, false]);
});
test('저장 공간이 모자라 사진까지 적어 두지 못하면 기록만이라도 적어 둔다', async () => {
  const s = memory(), set = s.setItem, sv = server('off');
  s.setItem = (k, v) => { if (v.length > 5000) throw new Error('QuotaExceededError'); set(k, v); };
  assert.equal(await sendRecord(rec('a'), null, [{ rate: 'fixed', guess: '유리병', photo: SHOT + 'A'.repeat(9000) }], s, sv.fetch), 1);
  assert.deepEqual([box(s)[0].body.items[0].guess, box(s)[0].body.items[0].photo], ['유리병', undefined]);
});
import { SHOT_KEY, shotAllowed } from '../sync.js';
test('사진: 설정에서 사진 수집에 동의했을 때만 저장한다. 고른 적이 없으면 저장하지 않는다', () => {
  const s = memory();
  assert.equal(shotAllowed(s), false);
  s.setItem(SHOT_KEY, 'on'); assert.equal(shotAllowed(s), true);
  s.setItem(SHOT_KEY, 'off'); assert.equal(shotAllowed(s), false);
});
