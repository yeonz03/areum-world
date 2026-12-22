import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { STEPS, saveName, textOf, stepHTML } from '../intro.js';
import { LINES, TITLE } from '../intro-type.js';
import { layout } from '../intro-layout.js';
import { readProfile } from '../../settings/profile.js';

const memory = (o = {}) => { const m = new Map(Object.entries(o)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
// index.html에 있는 코드를 그대로 돌려 무엇이 뜨는지 본다
const gate = /<script>([\s\S]*?)<\/script>/.exec(readFileSync(new URL('../index.html', import.meta.url), 'utf8'))[1];
function open({ search = '', referrer = '', state = null, local = {}, tab = {} } = {}) {
  const el = { hidden: true, dataset: {} };
  vm.runInNewContext(gate, { URLSearchParams, location: { search, origin: 'https://a.app' }, history: { state }, localStorage: memory(local), sessionStorage: memory(tab), document: { referrer, getElementById: () => el } });
  return el.hidden ? 'home' : el.dataset.mode;
}

test('처음 온 사람은 인트로, 쓰던 사람은 스플래시만 본다', () => {
  assert.equal(open(), 'intro');
  for (const k of ['aw.home.welcomed', 'aw.region', 'aw.records']) assert.equal(open({ local: { [k]: 'x' } }), 'splash', k);
});
test('앱 안에서 홈으로 돌아올 때는 아무것도 뜨지 않는다', () => {
  assert.equal(open({ tab: { 'aw.home.splash': '1' } }), 'home');
  assert.equal(open({ referrer: 'https://a.app/proto/screens/guide/' }), 'home');
  assert.equal(open({ state: { screen: 'result' } }), 'home');
  assert.equal(open({ search: '?detect=none' }), 'home');
  assert.equal(open({ referrer: 'https://search.example/' }), 'intro'); // 다른 사이트에서 온 것은 새로 연 것
});
test('?intro를 붙이면 언제든 인트로를 다시 본다 (발표용)', () => {
  assert.equal(open({ search: '?intro', tab: { 'aw.home.splash': '1' }, local: { 'aw.region': 'x' } }), 'intro');
});
test('저장소를 못 쓰는 브라우저에서도 홈은 열린다', () => {
  const el = { hidden: true, dataset: {} }, bad = { getItem() { throw new Error('막힘'); } };
  vm.runInNewContext(gate, { URLSearchParams, location: { search: '', origin: 'https://a.app' }, history: { state: null }, localStorage: bad, sessionStorage: bad, document: { referrer: '', getElementById: () => el } });
  assert.equal(el.hidden, true);
});
test('이름은 설정과 같은 곳에 저장하고, 빈 이름은 저장하지 않는다', () => {
  const s = memory();
  assert.equal(saveName(s, '   '), '');
  assert.equal(readProfile(s).name, '하윤');
  assert.equal(saveName(s, '  연재 '), '연재');
  assert.equal(readProfile(s).name, '연재');
});
test('저장이 막힌 휴대폰에서도 적은 이름으로 다음 단계에 간다', () => {
  assert.equal(saveName({ getItem: () => null, setItem() { throw new Error('막힘'); } }, '연재'), '연재');
});
test('소개 문구는 적은 이름을 부른다', () => {
  assert.equal(textOf(STEPS[1], '연재'), '연재님이 헷갈리는 쓰레기를 찍으면 어느 통에 버릴지 바로 보여요.');
  assert.equal(textOf(STEPS[3], '연재'), '연재님이 분리수거를 할 때마다 우리\u00a0동네에 나무가 한 그루씩 늘어나요.');
  assert.match(textOf(STEPS[1], '<b>'), /^&lt;b&gt;님이/);
});
test('인트로는 어느 버튼으로 끝내도 동네 고르기로 이어진다', () => {
  const goes = (i) => [...stepHTML(i, '연재').matchAll(/data-step="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(STEPS.map((_, i) => goes(i)), [[], ['next', 'region'], ['next', 'region'], ['region']]); // 이름 단계는 적어야 넘어간다
});
test('제목은 정한 문구 그대로이고, 줄마다 그림으로 넣은 글자가 있다', () => {
  assert.deepEqual(STEPS.map((s) => s.title.join(' ')), ['어떻게 부를까요?', '사진을 찍으면 알려줘요', '내놓는 날을 챙겨요', '우리 동네가 자라요']);
  for (const l of STEPS.flatMap((s) => s.title)) assert.ok(LINES[l]?.[0] * 3 <= 366, l); // 390px 화면에서 줄지 않는 폭
  assert.deepEqual(TITLE.map((l) => [l.text, l.glyphs.length]), [['아름다운', 4], ['세상', 2]]);
});
test('작은 휴대폰에서도 행성 얼굴이 버튼에 가리지 않는다', () => {
  for (const [w, h] of [[320, 568], [360, 640], [375, 667], [390, 844], [430, 932], [420, 1300]]) {
    const l = layout(w, h);
    assert.ok(l.face > l.top && l.face + l.k * 3.2 <= l.h - 43, `${w}×${h}`);
  }
});
