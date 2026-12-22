// [G4] 공식 규칙과 기준일: 기준 지역(설정의 기본 지역, 없으면 직접 고른 지역)의 규칙을 보여 준다.
// 데이터는 rules-data.js → seoul-data.js (서울 구청 안내), 보기·저장 규칙은 regions.js.
// 기본 지역과 알림은 설정(S1·S2) 화면의 값이라 여기서는 읽기만 한다.
import { REGIONS } from './rules-data.js';
import { zoneRules, findZone, createGuideRegion } from './regions.js';
import { paintSprites, binSvgKey } from './sprites.js';
import { weekGrid } from './schedule.js';
import { tabAfterKey } from './tabs.js';
import { splitPlace, dayCells } from './rule-card.js';
import { icoHTML } from './icons.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const g = createGuideRegion(localStorage, REGIONS);
const LABEL = { place: '배출 장소', days: '요일', time: '시간', exceptions: '예외' };
const dateKo = (d) => { const [y, m, day] = d.split('-').map(Number); return `${y}년 ${m}월 ${day}일`; };
const full = (f) => (f ? `${f.region.name} ${f.region.zones.length > 1 ? f.zone.name : ''}`.trim() : '');

// 화면에서 고른 지역(관리구역을 아직 안 골랐거나 자료가 없는 지역 포함)
let picked = findZone(REGIONS, g.base())?.region.id ?? '';

function regionOptions(sel, current) {
  sel.innerHTML = '<option value="">지역을 골라 주세요</option>' + REGIONS
    .map((r) => `<option value="${r.id}" ${r.id === current ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
}
function zoneOptions(wrap, sel, regionId, zoneId) {
  const r = REGIONS.find((x) => x.id === regionId);
  const zones = r?.zones ?? [];
  wrap.hidden = !r || r.zones.length < 2;
  sel.innerHTML = `<option value="">관리구역을 골라 주세요</option>` + zones.map((z) => `<option value="${z.id}" ${z.id === zoneId ? 'selected' : ''}>${esc(z.name)}</option>`).join('');
}
const UNKNOWN = '<span class="muted">구청 안내에서 확인하지 못했어요</span>';
// 규칙 한 줄: 장소는 어디에·담는 법으로, 요일은 7칸으로, 시간은 굵게 (rule-card.js)
const FIELD = {
  place: (v) => { const { place, how } = splitPlace(v); return `<b>${esc(place)}</b>${how ? `<span class="how">${esc(how)}</span>` : ''}`; },
  days: (v) => `<span class="sr-only">${esc(v)}</span><span class="days" aria-hidden="true">${dayCells(v).map((d) => `<i${d.on ? ' class="on"' : ''}>${d.day}</i>`).join('')}</span>`,
  time: (v) => `<b>${esc(v)}</b>`,
};
const fieldsHTML = ({ exceptions, ...rows }) => `
  <dl class="facts">${Object.entries(rows).map(([f, v]) => `<dt>${LABEL[f]}</dt><dd>${v === null ? UNKNOWN : FIELD[f](v)}</dd>`).join('')}</dl>
  <div class="except"><b>${LABEL.exceptions}</b>${exceptions === null ? `<p>${UNKNOWN}</p>` : exceptions.length ? exceptions.map((x) => `<p>${esc(x)}</p>`).join('') : '<p>없음</p>'}</div>`;
const noData = (regionId) => { const r = REGIONS.find((x) => x.id === regionId); return r && !r.zones.length ? r : null; };

function render() {
  const home = findZone(REGIONS, g.home());
  const base = findZone(REGIONS, g.base());

  // 기준 지역: 설정의 기본 지역이 있으면 그것, 없으면 [우리 동네 선택] 안내와 직접 고르기 (PRD 5장)
  // 기본 지역은 홈 머리와 같은 모양으로 제목 오른쪽에 두고, 누르면 설정에서 바꾼다
  $('base-home').hidden = !home;
  if (home) {
    $('base-home').innerHTML = `${icoHTML('pin')}<span>${esc(full(home))}</span>`;
    $('base-home').setAttribute('aria-label', `기본 지역 ${full(home)}, 설정에서 바꾸기`);
  }
  $('base-none').innerHTML = home ? '' : `<p class="muted">기본 지역이 아직 없어요. 아래에서 지역을 골라 규칙을 먼저 볼 수 있어요.</p><a class="ok as-btn" href="../settings/">우리 동네 선택</a>`;
  $('base-pick').hidden = !!home;
  if (!home) {
    regionOptions($('base-region'), picked);
    zoneOptions($('base-zone-wrap'), $('base-zone'), picked, base?.zone.id);
  }

  // 자료 없는 지역: 이전 규칙을 지우고 다시 고르게 안내 (PRD 5장)
  const missing = !home && noData(picked);
  $('nodata').hidden = !missing;
  if (missing) $('nodata').innerHTML = `<b>${esc(missing.name)}</b>의 배출 요일은 아직 확인하지 못했어요.`
    + (missing.source?.url ? ` <a class="textlink" href="${esc(missing.source.url)}" target="_blank" rel="noopener">${esc(missing.name)}청 누리집에서 보기</a>` : ' 다른 지역을 골라 주세요.');
  const showBase = base && !missing;

  $('rules').hidden = !showBase;
  if (showBase) showRules(zoneRules(base.zone));

  // 주간 달력 (기준 지역)
  $('week-box').hidden = !showBase;
  if (showBase) $('week').innerHTML = weekHTML(weekGrid(base.zone, new Date()));

  const shown = showBase ? [base.region] : [];
  $('src-box').hidden = !shown.length;
  $('sources').innerHTML = shown.map((r) => `
    <dt>출처</dt>
    <dd>${r.source.url ? `<a class="srcline" href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.name)}</a>` : esc(r.source.name)}</dd>
    <dt>확인일</dt>
    <dd>${r.asOf ? dateKo(r.asOf) : '없음'}${r.sample ? ' · 시연용 예시' : ''}</dd>`).join('');
}

// 종류 표시: 분류 색은 쓰레기통 그림에만 쓰고(디자인 가이드 2장), 달력 칸은 초록 점 하나로 같게 그린다
const KIND_BIN = { recycle: 'plastic', pet: 'pet', vinyl: 'vinyl', general: 'general', food: 'food' };
function weekHTML({ days, rows }) {
  return `<table class="week">
    <thead><tr><th scope="col"><span class="sr-only">배출 종류</span></th>
      ${days.map((d, i) => `<th scope="col" class="${i === 0 ? 'today' : ''}"><span class="wd">${d.label}</span><span class="dt">${d.date}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <th scope="row"><span class="kname"><span class="spr kbin" aria-hidden="true">${binSvgKey(KIND_BIN[r.kind])}</span>${esc(r.name)}</span>
        <span class="kfrom">${r.missing ? '안내 없음' : r.anytime ? '언제든' : `${esc(r.from)}~`}</span></th>
      ${r.cells.map((on, i) => `<td class="${i === 0 ? 'today' : ''}">${on ? `<span class="dot" aria-hidden="true"></span><span class="sr-only">${days[i].label} 내놓는 날</span>` : ''}</td>`).join('')}
    </tr>`).join('')}</tbody></table>`;
}

// 종류별 규칙: 다섯 종류를 늘어놓지 않고 알약 탭으로 하나씩 보여 준다
let shownKind = 'recycle'; // 지역을 바꿔도 보던 종류를 그대로 보여 준다
function showRules(rules) {
  $('rules').innerHTML = `
    <div class="pills fit" role="tablist" aria-label="배출 종류">${rules.map(({ kind }) => `<button class="pill" type="button" role="tab" id="tab-${kind.id}" aria-controls="rule-${kind.id}">${esc(kind.short)}</button>`).join('')}</div>
    <div class="card pbox rule-stack">${rules.map(({ kind, fields }) => `
      <div class="rule" role="tabpanel" id="rule-${kind.id}" aria-labelledby="tab-${kind.id}" tabindex="0">
        <h3>${esc(kind.name)}${kind.note ? ` <span class="caption">${esc(kind.note)}</span>` : ''}</h3>
        ${fieldsHTML(fields)}
      </div>`).join('')}</div>`;
  const tabs = rules.map(({ kind }) => $(`tab-${kind.id}`));
  const open = (at) => {
    shownKind = rules[at].kind.id;
    rules.forEach(({ kind }, i) => {
      tabs[i].setAttribute('aria-selected', i === at);
      tabs[i].tabIndex = i === at ? 0 : -1;
      $(`rule-${kind.id}`).classList.toggle('on', i === at);
    });
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => open(i));
    tab.addEventListener('keydown', (e) => {
      const to = tabAfterKey(e.key, i, tabs.length);
      if (to === null) return;
      e.preventDefault();
      open(to);
      tabs[to].focus();
    });
  });
  open(rules.findIndex(({ kind }) => kind.id === shownKind));
}

function pickRegion(regionId) {
  picked = regionId;
  const r = REGIONS.find((x) => x.id === regionId);
  g.setView(r && r.zones.length === 1 ? r.zones[0].id : null); // 관리구역이 하나면 바로 그 구역
  render();
}
$('base-region').addEventListener('change', (e) => pickRegion(e.target.value));
$('base-zone').addEventListener('change', (e) => { g.setView(e.target.value || null); render(); });
render();
