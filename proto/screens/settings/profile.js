// [설정] 내 정보: 별명 (프로필 그림은 pictures.js)
export const PROFILE_KEY = 'aw.profile'; // {"name":"하윤","saved":true} — PRD 6.2에 없는 새 키 (README 참고)
export const DEFAULT_NAME = '하윤';
export const NAME_MAX = 10;

export const cleanName = (text) => [...String(text ?? '').trim()].slice(0, NAME_MAX).join('');
export function readProfile(storage = localStorage) {
  try { const name = cleanName(JSON.parse(storage.getItem(PROFILE_KEY))?.name); if (name) return { name }; } catch { /* 깨진 값은 처음 값으로 */ }
  return { name: DEFAULT_NAME };
}
// 빈 이름은 저장하지 않는다. saved: 서버에 등록했는지 (nickname.js)
export function writeProfile(storage, text, saved) {
  const name = cleanName(text);
  if (!name) return false;
  storage.setItem(PROFILE_KEY, JSON.stringify({ name, saved }));
  return true;
}

export const dots = (rows, pal) => `<svg viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${rows.map((r, y) => [...r].map((c, x) => (pal[c] ? `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${pal[c]}"/>` : '')).join('')).join('')}</svg>`;
