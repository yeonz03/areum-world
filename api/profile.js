// /api/profile — 별명 등록(POST)·지우기(DELETE). DB는 Neon. 별명을 읽어 가는 요청은 받지 않는다
//   POST   { device, name }  200 등록 · 409 다른 기기가 쓰는 별명 · 400 쓸 수 없는 별명
//   DELETE ?device=          설정 [이 기기의 데이터 지우기]
import { neon } from '@neondatabase/serverless';
import { parseProfile, parseDevice } from './_lib/profile.js';

const sql = neon(process.env.DATABASE_URL);
let ready = null;
// name_key가 겹치지 않게 DB가 막는다. 두 사람이 동시에 같은 별명을 등록해도 한 명만 된다
const setup = () => (ready ??= sql`CREATE TABLE IF NOT EXISTS profiles (
  device text PRIMARY KEY, name text NOT NULL, name_key text NOT NULL UNIQUE, updated timestamptz NOT NULL DEFAULT now())`
  .catch((e) => { ready = null; throw e; }));

const send = (res, code, obj) => res.status(code).setHeader('Cache-Control', 'no-store').json(obj);
const TAKEN = '23505'; // PostgreSQL unique_violation
const save = ({ device, name, key }) => sql`INSERT INTO profiles (device, name, name_key) VALUES (${device}, ${name}, ${key})
  ON CONFLICT (device) DO UPDATE SET name = EXCLUDED.name, name_key = EXCLUDED.name_key, updated = now()`
  .then(() => true, (e) => { if (e.code === TAKEN) return false; throw e; });

export default async function handler(req, res) {
  try {
    if (req.method === 'POST') {
      if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return send(res, 415, { error: 'JSON만 받아요.' });
      const profile = parseProfile(req.body);
      await setup();
      return await save(profile) ? send(res, 200, { saved: true }) : send(res, 409, { error: '이미 쓰고 있는 별명이에요.' });
    }
    if (req.method === 'DELETE') {
      const device = parseDevice(req.query.device);
      await setup();
      await sql`DELETE FROM profiles WHERE device = ${device}`;
      return send(res, 200, { deleted: true });
    }
    res.setHeader('Allow', 'POST, DELETE');
    return send(res, 405, { error: '지원하지 않는 요청이에요.' });
  } catch (e) {
    if (/요청 형식/.test(e.message)) return send(res, 400, { error: e.message });
    console.error(e);
    return send(res, 500, { error: '별명을 처리하지 못했어요.' });
  }
}
