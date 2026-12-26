// Request helpers and the panel password session (signed cookie, no database needed).
import { createHmac, timingSafeEqual, createHash } from 'node:crypto';

const secret = () => createHash('sha256').update('vo:' + (process.env.PANEL_PASSWORD || '') + ':' + (process.env.SESSION_SALT || '')).digest();
const sign = v => createHmac('sha256', secret()).update(v).digest('base64url');
const DAYS = 30;

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function body(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}

export function checkPassword(given) {
  const want = process.env.PANEL_PASSWORD || '';
  if (!want) return false;
  const a = createHash('sha256').update(String(given || '')).digest();
  const b = createHash('sha256').update(want).digest();
  return timingSafeEqual(a, b);
}

export function sessionCookie() {
  const exp = String(Date.now() + DAYS * 86400e3);
  return `vo=${exp}.${sign(exp)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DAYS * 86400}`;
}

export function isAuthed(req) {
  if (!process.env.PANEL_PASSWORD) return false;
  const m = /(?:^|;\s*)vo=(\d+)\.([\w-]+)/.exec(req.headers?.cookie || '');
  if (!m || Number(m[1]) < Date.now()) return false;
  const a = Buffer.from(sign(m[1])), b = Buffer.from(m[2]);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Wrap a handler: password session required, errors become JSON. */
export const guarded = fn => async (req, res) => {
  if (!isAuthed(req)) return json(res, 401, { error: 'Parol kerak' });
  try { await fn(req, res); } catch (e) {
    console.error(e);
    json(res, e.status || 500, { error: e.message || 'Xato' });
  }
};
