// [G4] 종류별 규칙 카드에서 한눈에 읽히도록 구청 안내 문구를 나눈다. 글자는 빼거나 바꾸지 않는다.

// 장소: '집 앞 (투명 비닐봉투에)' → 어디에 / 담는 법
export function splitPlace(text) {
  const m = text.match(/^(.*?)\s+\(([^()]*)\)$/) ?? text.match(/^(.*?), (.*)$/);
  return m ? { place: m[1], how: m[2] } : { place: text, how: '' };
}

// 요일: '화·목·일' → 일요일부터 7칸, on은 내놓는 요일
export const dayCells = (days) => [...'일월화수목금토'].map((day) => ({ day, on: days === '매일' || days.split('·').includes(day) }));
