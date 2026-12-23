// 별명을 서버에 등록한다 → /api/profile. 같은 별명은 한 기기만 쓸 수 있다. 홈 인트로와 설정이 같이 쓴다
//   aw.profile = { name, saved }   saved: true 등록함 · false 아직 못 보냄 · 없으면 서버로 보내지 않던 때(2026-12-23 전) 적은 이름
import { PROFILE_KEY, DEFAULT_NAME, cleanName, writeProfile } from './profile.js';
import { deviceId } from '../home/sync.js';

export const MESSAGES = {
  empty: '한 글자 이상 입력해주세요',
  taken: '이미 쓰고 있는 별명이에요',
  bad: '쓸 수 없는 별명이에요',
};
const stored = (store) => { try { return JSON.parse(store.getItem(PROFILE_KEY)) ?? {}; } catch { return {}; } };

async function post(name, store, send) {
  try {
    const { status } = await send('/api/profile', { method: 'POST', signal: AbortSignal.timeout?.(6000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: deviceId(store), name }) });
    return status === 409 ? 'taken' : status === 400 ? 'bad' : status >= 200 && status < 300 ? 'ok' : 'later';
  } catch { return 'later'; } // 인터넷이 끊겼거나 너무 늦다
}

// 등록할 별명이 있는지. 별명을 바꿨거나, 전에 적고 아직 등록하지 않았으면 true. 그림만 바꿀 때는 false
export function needsClaim(text, store = localStorage) {
  const { name, saved } = stored(store);
  return cleanName(text) !== (cleanName(name) || DEFAULT_NAME) || (!!name && saved !== true);
}
// 'ok' 등록함 · 'later' 이 기기에만 저장하고 나중에 등록 · 'taken' · 'bad' · 'empty'
export async function claim(text, store = localStorage, send = fetch) {
  const name = cleanName(text);
  if (!name) return 'empty';
  const result = await post(name, store, send);
  if (result === 'ok' || result === 'later') { try { writeProfile(store, name, result === 'ok'); } catch { return 'later'; } }
  return result;
}
// 전에 등록하지 못한 별명을 이어서 등록한다. 보낼 것이 없으면 null
export async function register(store = localStorage, send = fetch) {
  const { name, saved } = stored(store);
  if (saved !== false || !cleanName(name)) return null;
  const result = await post(cleanName(name), store, send);
  if (result === 'ok' && stored(store).name === name) writeProfile(store, name, true); // 그사이 별명을 바꿨으면 그대로 둔다
  return result;
}
