// 앱을 새로 열 때의 스플래시와, 처음 온 사람에게 한 번 보여 주는 인트로. 무엇을 띄울지는 index.html이 먼저 정해 둔다
import { readProfile, cleanName, PROFILE_KEY, NAME_MAX } from '../settings/profile.js';
import { claim, MESSAGES } from '../settings/nickname.js';
import { TITLE, LINES } from './intro-type.js';
import { createScene, TURN } from './intro-scene.js';

// title은 화면에 보이는 줄마다 하나씩. 글자는 그림이라 intro-type.js에 있는 문구만 쓸 수 있다
export const STEPS = [
  { title: ['어떻게 부를까요?'] },
  { title: ['사진을 찍으면', '알려줘요'], text: (name) => `${name}님이 헷갈리는 쓰레기를 찍으면 어느 통에 버릴지 바로 보여요.` },
  { title: ['내놓는 날을 챙겨요'], text: () => '우리 동네 배출 요일과 시간을 한눈에 보여 줘요.' },
  { title: ['우리 동네가 자라요'], text: (name) => `${name}님이 분리수거를 할 때마다 우리\u00a0동네에 나무가 한 그루씩 늘어나요.` } /* \u00a0: '우리 동네'가 두 줄로 갈라지지 않게 */,
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const textOf = (step, name) => step.text(esc(name));
const savedName = () => { try { return localStorage.getItem(PROFILE_KEY) ? readProfile().name : ''; } catch { return ''; } };

const STAY = 2500; // 스플래시가 떠 있는 시간(ms). 누르면 바로 넘어간다
const line = (text, dot) => { const [w, h, d] = LINES[text]; return `<svg viewBox="0 0 ${w} ${h}" style="width:${w * dot}px" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`; };
const splashHTML = () => {
  const W = TITLE[0].width; let n = 0;
  const glyphs = TITLE.map((l, row) => l.glyphs.map((d) => `<g transform="translate(${((W - l.width) / 2).toFixed(1)} ${77 + row * 111})"><path style="--i:${n++}" d="${d}"/></g>`).join('')).join('');
  return `<div class="brand"><svg class="name" viewBox="0 0 ${W} 206" role="img" aria-label="아름다운 세상">${glyphs}</svg><p class="motto"><span class="sr-only">버리기 전에 찍어 보세요</span>${line('버리기 전에 찍어 보세요', 2)}</p></div>`;
};
export const stepHTML = (i, name) => {
  const s = STEPS[i], head = `<h2 id="introTitle" tabindex="-1"><span class="sr-only">${s.title.join(' ')}</span>${s.title.map((l) => line(l, 3)).join('')}</h2>`;
  if (!i) return `<form class="say" id="introName" novalidate>${head}<div class="field"><input name="name" maxlength="${NAME_MAX}" autocomplete="nickname" enterkeyhint="next" placeholder="별명을 입력해주세요" aria-labelledby="introTitle" aria-describedby="introTip" value="${esc(name)}"></div><p id="introTip" role="status"></p></form>
    <div class="foot2 solo"><button class="btn-big" type="submit" form="introName">다음</button></div>`;
  const last = i === STEPS.length - 1;
  return `<div class="say">${head}<p>${textOf(s, name)}</p></div><div class="foot2${last ? ' solo' : ''}">${last
    ? '<button class="btn-big" type="button" data-step="region">동네 고르고 시작하기</button>'
    : '<button class="btn-big" type="button" data-step="next">다음</button><button class="plain" type="button" data-step="region">건너뛰기</button>'}</div>`;
};

// 끝나면 'region'(동네 고르기) 또는 'home'을 돌려준다. 띄울 것이 없으면 null
export function welcome(el, app) {
  if (el.hidden) return Promise.resolve(null);
  return new Promise((resolve) => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, guided = el.dataset.mode === 'intro', theme = document.querySelector('meta[name="theme-color"]'), bar = theme.content;
    el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="ui">${splashHTML()}</div>`;
    const ui = el.querySelector('.ui'), scene = createScene(el.querySelector('canvas')), began = performance.now(), home = guided ? -TURN : 0; // 인트로로 이어지면 이름을 묻는 자리에서 멈춘다
    let step = -1, name = savedName(), turn = home, goal = home, width = 0, before = 0, frame = 0, over = false;
    app.inert = true; document.body.style.overflow = 'hidden'; theme.content = '#d6f5ff';
    const fit = () => { if (el.clientWidth !== width) { width = el.clientWidth; scene.resize(width, el.clientHeight); } }; // 자판이 올라와 높이만 바뀔 때는 그대로 둔다
    fit(); addEventListener('resize', fit);
    const tick = (now) => {
      frame = requestAnimationFrame(tick); if (now - before < 30) return;
      const t = now - began, dt = Math.min(80, now - before); before = now;
      if (step < 0) { const e = calm ? 0 : (1 - Math.min(1, Math.max(0, t - 60) / 1500)) ** 3; turn = home - e * 1.9; }
      else turn = calm ? goal : turn + (goal - turn) * (1 - Math.exp(-dt / 210));
      const typed = !step && ui.querySelector('input')?.value.trim();
      scene.draw(now, { turn, drop: step < 0 && !calm ? (1 - Math.min(1, t / 600)) ** 3 * 120 : 0, face: typed || step === STEPS.length - 1 ? 'happy' : 'open', still: calm });
    };
    frame = requestAnimationFrame(tick);
    const show = (i) => {
      step = i; goal = (i - 1) * TURN; ui.innerHTML = stepHTML(i, name);
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'introTitle');
      ui.querySelector('h2').focus({ preventScroll: true });
    };
    const close = (next) => {
      if (over) return; over = true;
      try { sessionStorage.setItem('aw.home.splash', '1'); if (guided) localStorage.setItem('aw.home.welcomed', '1'); } catch { /* 저장이 막힌 브라우저에서는 다음에 또 보인다 */ }
      const end = () => { cancelAnimationFrame(frame); removeEventListener('resize', fit); el.hidden = true; el.innerHTML = ''; el.classList.remove('out'); };
      app.inert = false; document.body.style.overflow = ''; theme.content = bar;
      if (calm) end(); else { el.classList.add('out'); setTimeout(end, 520); }
      if (guided) app.querySelector('h1')?.focus({ preventScroll: true });
      resolve(next);
    };
    const pass = () => { if (step < 0 && !over) { if (guided) show(0); else close('home'); } };
    setTimeout(pass, calm ? 1400 : STAY);
    el.addEventListener('click', (e) => {
      if (step < 0) { pass(); return; }
      const to = e.target.closest('[data-step]')?.dataset.step;
      if (to === 'next') show(step + 1); else if (to) close(to);
    });
    el.addEventListener('input', () => { ui.querySelector('#introTip').textContent = ''; });
    let asking = false;
    el.addEventListener('submit', async (e) => {
      e.preventDefault(); if (asking) return;
      const input = e.target.elements.name, tip = ui.querySelector('#introTip'), text = input.value;
      asking = input.readOnly = true;
      const slow = setTimeout(() => { tip.textContent = '쓸 수 있는 별명인지 확인하고 있어요'; }, 500);
      const result = await claim(text); // 인터넷이 안 되면 일단 넘어가고 나중에 등록한다
      clearTimeout(slow); asking = input.readOnly = false;
      if (MESSAGES[result]) { tip.textContent = MESSAGES[result]; input.focus(); } else { name = cleanName(text); show(1); }
    });
  });
}
