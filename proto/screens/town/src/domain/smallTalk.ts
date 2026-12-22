// 3D 동네 캐릭터가 가끔 스스로 말을 건다: 누가, 언제, 말풍선이 보이는 자리인지
type Box = { left: number; top: number; right: number; bottom: number };

export const CHAT_MS = 3200;

export const chatGap = (random = Math.random) => 1000 + random() * 2000;

export function pickSpeaker<T>(ready: T[], last: T | undefined, random = Math.random): T | undefined {
  const others = ready.length > 1 ? ready.filter(one => one !== last) : ready;
  return others[Math.floor(random() * others.length)];
}

export function covered(bubble: Box, map: Box, things: Box[]): boolean {
  if (bubble.left < map.left || bubble.right > map.right || bubble.top < map.top || bubble.bottom > map.bottom) return true;
  return things.some(t => bubble.left < t.right && bubble.right > t.left && bubble.top < t.bottom && bubble.bottom > t.top);
}
