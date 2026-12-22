// [G1] 입체 도감 규칙: 분류 탭 나누기와 분해 단계 순서. 화면과 분리된 순수 로직이라 node 테스트로 확인한다.
// 순서: 여는 부품(뚜껑·빨대) → 내용물 비우기 → 나머지 부품 → 함께 버리는 부품(keep) → 몸통(맨 마지막)

// 분해 동작 (3D는 scene-mesh.js의 play)
export const ACTIONS = ['empty', 'unscrew', 'peel', 'pull', 'strip', 'crush', 'flatten', 'drop', 'keep'];
// 분류 순서 (lib/analysis.js의 CATEGORIES와 같다)
export const TAB_ORDER = ['플라스틱', '투명 페트병', '비닐류', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼', '일반쓰레기', '음식물'];

const FILL_NAME = { water: '물', drink: '남은 음료', ice: '얼음·음료', milk: '남은 우유', soup: '국물' };
const eul = (w) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 ? '을' : '를'; };
const bodyOf = (item) => item.parts.find((p) => p.role === 'body') ?? null;

export function tabsOf(items) {
  const map = new Map();
  items.forEach((it, i) => {
    const cat = (bodyOf(it) ?? it.parts[0])?.category;
    if (!cat) return;
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat).push(i);
  });
  const rank = (c) => (TAB_ORDER.includes(c) ? TAB_ORDER.indexOf(c) : TAB_ORDER.length);
  return [...map].map(([category, list]) => ({ category, items: list })).sort((a, b) => rank(a.category) - rank(b.category));
}

export const tabOf = (items, index) => tabsOf(items).find((t) => t.items.includes(index))?.category ?? null;

const step = (p) => ({
  action: ACTIONS.includes(p.action) ? p.action : 'drop', partId: p.id, name: p.name, category: p.category,
  material: p.material ?? null, howTo: p.howTo ?? '', quip: p.quip ?? '',
});

export function stepsOf(item) {
  const body = bodyOf(item);
  const rest = item.parts.filter((p) => p !== body).map(step);
  const isOpener = (s, p) => ['cap', 'lid', 'straw'].includes(p.role) && s.action !== 'keep';
  const pairs = item.parts.filter((p) => p !== body).map((p, i) => [rest[i], p]);
  const openers = pairs.filter(([s, p]) => isOpener(s, p)).map(([s]) => s);
  const others = pairs.filter(([s, p]) => !isOpener(s, p) && s.action !== 'keep').map(([s]) => s);
  const keeps = rest.filter((s) => s.action === 'keep');
  const empty = item.fill ? [{
    action: 'empty', partId: null, name: '내용물 비우기', category: null, material: null,
    howTo: `${FILL_NAME[item.fill] ?? '내용물'}${eul(FILL_NAME[item.fill] ?? '내용물')} 싱크대에 비우고 물로 가볍게 헹궈요.`, quip: '',
  }] : [];
  return [...openers, ...empty, ...others, ...keeps, ...(body ? [step(body)] : [])].map((s, i) => ({ no: i + 1, ...s }));
}

export function startIndex(steps, partId) {
  const i = partId ? steps.findIndex((s) => s.partId === partId) : -1;
  return Math.max(0, i);
}

// 예전 G2 분리 연습 주소(practice.html?…)는 도감으로 넘긴다
export const practiceRedirect = (search) => `catalog.html${search && search !== '?' ? search : ''}`;
