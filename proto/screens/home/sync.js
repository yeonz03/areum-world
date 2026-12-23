// [배포 3단계] 배출 기록을 서버(Neon DB)에도 보낸다 → /api/records. 2026-12-18
// 기기마다 무작위 번호만 보내고 이름·사진·재질은 보내지 않는다. 판별 결과에 누른 맞아요·틀려요는 품목과 함께 보낸다. 서버가 없거나 실패해도 폰 기록(aw.records)은 그대로 남는다.
export const DEVICE_KEY = 'aw.device';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const randomUUID = () => (globalThis.crypto?.randomUUID?.() // https·localhost가 아니면 없을 수 있어 직접 만든다
  ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));

export function deviceId(store = localStorage) {
  let id = store.getItem(DEVICE_KEY);
  if (!UUID.test(id ?? '')) { id = randomUUID(); store.setItem(DEVICE_KEY, id); }
  return id;
}
export const recordPayload = (record, region, device, rates = []) => ({
  device, id: record.id, at: record.at, region: region || null,
  items: record.items.map(({ name, cat, bin }, i) => ({ name, cat, bin: bin ?? null, ...(rates[i] && { rate: rates[i] }) })),
});
const quiet = (p) => p.catch(() => {}); // 로컬 정적 서버에서는 /api가 없다
export function sendRecord(record, region, rates) {
  if (!record) return;
  quiet(fetch('/api/records', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(recordPayload(record, region, deviceId(), rates)) }));
}
export function removeRecord(id) {
  quiet(fetch(`/api/records?${new URLSearchParams({ device: deviceId(), id })}`, { method: 'DELETE', keepalive: true }));
}
