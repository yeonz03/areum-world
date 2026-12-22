// [G1] 입체 도감 (예전 G1 도감 + G2 분리 연습): 분류 탭 → 3D 선반 → 물건을 누르면 실제처럼 분해하는 모습을 차례로 보여 준다.
// 순서 규칙은 catalog-logic.js, 3D와 동작은 scene-mesh.js, 품목은 examples.js. 언제·어디에 내놓나는 G3(disposal.html).
import { createMeshViewer } from './scene-mesh.js';
import { EXAMPLES } from './examples.js';
import { tabsOf, tabOf, stepsOf, startIndex } from './catalog-logic.js';
import { paintSprites, sayHTML, tagHTML } from './sprites.js';
import { icoHTML } from './icons.js';
import { openItem, itemUrl, openedNote } from './handoff.js';

paintSprites();
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PAUSE_BETWEEN = 600; // 단계 사이 쉬는 시간

const TABS = tabsOf(EXAMPLES);
const canvas = document.createElement('canvas');
canvas.className = 'viewer-canvas';
canvas.setAttribute('aria-label', '3D 모델. 드래그하면 돌아가요.');
const overlay = document.createElement('div');
overlay.className = 'overlay';
$('stage').append(canvas, overlay);
const viewer = createMeshViewer(canvas, overlay);

let tab = null, index = null, steps = [], done = 0, playing = -1;
let gen = 0, paused = false, resume = null; // gen: 다른 탭·물건으로 바뀌면 이전 재생을 버린다

function url(q) {
  const p = new URLSearchParams(q);
  if (opened.fromHome) p.set('from', 'home');
  history.replaceState(null, '', `?${p}`);
}

function renderTabs() {
  $('tabs').innerHTML = TABS.map((t) => `<button class="chipbtn" type="button" role="tab" data-tab="${esc(t.category)}" aria-selected="${t.category === tab}" aria-pressed="${t.category === tab}">${esc(t.category)}</button>`).join('');
  // 고른 분류가 옆으로 밀려나 있으면 보이는 자리로 (세로 스크롤은 건드리지 않는다)
  const nav = $('tabs'), on = nav.querySelector('[aria-pressed="true"]');
  if (on) nav.scrollLeft += on.getBoundingClientRect().left + on.offsetWidth / 2 - nav.getBoundingClientRect().left - nav.clientWidth / 2;
}


function showTab(cat) {
  gen++; wake();
  tab = cat; index = null; steps = []; done = 0; playing = -1;
  renderTabs();
  const list = TABS.find((t) => t.category === cat).items;
  viewer.showShelf(list.map((i) => ({ item: EXAMPLES[i], index: i })));
  url({ tab: cat });
  $('summary').textContent = `${cat}에 버리는 물건`;
  $('hint').textContent = '물건을 누르거나 돌려 보세요';
  $('playbar').hidden = $('stepbox').hidden = $('to-disposal').hidden = true;
  $('info').innerHTML = ''; $('info').hidden = true; // 물건 이름은 그림 위 이름표에 이미 있다
}

async function openThing(i, from = 0) {
  const my = ++gen; wake();
  index = i; tab = tabOf(EXAMPLES, i); paused = false;
  const item = EXAMPLES[i];
  steps = stepsOf(item); done = 0; playing = -1;
  renderTabs();
  url({ i: String(i) });
  viewer.showItem(item);
  $('summary').textContent = item.summary;
  $('hint').textContent = '';
  $('playbar').hidden = $('stepbox').hidden = $('to-disposal').hidden = false;
  $('to-disposal').href = $('menu-disposal').href = `disposal.html${itemUrl(i, { fromHome: opened.fromHome })}`;
  // 홈에서 고른 부품이 있으면 그 앞 단계는 바로 끝낸 상태로 둔다
  for (; done < from; done++) await viewer.play(steps[done], { instant: true });
  if (my !== gen) return;
  render();
  run(my);
}

function wake() { if (resume) { const r = resume; resume = null; r(); } }

async function run(my) {
  while (done < steps.length) {
    if (my !== gen) return;
    if (paused) { await new Promise((r) => { resume = r; }); continue; }
    playing = done; render();
    await viewer.play(steps[done]);
    if (my !== gen) return;
    done++; playing = -1; render();
    if (done < steps.length) await sleep(PAUSE_BETWEEN);
  }
}

function stepCard(s) {
  const tag = s.category ? tagHTML(s.category, esc) : '';
  const keep = s.action === 'keep' ? '<p class="note">떼지 않고 그대로 두었다가 몸통과 함께 버려요.</p>' : '';
  return `<p class="caption">${s.no} / ${steps.length}단계</p>
    <h3>${esc(s.name)} ${tag}</h3>
    ${s.quip && s.category ? sayHTML(s.category, s.quip, esc) : ''}
    <dl>${s.material ? `<dt>재질</dt><dd>${esc(s.material)}</dd>` : ''}${s.category ? `<dt>분류</dt><dd>${esc(s.category)}</dd>` : ''}<dt>방법</dt><dd>${esc(s.howTo)}</dd></dl>${keep}`;
}

function render() {
  const item = EXAMPLES[index];
  $('stepchips').innerHTML = steps.map((s, i) => {
    const st = i < done ? 'done' : i === playing || (playing < 0 && i === done) ? 'now' : '';
    return `<li class="stepchip ${st}" ${st === 'now' ? 'aria-current="step"' : ''}>
      <span class="st">${i + 1}</span>${st === 'done' ? icoHTML('check') : ''}<span class="nm">${esc(s.name)}</span>
    </li>`;
  }).join(`<li class="arrow" aria-hidden="true">${icoHTML('next')}</li>`);
  const finished = done >= steps.length;
  $('pause').hidden = finished;
  $('pause').textContent = paused ? '이어서' : '멈춤';
  $('pause').setAttribute('aria-pressed', String(paused));
  $('info').hidden = false;
  $('info').innerHTML = finished
    ? `<h3>${esc(item.item)} 분해 끝!</h3><p>${esc(item.summary)}</p><p class="muted">부품마다 맞는 수거함에 들어갔어요.</p>`
    : stepCard(steps[playing >= 0 ? playing : done]);
  paintSprites($('info'));
}

$('tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
viewer.onPick((i) => openThing(i));
$('pause').addEventListener('click', () => { paused = !paused; if (!paused) wake(); render(); });
$('again').addEventListener('click', () => openThing(index));
$('back').addEventListener('click', () => showTab(tab));

// 홈에서 들어오면 판별한 품목(과 부품)부터, ?tab=분류면 그 선반, 직접 들어오면 첫 분류 선반
const params = new URLSearchParams(location.search);
const opened = openItem(params, EXAMPLES);
const named = params.has('item') || params.has('i');
$('opened').innerHTML = named ? openedNote(opened, EXAMPLES[opened.index].item, esc) : '';
$('opened').hidden = !$('opened').innerHTML;
if (named && !opened.missing) openThing(opened.index, startIndex(stepsOf(EXAMPLES[opened.index]), opened.part));
else showTab(TABS.some((t) => t.category === params.get('tab')) ? params.get('tab') : TABS[0].category);
