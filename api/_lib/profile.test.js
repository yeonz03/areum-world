import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProfile, parseDevice, nameKey } from './profile.js';

const DEV = '3f2a9c1e-4b7d-4e2a-9c1f-0a1b2c3d4e5f';

test('별명: 앞뒤 공백을 빼고 1~10자만 받는다', () => {
  assert.deepEqual(parseProfile({ device: DEV, name: ' 지구 지킴이 ' }), { device: DEV, name: '지구 지킴이', key: '지구지킴이' });
  assert.equal(parseProfile({ device: DEV, name: '🌏'.repeat(10) }).name, '🌏'.repeat(10));
  for (const name of ['', '   ', '가'.repeat(11), null, 3, '\u200b', '\u3164', '줄\n바꿈']) assert.throws(() => parseProfile({ device: DEV, name }), /요청/, JSON.stringify(name));
  assert.throws(() => parseProfile({ device: 'x', name: '연재' }), /요청/);
  assert.throws(() => parseProfile(null), /요청/);
});

test('같은 별명: 띄어쓰기·대소문자·전각·안 보이는 글자만 다르면 같은 별명으로 본다', () => {
  for (const same of ['Earth 01', 'earth01', 'ＥＡＲＴＨ01', 'ea\u200brth01', ' EARTH  01 ']) assert.equal(nameKey(same), 'earth01');
  assert.equal(nameKey('연재'.normalize('NFD')), nameKey('연재')); // 맥에서 적은 풀어쓴 한글
  assert.notEqual(nameKey('연재'), nameKey('연제'));
});

test('기기 번호가 맞아야 지운다', () => {
  assert.equal(parseDevice(DEV), DEV);
  assert.throws(() => parseDevice('x'), /요청/);
});
