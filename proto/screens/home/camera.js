// [H1] 카메라와 앨범 사진. 사진은 이 기기에서 줄여서 쓴다. 판별할 때 서버를 거쳐 Gemini로 보내고, 설정에서 사진 수집에 동의했으면 틀려요로 고친 물건만 잘라 배출 기록과 함께 저장한다.
const MAX = 1280; // 긴 변. 판별에 충분하고 세션에 담을 수 있는 크기

// 화면에 보이는 부분(object-fit: cover)만 잘라 낼 위치
export function coverCrop(srcW, srcH, boxW, boxH) {
  const scale = Math.max(boxW / srcW, boxH / srcH);
  const w = boxW / scale, h = boxH / scale;
  return { x: (srcW - w) / 2, y: (srcH - h) / 2, w, h };
}
export function fitSize(w, h, max = MAX) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
// 카메라를 못 켠 이유: denied 거절 · none 카메라 없음 · busy 다른 앱이 쓰는 중 · unsupported https가 아니거나 지원 안 함
export function cameraProblem(err) {
  if (['NotAllowedError', 'SecurityError'].includes(err?.name)) return 'denied';
  if (['NotFoundError', 'OverconstrainedError'].includes(err?.name)) return 'none';
  return err?.name === 'Unsupported' ? 'unsupported' : 'busy';
}

export async function openCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'Unsupported' });
  return navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 960 } } });
}
export const stopStream = (stream) => stream?.getTracks().forEach((t) => t.stop());

// 캔버스로 다시 그리면 위치 정보 같은 사진 속 부가 정보도 사라진다
function toPhoto(source, crop) {
  const size = fitSize(crop.w, crop.h);
  const c = document.createElement('canvas');
  c.width = size.w; c.height = size.h;
  c.getContext('2d').drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, size.w, size.h);
  return { src: c.toDataURL('image/jpeg', 0.8), w: size.w, h: size.h };
}
export const grabFrame = (video) => toPhoto(video, coverCrop(video.videoWidth, video.videoHeight, video.clientWidth, video.clientHeight));
export async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return toPhoto(img, { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight });
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- 틀려요로 고친 물건만 자른 사진 (라벨링용) ---------- */
const SHOT_SIDE = 512; // 긴 변
export const MAX_SHOT = 120000; // 보낼 글자 수(base64). 서버는 MAX_PHOTO까지 받는다
// 물건 상자 [왼쪽, 위, 너비, 높이] %에 여백을 10% 둔 위치(px)
export function cropArea([x, y, w, h], imgW, imgH) {
  const side = (start, size, full) => { const pad = size * .1, a = Math.max(0, start - pad), b = Math.min(100, start + size + pad); return [Math.round(a * full / 100), Math.round((b - a) * full / 100)]; };
  const [left, width] = side(x, w, imgW), [top, height] = side(y, h, imgH);
  return { x: left, y: top, w: width, h: height };
}
// 화면에 있는 사진에서 잘라 낸다. 상자가 없거나 자르지 못하면 null (사진 없이 기록만 보낸다)
export function cropShot(img, box) {
  if (!box || !img?.naturalWidth) return null;
  try {
    const a = cropArea(box, img.naturalWidth, img.naturalHeight), size = fitSize(a.w, a.h, SHOT_SIDE);
    const c = document.createElement('canvas');
    c.width = size.w; c.height = size.h;
    c.getContext('2d').drawImage(img, a.x, a.y, a.w, a.h, 0, 0, size.w, size.h);
    for (const q of [.8, .6, .4]) { const src = c.toDataURL('image/jpeg', q); if (src.length <= MAX_SHOT) return src; }
  } catch { /* 사진 없이 보낸다 */ }
  return null;
}
