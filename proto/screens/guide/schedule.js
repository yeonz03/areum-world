// [G3+G4] 품목의 수거통마다 "언제 내놓을 수 있는지"를 지역 규칙(rules-data.js)으로 계산한다.
// 요일 기준 안내다. 시각(예: 새벽 4시 이후)까지는 따지지 않는다.
import { KINDS } from './rules-data.js';
import { offReason } from '../home/schedule.js'; // 쉬는 날(공휴일 전날 등)은 홈과 같은 규칙으로 본다

const WEEK = '일월화수목금토';
const RECYCLE = ['플라스틱', '캔류', '고철', '종이', '종이팩', '유리병', '스티로폼'];

export function kindOf(category) {
  if (RECYCLE.includes(category)) return 'recycle';
  return { '투명 페트병': 'pet', 비닐류: 'vinyl', 일반쓰레기: 'general', 음식물: 'food' }[category] ?? null;
}

const collectDays = (days) => (days.includes('매일') ? [...WEEK] : [...days].filter((c) => WEEK.includes(c)));

// 내놓는 요일과 시작 시각. 수거일 '전날' 저녁에 내놓는 규칙은 하루 앞당긴다
function putOut(rule) {
  if (rule.time.includes('언제든')) return { days: [...WEEK], from: null, anytime: true };
  const dayBefore = rule.time.startsWith('전날');
  return {
    days: collectDays(rule.days).map((d) => WEEK[(WEEK.indexOf(d) + (dayBefore ? 6 : 0)) % 7]),
    from: rule.time.replace(/^전날\s*/, '').split('~')[0].trim(),
    anytime: false,
  };
}

const dateAfter = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12);
const isOff = (rule, date) => Boolean(offReason({ exceptions: [], ...rule }, date));

// 다음에 내놓을 수 있는 날: { offset(오늘부터 며칠 뒤), day, from(시작 시각), anytime, on(일주일 넘게 남았을 때만 날짜) }
export function nextPutOut(rule, now) {
  if (rule.time.includes('언제든')) return { offset: 0, day: WEEK[now.getDay()], from: null, anytime: true };
  const { days: putDays, from } = putOut(rule);
  for (let offset = 0; offset < 35; offset++) {
    const date = dateAfter(now, offset), day = WEEK[date.getDay()];
    if (!putDays.includes(day) || isOff(rule, date)) continue;
    return { offset, day, from, anytime: false, ...(offset > 6 && { on: `${date.getMonth() + 1}월 ${date.getDate()}일` }) };
  }
  return null;
}

export function binPlan(zone, categories, now) {
  return categories.map((category) => {
    const kind = kindOf(category);
    const rule = kind && zone.rules[kind];
    if (!rule) return { category, kind: null };
    return { category, kind, kindName: KINDS.find((k) => k.id === kind).name, place: rule.place, ...nextPutOut(rule, now) };
  });
}

// 주간 달력: 오늘부터 7일 × 배출 종류. cells[i]는 그날 내놓을 수 있는지
export function weekGrid(zone, now) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = WEEK[d.getDay()];
    return { label: i === 0 ? '오늘' : i === 1 ? '내일' : day, day, date: d.getDate() };
  });
  const rows = KINDS.map((k) => {
    const rule = zone.rules[k.id];
    // 구청 안내에 없는 종류: 칸은 모두 비우고 missing으로 표시
    if (!rule) return { kind: k.id, name: k.name, missing: true, from: null, anytime: false, place: null, cells: days.map(() => false) };
    const p = putOut(rule);
    return { kind: k.id, name: k.name, from: p.from, anytime: p.anytime, place: rule.place, cells: days.map((d, i) => p.days.includes(d.day) && (p.anytime || !isOff(rule, dateAfter(now, i)))) };
  });
  return { days, rows };
}

export const whenText = (p) => p.anytime ? '지금 바로'
  : `${p.offset === 0 ? '오늘' : p.offset === 1 ? `내일(${p.day})` : p.on ? `${p.on}(${p.day})` : `${p.day}요일`} ${p.from}부터`;

// 수거통 계획(binPlan)을 한 줄로. saysTime: 이 줄에 시각이 이미 나와서 통마다 또 쓰지 않아도 되는지
export function todayLine(plan) {
  const known = plan.filter((p) => p.kind);
  if (!known.length) return { text: '', saysTime: false };
  const today = known.filter((p) => p.offset === 0);
  const all = known.length > 1 ? '모두 ' : '';
  if (today.length === known.length) {
    const times = new Set(today.map((p) => (p.anytime ? '지금 바로' : `오늘 ${p.from}부터`)));
    return times.size === 1 ? { text: `${[...times][0]} ${all}내놓을 수 있어요.`, saysTime: true } : { text: '오늘 모두 내놓을 수 있어요.', saysTime: false };
  }
  if (!today.length) {
    const soon = known.reduce((a, b) => (b.offset < a.offset ? b : a));
    return { text: `오늘은 내놓는 날이 아니에요. 가장 빠른 날은 ${whenText(soon)}예요.`, saysTime: false };
  }
  return { text: `오늘은 ${today.map((p) => p.category).join('·')}만 내놓을 수 있어요.`, saysTime: false };
}
