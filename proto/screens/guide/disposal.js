// [G3] 수거통과 배출 방법: 품목이나 부품을 골라 버릴 곳(수거통)과 언제 내놓는지, 주의점을 본다. 분해 순서는 G1 입체 도감에서 본다.
// 규칙은 bin-guide.js, 품목은 examples.js. ?i=품목번호&part=부품id 로 바로 열 수 있다.
import { EXAMPLES } from './examples.js';
import { binGuide } from './bin-guide.js';
import { openItem, itemUrl, openedNote, quickGuide, quickCardHTML } from './handoff.js';
import { paintSprites, sayHTML, tagColors } from './sprites.js';
import { REGIONS } from './rules-data.js';
import { findZone, createGuideRegion } from './regions.js';
import { binPlan, todayLine, whenText } from './schedule.js';
import { findItems, sourceOf } from './all-items.js';
import { tabsOf, tabOf } from './catalog-logic.js';
import { icoHTML } from './icons.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let index = 0, partId = null;
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? a : b; };

// 기준 지역: 설정의 기본 지역, 없으면 G4에서 직접 고른 지역 (읽기만 한다)
const where = findZone(REGIONS, createGuideRegion(localStorage, REGIONS).base());
const regionName = (f) => `${f.region.name}${f.region.zones.length > 1 ? ` ${f.zone.name}` : ''}`; // 구 전체가 같으면 구 이름만
// 고른 칩이 옆으로 밀려나 있으면 보이는 자리로 (세로 스크롤은 건드리지 않는다)
function centerChip(nav) {
  const on = nav.querySelector('[aria-pressed="true"]');
  if (on) nav.scrollLeft += on.getBoundingClientRect().left + on.offsetWidth / 2 - nav.getBoundingClientRect().left - nav.clientWidth / 2;
}

function render() {
  const item = EXAMPLES[index];
  const g = binGuide(item, partId);
  partId = g.part?.id ?? null;
  history.replaceState(null, '', itemUrl(index, { part: partId, fromHome: opened.fromHome }));

  document.querySelectorAll('#chips button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.i) === index)));
  centerChip($('chips'));
  $('parts').innerHTML = [`<button class="chipbtn" type="button" data-part="" aria-pressed="${!partId}">품목 전체</button>`,
    ...item.parts.map((p) => `<button class="chipbtn" type="button" data-part="${esc(p.id)}" aria-pressed="${p.id === partId}">${esc(p.name)}</button>`)].join('');

  // 1) 결론 카드: 어디에 + 언제
  const subject = g.part ? g.part.name : item.item;
  $('answer-h').textContent = g.bins.length === 1
    ? `${subject}${josa(subject, '은', '는')} ${g.bins[0]}에 버려요`
    : `${subject}${josa(subject, '은', '는')} ${g.bins.length}곳에 나눠 버려요`;
  const plan = where ? binPlan(where.zone, g.bins, new Date()) : g.bins.map((category) => ({ category }));
  const { text: today, saysTime } = todayLine(plan); // 위 한 줄에 시각이 나오면 통마다 같은 시각을 또 쓰지 않는다
  $('answer-today').textContent = where ? today : '';
  $('answer-today').hidden = !where;
  $('answer-today').classList.toggle('wait', !!where && !plan.some((p) => p.kind && p.offset === 0));
  const tipsOf = (cat) => g.cautions.find((c) => c.category === cat)?.items ?? [];
  $('bins').innerHTML = plan.map((p) => {
    const { bg, fg } = tagColors(p.category);
    const mine = item.parts.filter((s) => g.steps.some((x) => x.id === s.id) && s.category === p.category); // 이 통에 버릴 부품 (위쪽 [부품 고르기]와 같은 순서)
    const when = !where || saysTime ? '' : p.kind
      ? `<span class="when ${p.offset === 0 ? 'now' : ''}">${esc(whenText(p))}</span>`
      : '<span class="when">요일 정보 없음</span>';
    const tips = tipsOf(p.category); // 통마다 같은 주의점은 아래에 참고로 적는다
    return `<li class="answer-bin">
      <div class="bin-head"><span class="bin-name" style="background:${bg};color:${fg}">${esc(p.category)}</span>${when}</div>
      <ul class="part-list">${mine.map((s) => `<li><img src="parts/${item.img}-${esc(s.id)}.png" width="96" height="96" alt=""><p><b>${esc(s.name)}</b>${esc(s.howTo)}</p></li>`).join('')}</ul>
      ${tips.length ? `<p class="bin-note"><b>${esc(p.category)} 버릴 때 참고</b>${tips.map(esc).join(' ')}</p>` : ''}
    </li>`;
  }).join('');
  $('answer-region').innerHTML = where
    ? `<span>${esc(regionName(where))} 기준</span><a class="linkbtn" href="rules.html">지역 규칙 보기</a>`
    : '<span>우리 동네를 고르면 언제 내놓을 수 있는지도 알려 줘요.</span><a class="linkbtn" href="rules.html">지역 고르기</a>';

  // 2) 부품을 골랐으면 그 통 친구가 한마디
  $('quip').innerHTML = partId && g.part.quip ? sayHTML(g.part.category, g.part.quip, esc) : '';
  $('quip').hidden = !$('quip').innerHTML;

  backTo(tabOf(EXAMPLES, index));
  $('to-book').href = `catalog.html${itemUrl(index, { fromHome: opened.fromHome })}`;
}

// 위쪽 뒤로: 보던 품목의 분류 선반으로 (도감에 없는 분류면 첫 선반)
const TAB_NAMES = tabsOf(EXAMPLES).map((t) => t.category);
const backTo = (cat) => { $('top-back').href = TAB_NAMES.includes(cat) ? `catalog.html?tab=${encodeURIComponent(cat)}` : 'index.html'; };

// 이름으로 찾기: 도감 품목 + 홈 품목 (all-items.js)
const SHOW = 8;
let hits = [];
function showFound() {
  const q = $('find').value.trim();
  hits = findItems(q, EXAMPLES);
  $('found').innerHTML = !q ? '' : hits.length
    ? `<ul class="find-list pbox">${hits.slice(0, SHOW).map((h) => `<li><a href="${esc(h.url)}"><span class="nm">${esc(h.name)}${h.material ? ` <span class="muted">${esc(h.material)}</span>` : ''}</span><span class="to">${esc(h.bin)}</span>${icoHTML('next')}</a></li>`).join('')}</ul>${hits.length > SHOW ? `<p class="caption find-more">${hits.length - SHOW}개 더 있어요. 이름을 더 적어 보세요.</p>` : ''}`
    : '<div class="card pbox find-none"><p>찾는 품목이 없어요. 다른 이름으로 찾거나 사진으로 알아보세요.</p><a class="linkbtn" href="../home/">사진으로 판별하기</a></div>';
  $('found-say').textContent = !q ? '' : hits.length ? `품목 ${hits.length}개` : '찾는 품목이 없어요.';
}
$('find').addEventListener('input', showFound);
$('find').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && hits.length) location.href = hits[0].url; });

$('chips').innerHTML = EXAMPLES.map((e, i) => `<button class="chipbtn" type="button" data-i="${i}">${esc(e.item)}</button>`).join('');
$('chips').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { index = Number(b.dataset.i); partId = null; showItem(); render(); } });
$('parts').addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (b) { partId = b.dataset.part || null; render(); } });

// 홈에서 판별·검색한 품목이 있으면 그 품목부터 (G3, PRD 6장)
const opened = openItem(new URLSearchParams(location.search), EXAMPLES);
index = opened.index;
partId = opened.part;
// 가이드에 없는 품목: "없어요"로 끝내지 않고, 홈이 넘긴 수거통·버리는 법·주의점으로 간단 카드를 보여 준다.
// 품목 칩을 누르면 그 품목의 원래 화면으로 바뀐다.
const itemOnly = () => document.querySelectorAll('[data-item-only]');
function showItem() {
  itemOnly().forEach((el) => { el.hidden = false; });
  $('opened').innerHTML = opened.missing ? (opened.fromHome ? '<a class="linkbtn" href="../home/">홈으로 돌아가기</a>' : '') : openedNote(opened, EXAMPLES[index].item, esc);
  $('opened').classList.remove('quick-card');
  $('opened').hidden = !$('opened').innerHTML;
}
if (opened.missing) {
  itemOnly().forEach((el) => { el.hidden = true; });
  const g = quickGuide(opened);
  const plan = where && g.category ? binPlan(where.zone, [g.category], new Date()) : [];
  $('opened').innerHTML = quickCardHTML(g, { fromHome: opened.fromHome, today: todayLine(plan).text, wait: !plan.some((p) => p.kind && p.offset === 0), source: sourceOf(g.item, g.bin) }, esc);
  backTo(g.category);
  $('opened').classList.add('quick-card');
  $('opened').hidden = false;
  paintSprites($('opened'));
} else {
  $('opened').innerHTML = openedNote(opened, EXAMPLES[index].item, esc);
  $('opened').hidden = !$('opened').innerHTML;
  render();
}
document.fonts?.ready.then(() => centerChip($('chips'))); // 글꼴이 늦게 들어와 칩 너비가 바뀌면 다시 맞춘다
