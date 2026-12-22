// 스플래시·인트로의 작은 행성 그림. 3px 도트 캔버스에 그린다. 통·물건·구름은 홈 그림을 그대로 쓴다
import { BIN_LID, BIN_BODY, FACE_H, BIN_COLORS, CLOUD, ITEM_SPR } from './sprites.js';
import { layout, DOT } from './intro-layout.js';

const OL = '#2b2b3a', R = 150, DEG = Math.PI / 180;
export const TURN = 1.02; // 단계마다 행성이 도는 각도(라디안)
const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const put = (g, s, x, y) => g.drawImage(s, Math.round(x), Math.round(y));
function spr(rows, pal) {
  const c = make(Math.max(...rows.map((r) => r.length)), rows.length), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (pal[k]) { g.fillStyle = pal[k]; g.fillRect(x, y, 1, 1); } }));
  return c;
}

/* ---------- 행성 위에 서 있는 것 ---------- */
const TREE_ROWS = ['....ooooo....', '..ooLLGGGoo..', '.oLLLGGGGGGo.', '.oLLGGGGGGDo.', 'oLLGGGGGGGDDo', 'oLGGGGGGGGDDo', 'oGGGGGGGGDDDo', '.oGGGGGGDDDo.', '.ooGGGDDDDoo.', '...ooooooo...', '.....oBo.....', '.....oBo.....', '.....oBo.....'];
const PINE_ROWS = ['.....o.....', '....oLo....', '...oLGDo...', '..oLGGDDo..', '...oGGDo...', '..oLGGGDo..', '.oLGGGGDDo.', 'oLGGGGGDDDo', 'ooooooooooo', '....oBo....', '....oBo....'];
const HOUSE_ROWS = ['.......o.......', '......oRo......', '.....oRRRo.....', '....oRRRRRo....', '...oRRRRRRRo...', '..oRRRRRRRRRo..', '.oRRRRRRRRRRRo.', 'ooooooooooooooo', '.oWWWWWWWWWWWo.', '.oWooooWWoooWo.', '.oWoYYoWWoKoWo.', '.oWoYYoWWoKoWo.', '.oWooooWWoKoWo.', '.ooooooooooooo.'];
const FLOWER_ROWS = ['.P.P.', 'PPYPP', '.PPP.', '..G..', '.GG..'];
const CAMERA_ROWS = ['......ooooooooo......', '......oDDDDDDDo......', 'ooooooooooooooooooooo', 'oGGGGGGoooooooGGGGGGo', 'oGYYGGoSSSSSSSoGGGGGo', 'oGYYGoSSbbbbbSSoGGGGo', 'oWWWWoSbwwbbbbSoWWWWo', 'oWWWWoSbwbbbbbSoWWWWo', 'oWWWWoSbbbbbbnSoWWWWo', 'oWWWWoSbbbbbnnSoWWWWo', 'oWWWWoSSbbnnnSSoWWWWo', 'oWWWWWoSSSSSSSoWWWWWo', 'oWWWWWWoooooooWWWWWWo', 'oSSSSSSSSSSSSSSSSSSSo', 'ooooooooooooooooooooo', '.o.................o.'];
const CALENDAR_ROWS = ['..o.........o..', '.ooo.......ooo.', 'oRoRRRRRRRRRoRo', 'oRRRRRRRRRRRRRo', 'ooooooooooooooo', 'oWWWWWWWWWWWWWo', 'oWGGWSSWGGWSSWo', 'oWGGWSSWGGWSSWo', 'oWWWWWWWWWWWWWo', 'oWSSWGGWSSWGGWo', 'oWSSWGGWSSWGGWo', 'oWWWWWWWWWWWWWo', 'ooooooooooooooo', '...o.......o...', '...o.......o...'];
function things() {
  const tree = [['#a6f5b8', '#5ee58a', '#35b96a'], ['#ffd3dc', '#ff9fb0', '#e9788f'], ['#8fe8a6', '#3cbc6c', '#23854a']].map(([L, G, D]) => spr(TREE_ROWS, { o: OL, B: '#a86d33', L, G, D }));
  const pine = spr(PINE_ROWS, { o: OL, B: '#a86d33', L: '#7ad487', G: '#3cbc6c', D: '#23854a' });
  const house = ['#3cbc6c', '#ffd25e', '#b58ae6'].map((c) => spr(HOUSE_ROWS, { o: OL, R: c, W: '#fffdf7', Y: '#ffe08a', K: '#c98a4b' }));
  const flower = [['#ff9fb0', '#ffd25e'], ['#ffd25e', '#e5772b'], ['#fffdf7', '#ffd25e']].map(([P, Y]) => spr(FLOWER_ROWS, { P, Y, G: '#23854a' }));
  const camera = spr(CAMERA_ROWS, { o: OL, D: '#23854a', G: '#3cbc6c', Y: '#ffd25e', W: '#fffdf7', S: '#d9d3c2', b: '#5aa9ff', n: '#2f7fd6', w: '#ffffff' });
  const calendar = spr(CALENDAR_ROWS, { o: OL, R: '#ef5a4a', W: '#fffdf7', G: '#3cbc6c', S: '#e8dfca' });
  const thing = (k) => spr(ITEM_SPR[k].rows, ITEM_SPR[k].pal);
  const bin = (k) => { const pal = { ...BIN_COLORS[k], o: OL, k: OL, w: '#fff', p: '#ff9fb0' }, c = make(16, 22), g = c.getContext('2d'); [[BIN_BODY, 10], [FACE_H, 10], [BIN_LID, 4]].forEach(([rows, y]) => put(g, spr(rows, pal), 0, y)); return c; };
  // [단계, 그 자리에서 몇 도 옆인지, 그림]. 0 이름 · 1 사진 · 2 요일 · 3 동네
  const list = [
    [0, -28, pine], [0, -21, tree[0]], [0, -14, house[0]], [0, -7, flower[0]], [0, -2, tree[1]], [0, 6, house[1]], [0, 13, flower[2]], [0, 18, tree[2]], [0, 26, house[2]],
    [1, -24, tree[2]], [1, -19, tree[0]], [1, -12, flower[0]], [1, -9, thing('coffee')], [1, 0, camera], [1, 8.5, thing('pet')], [1, 13, flower[1]], [1, 18, pine], [1, 24, tree[2]], [1, 30, flower[2]],
    [2, -23, tree[1]], [2, -16, bin('pet')], [2, -9, bin('can')], [2, 0, calendar], [2, 9, bin('paper')], [2, 16, bin('general')], [2, 24, pine], [2, 30, tree[0]],
    [3, -20, tree[1]], [3, -14, house[0]], [3, -8, flower[0]], [3, -5, tree[0]], [3, 2, house[1]], [3, 8, tree[2]], [3, 14, house[2]], [3, 20, tree[1]], [3, 25, flower[1]], [3, 31, pine], [3, 38, tree[0]],
  ];
  return list.map(([n, deg, s]) => ({ a: (n - 1) * TURN + deg * DEG, s })).sort((a, b) => b.s.height - a.s.height);
}

/* ---------- 하늘과 땅 ---------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
function sky(w, h) { // 두 색 사이를 도트로 섞는다
  const c = make(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), s = [[0, '#d6f5ff'], [.3, '#e4fbe9'], [.62, '#bff3c6'], [1.01, '#bff3c6']].map(([p, k]) => [p * h, rgb(k)]);
  for (let y = 0; y < h; y++) {
    let i = 0; while (y >= s[i + 1][0]) i++;
    const t = (y - s[i][0]) / (s[i + 1][0] - s[i][0]);
    for (let x = 0; x < w; x++) im.data.set([...s[i + (BAYER[(y & 3) * 4 + (x & 3)] < t ? 1 : 0)][1], 255], (y * w + x) * 4);
  }
  g.putImageData(im, 0, 0); return c;
}
const rnd = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; };
const SIZE = 2 * R + 40, COLORS = ['#2b2b3a', '#7ad487', '#5ccb75', '#5aa9ff', '#f3e2b0', '#a9efb0'].map(rgb); // 테두리·풀·짙은 풀·물·모래·가장자리
function landMap() {
  const m = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const n = noise((x + 40) / 26, (y + 40) / 26) * .7 + noise((x + 40) / 9 + 50, (y + 40) / 9) * .3; m[y * SIZE + x] = n < .33 ? 3 : n < .38 ? 4 : n > .63 ? 2 : 1; }
  return m;
}

/* ---------- 얼굴 ---------- */
function smile(g, cx, cy, k, face) {
  const box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }, ey = cy + k * .95, u = Math.max(1, Math.round(k * .28));
  for (const s of [-1, 1]) {
    const x = cx + s * 2.5 * k + .5;
    if (face === 'open') { box(OL, x - k * .42, ey - k * .95, k * .84, k * 1.9); box('#fff', x - k * .42 + 1, ey - k * .95 + 1, k * .36, k * .45); }
    else if (face === 'happy') for (let i = -2; i <= 2; i++) box(OL, x + i * u - u / 2, ey - k * .4 + Math.abs(i) * u * .8, u, u * 1.5);
    else box(OL, x - k * .75, ey + k * .1, k * 1.5, k * .32); // 눈을 깜빡인다
    box('#ff9fb0', x - k * .65 + s * k * .2, cy + k * 2.3, k * 1.3, k * .7);
  }
  for (let i = -3; i <= 3; i++) box(OL, cx + i * u - u / 2 + .5, cy + k * 2.45 - (Math.abs(i) > 2 ? u : Math.abs(i) > 1 ? u * .5 : -u * .3), u, u * 1.2);
}

export function createScene(canvas) {
  const g = canvas.getContext('2d'), stand = things(), land = landMap(), cloud = spr(CLOUD, { W: '#fffdf7', S: '#d9f3df' });
  let l, back, ground, im;
  function resize(width, height) {
    l = layout(width, height);
    canvas.width = l.w; canvas.height = l.h; canvas.style.width = `${l.w * DOT}px`; back = sky(l.w, l.h);
    ground = make(l.w, l.h - l.top); im = ground.getContext('2d').createImageData(ground.width, ground.height);
  }
  // turn 행성이 돈 각도, drop 아래에서 떠오르는 중이면 남은 칸 수, still이면 가만히 있는다
  function draw(now, { turn, drop = 0, face = 'open', still = false }) {
    const t = still ? 0 : Math.floor(now / 110), top = l.top + Math.round(drop), cy = top + R, wrap = l.w + 30;
    g.drawImage(back, 0, 0);
    put(g, cloud, (t * .7 + 40) % wrap - 20, l.h * .05); put(g, cloud, (t * .5 + 90) % wrap - 20, l.h * .065); put(g, cloud, (t * .9 + 10) % wrap - 20, l.h * .47);
    for (const o of stand) {
      const a = o.a - turn; if (Math.abs(a) > .75) continue;
      const hop = !still && !drop && Math.abs(a) < .24 ? Math.floor(now / 380 + o.a * 9) & 1 : 0;
      put(g, o.s, l.cx + Math.sin(a) * (R - 1) - o.s.width / 2, cy - Math.cos(a) * (R - 1) - o.s.height + 2 - hop);
    }
    const c = Math.cos(turn), s = Math.sin(turn), { width: w, height: h } = ground, d = im.data; d.fill(0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - l.cx, dy = y - R + .5, far = Math.sqrt(dx * dx + dy * dy); if (far > R) continue;
      const k = COLORS[far > R - 1.6 ? 0 : far > R - 6 + (x * 7) % 3 ? 5 : land[Math.floor(SIZE / 2 - dx * s + dy * c) * SIZE + Math.floor(SIZE / 2 + dx * c + dy * s)]], o = (y * w + x) * 4;
      d[o] = k[0]; d[o + 1] = k[1]; d[o + 2] = k[2]; d[o + 3] = 255;
    }
    ground.getContext('2d').putImageData(im, 0, 0); g.drawImage(ground, 0, top);
    smile(g, l.cx, l.face + Math.round(drop), l.k, face === 'open' && !still && now % 3000 > 2860 ? 'blink' : face);
  }
  return { resize, draw };
}
