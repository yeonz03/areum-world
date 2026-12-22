// [배출 현황] 홈 [최근 배출기록] 옆 링크로 연다. 배포 주소의 /api/records(Neon 집계)를 보여 준다 (2026-12-18)
import { icon } from '../sprites.js';
import { REGION_KEY, readRegion } from '../schedule.js';
import { statsView } from './view.js';

const app = document.getElementById('app'), live = document.getElementById('live');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mine = readRegion(localStorage.getItem(REGION_KEY));
const state = { gu: mine.state === 'ok' ? mine.gu : null, all: mine.state !== 'ok', days: 7 };

const chip = (on, act, text) => `<button class="chipbtn" aria-pressed="${on}" data-act="${act}">${text}</button>`;
function body(v) {
  if (v === 'loading') return '<p class="empty">불러오는 중…</p>';
  if (!v) return '<p class="empty">기록을 불러오지 못했어요.</p>';
  if (v.empty) return '<p class="empty">아직 배출 기록이 없어요.</p>';
  return `<div class="tiles"><div class="pbox tile"><b>${v.records}건</b><span>배출 기록</span></div><div class="pbox tile"><b>${v.devices}명</b><span>참여한 이웃</span></div></div>
<section class="pbox card" aria-labelledby="h-cat"><h2 id="h-cat">분류별 배출</h2><div class="bars">${v.cats.map((c) => `<span>${esc(c.name)}</span><i style="width:${c.pct}%" title="${esc(c.name)} ${c.n}개"></i><span class="v">${c.n}</span>`).join('')}</div></section>
<section class="pbox card" aria-labelledby="h-top"><h2 id="h-top">많이 버린 품목</h2><ol class="rank">${v.top.map((t, i) => `<li><span class="r">${i + 1}</span>${esc(t.name)}<span class="n">${t.n}건</span></li>`).join('')}</ol></section>`;
}
function draw(v) {
  app.innerHTML = `<header class="top"><a class="iconbtn" href="../" aria-label="홈으로">${icon('back')}</a><h1 tabindex="-1">배출 현황</h1></header>
<main>
  <div class="chips" role="group" aria-label="보기">${state.gu ? chip(!state.all, 'gu', esc(state.gu.name)) : ''}${chip(state.all, 'all', '서울 전체')}${chip(state.days === 7, 'week', '최근 7일')}${chip(!state.days, 'ever', '전체 기간')}</div>
  ${body(v)}
  ${v === 'loading' ? '' : '<a class="btn-big" href="../../town/dist/?view=records">내 배출내역 모두 보기</a>'}
</main>
<nav aria-label="메뉴"><a href="../" aria-current="page">${icon('cam')}홈</a><a href="../../guide/">${icon('book')}가이드</a><a href="../../town/dist/">${icon('house')}우리 동네</a><a href="../../settings/">${icon('gear')}설정</a></nav>`;
}
async function load() {
  const q = new URLSearchParams();
  if (!state.all && state.gu) q.set('region', state.gu.id);
  if (state.days) q.set('days', state.days);
  try {
    const r = await fetch(`/api/records?${q}`);
    if (!r.ok) throw new Error(r.status);
    const v = statsView(await r.json());
    draw(v); live.textContent = v.empty ? '기록 없음' : `배출 기록 ${v.records}건`;
  } catch { draw(null); }
}
document.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (!act) return;
  if (act === 'gu') state.all = false; else if (act === 'all') state.all = true; else if (act === 'week') state.days = 7; else if (act === 'ever') state.days = null;
  load().then(() => document.querySelector(`[data-act="${act}"]`)?.focus());
});
draw('loading');
load();
