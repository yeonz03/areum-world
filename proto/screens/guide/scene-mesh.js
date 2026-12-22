// 실사 3D (G1 입체 도감). 인터페이스:
// showShelf, showItem, play, onPick, setActive, snapshot
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAT_KEY, BIN_BODY, tagColors } from './sprites.js';
import { shapeKind } from './shape-kind.js';

// 분류 색은 디자인 가이드의 쓰레기통 몸통색(B)을 쓴다. 수거함과 태그에만 쓴다
const CATEGORY_COLORS = Object.fromEntries(Object.entries(CAT_KEY).map(([cat, k]) => [cat, BIN_BODY[k]]));

// 과자 봉지(필로우 백): 위아래는 납작한 밀봉 띠, 가운데는 빵빵하고 옆선으로 갈수록 얇아진다
const POUCH = { hx: .6, h: 1.5, hz: .26, seal: .16 };
function pouchThickness(x, y, P = POUCH) {
  const ax = Math.abs(x) / P.hx;
  if (ax >= 1 || y <= P.seal || y >= P.h - P.seal) return 0;
  const yb = (y - P.seal) / (P.h - 2 * P.seal);
  return P.hz * Math.sqrt(1 - ax ** 4) * Math.sin(Math.PI * yb) ** .5;
}


// ---------- 형태 템플릿 ----------
// 둥근 사각형을 단면 따라 쌓아 올린 면 (사각 용기용 lathe). profile: [[d, y]], d는 바닥 사각형에서 바깥으로 민 거리
function rectRing(hx, hz, r, d, seg = 8) {
  const ax = Math.max(.002, hx + d), az = Math.max(.002, hz + d), rr = Math.min(Math.max(.004, r + d), ax, az);
  const pts = [];
  for (const [cx, cz, a0] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]]) {
    for (let k = 0; k <= seg; k++) {
      const a = a0 + (k / seg) * Math.PI / 2;
      pts.push([cx * (ax - rr) + rr * Math.cos(a), cz * (az - rr) + rr * Math.sin(a)]);
    }
  }
  return pts;
}
function rectLathe(profile, hx, hz, r) {
  const rings = profile.map(([d, y]) => rectRing(hx, hz, r, d).map(([x, z]) => [x, y, z]));
  const n = rings[0].length, pos = [], uv = [], idx = [];
  rings.forEach((ring, j) => {
    for (let i = 0; i <= n; i++) { const q = ring[i % n]; pos.push(...q); uv.push(i / n, j / (rings.length - 1)); }
  });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + n + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1); // 바깥(단면 진행 방향의 왼쪽)이 앞면
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// 배달 용기: 바닥 사각형(반폭)과 위로 벌어지는 정도
const TRAY = { hx: .56, hz: .38, r: .12, flare: .13, wall: .025 };
const trayOut = (y, h) => TRAY.flare * (y / h); // 높이 y에서 바깥 벽의 d
// 음료 캔(355ml 비율): 바닥은 안쪽으로 오목, 위쪽은 목처럼 좁아진다. [y, 반지름]
const CAN = [[0, .3], [.03, .37], [.1, .4], [1.3, .4], [1.4, .35], [1.46, .33]];
const CAN_TOP = 1.46;
// 소주병(360ml): 곧은 몸통, 둥근 어깨, 긴 목
const GLASS = [[0, .29], [.025, .325], [.07, .337], [1, .337], [1.1, .328], [1.2, .302], [1.3, .262], [1.4, .218], [1.5, .182], [1.6, .16], [1.7, .15], [2, .143], [2.015, .158], [2.07, .158], [2.09, .148]];
const BOTTLE = [[0, .36], [.05, .44], [.1, .45], [1.22, .45], [1.48, .36], [1.68, .2], [1.9, .18]];
function lerpProfile(pts, y) {
  for (let i = 1; i < pts.length; i++) {
    const [y1, r1] = pts[i], [y0, r0] = pts[i - 1];
    if (y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
  }
  return pts[pts.length - 1][1];
}
const SHAPES = {
  bottle: { round: true, h: 1.9, R: (y) => lerpProfile(BOTTLE, y), capR: .21 },
  can: { round: true, h: CAN_TOP, R: (y) => lerpProfile(CAN, y), capR: .33 },
  cup: { round: true, h: 1.4, R: (y) => .4 + .15 * (y / 1.4), capR: .3 },
  box: { round: false, h: 1.4, hx: .6, hz: .4 },
  container: { round: false, h: .5, hx: .7, hz: .5 },
  pouch: { round: false, h: POUCH.h, hx: POUCH.hx, hz: POUCH.hz, pouch: true },
  // 세부 모양 (shape-kind.js가 고른다)
  glass: { round: true, h: 2.09, R: (y) => lerpProfile(GLASS, y), capR: .168, capDrop: .14, labelBand: [.14, .42] },
  ramen: { round: true, h: .95, R: (y) => .38 + .14 * (y / .95), capR: .5, labelBand: [.25, .7] },
  carton: { round: false, h: 1.5, hx: .38, hz: .38, roof: .42 },
  parcel: { round: false, h: 1.1, hx: .7, hz: .5 },
};
for (const s of Object.values(SHAPES)) s.ext = s.round ? Math.max(...[0, .3, .6, 1].map((t) => s.R(t * s.h))) : Math.max(s.hx, s.hz);

// 기본 카메라가 오른쪽 앞(x .35, z 1)에서 보므로, 사진 정면을 그쪽으로 살짝 돌린다
const FACE_TURN = Math.atan2(.35, 1);
// 둥근 라벨의 절취선(이음새): 정면에서 60° 옆, 카메라에 보이는 쪽. 그림 가운데(이름)는 정면에 오도록 텍스처를 1/3 민다
const LABEL_SEAM = FACE_TURN + Math.PI / 3;
const LABEL_SHIFT = -1 / 3;
// 봉지 겉면: 앞(+1)·뒤(-1) 면을 격자로 만들고, 위아래 밀봉 띠에는 톱니 가장자리와 주름을 넣는다
function pouchSurface({ x0 = -POUCH.hx, x1 = POUCH.hx, y0 = 0, y1 = POUCH.h, sides = [1, -1], lift = 0, real = true } = {}) {
  const nx = 60, ny = 80, pos = [], uv = [], idx = [];
  for (const sg of sides) {
    const base = pos.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx;
      let y = y0 + (y1 - y0) * j / ny;
      const inSeal = y <= POUCH.seal || y >= POUCH.h - POUCH.seal;
      if (j === ny && y1 >= POUCH.h) y += .035 * Math.abs(((x * 18) % 2 + 2) % 2 - 1); // 윗면 톱니
      if (j === 0 && y0 <= 0) y -= .035 * Math.abs(((x * 18) % 2 + 2) % 2 - 1); // 아랫면 톱니
      let z = pouchThickness(x, Math.min(Math.max(y, 0), POUCH.h)) + lift;
      if (inSeal && real) z += .006 * Math.abs(Math.sin(x * 70)); // 밀봉 주름
      pos.push(x, y, sg * z);
      uv.push(sg > 0 ? (i / nx) : 1 - i / nx, j / ny);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      if (sg > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 96);
// 긴 곧은 옆면에도 점을 촘촘히 넣는다 (찌그러뜨릴 때 가운데도 휘도록). pts: [[r, y]]
function densify(pts, step = .04) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [r0, y0] = pts[i - 1], [r1, y1] = pts[i], n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / step));
    for (let k = 1; k <= n; k++) out.push([r0 + (r1 - r0) * k / n, y0 + (y1 - y0) * k / n]);
  }
  return out;
}

function bodyGeometry(shape, S, real) {
  switch (shape) {
    case 'bottle': {
      const pts = [[0, 0]];
      for (let y = 0; y <= 1.9001; y += 0.01) {
        let r = S.R(Math.min(y, 1.9));
        if (real) for (const g of [.28, .36, 1.1, 1.18]) r -= .02 * Math.exp(-(((y - g) / .012) ** 2));
        pts.push([r, y]);
      }
      pts.push([.15, 1.9]);
      return lathe(pts);
    }
    case 'can': return lathe([[0, .06], [.26, .05], [.3, 0], [.37, .03], ...densify(CAN.slice(2).map(([y, r]) => [r, y])), [.32, CAN_TOP - .02], [0, CAN_TOP - .06]]); // 윗면은 canTopGroup
    case 'cup': return lathe([[0, .012], [.36, 0], [.4, .015], [.55, 1.39], [.566, 1.398], [.568, 1.412], [.552, 1.418], [.538, 1.405], [.385, .03], [0, .03]]); // 입구는 둥글게 말린 테두리
    case 'pouch': return pouchSurface({ real });
    case 'glass': return lathe([[0, .05], [.24, .025], [.29, 0], ...GLASS.slice(1).map(([y, r]) => [r, y]), [.125, 2.09], [.122, 1.9]]);
    case 'ramen': return lathe([[0, 0], [.38, 0], [.52, .95], [.555, .955], [.555, .975], [.53, .98], [.505, .95], [.37, .03], [0, .03]]);
    case 'carton': return cartonGeometry(S);
    case 'parcel': return new RoundedBoxGeometry(S.hx * 2, S.h, S.hz * 2, 1, .012).translate(0, S.h / 2, 0);
    case 'container': { // 속이 빈 배달 용기: 바닥 → 바깥 벽 → 바깥으로 접힌 테두리 → 안쪽 벽 → 안쪽 바닥
      const h = S.h, f = TRAY.flare, w = TRAY.wall;
      return rectLathe([
        [-.37, .012], [-.04, 0], [-.005, .006], [0, .03], [f * .5, h * .5], [f, h],
        [f + .05, h + .005], [f + .085, h + .02], [f + .09, h + .045], [f + .075, h + .05], [f + .06, h + .03],
        [f - w + .01, h + .02], [f - w, h], [-w + f * .5, h * .5], [-w, .05], [-w - .02, w + .008], [-.37, w + .008],
      ], TRAY.hx, TRAY.hz, TRAY.r);
    }
    default: return new RoundedBoxGeometry(S.hx * 2, S.h, S.hz * 2, 4, Math.min(.08, S.h * .1)).translate(0, S.h / 2, 0);
  }
}

function capGeometry(r, h, real) {
  const g = new THREE.CylinderGeometry(r, r, h, 96, 2);
  if (real) { // 톱니
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), rr = Math.hypot(x, z);
      if (rr < r * .99) continue;
      const k = (r + .007 * Math.cos(Math.atan2(z, x) * 40)) / rr;
      p.setX(i, x * k); p.setZ(i, z * k);
    }
    g.computeVertexNormals();
  }
  return g;
}

// 역할별 부품 형상. n = 같은 역할의 몇 번째인지
function roleGeometry(role, shape, S, n, real) {
  const { h } = S;
  switch (role) {
    case 'cap':
      if (shape === 'carton') { // 지붕 앞 경사면에 붙은 주둥이
        const ang = Math.atan2(S.hz, S.roof);
        return capGeometry(.11, .14, real).translate(0, .07, 0).rotateX(ang).translate(0, h + S.roof * .45, S.hz * .55);
      }
      if (S.round) return capGeometry(S.capR * (shape === 'bottle' ? 1 : 1.02), .22, real).translate(0, h + .11 - (S.capDrop ?? 0), 0);
      // 리필 파우치 주둥이는 위쪽 밀봉 띠 모서리를 뚫고 나온다
      return capGeometry(.13, .24, real).translate(S.hx * (S.pouch ? .5 : .45), (S.pouch ? h - .08 : h) + .12, 0);
    case 'lid':
      if (shape === 'can') return canTop(real);
      if (shape === 'ramen') { // 은박 뚜껑 + 손잡이
        const foil = new THREE.CylinderGeometry(.555, .555, .012, 96).translate(0, h + .03, 0);
        const tab = new RoundedBoxGeometry(.16, .012, .16, 2, .005).translate(0, h + .03, .6);
        return mergeGeometries([foil.toNonIndexed(), tab.toNonIndexed()].map(stripAttrs));
      }
      if (shape === 'container') { // 투명 돔 뚜껑: 용기 테두리를 덮는 홈 + 둥근 지붕
        const f = TRAY.flare;
        return rectLathe([
          [f + .1, h + .03], [f + .1, h + .065], [f + .07, h + .07], [f + .055, h + .05], [f + .03, h + .05],
          [f + .01, h + .075], [f - .01, h + .16], [f - .06, h + .2], [f - .15, h + .215], [-.37, h + .22],
        ], TRAY.hx, TRAY.hz, TRAY.r);
      }
      if (shape === 'cup') return lathe([[.555, -.035], [.578, -.03], [.588, .01], [.584, .035], [.56, .045], [.53, .04], [.515, .06], [.49, .075], [.1, .075], [.085, .095], [.05, .1], [0, .1]]).translate(0, h, 0);
      if (S.round) return new THREE.CylinderGeometry(S.R(h) * 1.04, S.R(h) * 1.04, .08, 96).translate(0, h + .04, 0);
      if (!S.pouch) return new RoundedBoxGeometry(S.hx * 2 + .05, .1, S.hz * 2 + .05, 3, .03).translate(0, h + .05, 0);
      return roleGeometry('cap', shape, S, n, real);
    case 'label':
    case 'sleeve': {
      const [lo, hi] = role === 'label' ? (S.labelBand ?? [.3, .62]) : [.22, .5];
      const y0 = lo * h + n * .22, y1 = hi * h + n * .22, yc = (y0 + y1) / 2;
      if (S.round) return new THREE.CylinderGeometry(S.R(y1) * 1.015, S.R(y0) * 1.015, y1 - y0, 96, 8, true, role === 'label' ? LABEL_SEAM : Math.PI + FACE_TURN).translate(0, yc, 0);
      if (S.pouch) return pouchSurface({ x0: -S.hx * .62, x1: S.hx * .62, y0, y1, sides: [1], lift: .008, real });
      if (role === 'sleeve') return new THREE.BoxGeometry(S.hx * 2 + .02, y1 - y0, S.hz * 2 + .02).translate(0, yc, 0);
      if (shape === 'container') { // 위로 벌어진 앞 벽에 붙는 영수증 스티커
        const tilt = Math.atan(TRAY.flare / S.h);
        return new THREE.BoxGeometry(S.hx * 1.1, y1 - y0, .012).rotateX(-tilt).translate(0, yc, TRAY.hz + trayOut(yc, S.h) + .012);
      }
      return new THREE.BoxGeometry(S.hx * 1.5, y1 - y0, .015).translate(0, yc, S.hz + .008);
    }
    case 'straw':
      return new THREE.CylinderGeometry(.034, .034, 1.25, 20, 1, true).rotateZ(.2).translate(.16, h + .3, 0);
    case 'handle': {
      const cy = h * .55, edge = S.round ? S.R(cy) : S.hx;
      return new THREE.TorusGeometry(.24, .05, 16, 48, Math.PI).rotateZ(-Math.PI / 2).translate(edge - .02, cy, 0);
    }
    default: {
      const a = n * 1.4 + 2.2, r = S.ext + .35;
      return new RoundedBoxGeometry(.24, .24, .24, 3, .05).translate(Math.cos(a) * r, .12 + .12 * (n % 3), Math.sin(a) * r);
    }
  }
}

function stripAttrs(g) {
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  return g;
}

// 우유팩: 네모 몸통 위에 박공 지붕과 맨 위 접합 날개
function cartonGeometry(S) {
  const { hx, hz, h, roof } = S;
  const side = new THREE.Shape([[-hz, 0], [hz, 0], [hz, h], [0, h + roof], [-hz, h]].map(([u, v]) => new THREE.Vector2(u, v)));
  const body = new THREE.ExtrudeGeometry(side, { depth: hx * 2, bevelEnabled: false }).translate(0, 0, -hx).rotateY(-Math.PI / 2);
  const fin = new THREE.BoxGeometry(hx * 2, .12, .03).translate(0, h + roof + .05, 0);
  return mergeGeometries([body.toNonIndexed(), fin.toNonIndexed()].map(stripAttrs));
}

// 택배 상자 테이프: 윗면 가운데 이음새를 따라 붙이고 양옆으로 조금 내려온다
function tapeGeometry(S) {
  // 왼쪽 옆면 아래 끝 → 윗면 → 오른쪽 옆면 아래 끝으로 이어진 한 장의 띠. 길이 방향 s, 폭 방향 w를 기억해 둔다
  const w = .2, lift = .004, side = .3, hx = S.hx + lift, top = S.h + lift;
  const legs = [
    { from: [-hx, S.h - side], t: [0, 1], n: [-1, 0], len: side },
    { from: [-hx, top], t: [1, 0], n: [0, 1], len: hx * 2 },
    { from: [hx, top], t: [0, -1], n: [1, 0], len: side },
  ];
  const L = legs.reduce((a, l) => a + l.len, 0);
  const at = (s) => {
    let k = 0, rest = Math.min(Math.max(s, 0), L);
    while (k < legs.length - 1 && rest > legs[k].len) { rest -= legs[k].len; k++; }
    const l = legs[k];
    return { x: l.from[0] + l.t[0] * rest, y: l.from[1] + l.t[1] * rest, tx: l.t[0], ty: l.t[1], nx: l.n[0], ny: l.n[1] };
  };
  const N = 140, pos = [], uv = [], idx = [], sw = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * L, q = at(s);
    for (const zz of [-w / 2, w / 2]) { pos.push(q.x, q.y, zz); uv.push(s / L, zz > 0 ? 1 : 0); sw.push(s, zz); }
  }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.userData.tape = { L, at, sw };
  return g;
}

// 캔 윗면 (실제 캔처럼): 바깥으로 말린 이중 테두리 → 안쪽 홈 → 살짝 오목한 뚜껑판(링 모양 보강 턱)
// 위에 눈물방울 모양 절취선, 가운데 리벳, 리벳에 물린 고리형 따개(손가락 구멍 + 앞코)
const CAN_TAB_Z = -.035; // 리벳 자리 (따개 앞코는 +z 절취선 쪽, 손가락 고리는 -z 쪽)
const cleanAttrs = (g) => {
  const c = g.index ? g.toNonIndexed() : g.clone();
  if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
  for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
  return c;
};
function canLid() {
  const y = CAN_TOP;
  return lathe([
    [.33, y - .02], [.335, y + .01], [.345, y + .035], [.342, y + .05], [.33, y + .056], [.318, y + .048], // 말린 테두리(이중 시밍)
    [.312, y + .02], [.3, y - .035], [.288, y - .042], [.278, y - .03], // 안쪽 홈(카운터싱크)
    [.27, y - .022], [.235, y - .02], [.222, y - .012], [.208, y - .02], // 보강 턱
    [.12, y - .026], [0, y - .03],
  ]);
}
function canScore() { // 절취선: 리벳 앞쪽 눈물방울 모양 얕은 홈
  const y = CAN_TOP - .02, z0 = CAN_TAB_Z + .06;
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const w = .075 * Math.sin(a / 2) ** .9; // 뒤가 뾰족하고 앞이 둥근
    pts.push(new THREE.Vector3(Math.sin(a) * w, y, z0 + .1 - Math.cos(a) * .1));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, .0045, 6, true);
}
function canPull() { // 고리형 따개: 납작한 판 + 손가락 구멍 + 리벳 구멍 둘레
  const sh = new THREE.Shape();
  const L1 = .2, L2 = .085, w = .072; // 리벳 뒤(고리 쪽) 길이, 앞코 길이, 반폭
  sh.moveTo(-w * .75, L2 - .01);
  sh.quadraticCurveTo(0, L2 + .03, w * .75, L2 - .01); // 앞코
  sh.lineTo(w, -.02);
  sh.bezierCurveTo(w * 1.12, -L1 * .6, w * .8, -L1, 0, -L1 - .005); // 고리 둘레
  sh.bezierCurveTo(-w * .8, -L1, -w * 1.12, -L1 * .6, -w, -.02);
  sh.closePath();
  const ring = new THREE.Path(); // 손가락 구멍
  ring.absellipse(0, -L1 * .62, w * .62, L1 * .3, 0, Math.PI * 2, true);
  sh.holes.push(ring);
  const g = new THREE.ExtrudeGeometry(sh, { depth: .008, bevelEnabled: true, bevelThickness: .004, bevelSize: .006, bevelSegments: 2, curveSegments: 24 });
  // 모양(x, y) → 캔 위(x, -z): 고리가 -z, 앞코가 +z. 손가락 끝 쪽이 살짝 들려 있다
  g.rotateX(Math.PI / 2).rotateY(Math.PI);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i); if (z < -.06) pos.setY(i, pos.getY(i) + (-.06 - z) * .12); }
  g.computeVertexNormals();
  return g.translate(0, CAN_TOP - .014, CAN_TAB_Z);
}
function canRivet() {
  return lathe([[0, CAN_TOP - .002], [.016, CAN_TOP - .004], [.022, CAN_TOP - .01], [.024, CAN_TOP - .02]]).translate(0, 0, CAN_TAB_Z);
}
// 하나로 합친 모양 (분리 부품으로 쓸 때)
function canTop() {
  return mergeGeometries([canLid(), canScore(), canPull(), canRivet()].map(cleanAttrs));
}
// 몸통에 붙는 윗면: 부분마다 재질이 다르다 (뚜껑판은 무광 알루미늄, 따개는 반짝, 절취선은 어둡게)
function canTopGroup() {
  const g = new THREE.Group();
  const lidM = new THREE.MeshStandardMaterial({ color: '#aeb4bc', metalness: .85, roughness: .38, side: THREE.DoubleSide });
  const tabM = new THREE.MeshStandardMaterial({ color: '#c4c9d0', metalness: .95, roughness: .2 });
  const scoreM = new THREE.MeshStandardMaterial({ color: '#6b7078', metalness: .7, roughness: .5 });
  for (const [geo, m] of [[canLid(), lidM], [canScore(), scoreM]]) {
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; g.add(mesh);
  }
  // 따개는 리벳을 축으로 들린다 (피벗 = 리벳 자리)
  const at = new THREE.Vector3(0, CAN_TOP - .012, CAN_TAB_Z);
  const tab = new THREE.Group(); tab.position.copy(at); tab.userData.rideY = at.y; g.add(tab);
  for (const geo of [canPull(), canRivet()]) {
    const mesh = new THREE.Mesh(geo.translate(-at.x, -at.y, -at.z), tabM); mesh.castShadow = true; tab.add(mesh);
  }
  // 따면 절취선 안쪽이 눌려 들어가 까만 구멍이 생긴다
  const tear = new THREE.Shape();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2, w = .072 * Math.sin(a / 2) ** .9;
    const x = Math.sin(a) * w, z = CAN_TAB_Z + .16 - Math.cos(a) * .097;
    if (i) tear.lineTo(x, -z); else tear.moveTo(x, -z);
  }
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(tear, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#15171a' }));
  hole.position.y = CAN_TOP - .019; hole.scale.set(.001, 1, .001); hole.visible = false;
  g.add(hole);
  g.userData.canTop = { tab, hole };
  return g;
}

// 우유팩 앞면 인쇄(실사): 흰 바탕, 위쪽 색 띠, 품목 이름
function cartonPrint(accent, text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, 512, 1024);
  g.fillStyle = accent; g.fillRect(0, 60, 512, 220);
  g.beginPath(); g.moveTo(0, 280); g.quadraticCurveTo(256, 380, 512, 280); g.fill();
  const name = (text.replace(/\s*팩$/, '') || text).slice(0, 5); // '흰 우유팩' → '흰 우유'
  g.fillStyle = '#fff'; g.font = 'bold 96px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, 180);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 캔 인쇄(실사): 몸통 둘레에 감기는 색 띠와 품목 이름. 위아래 알루미늄은 남긴다
// 컵홀더: 골판지 결(세로 골)과 가운데 작은 인쇄
function sleevePrint(color) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = `#${color.getHexString()}`; g.fillRect(0, 0, 1024, 256);
  for (let x = 0; x < 1024; x += 8) { g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(x, 0, 3, 256); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x + 4, 0, 2, 256); }
  g.fillStyle = 'rgba(60,35,20,.55)'; g.font = 'bold 54px -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('COFFEE', 512, 128);
  g.strokeStyle = 'rgba(60,35,20,.45)'; g.lineWidth = 4; g.strokeRect(372, 78, 280, 100);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 컵라면 겉 인쇄 (상표 없이): 위 빨간 띠, 이름, 면 그림, 아래 띠
function ramenPrint(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf6ec'; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = '#d7261e';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(1024, 0); g.lineTo(1024, 120);
  for (let x = 1024; x >= 0; x -= 64) g.quadraticCurveTo(x - 32, 150, x - 64, 120);
  g.fill();
  g.fillRect(0, 470, 1024, 42);
  g.fillStyle = '#fff'; g.font = 'bold 64px -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('매콤한 맛', 512, 64);
  // 그릇에 담긴 면
  g.fillStyle = '#8a1c14'; g.beginPath(); g.ellipse(512, 330, 190, 70, 0, 0, Math.PI); g.fill();
  g.strokeStyle = '#f2c14e'; g.lineWidth = 9; g.lineCap = 'round';
  for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(350 + k * 10, 300 + k * 6); for (let x = 0; x <= 320 - k * 20; x += 20) g.lineTo(350 + k * 10 + x, 300 + k * 6 + Math.sin(x / 14 + k) * 9); g.stroke(); }
  g.fillStyle = '#3f8f3a'; for (const [x, y] of [[440, 292], [590, 300], [520, 288]]) { g.beginPath(); g.ellipse(x, y, 16, 8, .4, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#c8501e'; g.beginPath(); g.ellipse(512, 300, 190, 26, 0, 0, Math.PI * 2); g.globalAlpha = .35; g.fill(); g.globalAlpha = 1;
  g.fillStyle = '#2a2a2a'; g.font = 'bold 86px -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.fillText((text.replace(/\s*용기$/, '') || text).slice(0, 5), 512, 210);
  g.fillStyle = '#fff'; g.font = 'bold 26px -apple-system, "Apple SD Gothic Neo", sans-serif'; g.fillText('뜨거운 물 붓는 선', 512, 491);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 우유팩 옆면: 영양 정보 표와 분리배출 표시
function cartonSidePrint(accent) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, 256, 512);
  g.fillStyle = accent; g.fillRect(0, 30, 256, 60);
  g.fillStyle = '#333'; g.font = 'bold 22px -apple-system, "Apple SD Gothic Neo", sans-serif'; g.fillText('영양정보', 24, 140);
  g.fillRect(24, 150, 208, 3);
  g.font = '17px -apple-system, "Apple SD Gothic Neo", sans-serif';
  ['열량', '탄수화물', '단백질', '지방', '칼슘'].forEach((r, k) => { g.fillText(r, 24, 182 + k * 30); g.fillText('○○', 196, 182 + k * 30); g.fillRect(24, 190 + k * 30, 208, 1); });
  g.strokeStyle = '#333'; g.lineWidth = 3; // 분리배출 표시(세모 화살표)
  g.beginPath(); g.moveTo(128, 370); g.lineTo(175, 450); g.lineTo(81, 450); g.closePath(); g.stroke();
  g.font = 'bold 20px -apple-system, "Apple SD Gothic Neo", sans-serif'; g.textAlign = 'center'; g.fillText('종이팩', 128, 436);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function canPrint(color, text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const hex = (col) => `#${col.getHexString()}`;
  g.fillStyle = hex(color); g.fillRect(0, 0, 1024, 512);
  g.fillStyle = 'rgba(255,255,255,.9)';
  g.beginPath(); g.moveTo(0, 330); g.bezierCurveTo(300, 250, 700, 410, 1024, 330); g.lineTo(1024, 360); g.bezierCurveTo(700, 440, 300, 280, 0, 360); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 110px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.translate(512, 200); g.fillText(text.slice(0, 6), 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 분리수거함(바퀴 달린 사각 통): 아래가 조금 좁고 위 테두리가 바깥으로 접혀 있다. 속은 비어 있다
const BIN = { hx: .25, hz: .21, r: .06, flare: .035, h: .66 };
const BIN_OUT = BIN.flare + .03; // 테두리 바깥 끝
function binGeometry() {
  const { h, flare: f } = BIN;
  return rectLathe([
    [-.2, .04], [-.012, .04], [0, .07], [f * .5, h * .5], [f, h],
    [f + .022, h + .004], [BIN_OUT, h + .025], [BIN_OUT - .006, h + .04], [f - .004, h + .028],
    [f - .018, h], [-.018 + f * .5, h * .5], [-.02, .1], [-.2, .1],
  ], BIN.hx, BIN.hz, BIN.r);
}
// 싱크대: 하부장 + 상판(개수대 구멍) + 스테인리스 개수대 + 배수구 + 수도꼭지
const SINK = { hx: .85, hz: .55, r: .12, H: .46, depth: .3 };
function sinkModel() {
  const { hx, hz, r, H, depth } = SINK;
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#f1ede4', roughness: .65, side: THREE.DoubleSide });
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ced4', metalness: .85, roughness: .28, side: THREE.DoubleSide });
  const chrome = new THREE.MeshStandardMaterial({ color: '#e6e9ec', metalness: 1, roughness: .12 });
  // 하부장 옆면과 상판(가운데는 개수대 자리만큼 비어 있다)
  g.add(new THREE.Mesh(rectLathe([[.14, 0], [.14, H - .035], [.16, H - .03], [.16, H], [.035, H]], hx, hz, r), wood));
  // 개수대: 테두리 → 안쪽 벽 → 바닥
  g.add(new THREE.Mesh(rectLathe([[.04, H + .004], [.005, H + .006], [0, H - .02], [-.025, H - depth + .035], [-.055, H - depth], [-.4, H - depth]], hx, hz, r), steel));
  const drain = new THREE.Mesh(new THREE.RingGeometry(.018, .055, 24), new THREE.MeshStandardMaterial({ color: '#8e959c', metalness: .9, roughness: .35, side: THREE.DoubleSide }));
  drain.rotation.x = -Math.PI / 2; drain.position.set(0, H - depth + .003, 0);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.02, 16), new THREE.MeshBasicMaterial({ color: '#222' }));
  hole.rotation.x = -Math.PI / 2; hole.position.set(0, H - depth + .004, 0);
  g.add(drain, hole);
  // 수도꼭지: 뒤쪽 상판에서 올라와 개수대 쪽으로 굽는다
  const zb = -hz - .09, fx = -hx * .55; // 뒤 왼쪽 구석 (들고 온 물건과 부딪히지 않게)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, .05, 20), chrome);
  base.position.set(fx, H + .025, zb);
  const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(fx, H + .04, zb), new THREE.Vector3(fx, H + .34, zb), new THREE.Vector3(fx, H + .44, zb + .1),
    new THREE.Vector3(fx, H + .4, zb + .22), new THREE.Vector3(fx, H + .3, zb + .26)]), 40, .021, 12), chrome);
  const lever = new THREE.Mesh(new RoundedBoxGeometry(.03, .02, .12, 2, .008), chrome);
  lever.position.set(fx, H + .2, zb - .03); lever.rotation.x = .4;
  for (const m of [base, pipe, lever]) { m.castShadow = true; g.add(m); }
  // 개수대에 고이는 물 (붓는 만큼 차오르고 배수구로 빠진다)
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(hx * 1.85, hz * 1.85), new THREE.MeshStandardMaterial({ color: '#7cc0ea', roughness: .05, transparent: true, opacity: 0, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, H - depth + .01, 0);
  g.add(pool);
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  return { group: g, pool };
}

// 앞면 표지: 흰 판에 재활용 화살표와 분류 이름
function binPlate(category, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(8, 8, 240, 240, 28); g.fill();
  g.strokeStyle = `#${color.getHexString()}`; g.lineWidth = 14; g.lineCap = 'round';
  // 세 개의 꺾인 화살표가 도는 재활용 표시
  g.save(); g.translate(128, 104);
  for (let k = 0; k < 3; k++) {
    g.rotate(Math.PI * 2 / 3);
    g.beginPath(); g.arc(0, 0, 52, -.35, .95); g.stroke();
    const ax = 52 * Math.cos(.95), ay = 52 * Math.sin(.95);
    g.beginPath(); g.moveTo(ax - 16, ay - 2); g.lineTo(ax + 2, ay + 6); g.lineTo(ax + 6, ay - 14); g.stroke();
  }
  g.restore();
  g.fillStyle = '#222'; g.font = 'bold 40px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(category.slice(0, 5), 128, 210);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 봉지 인쇄(실사): 위아래 밀봉 띠에 톱니 압착 자국, 가운데 그림과 이름. 과자 봉지는 상표 없는 과자 그림
function pouchPrint(color, text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const hex = (col) => `#${col.getHexString()}`;
  const font = (px) => `bold ${px}px "NanumSquareNeo", "Apple SD Gothic Neo", sans-serif`;
  const snack = /과자|스낵|칩/.test(text);
  const base = snack ? new THREE.Color('#d8262f') : color;
  const bg = g.createLinearGradient(0, 0, 512, 0);
  bg.addColorStop(0, hex(base.clone().offsetHSL(0, 0, -.08))); bg.addColorStop(.5, hex(base.clone().offsetHSL(0, 0, .06))); bg.addColorStop(1, hex(base.clone().offsetHSL(0, 0, -.08)));
  g.fillStyle = bg; g.fillRect(0, 0, 512, 512);
  const seal = 512 * POUCH.seal / POUCH.h;
  g.fillStyle = hex(base.clone().offsetHSL(0, 0, -.14)); g.fillRect(0, 0, 512, seal); g.fillRect(0, 512 - seal, 512, seal);
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; // 압착 자국
  for (let x = 6; x < 512; x += 9) for (const y0 of [6, 512 - seal + 6]) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + seal - 12); g.stroke(); }
  if (!snack) {
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, 200, 512, 120);
    g.fillStyle = hex(color.clone().offsetHSL(0, 0, -.38));
    g.font = font(60); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text.slice(0, 7), 256, 262);
  } else {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // 위쪽 띠: 맛 표시
    g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(0, seal + 10); g.lineTo(512, seal + 10); g.lineTo(512, seal + 58); g.quadraticCurveTo(256, seal + 84, 0, seal + 58); g.fill();
    g.fillStyle = '#8a1218'; g.font = font(30); g.fillText('바삭바삭 오리지널', 256, seal + 38);
    // 이름: 흰 테두리 큰 글씨
    g.font = font(96); g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeStyle = '#ffffff'; g.strokeText('과자', 256, 200);
    g.fillStyle = '#ffd23f'; g.fillText('과자', 256, 200);
    g.lineWidth = 3; g.strokeStyle = '#8a1218'; g.strokeText('과자', 256, 200);
    // 과자 더미 그림
    const chip = (x, y, rx, ry, rot) => {
      g.save(); g.translate(x, y); g.rotate(rot);
      const gr = g.createRadialGradient(-rx * .3, -ry * .3, 2, 0, 0, rx);
      gr.addColorStop(0, '#ffe7a3'); gr.addColorStop(.7, '#f0b44a'); gr.addColorStop(1, '#c47a1c');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(160,80,10,.35)';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc((k - 1.5) * rx * .35, (k % 2 - .5) * ry * .5, 3, 0, Math.PI * 2); g.fill(); }
      g.restore();
    };
    g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.ellipse(256, 345, 190, 70, 0, 0, Math.PI * 2); g.fill();
    [[180, 340, 62, 36, -.4], [330, 335, 66, 38, .35], [255, 362, 70, 40, .05], [215, 305, 54, 32, .5], [300, 300, 56, 32, -.3], [150, 380, 48, 28, .2], [365, 378, 50, 28, -.2]]
      .forEach((a) => chip(...a));
    // 작은 글씨: 원재료 대신 일반 표기만
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = font(22);
    g.fillText('봉지 과자 · 90g', 256, 512 - seal - 22);
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(420, 140, 42, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a1218'; g.font = font(22); g.fillText('NEW', 420, 140);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 라벨 그림(실사): 부품 색 바탕에 품목 이름
function labelTexture(color, text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const base = new THREE.Color(color);
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 1024, 256);
  const white = base.getHSL({}).l > .9;
  if (white) { // 영수증 스티커: 감열지에 검은 글씨와 줄
    g.fillStyle = '#222'; g.font = 'bold 60px -apple-system, "Apple SD Gothic Neo", sans-serif'; g.textAlign = 'left';
    const parcel = /택배|상자/.test(text);
    g.fillText(parcel ? '운송장' : '주문 영수증', 60, 70);
    g.fillRect(60, 96, 904, 4);
    g.font = 'bold 40px -apple-system, "Apple SD Gothic Neo", sans-serif';
    const rows = parcel ? [['받는 분', '○○○'], ['주소', '○○시 ○○구 ○○로'], ['보내는 분', '○○○']] : [['메뉴 1', '12,000'], ['메뉴 2', '9,000'], ['배달팁', '3,000']];
    rows.forEach(([a, b], k) => { g.textAlign = 'left'; g.fillText(a, 60, 150 + k * 44); g.textAlign = 'right'; g.fillText(b, 964, 150 + k * 44); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, 56, 1024, 144);
  g.fillStyle = `#${base.clone().offsetHSL(0, 0, -.35).getHexString()}`;
  g.font = 'bold 72px -apple-system, "Apple SD Gothic Neo", sans-serif';
  g.textAlign = 'center'; // 텍스처 가운데가 병 정면(카메라 쪽)
  g.fillText(text.slice(0, 10), 512, 152);
  g.setLineDash([10, 8]); g.strokeStyle = '#444'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(683, 0); g.lineTo(683, 256); g.stroke(); // 절취선: 둥근 라벨의 이음새 자리(2/3)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- 사진 입히기 ----------
// 사진에서 box 영역을 잘라 캔버스로. 너무 작은 영역이면 null
function cropCanvas(photo, box, maxSide = 1024) {
  if (!photo || !box) return null;
  const [x, y, w, h] = box;
  const sx = x * photo.width, sy = y * photo.height, sw = w * photo.width, sh = h * photo.height;
  if (sw < 12 || sh < 12) return null;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement('canvas');
  c.width = Math.round(sw * k); c.height = Math.round(sh * k);
  c.getContext('2d').drawImage(photo, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
function toTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// 둘러싸는 라벨용: 사진에 보이는 앞쪽 절반을 가운데에 두고, 안 보이는 뒤쪽은 양 끝 색을 늘려 채운다
function wrapTexture(crop) {
  const c = document.createElement('canvas');
  c.width = crop.width * 2; c.height = crop.height;
  const g = c.getContext('2d'), q = crop.width / 2;
  g.drawImage(crop, 0, 0, 1, crop.height, 0, 0, q + 1, crop.height);
  g.drawImage(crop, crop.width - 1, 0, 1, crop.height, q + crop.width - 1, 0, q + 1, crop.height);
  g.drawImage(crop, q, 0);
  return toTexture(c);
}

// ---------- 재질 ----------
function realMaterial(part, role, item, crop, round, pouch = false, shape = '') {
  const color = new THREE.Color(part.color ?? CATEGORY_COLORS[part.category] ?? '#9aa5b1');
  const m = `${part.material} ${part.name}`.toLowerCase();
  if (role === 'label' || role === 'sleeve') {
    const map = crop ? (round ? wrapTexture(crop) : toTexture(crop)) : role === 'label' ? labelTexture(color, item) : null;
    if (map && round && role === 'label') { map.wrapS = THREE.RepeatWrapping; map.offset.x = LABEL_SHIFT; }
    if (map) return new THREE.MeshStandardMaterial({ map, roughness: .4, side: THREE.DoubleSide });
  }
  if (role === 'lid' && shape === 'cup') { // 아이스컵 뚜껑: 살짝 뿌연 투명 플라스틱
    return new THREE.MeshPhysicalMaterial({ color: '#e8f1f5', roughness: .12, clearcoat: 1, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide });
  }
  if (role === 'straw') return new THREE.MeshPhysicalMaterial({ color, roughness: .3, clearcoat: .5, transparent: true, opacity: .88, side: THREE.DoubleSide });
  if (role === 'sleeve' && !crop && round) return new THREE.MeshStandardMaterial({ map: sleevePrint(color), roughness: .95, side: THREE.DoubleSide });
  if (role === 'body' && pouch && !crop) {
    // 봉지: 살짝 반짝이는 필름에 인쇄 띠와 품목 이름
    return new THREE.MeshPhysicalMaterial({ map: pouchPrint(color, item), metalness: .35, roughness: .32, clearcoat: .6, side: THREE.DoubleSide });
  }
  if ((role === 'body' || (role === 'lid' && shape === 'container')) && /pet|투명|유리|glass/.test(m)) {
    // 색 있는 유리(소주병 등)는 색을 살리고, 투명 페트는 맑게
    const tinted = color.getHSL({}).s > .3;
    return new THREE.MeshPhysicalMaterial({
      color: color.clone().lerp(new THREE.Color('#ffffff'), tinted ? .3 : .5), transmission: tinted ? .92 : 1, roughness: tinted ? .02 : .05,
      thickness: tinted ? .12 : .3, ior: 1.5, clearcoat: 1, side: THREE.DoubleSide, specularIntensity: 1,
      attenuationColor: color, attenuationDistance: tinted ? 1.1 : Infinity,
    });
  }
  if (shape === 'can') { // 캔은 몸통도 윗면도 알루미늄 색. 몸통 인쇄는 따로 감는다
    return new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: .9, roughness: .25, side: THREE.DoubleSide });
  }
  if (/알루미늄|금속|철|스틸|aluminum|steel|metal/.test(m) || part.category === '캔류' || part.category === '고철') {
    return new THREE.MeshStandardMaterial({ color, metalness: .9, roughness: .28 });
  }
  if (/종이|골판지|paper|카드보드/.test(m) || part.category === '종이' || part.category === '종이팩') {
    return new THREE.MeshStandardMaterial({ color, roughness: .9, side: THREE.DoubleSide });
  }
  return new THREE.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .4, side: THREE.DoubleSide });
}

// ---------- 분해 동작 ----------
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const seg = (t, a, b) => clamp01((t - a) / (b - a)); // 전체 진행 t에서 [a,b] 구간 진행
// 내용물(투명한 병·컵만 보인다). 투과 재질 너머로 보이도록 불투명 재질을 쓴다
const FILL_LOOK = { water: '#3f9be0', drink: '#dcebf0', ice: '#6b4126', milk: '#fbfbf7', soup: '#c8501e' };
const FILL_LEVEL = { bottle: .72, glass: .62, cup: .8 };
// 비울 때 떨어지는 방울 색
const DROP_LOOK = { water: '#7cc0ea', drink: '#cfe3ea', ice: '#6b4126', milk: '#ffffff', soup: '#c8501e' };

function fillMesh(kind, S, fill) {
  const lvl = FILL_LEVEL[kind];
  if (!lvl || !fill) return null;
  const top = S.h * lvl, inner = S.h * .95, pts = [[0, .04]];
  for (let y = .04; y <= inner + 1e-6; y += .02) pts.push([S.R(Math.min(y, S.h)) * .9, y]);
  pts.push([0, inner]);
  // 액체 표면 = 세계 좌표의 수평면. 기울여도 표면은 수평이고, 높이(constant)만 바꾼다
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), top);
  const m = new THREE.Mesh(lathe(pts), new THREE.MeshStandardMaterial({ color: FILL_LOOK[fill] ?? '#9fd0ee', roughness: .15, side: THREE.DoubleSide, clippingPlanes: [plane], transparent: fill === 'drink', opacity: fill === 'drink' ? .45 : 1, depthWrite: fill !== 'drink' }));
  m.userData = { plane, lvl };
  if (fill === 'ice') { // 얼음 조각
    for (let k = 0; k < 6; k++) {
      const cube = new THREE.Mesh(new RoundedBoxGeometry(.15, .13, .15, 3, .035), new THREE.MeshPhysicalMaterial({ color: '#f3fbff', roughness: .08, clearcoat: 1, transparent: true, opacity: .72, clippingPlanes: [plane] }));
      const a = k * 2.1, r = .18 + (k % 2) * .1;
      cube.position.set(Math.cos(a) * r, top - .1 - (k % 3) * .2, Math.sin(a) * r);
      cube.rotation.set(a, a * .7, k * .5);
      cube.scale.set(.85 + (k % 3) * .15, .9 + (k % 2) * .2, 1 - (k % 3) * .08); // 녹아서 제각각
      m.add(cube);
    }
  }
  return m;
}

// 라벨 말림: 떼는 끝(front)이 지나간 곳은 반지름 rr의 롤로 감긴다. 감길수록 롤이 조금씩 굵어진다
function curl(d, rr0) {
  const ang = d / rr0, rr = rr0 * (1 + .22 * ang / (2 * Math.PI));
  return { back: rr * Math.sin(ang), lift: rr * (1 - Math.cos(ang)) };
}
function peelPrep(mesh, role, S) {
  const g = mesh.geometry, pos = g.attributes.position, orig = Float32Array.from(pos.array);
  const round = S.round && (role === 'label' || role === 'sleeve');
  if (round) return { g, pos, orig, round, th0: role === 'label' ? LABEL_SEAM : Math.PI + FACE_TURN, uv: g.attributes.uv };
  // 평평한 부품: 라벨·스티커는 x 방향으로 앞(z)으로 들리고, 은박 뚜껑은 손잡이(+z) 쪽부터 위(y)로 들린다
  const lid = role === 'lid';
  const al = lid ? 2 : 0, nr = lid ? 1 : 2, dir = lid ? -1 : 1;
  let min = Infinity, max = -Infinity, ymax = -Infinity;
  for (let i = 0; i < orig.length; i += 3) { min = Math.min(min, orig[i + al]); max = Math.max(max, orig[i + al]); ymax = Math.max(ymax, orig[i + 1]); }
  return { g, pos, orig, round, al, nr, dir, min, max, ymax, skew: lid ? 0 : .35 };
}
function peelAt(P, p) {
  const { pos, orig } = P, a = pos.array, rr0 = .045;
  if (P.round) {
    for (let i = 0; i < orig.length; i += 3) {
      const x = orig[i], z = orig[i + 2], R = Math.hypot(x, z) || 1e-6;
      const L = 2 * Math.PI * R, f = p * (L + 1.2);
      const s = P.uv.getX(i / 3) * L; // 이음새 양끝 점이 섞이지 않게 둘레 위치는 uv로 읽는다
      if (s >= f) { a[i] = x; a[i + 2] = z; continue; }
      const c = curl(f - s, rr0), th = P.th0 + (f - c.back) / R, R2 = R + c.lift;
      a[i] = R2 * Math.sin(th); a[i + 2] = R2 * Math.cos(th);
    }
  } else {
    const L = P.max - P.min, f = p * (L + .8 + P.skew);
    for (let i = 0; i < orig.length; i += 3) {
      for (let k = 0; k < 3; k++) a[i + k] = orig[i + k];
      const v = orig[i + P.al], s = (P.dir > 0 ? v - P.min : P.max - v) + P.skew * (P.ymax - orig[i + 1]); // 위 모서리부터 들린다
      if (s >= f) continue;
      const c = curl(f - s, rr0), along = f - c.back;
      a[i + P.al] = P.dir > 0 ? P.min + along : P.max - along;
      a[i + P.nr] = orig[i + P.nr] + c.lift;
    }
  }
  pos.needsUpdate = true;
  P.g.computeVertexNormals();
  P.g.computeBoundingSphere();
}

// 몸통 찌그러뜨리기: 옆으로 눕혀 위에서 밟은 것처럼 납작해진다 (y는 바닥 기준 길이 방향, oy는 자식 메시 높이)
// 지역 x가 눕힌 뒤의 위아래 방향. 캔은 양 끝 테두리가 단단해 덜 눌리고, 페트병은 목·바닥이 덜 눌리며 옆면에 굵은 주름이 진다
const CRUSH_FLAT = .8; // 가장 많이 눌리는 곳의 납작해지는 비율
const crushLen = (kind, e) => 1 - (kind === 'can' ? .05 : .09) * e; // 눌리면서 길이도 조금 줄어든다
function crushWeight(kind, u) {
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  if (kind === 'can') return .45 + .55 * ss(0, .14, u) * ss(1, .86, u);
  return .3 + .7 * ss(0, .1, u) * ss(.86, .66, u); // 병목(u>.7)은 거의 안 눌린다
}
function crushAt(P, e, kind, h) {
  const { pos, orig } = P, a = pos.array, oy = P.oy ?? 0, L = crushLen(kind, e);
  for (let i = 0; i < orig.length; i += 3) {
    const x = orig[i], z = orig[i + 2], yg = orig[i + 1] + oy;
    const u = Math.min(1, Math.max(0, yg / h)), w = crushWeight(kind, u) * e;
    const r = Math.hypot(x, z) || 1e-6, side = Math.abs(z) / r; // 옆구리(=눌려서 접히는 곳)일수록 1
    const crease = kind === 'can'
      ? .025 * Math.sin(u * 26 + Math.sign(z) * 1.3) * side
      : .045 * Math.sin(u * 17 + Math.sign(z) * 2.1) * side + .02 * Math.sin(u * 41) * (1 - side);
    const lift = (P.lift ?? 0) * e; // 몸통 위에 감긴 인쇄 띠는 눌려도 몸통보다 조금 바깥에
    a[i] = x * (1 - CRUSH_FLAT * w) + (crease * w + lift) * Math.sign(x || 1);
    a[i + 1] = yg * L - oy;
    a[i + 2] = z * (1 + .32 * w * (1 - side * .3)) + lift * Math.sign(z || 1) * .5; // 눌린 만큼 옆으로 퍼진다
  }
  pos.needsUpdate = true;
  P.g.computeVertexNormals();
  P.g.computeBoundingSphere();
}

// ---------- 보기 ----------
// show 대신: showShelf(물건들) 선반 / showItem(물건) 한 물건과 수거함 / play(단계) 분해 동작 하나
export function createMeshViewer(canvas, overlay) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true; // 내용물 수평 표면
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 5, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 });
  scene.add(sun);

  const css = new CSS2DRenderer({ element: overlay });
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 2;
  controls.maxDistance = 14;

  let world = null; // { group, items: [{ root, parts, kind, S, fill, item }], bins: Map<cat,{group,center}>, frame, shelf }
  let pickCb = () => {};
  let tweens = [];
  let drops = [];

  // 시간에 따라 fn(0..1)을 부른다. instant면 바로 끝 상태로
  function tween(ctx, ms, fn) {
    if (ctx.world !== world) return Promise.resolve(); // 다른 물건으로 바뀐 뒤 남은 동작은 버린다
    if (ctx.instant) { fn(1); return Promise.resolve(); }
    return new Promise((resolve) => tweens.push({ start: performance.now(), ms, fn, resolve }));
  }
  function stepTweens(now) {
    const live = tweens; tweens = [];
    for (const t of live) {
      const k = clamp01((now - t.start) / t.ms);
      t.fn(k);
      if (k < 1) tweens.push(t); else t.resolve();
    }
  }
  const dropGeo = new THREE.SphereGeometry(.035, 10, 8);
  const iceGeo = new RoundedBoxGeometry(.1, .1, .1, 2, .02);
  function spawnDrop(at, fill, vel = null, iceChance = .35) {
    const ice = fill === 'ice' && Math.random() < iceChance;
    const m = new THREE.Mesh(ice ? iceGeo : dropGeo, new THREE.MeshStandardMaterial({ color: ice ? '#eef8fc' : DROP_LOOK[fill] ?? '#7cc0ea', roughness: .1, transparent: true }));
    m.position.copy(at);
    world.group.add(m);
    if (!ice) m.scale.setScalar(.5 + Math.random() * .7);
    drops.push({ m, ice, v: vel ?? new THREE.Vector3(-.6 - Math.random() * .5, -.2, (Math.random() - .5) * .4), born: performance.now() });
  }
  // 물줄기: 입구에서 포물선으로 떨어지는 관. 매 프레임 새로 만든다. 바닥에 닿은 곳에 물결과 튀는 방울
  let stream = null, ripples = [], lastRipple = 0, basin = null; // basin: 지금 놓인 개수대 {x, z, y}
  const floorAt = (q) => (basin && Math.abs(q.x - basin.x) < SINK.hx + .02 && Math.abs(q.z - basin.z) < SINK.hz + .02 ? basin.y : .01);
  const G = new THREE.Vector3(0, -9, 0);
  function setStream(from, vel, flow, fill) {
    if (!stream) {
      stream = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: DROP_LOOK[fill] ?? '#7cc0ea', roughness: .05, transparent: true, opacity: .85 }));
      world.group.add(stream);
    }
    if (flow <= .02) { stream.visible = false; return null; }
    stream.visible = true;
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const t = k * .018, q = from.clone().addScaledVector(vel, t).addScaledVector(G, .5 * t * t);
      const fl = floorAt(q);
      if (q.y <= fl) { q.y = fl; pts.push(q); break; }
      pts.push(q);
    }
    if (pts.length < 2) return null;
    stream.geometry.dispose();
    stream.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .012 + .035 * Math.sqrt(flow), 10, false);
    return pts[pts.length - 1];
  }
  function splash(at, fill, now) {
    for (let k = 0; k < 2; k++) {
      const a = Math.random() * Math.PI * 2, sp = .6 + Math.random() * .9;
      spawnDrop(at.clone().setY(at.y + .02), fill, new THREE.Vector3(Math.cos(a) * sp * .6, .9 + Math.random() * .9, Math.sin(a) * sp * .6), .15);
    }
    if (now - lastRipple > 220) {
      lastRipple = now;
      const ring = new THREE.Mesh(new THREE.RingGeometry(.06, .085, 32), new THREE.MeshBasicMaterial({ color: DROP_LOOK[fill] ?? '#7cc0ea', transparent: true, opacity: .7, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.copy(at).setY(at.y + .004);
      world.group.add(ring);
      ripples.push({ ring, born: now });
    }
  }
  function stepRipples(now) {
    ripples = ripples.filter((r) => {
      const age = (now - r.born) / 1000;
      r.ring.scale.setScalar(1 + age * 7);
      r.ring.material.opacity = .7 * (1 - age / .9);
      if (age > .9) { r.ring.removeFromParent(); r.ring.geometry.dispose(); r.ring.material.dispose(); return false; }
      return true;
    });
  }

  let last = performance.now();
  function stepDrops(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    drops = drops.filter((d) => {
      d.v.y -= 9 * dt;
      d.m.position.addScaledVector(d.v, dt);
      const age = (now - d.born) / 1000;
      const life = d.ice ? 3 : 1, fl = floorAt(d.m.position);
      if (d.ice && d.m.position.y < fl + .05) { // 얼음은 개수대 바닥에 떨어져 미끄러지다 멈춘다
        d.m.position.y = fl + .05; d.v.y = Math.abs(d.v.y) * .25; d.v.x *= .8; d.v.z *= .8;
      }
      d.m.material.opacity = 1 - clamp01((age - (life - .4)) / .4);
      if ((!d.ice && d.m.position.y < fl + .005) || age > life) { d.m.removeFromParent(); d.m.material.dispose(); return false; }
      return true;
    });
  }

  function disposeWorld() {
    for (const t of tweens) t.resolve();
    tweens = []; drops = []; ripples = []; stream = null; basin = null;
    if (!world) return;
    world.caps?.remove();
    scene.remove(world.group);
    world.group.traverse((o) => {
      if (o.geometry && o.geometry !== dropGeo && o.geometry !== iceGeo) o.geometry.dispose();
      for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); }
      if (o.isCSS2DObject) o.element.remove();
    });
    world = null;
  }

  function makeBin(category, x, z) {
    const g = new THREE.Group();
    const color = new THREE.Color(CATEGORY_COLORS[category]);
    const plastic = new THREE.MeshPhysicalMaterial({ color, roughness: .45, clearcoat: .3, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(binGeometry(), plastic);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    const { h, hz, hx, flare: f } = BIN;
    // 뚜껑: 뒤쪽 경첩을 축으로 열린다
    const lidW = (hx + BIN_OUT) * 2 + .01, lidD = (hz + BIN_OUT) * 2 + .01;
    const lidMat = new THREE.MeshPhysicalMaterial({ color: color.clone().offsetHSL(0, 0, -.06), roughness: .4, clearcoat: .4 });
    const lid = new THREE.Mesh(new RoundedBoxGeometry(lidW, .045, lidD, 3, .018), lidMat);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(.22, .035, .05, 2, .012), lidMat);
    lid.position.set(0, .0225, lidD / 2); grip.position.set(0, .005, lidD + .015);
    const hinge = new THREE.Group();
    hinge.position.set(0, h + .04, -lidD / 2);
    hinge.add(lid, grip);
    lid.castShadow = grip.castShadow = true;
    g.add(hinge);
    // 뒤쪽 바퀴 두 개와 축
    const tire = new THREE.MeshStandardMaterial({ color: '#2b2f33', roughness: .8 });
    for (const sx of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .045, 24).rotateZ(Math.PI / 2), tire);
      wheel.position.set(sx * (hx - .03), .065, -hz - .02); wheel.castShadow = true;
      g.add(wheel);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, hx * 2 - .06, 8).rotateZ(Math.PI / 2), tire);
    axle.position.set(0, .065, -hz - .02); g.add(axle);
    // 앞면 표지판 (위로 벌어진 벽 기울기에 맞춘다)
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshStandardMaterial({ map: binPlate(category, color), roughness: .6 }));
    plate.rotation.x = -Math.atan(f / h); plate.position.set(0, h * .55, hz + f * .55 + .004);
    g.add(plate);
    // 뚜껑이 열렸을 때 차지하는 자리 (화면 맞춤용, 보이지 않음)
    const room = new THREE.Mesh(new THREE.BoxGeometry(lidW, lidD, .05), new THREE.MeshBasicMaterial({ visible: false }));
    room.position.set(0, h + lidD / 2, -lidD / 2); g.add(room);
    const tag = document.createElement('div');
    tag.className = 'bin-tag'; const tc = tagColors(category); tag.style.background = tc.bg; tag.style.color = tc.fg; tag.textContent = category;
    const label = new CSS2DObject(tag); label.position.set(0, h + .2, hz + .1); g.add(label);
    g.position.set(x, 0, z);
    return { group: g, mesh, hinge, center: new THREE.Vector3(x, h * .45, z), mouth: new THREE.Vector3(x, h + .25, z + .02) };
  }

  // 물건 하나의 3D 모형 (부품마다 피벗을 두어 따로 움직인다)
  function buildItem(item) {
    const kind = shapeKind(item);
    const S = SHAPES[kind];
    const root = new THREE.Group();
    const parts = new Map();
    const seen = {}; let hasBody = false;
    for (const part of item.parts) {
      let role = part.role;
      if (role === 'body' && hasBody) role = 'other';
      if (role === 'body') hasBody = true;
      const n = seen[role] = (seen[role] ?? -1) + 1;
      const geo = role === 'body' ? bodyGeometry(kind, S, true)
        : kind === 'parcel' && /테이프/.test(part.name) ? tapeGeometry(S)
        : roleGeometry(role, kind, S, n, true);
      geo.computeBoundingBox();
      const home = geo.boundingBox.getCenter(new THREE.Vector3());
      const crop = cropCanvas(item.photo, part.box);
      const mesh = new THREE.Mesh(geo, realMaterial(part, role, item.item, crop, S.round, !!S.pouch, kind));
      mesh.castShadow = true;
      mesh.position.copy(home).negate(); // 피벗(부품 중심) 기준
      if (role === 'body' && kind === 'can' && !item.parts.some((q) => q.role === 'lid')) { // 윗면·따개는 몸통과 한 덩어리 (떼지 않는다)
        mesh.add(canTopGroup());
      }
      if (role === 'body' && kind === 'can') { // 알루미늄 몸통 위에 인쇄 띠
        const sleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(.4 * 1.004, .4 * 1.004, 1.14, 96, 28, true, Math.PI + FACE_TURN),
          new THREE.MeshPhysicalMaterial({ map: crop ? wrapTexture(crop) : canPrint(new THREE.Color(part.color ?? '#d62828'), item.item), metalness: .5, roughness: .3, clearcoat: .8 }));
        sleeve.position.set(0, .72, 0);
        mesh.add(sleeve);
      }
      if (role === 'body' && kind === 'parcel') { // 윗면 날개 이음새
        const seam = new THREE.Mesh(new THREE.PlaneGeometry(S.hx * 2, .012), new THREE.MeshBasicMaterial({ color: 0x6b4a2b }));
        seam.rotation.x = -Math.PI / 2; seam.position.set(0, S.h + .002, 0);
        mesh.add(seam);
      }
      if (role === 'body' && kind === 'container') { // 바닥에 남은 양념 자국 (씻어서 버리라는 뜻)
        const sauce = new THREE.Mesh(new THREE.CircleGeometry(.2, 32), new THREE.MeshStandardMaterial({ color: '#c8501e', roughness: .35, transparent: true, opacity: .55 }));
        sauce.scale.set(1.5, .9, 1); sauce.rotation.x = -Math.PI / 2; sauce.position.set(-.08, TRAY.wall + .012, -.1);
        const sauce2 = sauce.clone(); sauce2.scale.set(.5, .4, 1); sauce2.position.set(.32, TRAY.wall + .013, -.22);
        mesh.add(sauce, sauce2);
      }
      if (!crop && role === 'body' && kind === 'ramen') { // 종이 용기 겉 인쇄
        const r = (y) => .38 + .14 * (y / .95);
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(r(.93) * 1.006, r(.04) * 1.006, .89, 96, 1, true, Math.PI + FACE_TURN),
          new THREE.MeshStandardMaterial({ map: ramenPrint(item.item), roughness: .55 }));
        wrap.position.y = .485;
        mesh.add(wrap);
      }
      if (!crop && role === 'body' && kind === 'carton') { // 옆면 인쇄
        const accent = item.parts.find((p) => p.role === 'cap')?.color ?? '#1565c0';
        const tex = cartonSidePrint(accent);
        for (const sx of [-1, 1]) {
          const side = new THREE.Mesh(new THREE.PlaneGeometry(S.hz * 2 * .96, S.h * .96), new THREE.MeshStandardMaterial({ map: tex, roughness: .8 }));
          side.rotation.y = sx * Math.PI / 2; side.position.set(sx * (S.hx + .003), S.h / 2, 0);
          mesh.add(side);
        }
      }
      if (!crop && role === 'body' && kind === 'carton') { // 앞면 인쇄
        const accent = item.parts.find((p) => p.role === 'cap')?.color ?? '#1565c0';
        const front = new THREE.Mesh(new THREE.PlaneGeometry(S.hx * 2 * .98, S.h * .96), new THREE.MeshStandardMaterial({ map: cartonPrint(accent, item.item), roughness: .8 }));
        front.position.set(0, S.h / 2, S.hz + .003);
        mesh.add(front);
      }
      if (crop && role === 'body' && !S.round && !S.pouch) {
        const decal = new THREE.Mesh(new THREE.PlaneGeometry(S.hx * 2 * .96, S.h * .94), new THREE.MeshStandardMaterial({ map: toTexture(crop), roughness: .5 }));
        decal.position.set(0, S.h / 2, S.hz + .004);
        mesh.add(decal);
      }
      if (role === 'label' && S.round) { // 둥근 라벨: 바깥은 인쇄, 안쪽은 흰 접착면 (같은 모양을 공유해 함께 말린다)
        mesh.material.side = THREE.FrontSide;
        mesh.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: .7, side: THREE.BackSide })));
      } else if (role === 'label' && geo.type === 'BoxGeometry') { // 평평한 스티커: 뒷면(-z)만 흰 종이
        const back = new THREE.MeshStandardMaterial({ color: '#f3f1ea', roughness: .7 });
        mesh.material = [0, 1, 2, 3, 4, 5].map((k) => (k === 5 ? back : mesh.material));
      }
      if (geo.userData.tape) { mesh.material.side = THREE.DoubleSide; mesh.material.roughness = .25; mesh.material.transparent = true; mesh.material.opacity = .92; }
      let fill = null;
      if (role === 'body') { fill = fillMesh(kind, S, item.fill); if (fill) mesh.add(fill); }
      const pivot = new THREE.Group();
      pivot.position.copy(home);
      pivot.add(mesh);
      root.add(pivot);
      parts.set(part.id, { pivot, mesh, home, role, category: part.category, fill, gone: false });
    }
    if (!hasBody) { // 몸통 정보가 없으면 회색 기준 몸통
      root.add(new THREE.Mesh(bodyGeometry(kind, S, false), new THREE.MeshStandardMaterial({ color: 0xcfd6dc, transparent: true, opacity: .35 })));
    }
    return { root, parts, kind, S, item, body: [...parts.values()].find((p) => p.role === 'body') ?? null };
  }

  function addGround(group, size = 14) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity: .18 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.userData.ground = true;
    group.add(ground);
  }
  function finish(group, extra, room = null) {
    scene.add(group);
    const frame = new THREE.Box3();
    for (const o of group.children) if (!o.userData.ground) frame.expandByObject(o);
    if (extra.shelf && extra.items.length > 1) frame.min.y -= (frame.max.y - frame.min.y) * .2; // 물건이 여럿이면 아래 캡션에 가리지 않게 조금 올린다
    if (room) frame.union(room); // 비우려고 기울일 자리까지 화면에 담는다
    world = { group, frame: frame.expandByScalar(.1), ...extra };
    fit();
  }

  // 선반: 탭에 속한 물건을 나란히 놓는다. 누르면 onPick(번호)
  function showShelf(items) {
    disposeWorld();
    const group = new THREE.Group();
    const built = items.map(({ item, index }) => {
      const b = buildItem(item);
      b.root.traverse((o) => { o.userData.pick = index; });
      return b;
    });
    const gap = .55;
    const widths = built.map((b) => b.S.ext * 2);
    let x = -(widths.reduce((s, w) => s + w, 0) + gap * (built.length - 1)) / 2;
    built.forEach((b, k) => { b.root.position.x = x + widths[k] / 2; x += widths[k] + gap; group.add(b.root); });
    addGround(group, 20);
    // 이름은 화면 아래 구석에 고정한 캡션으로. 왼쪽 물건부터 차례로 놓고, 하나면 오른쪽 아래에 둔다 (guide.css)
    // 눌러도(키보드로도) 물건이 열린다
    const caps = document.createElement('div');
    caps.className = 'shelf-caps';
    caps.append(...items.map(({ item, index }) => {
      const cap = document.createElement('button');
      cap.type = 'button'; cap.textContent = item.item;
      cap.addEventListener('click', () => pickCb(index));
      return cap;
    }));
    overlay.append(caps);
    finish(group, { items: built, bins: new Map(), shelf: true, caps });
  }

  // 물건 하나 + 부품이 들어갈 수거함 (함께 버리는 부품은 몸통 통으로 간다)
  function showItem(item) {
    disposeWorld();
    const group = new THREE.Group();
    const b = buildItem(item);
    group.add(b.root);
    const bins = new Map();
    const body = item.parts.find((p) => p.role === 'body');
    const cats = [...new Set([body?.category, ...item.parts.filter((p) => p.action !== 'keep').map((p) => p.category)].filter(Boolean))];
    const line = cats.length > 2;
    cats.forEach((cat, i) => {
      const bin = line
        ? makeBin(cat, (i - (cats.length - 1) / 2) * .95, b.S.ext + .8)
        : makeBin(cat, b.S.ext + .85 + i * .85, 0);
      bins.set(cat, bin); group.add(bin.group);
    });
    addGround(group);
    const room = item.fill ? new THREE.Box3(new THREE.Vector3(-b.S.h * .75, 0, -.3), new THREE.Vector3(0, b.S.h * .8, .3)) : null;
    finish(group, { items: [b], bins, shelf: false }, room);
  }

  // ----- 동작 -----
  const tmp = new THREE.Vector3();
  function fly(ctx, p) {
    const bin = world.bins.get(p.category);
    if (!bin) { p.pivot.visible = false; p.gone = true; return Promise.resolve(); }
    const from = p.pivot.position.clone(), s0 = p.pivot.scale.clone(), r0 = p.pivot.rotation.y;
    const rx0 = p.pivot.rotation.x, rz0 = p.pivot.rotation.z; // 눕혀 둔 것(펼친 상자 등)은 날아가며 세워서 입구로 꽂는다
    // 입구에 들어갈 크기: 부품의 가장 긴 변이 통 입구 폭의 80%가 되게
    const size = new THREE.Box3().setFromObject(p.pivot).getSize(new THREE.Vector3());
    const fitK = Math.min(1, (BIN.hz * 2 * .8) / Math.max(size.x, size.y, size.z, .01));
    const OPEN = -1.95;
    const lidTo = (a0, a1, ms) => tween(ctx, ms, (t) => { bin.hinge.rotation.x = a0 + (a1 - a0) * ease(t); });
    const open = bin.hinge.rotation.x < -.5 ? Promise.resolve() : lidTo(bin.hinge.rotation.x, OPEN, 380);
    const arc = tween(ctx, 820, (t) => {
      const e = ease(t);
      tmp.copy(from).lerp(bin.mouth, e); tmp.y += Math.sin(Math.PI * e) * .7;
      p.pivot.position.copy(tmp);
      p.pivot.scale.copy(s0).multiplyScalar(1 + (fitK - 1) * e);
      p.pivot.rotation.set(rx0 * (1 - e), r0 + e * Math.PI * (Math.abs(rx0) > .5 ? 2 : 1.5), rz0 * (1 - e));
    });
    return Promise.all([open, arc])
      .then(() => tween(ctx, 260, (t) => { // 통 속으로 쏙
        const e = t * t;
        p.pivot.position.set(bin.mouth.x, bin.mouth.y + (bin.center.y - bin.mouth.y) * e, bin.mouth.z);
        if (t >= 1) { p.pivot.visible = false; p.gone = true; }
      }))
      .then(() => lidTo(OPEN, 0, 260))
      .then(() => tween(ctx, 300, (t) => { // 뚜껑이 닫히며 통이 살짝 들썩
        const k = Math.sin(t * Math.PI * 2) * (1 - t) * .06;
        bin.group.scale.set(1 + k, 1 - k, 1 + k);
      }));
  }

  function mouthOf(b) {
    const { S, kind, parts } = b;
    if (kind === 'can') return new THREE.Vector3(0, S.h, .13); // 따개 구멍
    if (S.round) return new THREE.Vector3(0, S.h, 0); // 병목·컵 위
    const cap = [...parts.values()].find((p) => p.role === 'cap');
    if (cap) return cap.home.clone(); // 우유팩 주둥이·파우치 마개 자리
    return new THREE.Vector3(0, S.h, 0);
  }

  // 캔 따기: 손가락 고리를 들어 올리면 앞코가 절취선을 눌러 구멍이 열리고, 따개는 다시 눕는다
  async function openCan(ctx, b) {
    let top = null;
    b.body?.mesh.traverse((o) => { if (o.userData.canTop) top = o.userData.canTop; });
    if (!top || top.opened) return;
    top.opened = true;
    const { tab, hole } = top;
    if (!ctx.instant) await camTo(ctx, new THREE.Vector3(0, b.S.h, 0), 2.1);
    await tween(ctx, 450, (t) => { tab.rotation.x = 1.15 * ease(t); });
    hole.visible = true;
    await tween(ctx, 220, (t) => { const k = Math.max(.001, ease(t)); hole.scale.set(k, 1, k); });
    await tween(ctx, 400, (t) => { tab.rotation.x = 1.15 - .95 * ease(t); });
  }

  async function empty(ctx, b) {
    const { root, S } = b;
    if (b.kind === 'can') await openCan(ctx, b);
    const caps = [...b.parts.values()].filter((p) => p.role === 'cap' && !p.gone); // 닫아서 버릴 뚜껑은 잠깐 열었다 닫는다
    const fill = b.body?.fill, plane = fill?.userData.plane, lvl = fill?.userData.lvl ?? .7;
    // 몸통 가운데를 축으로 기울인다 (바닥을 뚫지 않게)
    const ang = 1.95, hc = S.h / 2;
    // a: 기울기, up: 들어 올린 높이, cx: 싱크대 쪽으로 옮긴 거리
    const tilt = (a, up, cx = 0) => { root.rotation.z = a; root.position.set(hc * Math.sin(a) + cx, hc - hc * Math.cos(a) + up, 0); };
    const mouth = mouthOf(b);
    const axis = new THREE.Vector3(), mw = new THREE.Vector3(), box = new THREE.Box3();
    // 수평 표면 높이: 기울기에 따라 단면이 넓어지며 낮아지되, 입구보다 높을 수 없다
    let left = 1;
    const level = () => {
      root.updateMatrixWorld(true);
      mw.copy(mouth); root.localToWorld(mw);
      if (!plane) return;
      box.setFromObject(fill, false);
      const a = Math.abs(root.rotation.z), c = root.position.y + hc;
      const full = c + (lvl - .5) * (S.h * Math.abs(Math.cos(a)) + 2 * S.ext * Math.sin(a));
      plane.constant = box.min.y + (Math.min(full, mw.y - .03) - box.min.y) * left;
    };
    const flowDir = () => axis.set(0, 1, 0).applyQuaternion(root.quaternion).multiplyScalar(.9);

    // 싱크대 자리: 다 기울였을 때 물줄기가 개수대 바닥 높이에 닿는 곳
    let sink = null, up = .15, carry = 0;
    if (!ctx.instant) {
      // 싱크대는 물건 왼쪽에 떨어뜨려 둔다 (하부장 오른쪽 끝이 물건에서 한 뼘 떨어지게)
      const sx = -(S.ext + .15) - (SINK.hx + .16);
      // 물건을 들어(테두리보다 높게) 싱크대 위로 옮겨 붓는다
      tilt(ang, 0); root.updateMatrixWorld(true);
      up = Math.max(SINK.H + .1, SINK.H + .12 - new THREE.Box3().setFromObject(root).min.y);
      tilt(ang, up); level();
      const q = mw.clone(), v = flowDir(), yHit = SINK.H - SINK.depth * .5;
      for (let k = 0; k < 80 && q.y > yHit; k++) { q.addScaledVector(v, .01); v.addScaledVector(G, .01); }
      carry = Math.min(0, sx + .08 - q.x); // 물줄기가 개수대 가운데쯤 떨어지게
      tilt(0, 0); level();
      sink = sinkModel();
      sink.group.position.set(sx, 0, 0);
      sink.group.scale.set(1, .001, 1);
      sink.pool.material.color.set(DROP_LOOK[b.item.fill] ?? '#7cc0ea');
      world.group.add(sink.group);
      basin = { x: sx, z: 0, y: SINK.H - SINK.depth + .012 };
    }
    const camT = new THREE.Vector3(sink ? sink.group.position.x * .5 : -S.h * .45, Math.max(S.h * .35, .5), 0);
    // 앞줄에 놓인 수거함은 싱크대를 가리니 비우는 동안 잠깐 내려 둔다
    const front = sink ? [...world.bins.values()].filter((bin) => bin.group.position.z > .3) : [];
    const binsTo = (k0, k1, ms) => tween(ctx, ms, (t) => { const k = Math.max(.001, k0 + (k1 - k0) * ease(t)); for (const bin of front) { bin.group.scale.setScalar(k); for (const c of bin.group.children) if (c.isCSS2DObject) c.visible = k > .3; } });
    await Promise.all([
      camTo(ctx, camT, S.h * 1.2 + 3.5),
      sink ? tween(ctx, 600, (t) => { sink.group.scale.y = Math.max(.001, ease(t)); }) : null,
      front.length ? binsTo(1, 0, 400) : null,
    ]);
    await tween(ctx, 400, (t) => { for (const c of caps) { c.pivot.position.y = c.home.y + .35 * ease(t); c.pivot.rotation.y = 3 * ease(t); } });
    // 먼저 들어 올리고(싱크대 테두리를 넘게), 옮기면서 기울인다
    await tween(ctx, 1100, (t) => {
      const lift = ease(seg(t, 0, .4)), move = ease(seg(t, .3, 1));
      tilt(ang * move, up * lift, carry * move); level();
    });
    const fillKind = b.item.fill;
    let lastIce = 0;
    await tween(ctx, 1600, (t) => {
      left = 1 - t;
      level();
      if (ctx.instant) return;
      const now = performance.now();
      const hit = setStream(mw, flowDir(), Math.pow(1 - t, .7), fillKind);
      if (hit) splash(hit, fillKind, now);
      if (sink && fillKind !== 'ice') sink.pool.material.opacity = .5 * Math.min(1, t * 2.2) * (1 - Math.max(0, t - .7) / .3 * .5);
      if (fillKind === 'ice' && now - lastIce > 160 && t < .8) { // 얼음 조각이 굴러 나온다
        lastIce = now;
        spawnDrop(mw.clone(), 'ice', flowDir().multiplyScalar(1.3).add(new THREE.Vector3(0, .4, (Math.random() - .5) * .5)), 1);
      }
    });
    if (stream) stream.visible = false;
    if (fill) fill.visible = false;
    const op0 = sink?.pool.material.opacity ?? 0;
    await tween(ctx, 700, (t) => { // 세우는 동안 고인 물은 배수구로 빠진다
      const move = 1 - ease(seg(t, 0, .7)), lift = 1 - ease(seg(t, .6, 1)); // 세우며 제자리로 옮긴 뒤 내려놓는다
      tilt(ang * move, up * lift, carry * move);
      if (sink) { sink.pool.material.opacity = op0 * (1 - t); sink.pool.scale.setScalar(1 - .7 * t); }
    });
    await tween(ctx, 350, (t) => { for (const c of caps) { c.pivot.position.y = c.home.y + .35 * (1 - ease(t)); c.pivot.rotation.y = 3 * (1 - ease(t)); } });
    if (sink) { // 싱크대는 내려가며 사라진다
      await Promise.all([camHome(ctx), tween(ctx, 500, (t) => { sink.group.scale.y = Math.max(.001, 1 - ease(t)); }), front.length ? binsTo(0, 1, 500) : null]);
      basin = null;
      for (const d of drops) if (d.ice) d.born = -1e9; // 개수대에 남은 얼음도 함께 치운다
      sink.group.removeFromParent();
      sink.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } else await camHome(ctx);
  }

  function moveBy(ctx, p, ms, dy, spin = 0, dx = 0) {
    const y0 = p.pivot.position.y, x0 = p.pivot.position.x, r0 = p.pivot.rotation.y;
    return tween(ctx, ms, (t) => { const e = ease(t); p.pivot.position.y = y0 + dy * e; p.pivot.position.x = x0 + dx * e; p.pivot.rotation.y = r0 + spin * e; });
  }

  async function peel(ctx, b, p) {
    const P = peelPrep(p.mesh, p.role, b.S);
    await tween(ctx, 1500, (t) => peelAt(P, ease(t)));
    // 다 뜯긴 라벨은 돌돌 말린 채 몸통에서 떨어져 나간다
    await moveBy(ctx, p, 300, .25, .6, p.role === 'lid' ? 0 : .2);
  }

  async function crush(ctx, b, p) {
    // ① 옆으로 눕힌다 ② 발로 밟듯 위에서 눌러 가로로 납작하게 만든다. 붙여 둔 뚜껑은 몸통을 따라간다
    const Ps = [];
    const tabs = []; // 캔 따개: 자기 축 기준 좌표라 함께 찌그러뜨리지 않고, 줄어든 캔 위에 얹혀 따라간다
    p.mesh.traverse((o) => { if (o.userData.rideY !== undefined) tabs.push(o); });
    p.mesh.traverse((o) => {
      if (!o.isMesh || o === p.fill || o.parent === p.fill || tabs.includes(o.parent)) return;
      const oy = o === p.mesh ? 0 : o.position.y;
      Ps.push({ g: o.geometry, pos: o.geometry.attributes.position, orig: Float32Array.from(o.geometry.attributes.position.array), oy, lift: oy ? .012 : 0 });
    });
    // 몸통에 닫아 둔 뚜껑: 밟기 전에 열어 옆에 두었다가, 밟은 뒤 다시 닫는다 (공기가 빠져야 납작해진다)
    const capParts = [...b.parts.values()].filter((q) => q.role === 'cap' && !q.gone && q.pivot.parent === p.pivot);
    const capPivots = new Set(capParts.map((q) => q.pivot));
    const riders = p.pivot.children.filter((c) => c !== p.mesh && !capPivots.has(c)).map((c) => ({ c, y0: c.position.y }));
    const kind = b.kind === 'can' ? 'can' : 'bottle';
    const R0 = b.S.ext, y0 = p.pivot.position.y;
    const capsOff = capParts.map((q) => ({ q, local: q.pivot.position.clone() }));
    if (capsOff.length) {
      await tween(ctx, 450, (t) => { // 돌려서 연다
        const e = ease(t);
        for (const c of capsOff) { c.q.pivot.position.y = c.local.y + .22 * e; c.q.pivot.rotation.y = 4 * e; }
      });
      for (const c of capsOff) b.root.attach(c.q.pivot); // 몸통에서 떼어 바닥 옆에 둔다
      const placed = capsOff.map((c, k) => ({ c, from: c.q.pivot.position.clone(), to: new THREE.Vector3(p.pivot.position.x - b.S.h * .45 - k * .3, .1, R0 + .3) }));
      await tween(ctx, 450, (t) => {
        const e = ease(t);
        for (const { c, from, to } of placed) { c.q.pivot.position.lerpVectors(from, to, e); c.q.pivot.position.y += Math.sin(Math.PI * e) * .25; }
      });
    }
    await tween(ctx, 650, (t) => { // 눕히기 (모서리가 바닥을 뚫지 않게 살짝 들며)
      const e = ease(t);
      p.pivot.rotation.z = Math.PI / 2 * e;
      p.pivot.position.y = y0 + (R0 + .005 - y0) * e + .15 * Math.sin(Math.PI * e);
    });
    // 신발 밑창이 내려와 누른다
    // 신발 밑창: 앞이 둥글고 뒤꿈치가 좁은 납작한 고무판
    const shape = new THREE.Shape();
    const sl = b.S.h * .62, sw = R0 * .95;
    shape.moveTo(-sl / 2, -sw * .7); shape.quadraticCurveTo(-sl / 2 - sw * .5, 0, -sl / 2, sw * .7);
    shape.quadraticCurveTo(0, sw * 1.05, sl / 2, sw); shape.quadraticCurveTo(sl / 2 + sw * .9, 0, sl / 2, -sw);
    shape.quadraticCurveTo(0, -sw * 1.05, -sl / 2, -sw * .7);
    const soleGeo = new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: true, bevelThickness: .015, bevelSize: .015, bevelSegments: 2 }).rotateX(Math.PI / 2).translate(0, .045, 0);
    const sole = new THREE.Mesh(soleGeo, new THREE.MeshStandardMaterial({ color: '#4b5059', roughness: .85, transparent: true }));
    sole.castShadow = true;
    const cx = p.pivot.position.x + b.S.h * .08; // 몸통(병목 말고) 가운데 위
    world.group.add(sole);
    const top = (e) => R0 * (1 - CRUSH_FLAT * e * .92) * 2 + .05;
    sole.position.set(cx, top(0) + .6, p.pivot.position.z);
    await tween(ctx, 350, (t) => { sole.position.y = top(0) + .6 * (1 - ease(t)); });
    await tween(ctx, 1000, (t) => {
      const e = ease(t);
      for (const P of Ps) crushAt(P, e, kind, b.S.h);
      for (const r of riders) r.c.position.y = ((r.y0 + p.home.y) * crushLen(kind, e)) - p.home.y;
      for (const t of tabs) t.position.y = t.userData.rideY * crushLen(kind, e);
      p.pivot.position.y = R0 * (1 - CRUSH_FLAT * e * .92) + .005;
      sole.position.y = top(e);
    });
    await tween(ctx, 400, (t) => { sole.position.y = top(1) + .7 * ease(t); sole.material.opacity = 1 - t; });
    sole.removeFromParent(); sole.geometry.dispose(); sole.material.dispose();
    if (capsOff.length) { // 납작해진 병 입구에 뚜껑을 다시 돌려 닫는다
      const L = crushLen(kind, 1);
      const back = capsOff.map((c) => {
        p.pivot.attach(c.q.pivot);
        const at = new THREE.Vector3(c.local.x, (c.local.y + p.home.y) * L - p.home.y, c.local.z);
        return { c, at, from: c.q.pivot.position.clone(), q0: c.q.pivot.quaternion.clone() };
      });
      const qId = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), spin = new THREE.Quaternion();
      await tween(ctx, 500, (t) => { // 입구 앞까지 가져온다
        const e = ease(t);
        for (const k of back) {
          k.c.q.pivot.position.lerpVectors(k.from, k.at.clone().setY(k.at.y + .22), e);
          k.c.q.pivot.quaternion.copy(qTmp.copy(k.q0).slerp(qId, e));
        }
      });
      await tween(ctx, 450, (t) => { // 돌려 닫는다
        const e = ease(t);
        for (const k of back) {
          k.c.q.pivot.position.set(k.at.x, k.at.y + .22 * (1 - e), k.at.z);
          k.c.q.pivot.quaternion.copy(spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -4 * (1 - e)));
        }
      });
    }
  }

  // 테이프: 한쪽 끝을 잡고 촤자작 끊어지듯 뜯어 낸다. 뜯긴 부분은 잡아당기는 쪽으로 곧게 들린다
  async function ripTape(ctx, b, p) {
    const g = p.mesh.geometry, { L, at, sw } = g.userData.tape, a = g.attributes.position.array;
    const pose = (f) => {
      const q = at(f);
      // 잡아당기는 방향: 표면에서 들리고(법선) 뜯어 온 쪽(-접선)으로 젖혀진다
      let hx = q.nx * .6 - q.tx * .8, hy = q.ny * .6 - q.ty * .8 + .12;
      const hl = Math.hypot(hx, hy); hx /= hl; hy /= hl;
      for (let i = 0; i < sw.length / 2; i++) {
        const s = sw[i * 2], z = sw[i * 2 + 1];
        if (s >= f) { const r = at(s); a[i * 3] = r.x; a[i * 3 + 1] = r.y; a[i * 3 + 2] = z; continue; }
        const d = f - s, rr = .03, bend = Math.min(d, rr * Math.PI / 2); // 뜯기는 자리에서 짧게 꺾인 뒤 곧게
        const ox = q.nx * (rr - rr * Math.cos(bend / rr)) - q.tx * rr * Math.sin(bend / rr);
        const oy = q.ny * (rr - rr * Math.cos(bend / rr)) - q.ty * rr * Math.sin(bend / rr);
        const st = d - bend, wob = .012 * Math.sin(d * 9) * Math.min(1, d * 3);
        a[i * 3] = q.x + ox + hx * st + q.nx * wob;
        a[i * 3 + 1] = q.y + oy + hy * st + q.ny * wob;
        a[i * 3 + 2] = z * (1 - .15 * Math.min(1, d)); // 당기면 폭이 조금 오그라든다
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    };
    // 멈칫멈칫 뜯긴다: 진행 속도가 주기적으로 0이 되는 계단형 곡선
    const n = 7, stair = (t) => t - Math.sin(2 * Math.PI * n * t) / (2 * Math.PI * n);
    await tween(ctx, 1900, (t) => {
      pose(stair(t) * (L + .02));
      if (!ctx.instant && b.body) b.body.pivot.rotation.z = .012 * Math.sin(2 * Math.PI * n * t) * (1 - t); // 뜯을 때마다 상자가 살짝 끌려간다
    });
    if (b.body) b.body.pivot.rotation.z = 0;
    await moveBy(ctx, p, 300, .2, .4);
  }

  async function flatten(ctx, b, p) {
    const hy = p.home.y;
    await tween(ctx, 700, (t) => { const e = ease(t); p.pivot.scale.z = 1 - .9 * e; p.pivot.scale.x = 1 + .3 * e; });
    await tween(ctx, 600, (t) => {
      const e = ease(t);
      p.pivot.rotation.x = -Math.PI / 2 * e;
      p.pivot.position.y = hy + (.08 - hy) * e;
    });
  }

  async function keep(ctx, b, p) {
    // 떼지 않고 몸통에 붙여 둔다: 살짝 통통 튀어 알려 주고, 몸통과 함께 움직이게 붙인다
    await tween(ctx, 800, (t) => p.pivot.scale.setScalar(1 + Math.sin(t * Math.PI * 2) * .12 * (1 - t * .5)));
    p.pivot.scale.setScalar(1);
    if (b.body) b.body.pivot.attach(p.pivot);
  }

  async function play(step, { instant = false } = {}) {
    if (!world || world.shelf) return;
    const ctx = { instant, world };
    const b = world.items[0];
    if (step.action === 'empty') return empty(ctx, b);
    const p = b.parts.get(step.partId);
    if (!p || p.gone) return;
    const near = { peel: 2.9, crush: 3.9, flatten: 3.6, keep: 2.8, strip: 4.2 }[step.action] ?? 2.8;
    await camTo(ctx, centerOf(p.pivot), near);
    switch (step.action) {
      case 'keep': await keep(ctx, b, p); return camHome(ctx);
      case 'unscrew': await moveBy(ctx, p, 1100, .4, Math.PI * 4); break;
      case 'pull': await moveBy(ctx, p, 800, p.role === 'sleeve' ? b.S.h * .9 : p.role === 'straw' ? 1.1 : .5); break;
      case 'strip': if (p.mesh.geometry.userData.tape) await ripTape(ctx, b, p); else await moveBy(ctx, p, 700, .45, .3); break;
      case 'peel': await peel(ctx, b, p); break;
      case 'crush': await crush(ctx, b, p); break;
      case 'flatten': await flatten(ctx, b, p); break;
      default: break;
    }
    await Promise.all([camHome(ctx), fly(ctx, p)]);
    // 다 버렸으면 수거함들로 다가가 마무리를 보여 준다
    // (떼지 않은 뚜껑·라벨은 몸통에 붙어 함께 들어가므로 몸통이 들어갔는지로 본다. 몸통은 늘 마지막이다)
    if ((b.body ? b.body.gone : [...b.parts.values()].every((q) => q.gone)) && world.bins.size) {
      const c = new THREE.Vector3();
      for (const bin of world.bins.values()) c.add(bin.center);
      c.divideScalar(world.bins.size).setY(BIN.h * .55);
      await camTo(ctx, c, 2.2 + world.bins.size * .45, 800);
    }
  }

  // 보는 방향: 그릇처럼 속이 보여야 하는 배달 용기는 더 위에서 내려다본다
  const viewDir = () => new THREE.Vector3(.35, world?.items?.[0]?.kind === 'container' && !world.shelf ? 1.3 : .45, 1).normalize();

  function fit() {
    if (!world) return;
    const bx = world.frame, size = bx.getSize(new THREE.Vector3()), center = bx.getCenter(new THREE.Vector3());
    const vfov = THREE.MathUtils.degToRad(camera.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = Math.max(size.y / 2 / Math.tan(vfov / 2), Math.max(size.x, size.z) / 2 / Math.tan(hfov / 2)) * 1.12 + size.z * .3;
    camera.position.copy(center).addScaledVector(viewDir(), dist);
    controls.target.copy(center);
    controls.update();
    home = { pos: camera.position.clone(), target: controls.target.clone() };
  }
  let home = null;
  function camTo(ctx, target, dist, ms = 650) {
    if (ctx.instant) return Promise.resolve();
    const p0 = camera.position.clone(), t0 = controls.target.clone();
    const dir = viewDir();
    const p1 = target.clone().addScaledVector(dir, dist);
    return tween(ctx, ms, (t) => { const e = ease(t); controls.target.lerpVectors(t0, target, e); camera.position.lerpVectors(p0, p1, e); });
  }
  function camHome(ctx, ms = 700) {
    if (ctx.instant || !home) return Promise.resolve();
    return camTo(ctx, home.target, home.pos.distanceTo(home.target), ms);
  }
  const centerOf = (o) => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3());

  // 선반에서 물건 누르기 (드래그·두 손가락 제스처는 무시)
  const ray = new THREE.Raycaster();
  const pointers = new Set();
  let tapStart = null;
  canvas.addEventListener('pointerdown', (e) => { pointers.add(e.pointerId); tapStart = pointers.size === 1 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));
  canvas.addEventListener('pointerup', (e) => {
    const wasTap = tapStart && pointers.size === 1 && Math.hypot(e.clientX - tapStart[0], e.clientY - tapStart[1]) <= 6;
    pointers.delete(e.pointerId); tapStart = null;
    if (!wasTap || !world?.shelf) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
    const hit = ray.intersectObjects(world.items.map((b) => b.root), true).find((h) => h.object.userData.pick !== undefined);
    if (hit) pickCb(hit.object.userData.pick);
  });

  let running = true;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false); css.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix(); fit();
    }
    return true;
  }
  renderer.setAnimationLoop((now) => {
    if (!running || !resize()) return;
    stepTweens(now);
    if (world) { stepDrops(now); stepRipples(now); }
    controls.update();
    renderer.render(scene, camera);
    css.render(scene, camera);
  });

  return {
    showShelf, showItem, play,
    onPick(cb) { pickCb = cb; },
    setActive(on) { running = on; },
    snapshot() { renderer.render(scene, camera); return canvas.toDataURL('image/png'); },
  };
}
