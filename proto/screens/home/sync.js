// [배포 3단계] 배출 기록을 서버(Neon DB)에도 보낸다 → /api/records. 2026-12-18
// 기기마다 무작위 번호만 보내고 이름·재질은 보내지 않는다. 판별 결과에 누른 맞아요·틀려요와, 틀려요로 고친 물건의 고치기 전 AI 판별은 품목과 함께 보낸다. 그 물건만 자른 사진은 설정에서 동의했을 때만 보낸다. 서버가 없거나 실패해도 폰 기록(aw.records)은 그대로 남고, 못 보낸 것은 나중에 다시 보낸다(2026-12-23).
export const DEVICE_KEY = 'aw.device';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const randomUUID = () => (globalThis.crypto?.randomUUID?.() // https·localhost가 아니면 없을 수 있어 직접 만든다
  ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));

export function deviceId(store = localStorage) {
  let id = store.getItem(DEVICE_KEY);
  if (!UUID.test(id ?? '')) { id = randomUUID(); store.setItem(DEVICE_KEY, id); }
  return id;
}
// 설정의 '사진 수집 동의'. 'on'일 때만 틀려요로 고친 물건의 사진을 보낸다
export const SHOT_KEY = 'aw.shot';
export const shotAllowed = (store = localStorage) => store.getItem(SHOT_KEY) === 'on';
export const recordPayload = (record, region, device, marks = []) => ({
  device, id: record.id, at: record.at, region: region || null,
  items: record.items.map(({ name, cat, bin }, i) => ({ name, cat, bin: bin ?? null, ...marks[i] })),
});

// 서버에 아직 반영하지 못한 일. 인터넷이 끊겨도 잃지 않게 적어 두고, 보낸 뒤에 지운다. 앱을 열 때와 인터넷이 다시 연결될 때 이어서 보낸다
//   aw.outbox = [{ op: 'save', device, id, body } | { op: 'remove', device, id } | { op: 'forget', device }]   기록 하나에 하나만 둔다. forget은 별명 지우기
export const OUTBOX_KEY = 'aw.outbox';
const SERVER_SINCE = Date.parse('2026-12-18T00:00:00+09:00'); // 이보다 앞선 기록은 서버로 보내기 전에 남긴 것이라 보내지 않는다
const read = (store) => { try { const v = JSON.parse(store.getItem(OUTBOX_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const write = (store, list) => { try { store.setItem(OUTBOX_KEY, JSON.stringify(list)); return true; } catch { return false; } };
const keyOf = (e) => `${e.op} ${e.device} ${e.id}`;
const queue = (store, e) => write(store, [...read(store).filter((x) => x.device !== e.device || x.id !== e.id), e]);
const saving = (record, region, marks, store) => { const device = deviceId(store); return { op: 'save', device, id: record.id, body: recordPayload(record, region, device, marks) }; };

// keepalive: 바로 다른 화면으로 넘어가도 요청은 끝까지 간다. 64KB까지만 되므로 사진이 든 큰 기록은 그냥 보내고, 도중에 끊기면 다음에 앱을 열 때 다시 보낸다
function request({ op, device, id, body }, send) {
  const signal = AbortSignal.timeout?.(20000);
  if (op === 'forget') return send(`/api/profile?${new URLSearchParams({ device })}`, { method: 'DELETE', keepalive: true, signal });
  const text = JSON.stringify(body);
  return op === 'save'
    ? send('/api/records', { method: 'POST', keepalive: text.length < 20000, signal, headers: { 'Content-Type': 'application/json' }, body: text })
    : send(`/api/records?${new URLSearchParams({ device, id })}`, { method: 'DELETE', keepalive: true, signal });
}
// 다시 보내면 될 수 있는 답만 남긴다. 501은 /api가 없는 로컬 정적 서버
const again = (status) => status === 408 || status === 429 || (status >= 500 && status !== 501);

let busy = null;
// 보관한 일을 차례로 보내고 남은 개수를 돌려준다. 하나씩 보내므로 저장이 끝나기 전에 되돌려도 지우기가 나중에 간다
export function flush(store = localStorage, send = fetch) {
  return busy ??= run(store, send).finally(() => { busy = null; });
}
async function run(store, send) {
  const tried = new Set();
  for (let e; (e = read(store).find((x) => !tried.has(keyOf(x))));) {
    tried.add(keyOf(e));
    try {
      const { status } = await request(e, send);
      if (!again(status)) write(store, read(store).filter((x) => keyOf(x) !== keyOf(e)));
    } catch { break; } // 인터넷이 끊겼다
  }
  return read(store).length;
}

const noPhoto = (e) => ({ ...e, body: { ...e.body, items: e.body.items.map(({ photo, ...x }) => x) } });
export function sendRecord(record, region, marks, store = localStorage, send = fetch) {
  const e = saving(record, region, marks, store);
  if (queue(store, e) || queue(store, noPhoto(e))) return flush(store, send);
  return request(e, send).then(() => 0, () => 0); // 저장 공간이 없어 적어 두지 못하면 한 번만 보낸다
}
export function removeRecord(id, store = localStorage, send = fetch) {
  const e = { op: 'remove', device: deviceId(store), id };
  if (queue(store, e)) return flush(store, send);
  return request(e, send).then(() => 0, () => 0);
}
// 서버에 보낸 적이 있는 별명인지. saved가 없으면 이 기기에만 있는 이름이다
const named = (store) => { try { return 'saved' in JSON.parse(store.getItem('aw.profile')); } catch { return false; } };
// 이 기기의 서버 기록과 별명을 모두 지운다. 아직 못 보낸 기록은 보내지 않는다. 기기 번호를 지운 뒤에도 이어서 지울 수 있게 번호를 함께 적어 둔다
export function removeAll(ids, store = localStorage, send = fetch) {
  const all = [...new Set([...read(store).filter((e) => e.op === 'save').map((e) => e.id), ...ids])];
  if (named(store)) queue(store, { op: 'forget', device: deviceId(store) }); // 별명부터 지워 바로 다시 쓸 수 있게 한다
  if (all.length) { const device = deviceId(store); all.forEach((id) => queue(store, { op: 'remove', device, id })); }
  return flush(store, send);
}
// 앱을 열 때 부른다. 보관함이 생기기 전에 못 보낸 기록이 있을 수 있어 처음 한 번은 폰 기록을 모두 다시 보낸다(이미 있는 기록은 서버가 건너뛴다)
export function resend(records, region, store = localStorage, send = fetch) {
  if (store.getItem(OUTBOX_KEY) === null) {
    write(store, records.filter((r) => r?.id && Array.isArray(r.items) && r.items.every((x) => x?.name) && Date.parse(r.at) >= SERVER_SINCE).map((r) => saving(r, region, [], store)));
  }
  return flush(store, send);
}
