// [설정] 우리 건물 규칙 · 이 기기 데이터 지우기. 유진님 recycleapp_project '내 정보' 화면을 옮겨 왔다 (2026-12-21)
export const BUILDING_KEY = 'aw.building';
export const LIMITS = { name: 20, place: 30, food: 30, memo: 60 };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const clip = (v, n) => String(v ?? '').trim().slice(0, n);

// 돌려주는 값: null(등록 안 함) | { name, place, food, from, to, memo, on }
export function readBuilding(store = localStorage) {
  let b;
  try { b = JSON.parse(store.getItem(BUILDING_KEY) ?? 'null'); } catch { return null; }
  if (!b || typeof b !== 'object' || !clip(b.name, LIMITS.name)) return null;
  return cleanBuilding(b, b.on !== false);
}

export function cleanBuilding(input, on = true) {
  const b = {
    name: clip(input.name, LIMITS.name),
    place: clip(input.place, LIMITS.place),
    food: clip(input.food, LIMITS.food),
    from: TIME.test(input.from ?? '') ? input.from : '',
    to: TIME.test(input.to ?? '') ? input.to : '',
    memo: clip(input.memo, LIMITS.memo),
    on: !!on,
  };
  if (!b.from || !b.to) { b.from = ''; b.to = ''; } // 시작·끝 중 하나만 있으면 시간은 비운다
  return b;
}

// 이름이 없으면 저장하지 않고 false
export function writeBuilding(store, input, on = true) {
  const b = cleanBuilding(input, on);
  if (!b.name) return false;
  store.setItem(BUILDING_KEY, JSON.stringify(b));
  return true;
}

export function setBuildingOn(store, on) {
  const b = readBuilding(store);
  if (!b) return false;
  store.setItem(BUILDING_KEY, JSON.stringify({ ...b, on: !!on }));
  return true;
}

export const removeBuilding = (store) => store.removeItem(BUILDING_KEY);

// 설정 줄 아래에 한 줄로 보여 줄 요약
export function buildingSummary(b) {
  if (!b) return '';
  return [b.place || '분리수거장 위치 미입력', b.from && b.to ? `${b.from}~${b.to}` : '', b.food ? `음식물 ${b.food}` : ''].filter(Boolean).join(' · ');
}

/* ---------- 이 기기 데이터 지우기 ---------- */
// 'aw.'로 시작하는 저장값(동네·배출 기록·이름·알림·건물 규칙·기기 번호 등)만 지운다. 다른 사이트 값은 건드리지 않는다
export function awKeys(store) {
  const keys = [];
  for (let i = 0; i < store.length; i += 1) { const k = store.key(i); if (k?.startsWith('aw.')) keys.push(k); }
  return keys;
}
// keep: 남길 값의 이름 (서버에서 아직 못 지운 기록의 보관함)
export function clearAw(store, keep = []) {
  const keys = awKeys(store).filter((k) => !keep.includes(k));
  keys.forEach((k) => store.removeItem(k));
  return keys.length;
}
// 서버(Neon DB)에 보낸 배출 기록 번호들. 지우기 전에 서버에서도 지운다
export function recordIds(store) {
  try {
    const list = JSON.parse(store.getItem('aw.records') ?? '[]');
    return Array.isArray(list) ? list.map((r) => r?.id).filter((id) => typeof id === 'string' && id) : [];
  } catch { return []; }
}
