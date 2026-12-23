import test from 'node:test';
import assert from 'node:assert/strict';
import { PICTURE_KEY, PICTURES, PEOPLE, readPicture, writePicture } from '../pictures.js';
import { PROFILE_KEY, writeProfile } from '../profile.js';
import { needsClaim } from '../nickname.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test('그림 16개: 지구, 쓰레기통 친구 7, 사람 8. 이름이 겹치지 않고 성별을 적지 않는다', () => {
  assert.equal(PICTURES.length, 16);
  assert.equal(PICTURES[0].id, 'earth');
  for (const k of ['id', 'label']) assert.equal(new Set(PICTURES.map((p) => p[k])).size, 16, k);
  for (const { label, art } of PICTURES) { assert.doesNotMatch(label, /남자|여자|남성|여성/); assert.match(art(), /<svg/); }
});
test('사람 그림은 12×12이고 쓰는 글자마다 색이 있다', () => {
  for (const [id, { rows, pal }] of Object.entries(PEOPLE)) {
    assert.deepEqual([rows.length, ...new Set(rows.map((r) => r.length))], [12, 12], id);
    for (const c of new Set(rows.join('').replaceAll('.', ''))) assert.ok(pal[c], `${id} ${c}`);
  }
});
test('고르지 않았거나 모르는 그림이면 지구', () => {
  assert.equal(readPicture(memory()).id, 'earth');
  assert.equal(readPicture(memory({ [PICTURE_KEY]: '없는그림' })).id, 'earth');
});
test('그림과 별명은 따로 저장한다: 서로 건드리지 않는다', () => {
  const s = memory({ [PROFILE_KEY]: '{"name":"연재","saved":true}' });
  writePicture(s, 'cap');
  assert.equal(s.getItem(PROFILE_KEY), '{"name":"연재","saved":true}');
  writeProfile(s, '바다', false);
  assert.equal(readPicture(s).id, 'cap');
});
test('별명 없이 그림만 골라도 별명을 적은 사람으로 보지 않는다 (홈 인트로는 aw.profile이 있는지로 판단)', () => {
  const s = memory();
  writePicture(s, 'can');
  assert.equal(readPicture(s).id, 'can');
  assert.equal(s.getItem(PROFILE_KEY), null);
});
test('데이터 지우기에 함께 지워지도록 aw.로 시작한다', () => assert.match(PICTURE_KEY, /^aw\./));
test('별명을 서버에 등록할 때만 확인한다: 바꿨거나 아직 등록하지 않은 별명', () => {
  const done = memory({ [PROFILE_KEY]: '{"name":"연재","saved":true}' }), old = memory({ [PROFILE_KEY]: '{"name":"연재"}' }), none = memory();
  assert.equal(needsClaim(' 연재 ', done), false);
  assert.equal(needsClaim('바다', done), true);
  assert.equal(needsClaim('', done), true); // 비운 채 저장하면 알려 줘야 한다
  assert.equal(needsClaim('연재', old), true);
  assert.equal(needsClaim('하윤', none), false); // 처음 보이는 이름은 내가 적은 별명이 아니다
  assert.equal(needsClaim('바다', memory()), true);
});
