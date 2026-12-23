// [배포 3단계] /api/records — 배출 기록 저장(POST)·되돌리기(DELETE)·집계(GET). DB는 Neon (DATABASE_URL, Vercel이 넣어 줌)
//   POST   { device, id, at, region, items:[{name,cat,bin,rate?,guess?,guessBin?,photo?}] }  홈 [배출 완료]
//   DELETE ?device=&id=                                        홈 [되돌리기]
//   GET    ?region=<관리구역 id 또는 구 id, 없으면 전체>&days=<최근 며칠, 없으면 전체 기간> → { total, byCat, topItems, byGu, rated, fixes }
import { neon } from '@neondatabase/serverless';
import { parseRecord, parseDelete, parseRegion, parseDays, statCat, countByCat } from './_lib/records.js';

const sql = neon(process.env.DATABASE_URL);
let ready = null;
// 표는 처음 부를 때 한 번 만든다. 같은 기록(기기·기록 id·품목 순서)은 한 번만 남는다
const setup = () => (ready ??= sql`CREATE TABLE IF NOT EXISTS records (
  device text NOT NULL, rec_id text NOT NULL, idx int NOT NULL,
  at timestamptz NOT NULL, region text, name text NOT NULL, cat text NOT NULL, bin text,
  created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (device, rec_id, idx))`
  // photo는 틀려요로 고친 물건만 자른 사진(data:image/jpeg 주소). 라벨링용이라 GET 집계로는 내보내지 않는다
  // 맞아요·틀려요와, 틀려요일 때 고치기 전 AI 판별(품목·버리는 곳). 2026-12-23 추가라 전에 쌓인 기록은 비어 있다
  .then(() => sql`ALTER TABLE records ADD COLUMN IF NOT EXISTS rate text, ADD COLUMN IF NOT EXISTS guess text, ADD COLUMN IF NOT EXISTS guess_bin text, ADD COLUMN IF NOT EXISTS photo text`)
  .catch((e) => { ready = null; throw e; }));

const send = (res, code, obj) => res.status(code).setHeader('Cache-Control', 'no-store').json(obj);

async function summary(region, daysText) {
  const days = parseDays(daysText), since = days ? new Date(Date.now() - days * 86400000).toISOString() : null;
  const { region: r, gu, zone } = parseRegion(region);
  // 조건은 쿼리마다 그대로 적는다 (값은 모두 매개변수로 넘어간다)
  const [total] = await sql`SELECT count(*)::int AS items, count(DISTINCT (device, rec_id))::int AS records, count(DISTINCT device)::int AS devices FROM records WHERE (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since})`;
  const byBin = await sql`SELECT cat, bin, count(*)::int AS n FROM records WHERE (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since}) GROUP BY cat, bin`;
  const top = await sql`SELECT name, cat, max(bin) AS bin, count(*)::int AS n FROM records WHERE (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since}) GROUP BY name, cat ORDER BY n DESC, name LIMIT 10`;
  const byGu = await sql`SELECT split_part(region, ':', 1) AS gu, count(*)::int AS n FROM records WHERE region IS NOT NULL AND (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since}) GROUP BY gu ORDER BY n DESC`;
  const rates = await sql`SELECT rate, count(*)::int AS n FROM records WHERE rate IS NOT NULL AND (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since}) GROUP BY rate`;
  const rated = { good: 0, fixed: 0, ...Object.fromEntries(rates.map((x) => [x.rate, x.n])) };
  // AI가 무엇을 무엇으로 잘못 봤는지. 이름이 같은 품목(옷걸이·종이컵)이 있어 버리는 곳도 함께 준다
  const fixes = await sql`SELECT guess AS "from", guess_bin AS "fromBin", name AS "to", bin AS "toBin", count(*)::int AS n FROM records WHERE rate = 'fixed' AND guess IS NOT NULL AND (${zone}::text IS NULL OR region = ${zone}) AND (${gu}::text IS NULL OR split_part(region, ':', 1) = ${gu}) AND (${since}::timestamptz IS NULL OR at >= ${since}) GROUP BY 1, 2, 3, 4 ORDER BY n DESC, 1, 3 LIMIT 20`;
  const topItems = top.map(({ name, cat, bin, n }) => ({ name, cat: statCat({ cat, bin }), n }));
  return { region: r, days, total, byCat: countByCat(byBin), topItems, byGu, rated, fixes }; // 구글 시트가 앞에서부터 글자로 찾으므로 새 항목은 맨 뒤에 붙인다
}

export default async function handler(req, res) {
  try {
    await setup();
    if (req.method === 'GET') return send(res, 200, await summary(req.query.region, req.query.days));
    if (req.method === 'POST') {
      // JSON만 받는다: 다른 사이트가 몰래 기록을 넣지 못하게 (홈 server.py와 같은 방식)
      if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, { error: 'JSON만 받아요.' });
      const r = parseRecord(req.body);
      await Promise.all(r.items.map((x, i) => sql`INSERT INTO records (device, rec_id, idx, at, region, name, cat, bin, rate, guess, guess_bin, photo)
        VALUES (${r.device}, ${r.id}, ${i}, ${r.at.toISOString()}, ${r.region}, ${x.name}, ${x.cat}, ${x.bin}, ${x.rate}, ${x.guess}, ${x.guessBin}, ${x.photo}) ON CONFLICT DO NOTHING`));
      return send(res, 201, { saved: r.items.length });
    }
    if (req.method === 'DELETE') {
      const { device, id } = parseDelete(req.query);
      await sql`DELETE FROM records WHERE device = ${device} AND rec_id = ${id}`;
      return send(res, 200, { deleted: true });
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return send(res, 405, { error: '지원하지 않는 요청이에요.' });
  } catch (e) {
    if (/요청 형식/.test(e.message)) return send(res, 400, { error: e.message });
    console.error(e);
    return send(res, 500, { error: '기록을 처리하지 못했어요.' });
  }
}
