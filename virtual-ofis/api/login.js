import { json, body, checkPassword, sessionCookie, isAuthed } from '../lib/http.js';

// Simple brute-force brake per instance.
const fails = new Map();

export default async function handler(req, res) {
  if (req.method === 'GET') return json(res, 200, { ok: isAuthed(req), configured: Boolean(process.env.PANEL_PASSWORD) });
  if (req.method === 'DELETE') { res.setHeader('set-cookie', 'vo=; Path=/; Max-Age=0'); return json(res, 200, { ok: true }); }
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
  const f = fails.get(ip) || { n: 0, t: 0 };
  if (f.n >= 5 && Date.now() - f.t < 10 * 60e3) return json(res, 429, { error: '10 daqiqadan keyin urinib ko‘ring' });
  const { password } = await body(req);
  if (!checkPassword(password)) {
    fails.set(ip, { n: f.n + 1, t: Date.now() });
    return json(res, 401, { error: 'Parol noto‘g‘ri' });
  }
  fails.delete(ip);
  res.setHeader('set-cookie', sessionCookie());
  return json(res, 200, { ok: true });
}
