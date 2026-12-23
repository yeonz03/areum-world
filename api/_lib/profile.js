// 별명 검사. 기기 번호 하나에 별명 하나, 같은 별명은 한 기기만 쓴다 (2026-12-23)
const DEVICE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NAME_MAX = 10; // 설정 profile.js와 같다
const fail = () => { throw new Error('요청 형식이 달라요.'); };

// 겹치는지 볼 때 쓰는 값. 띄어쓰기·대소문자·전각·안 보이는 글자만 다르면 같은 별명이다
export const nameKey = (name) => name.normalize('NFKC').toLowerCase().replace(/[\s\p{Z}\p{Cf}\u115f\u1160\ufe00-\ufe0f]/gu, '');

export const parseDevice = (v) => (typeof v === 'string' && DEVICE.test(v) ? v : fail());

export function parseProfile(body) {
  if (!body || typeof body !== 'object' || typeof body.name !== 'string') fail();
  const device = parseDevice(body.device), name = body.name.normalize('NFC').trim(), key = nameKey(name);
  if (!key || [...name].length > NAME_MAX || /\p{Cc}/u.test(name)) fail();
  return { device, name, key };
}
