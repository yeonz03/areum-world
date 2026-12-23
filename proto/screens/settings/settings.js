// [AW-04 설정] 내 정보(이름) · S1 우리 동네 선택 · S2 배출 알림 · 우리 건물 규칙 · 데이터 출처 · 개인정보 안내. 디자인과 자료는 홈 것을 그대로 쓴다 (README 참고)
import { icon, logo } from '../home/sprites.js';
import { REGIONS, REGION_KEY, readRegion, searchZones } from '../home/schedule.js';
import { readProfile, dots, NAME_MAX } from './profile.js';
import { PICTURE_KEY, PICTURES, readPicture, writePicture } from './pictures.js';
import { claim, register, needsClaim, MESSAGES } from './nickname.js';
import { readAlarm, writeAlarm, askPermission, startAlarm } from './alarm.js';
import { BUILDING_KEY, LIMITS, readBuilding, writeBuilding, setBuildingOn, removeBuilding, buildingSummary, clearAw, recordIds } from './building.js';
import { removeAll, flush, OUTBOX_KEY, SHOT_KEY, shotAllowed } from '../home/sync.js';

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app'), sheetEl = $('#sheet'), toastEl = $('#toast'), liveEl = $('#live');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const region = () => readRegion(localStorage.getItem(REGION_KEY));
// 연필 (홈 아이콘과 같은 도트 격자, 글자색을 따라간다)
const PEN = ['......oo..', '.....o..o.', '....oooo..', '...o..o...', '..o..o....', '.o..o.....', 'o..o......', 'ooo.......'];
const pen = () => `<span class="ico ico-pen">${dots(PEN, { o: 'currentColor' })}</span>`;
// 자물쇠 (개인정보 안내). 연필과 같은 10×8 도트
const LOCK = ['...oooo...', '..o....o..', '..o....o..', 'oooooooooo', 'o........o', 'o...oo...o', 'o........o', 'oooooooooo'];
const lock = () => `<span class="ico ico-lock">${dots(LOCK, { o: 'currentColor' })}</span>`;

let toastTimer;
function toast(text) {
  clearTimeout(toastTimer);
  toastEl.textContent = text; toastEl.hidden = false;
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
}
const say = (text) => { liveEl.textContent = text; };

function draw(focus) {
  const { name } = readProfile(), r = region(), a = readAlarm(), b = readBuilding();
  app.innerHTML = `<header class="top home"><span class="logo spr" aria-hidden="true">${logo()}</span><h1 tabindex="-1">설정</h1></header>
<main>
  <section class="pbox me" aria-label="내 정보"><span class="av">${readPicture().art()}</span><p class="name"><b>${esc(name)}</b><button class="iconbtn" data-act="name" aria-label="프로필 수정">${pen()}</button></p><p class="guest">로그인 없이 이 기기에서 쓰는 중이에요</p></section>
  <section class="pbox rows" aria-label="동네와 알림">
    <button class="row" data-act="region">${icon('pin')}우리 동네<span class="val">${r.state === 'ok' ? esc(r.label) : '동네 선택'}</span>${icon('next')}</button>
    <div class="row">${icon('clock')}<span id="al">배출 알림</span><button class="sw" role="switch" aria-checked="${a.on}" aria-labelledby="al" data-act="alarm"></button></div>
    ${a.on ? `<label class="row"><span class="pad"></span>알림 시각<input type="time" id="at" value="${a.time}" required></label>` : ''}
  </section>
  <section class="pbox rows" aria-labelledby="bt">
    <button class="row" data-act="building">${icon('house')}<span id="bt">우리 건물 규칙</span><span class="val">${b ? esc(b.name) : '등록 안 함'}</span>${icon('next')}</button>
    ${b ? `<p class="note">${esc(buildingSummary(b))}</p>
    <div class="row"><span class="pad"></span><span id="bo">판별 결과에 건물 규칙 적용</span><button class="sw" role="switch" aria-checked="${b.on}" aria-labelledby="bo" data-act="building-on"></button></div>`
    : '<p class="note">아파트·오피스텔처럼 건물에서 따로 정한 분리수거장과 시간이 있으면 등록해 두세요. 없으면 우리 동네 기준으로 안내해요.</p>'}
  </section>
  <section class="pbox rows" aria-label="안내">
    <button class="row" data-act="sources">${icon('book')}안내 정보는 어디서 오나요?<span class="val"></span>${icon('next')}</button>
    <button class="row" data-act="privacy">${lock()}내 정보는 이렇게 다뤄요<span class="val"></span>${icon('next')}</button>
    <div class="row">${icon('cam')}<span id="sh">사진 수집 동의</span><button class="sw" role="switch" aria-checked="${shotAllowed()}" aria-labelledby="sh" aria-describedby="shn" data-act="shot"></button></div>
    <p class="note" id="shn">[틀려요]로 고친 물건만 사진에서 잘라 저장하고, AI 판별을 개선하는 데 써요.</p>
  </section>
</main>
<nav aria-label="메뉴"><a href="../home/">${icon('cam')}홈</a><a href="../guide/">${icon('book')}가이드</a><a href="../town/dist/">${icon('house')}우리 동네</a><span aria-current="page">${icon('gear')}설정</span></nav>`;
  if (focus) $(focus)?.focus();
}

/* ---------- 창 (홈과 같은 시트) ---------- */
let opener = null;
function openSheet(title, body) {
  if (sheetEl.hidden) opener = document.activeElement?.dataset.act;
  sheetEl.innerHTML = `<div class="scrim" data-act="sheet-close"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="st"><div class="h"><h2 id="st" tabindex="-1">${title}</h2><button class="iconbtn" data-act="sheet-close" aria-label="닫기">${icon('close')}</button></div>${body}</section></div>`;
  sheetEl.hidden = false; app.inert = true; document.body.style.overflow = 'hidden';
  $('#st').focus();
}
function closeSheet(refocus = true) {
  if (sheetEl.hidden) return;
  sheetEl.hidden = true; sheetEl.innerHTML = ''; app.inert = false; document.body.style.overflow = '';
  if (refocus && opener) $(`[data-act="${opener}"]`)?.focus();
}

/* ---------- 프로필 (그림 · 별명) ---------- */
function nameSheet() {
  const { name } = readProfile(), now = readPicture().id;
  openSheet('프로필 수정', `<form id="nf"><fieldset class="pics"><legend class="sr-only">그림</legend>${PICTURES.map(({ id, label, art }) => `<label><input class="sr-only" type="radio" name="pic" value="${id}"${id === now ? ' checked' : ''}><span class="sr-only">${label}</span>${art()}</label>`).join('')}</fieldset><label class="field"><span class="sr-only">별명</span><input id="nm" name="name" maxlength="${NAME_MAX}" autocomplete="nickname" enterkeyhint="done" value="${esc(name)}" aria-describedby="nt"></label><p class="why" id="nt" role="status"></p><button class="btn-big" type="submit">저장</button></form>`);
}
async function saveName(e) {
  e.preventDefault();
  const form = e.target, input = form.elements.name, button = form.querySelector('button');
  if (button.disabled) return;
  // 그림은 별명이 겹치거나 인터넷이 끊겨도 바로 저장한다
  try { writePicture(localStorage, form.elements.pic.value); } catch { toast('이 기기에 저장하지 못했어요.'); return; }
  draw();
  button.disabled = input.readOnly = true;
  const result = needsClaim(input.value) ? await claim(input.value) : 'ok';
  button.disabled = input.readOnly = false;
  if (MESSAGES[result]) { if (form.isConnected) { $('#nt').textContent = MESSAGES[result]; input.focus(); } return; }
  if (form.isConnected) closeSheet(false); // 기다리는 동안 다른 창을 열었으면 그 창은 닫지 않는다
  if (sheetEl.hidden) draw('[data-act="name"]');
  if (result === 'later') toast('이 기기에 저장했어요. 겹치는 별명인지는 인터넷이 연결되면 확인할게요'); else say('프로필을 저장했어요');
}

/* ---------- 우리 동네 (S1) ---------- */
let alarmAfterRegion = false; // 동네 없이 알림을 켜려 했으면 동네를 고른 뒤 이어서 켠다
const guHTML = () => `<div class="gus">${REGIONS.map((g) => `<button class="btn" data-gu="${g.id}">${g.name}</button>`).join('')}</div>`;
const zoneRows = (list) => `<ul class="list">${list.map(({ gu, zone, full }) => `<li><button data-zone="${esc(zone.id)}"><b>${full ? `${gu.name} ` : ''}${zone.name}</b>${icon('next')}</button></li>`).join('')}</ul>`;
function regionSheet() {
  openSheet('우리 동네 선택', `<label class="field">${icon('search')}<span class="sr-only">동 이름</span><input id="rq" name="region" type="search" autocomplete="off" enterkeyhint="search" placeholder="동 이름으로 찾기 (예: 장안1동)"></label><div id="rlist">${guHTML()}</div>`);
}
function pickGu(id) {
  const gu = REGIONS.find((g) => g.id === id);
  if (gu.zones.length === 1) { pickZone(gu.zones[0].id); return; }
  $('#rlist').innerHTML = `<button class="link back-gu" data-act="gus">${icon('back')}${gu.name}</button>${zoneRows(gu.zones.map((zone) => ({ gu, zone })))}`;
  $('.sheet').scrollTo(0, 0);
  $('#rlist [data-zone]').focus({ preventScroll: true });
}
function findRegion(q) {
  const list = searchZones(q);
  $('#rlist').innerHTML = !q.trim() ? guHTML() : list.length ? zoneRows(list.slice(0, 30).map((x) => ({ ...x, full: true }))) : '<p class="empty">찾는 동네가 없어요. 구를 골라 주세요.</p>' + guHTML();
  say(!q.trim() ? '' : list.length ? `동네 ${list.length}곳` : '찾는 동네가 없어요.');
}
function pickZone(id) {
  localStorage.setItem(REGION_KEY, id);
  closeSheet(false); draw('[data-act="region"]');
  toast(`우리 동네: ${region().label}`);
  if (alarmAfterRegion) { alarmAfterRegion = false; toggleAlarm(); }
}

/* ---------- 우리 건물 규칙 ---------- */
function buildingSheet() {
  const b = readBuilding() ?? {};
  const v = (k) => esc(b[k] ?? '');
  openSheet(b.name ? '우리 건물 규칙 수정' : '우리 건물 규칙 등록', `<p class="tip">건물에서 안내한 분리수거장 위치와 시간을 적어 주세요. 이 기기에만 저장돼요.</p>
<form id="bf" class="bform">
  <label>건물 이름<span class="field"><input name="name" maxlength="${LIMITS.name}" value="${v('name')}" placeholder="예: 봉천동 ○○오피스텔" required></span></label>
  <label>분리수거장 위치<span class="field"><input name="place" maxlength="${LIMITS.place}" value="${v('place')}" placeholder="예: 지하 1층 분리수거장"></span></label>
  <label>음식물 수거기 위치 (있으면)<span class="field"><input name="food" maxlength="${LIMITS.food}" value="${v('food')}" placeholder="예: 1층 후문 RFID 수거기"></span></label>
  <div class="times"><label>배출 시작<span class="field"><input type="time" name="from" value="${v('from')}"></span></label><label>배출 끝<span class="field"><input type="time" name="to" value="${v('to')}"></span></label></div>
  <label>메모<span class="field"><input name="memo" maxlength="${LIMITS.memo}" value="${v('memo')}" placeholder="예: 스티로폼은 토요일만"></span></label>
  <button class="btn-big" type="submit">저장</button>
  ${b.name ? '<button class="link" type="button" data-act="building-del">건물 규칙 지우기</button>' : ''}
</form>`);
}
function saveBuilding(e) {
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target));
  if (!writeBuilding(localStorage, fd, readBuilding()?.on ?? true)) { toast('건물 이름을 적어 주세요'); e.target.name.focus(); return; }
  closeSheet(false); draw('[data-act="building"]'); toast('건물 규칙을 저장했어요');
}
function deleteBuilding() {
  removeBuilding(localStorage);
  closeSheet(false); draw('[data-act="building"]'); toast('건물 규칙을 지웠어요');
}
function toggleBuilding() {
  const b = readBuilding();
  if (!b) return;
  setBuildingOn(localStorage, !b.on); draw('[data-act="building-on"]');
}

/* ---------- 안내 정보 출처 ---------- */
function sourcesSheet() {
  const r = region();
  const gu = r.state === 'ok' ? r.gu : null;
  const link = (s) => s?.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s?.name ?? '');
  openSheet('안내 정보는 어디서 오나요?', `<dl class="src">
  <dt>배출 요일·시간·장소</dt><dd>서울 25개 구청 누리집의 공식 안내를 2026년 12월 17일에 확인해 옮겼어요.${gu ? `<br>${esc(gu.name)}: ${link(gu.source)}` : '<br>우리 동네를 고르면 그 구의 안내 링크가 보여요.'}</dd>
  <dt>품목별 분리배출 방법</dt><dd>서울시 분리배출 기준과 안내 자료예요. 품목마다 결과 카드 아래에 출처가 적혀 있어요.</dd>
  <dt>사진 품목 판별</dt><dd>Google Gemini API가 물건과 재질을 제안해요. 판별 결과는 참고용이에요.</dd>
  <dt>주변 수거함</dt><dd>공공데이터포털 표준데이터예요. 실제 위치·운영과 다를 수 있어요.</dd>
  <dt>우리 동네 지도</dt><dd>OpenFreeMap · OpenStreetMap 기여자(ODbL) · MapLibre<br>걸어가는 길: FOSSGIS</dd>
</dl><p class="note">자료가 실제와 다르면 구청 안내가 우선이에요.</p>`);
}

/* ---------- 개인정보 안내 · 사진 수집 동의 · 이 기기 데이터 지우기 ---------- */
function toggleShot() {
  localStorage.setItem(SHOT_KEY, shotAllowed() ? 'off' : 'on');
  draw('[data-act=shot]');
}
function privacySheet() {
  openSheet('내 정보는 이렇게 다뤄요', `<ul class="plist">
  <li>별명, 우리 동네, 배출 알림, 건물 규칙, 배출 기록은 이 브라우저에 저장돼요. 별명은 서버에도 저장돼요. 로그인은 없어요.</li>
  <li>배출 완료를 누르면 모두의 배출 현황을 위해 무작위 기기 번호, 동네, 품목 이름·분류, 판별 결과에 누른 맞아요·틀려요를 서버로 보내요.</li>
  <li>틀려요로 고친 물건은 AI를 개선하려고 처음 판별한 품목도 서버에 저장해요. 설정에서 사진 수집에 동의했을 때만 그 물건만 자른 사진도 함께 저장해요.</li>
  <li>사진으로 판별할 때만 사진을 서버를 거쳐 Google Gemini API로 보내요. 찍은 사진 전체는 이 앱의 서버에 저장하지 않아요.</li>
  <li>우리 동네에서 수거함까지 걸어가는 길을 볼 때만 내 위치를 외부 길찾기 서비스(FOSSGIS)로 보내요. 측정한 위치는 저장하지 않아요.</li>
</ul><button class="btn wipe" type="button" data-act="wipe">이 기기의 데이터 지우기</button>`);
}
function wipeSheet() {
  openSheet('이 기기의 데이터를 지울까요?', `<p class="tip">별명, 우리 동네, 배출 알림, 건물 규칙, 배출 기록, 우리 동네 화면 기록을 모두 지워요. 서버에 저장한 별명과 배출 기록도 함께 지워요. 되돌릴 수 없어요.</p>
<div class="two"><button class="btn" type="button" data-act="sheet-close">취소</button><button class="ok" type="button" data-act="wipe-go">지우기</button></div>`);
}
function wipe() {
  const removing = removeAll(recordIds(localStorage)); // 기기 번호(aw.device)를 지우기 전에 보낸다
  const n = clearAw(localStorage, [OUTBOX_KEY]);
  try { for (let i = sessionStorage.length - 1; i >= 0; i -= 1) { const k = sessionStorage.key(i); if (k?.startsWith('aw.')) sessionStorage.removeItem(k); } } catch {}
  try { indexedDB.deleteDatabase('areum_v3_db'); } catch {} // 우리 동네 화면 기록
  closeSheet(false); draw('h1'); toast(n ? '이 기기의 데이터를 지웠어요' : '지울 데이터가 없어요');
  // 인터넷이 끊겨 서버 기록을 못 지웠으면 알려 주고, 다시 연결되면 이어서 지운다
  removing.then((left) => { if (left) toast('이 기기에서는 지웠어요. 서버 기록은 인터넷이 연결되면 지울게요'); else localStorage.removeItem(OUTBOX_KEY); });
}

/* ---------- 배출 알림 (S2) ---------- */
async function toggleAlarm() {
  const a = readAlarm();
  if (a.on) { writeAlarm(localStorage, { ...a, on: false }); draw('[data-act="alarm"]'); return; }
  if (region().state !== 'ok') { alarmAfterRegion = true; toast('동네를 먼저 골라 주세요'); regionSheet(); return; }
  const p = await askPermission();
  if (p !== 'granted') { toast(p === 'unsupported' ? '이 브라우저는 알림을 못 보내요' : '브라우저에서 알림이 막혀 있어요'); return; }
  writeAlarm(localStorage, { ...a, on: true }); draw('[data-act="alarm"]');
}
function saveTime(input) {
  if (!input.value) return; // 지운 채로 두면 이전 시각을 그대로 둔다
  writeAlarm(localStorage, { on: true, time: input.value });
}

/* ---------- 이벤트 ---------- */
const ACTS = {
  name: nameSheet, region: regionSheet, alarm: toggleAlarm, gus: () => findRegion(''), 'sheet-close': () => closeSheet(),
  building: buildingSheet, 'building-on': toggleBuilding, shot: toggleShot, 'building-del': deleteBuilding,
  sources: sourcesSheet, privacy: privacySheet, wipe: wipeSheet, 'wipe-go': wipe,
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act], [data-gu], [data-zone]');
  if (!el) return;
  if (el.dataset.gu) return pickGu(el.dataset.gu);
  if (el.dataset.zone) return pickZone(el.dataset.zone);
  if (el.classList.contains('scrim') && e.target !== el) return; // 창 안을 눌렀을 때는 닫지 않는다
  if (el.dataset.act === 'sheet-close') alarmAfterRegion = false;
  ACTS[el.dataset.act]?.();
});
document.addEventListener('submit', (e) => { if (e.target.id === 'nf') saveName(e); if (e.target.id === 'bf') saveBuilding(e); });
document.addEventListener('input', (e) => { if (e.target.id === 'rq') findRegion(e.target.value); if (e.target.id === 'nm') $('#nt').textContent = ''; });
document.addEventListener('change', (e) => { if (e.target.id === 'at') saveTime(e.target); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { alarmAfterRegion = false; closeSheet(); } });
// 다른 창(홈)에서 동네를 바꾸면 따라 바꾼다
addEventListener('storage', (e) => { if ([REGION_KEY, 'aw.profile', PICTURE_KEY, 'aw.alarm', BUILDING_KEY, SHOT_KEY, null].includes(e.key) && sheetEl.hidden) draw(); });

draw();
startAlarm();
// 서버에서 못 지운 기록이 있으면 이어서 지우고, 등록하지 못한 별명을 등록한다
const registerName = () => flush().then(() => register()).then((r) => { if (r === 'taken') toast(`${MESSAGES.taken}. 다른 별명으로 바꿔 주세요`); });
registerName();
addEventListener('online', registerName);
