// [배포 3단계] 배출 기록 검사. 기기 번호(무작위)만 받고 이름·사진은 받지 않는다 (2026-12-18).
// 분류 목록은 홈 items.js·server.py와 같다.
export const CATS = ['vinyl', 'pet', 'plastic', 'paper', 'carton', 'can', 'glass', 'styro', 'food', 'special', 'bulky', 'general'];
const RATES = ['good', 'fixed']; // 사진 판별 결과에 [맞아요]를 누름 / [틀려요]를 눌러 다른 품목으로 고침
const DEVICE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const REC_ID = /^[\w-]{1,40}$/;
const REGION = /^[a-z]+:[^\s;'"\\]{1,30}$/;

const fail = () => { throw new Error('요청 형식이 달라요.'); };
const text = (v, max) => (typeof v === 'string' && v.trim() && [...v.trim()].length <= max ? v.trim() : fail());

export function parseRecord(body, now = new Date()) {
  if (!body || typeof body !== 'object') fail();
  const { device, id, at, region, items } = body;
  if (!DEVICE.test(device ?? '') || !REC_ID.test(id ?? '')) fail();
  const when = new Date(at);
  if (Number.isNaN(when.getTime()) || when - now > 86400000) fail();
  if (region != null && !REGION.test(region)) fail();
  if (!Array.isArray(items) || items.length < 1 || items.length > 8) fail();
  return {
    device, id, at: when, region: region ?? null,
    items: items.map((x) => ({ name: text(x?.name, 40), cat: CATS.includes(x?.cat) ? x.cat : fail(), bin: x?.bin == null ? null : text(x.bin, 20), rate: x?.rate == null ? null : RATES.includes(x.rate) ? x.rate : fail() })),
  };
}

export function parseDelete({ device, id } = {}) {
  if (!DEVICE.test(device ?? '') || !REC_ID.test(id ?? '')) fail();
  return { device, id };
}

// 집계 기간(일). 1~365 정수만, 아니면 전체 기간
export function parseDays(v) {
  const n = /^\d{1,3}$/.test(v ?? '') ? Number(v) : 0;
  return n >= 1 && n <= 365 ? n : null;
}

// 집계용 분류. 홈은 유리병을 '캔·유리병' 통에 묶어 cat을 can으로 보내므로, 수거통(bin)이 유리병이면 glass로 센다
export const statCat = ({ cat, bin }) => (cat === 'can' && bin === '유리병' ? 'glass' : cat);

// [{ cat, bin, n }] → [{ cat, n }] 많은 순서
export function countByCat(rows) {
  const sum = new Map();
  for (const r of rows) sum.set(statCat(r), (sum.get(statCat(r)) ?? 0) + r.n);
  return [...sum].map(([cat, n]) => ({ cat, n })).sort((a, b) => b.n - a.n);
}
