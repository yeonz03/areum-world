// 스플래시·인트로 그림의 자리. 화면을 3px 도트로 나눈 칸 수로 센다
export const DOT = 3;
const FOOT = 43; // 아래 버튼 두 개가 차지하는 칸 (129px)
export function layout(width, height) {
  const w = Math.ceil(width / DOT), h = Math.ceil(height / DOT);
  const top = Math.round(h * .575), room = h - FOOT - top; // top 행성 꼭대기, room 얼굴이 들어갈 높이
  const k = Math.max(4, Math.min(8, Math.floor(room / 9.6))); // 얼굴 크기
  return { w, h, top, k, cx: Math.round(w / 2), face: top + Math.round((room - k * 3.2) * .9) };
}
