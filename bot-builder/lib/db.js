// Tiny Upstash Redis REST client. Without credentials (local tests) it falls back to memory.
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

export const hasDb = () => Boolean(URL && TOKEN);

export async function r(...args) {
  if (!hasDb()) return mem(args.map(String));
  const res = await fetch(URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(args.map(String)),
  });
  const json = await res.json();
  if (json.error) throw new Error('DB: ' + json.error);
  return json.result;
}

export async function pipe(commands) {
  if (!commands.length) return [];
  if (!hasDb()) return Promise.all(commands.map(c => mem(c.map(String))));
  const res = await fetch(URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands.map(c => c.map(String))),
  });
  const json = await res.json();
  return json.map(x => (x.error ? null : x.result));
}

export async function getJ(key, fallback = null) {
  const v = await r('GET', key);
  if (v == null) return fallback;
  try { return JSON.parse(v); } catch { return fallback; }
}

export const setJ = (key, value, ttl) =>
  ttl ? r('SET', key, JSON.stringify(value), 'EX', ttl) : r('SET', key, JSON.stringify(value));

export async function hgetallJ(key) {
  const flat = (await r('HGETALL', key)) || [];
  const out = {};
  for (let i = 0; i < flat.length; i += 2) {
    try { out[flat[i]] = JSON.parse(flat[i + 1]); } catch { out[flat[i]] = flat[i + 1]; }
  }
  return out;
}

// ---- in-memory fallback (tests / local) ----
const store = new Map();
const expiries = new Map();
export const _memReset = () => { store.clear(); expiries.clear(); };

function live(key) {
  const exp = expiries.get(key);
  if (exp && exp < Date.now()) { store.delete(key); expiries.delete(key); }
  return store.get(key);
}
const ensure = (key, make) => { let v = live(key); if (v === undefined) { v = make(); store.set(key, v); } return v; };

function mem([cmd, key, ...a]) {
  switch (cmd.toUpperCase()) {
    case 'GET': { const v = live(key); return typeof v === 'string' ? v : null; }
    case 'SET': {
      store.set(key, a[0]);
      const ex = a.findIndex(x => x.toUpperCase() === 'EX');
      if (ex >= 0) expiries.set(key, Date.now() + Number(a[ex + 1]) * 1000); else expiries.delete(key);
      return 'OK';
    }
    case 'DEL': { let n = 0; for (const k of [key, ...a]) n += store.delete(k) ? 1 : 0; return n; }
    case 'EXPIRE': expiries.set(key, Date.now() + Number(a[0]) * 1000); return 1;
    case 'INCR': case 'INCRBY': {
      const v = Number(live(key) || 0) + (cmd.toUpperCase() === 'INCR' ? 1 : Number(a[0]));
      store.set(key, String(v)); return v;
    }
    case 'SADD': { const s = ensure(key, () => new Set()); let n = 0; for (const m of a) if (!s.has(m)) { s.add(m); n++; } return n; }
    case 'SREM': { const s = live(key); if (!s) return 0; let n = 0; for (const m of a) n += s.delete(m) ? 1 : 0; return n; }
    case 'SMEMBERS': return [...(live(key) || [])];
    case 'SCARD': return (live(key) || new Set()).size;
    case 'SISMEMBER': return (live(key) || new Set()).has(a[0]) ? 1 : 0;
    case 'SPOP': { const s = live(key); if (!s || !s.size) return null; const v = [...s][0]; s.delete(v); return v; }
    case 'SRANDMEMBER': {
      const all = [...(live(key) || [])];
      const n = Math.min(Number(a[0] || 1), all.length);
      for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      return all.slice(0, n);
    }
    case 'HSET': { const h = ensure(key, () => new Map()); for (let i = 0; i < a.length; i += 2) h.set(a[i], a[i + 1]); return 1; }
    case 'HGET': { const h = live(key); return h?.get(a[0]) ?? null; }
    case 'HDEL': { const h = live(key); let n = 0; for (const f of a) n += h?.delete(f) ? 1 : 0; return n; }
    case 'HLEN': return (live(key) || new Map()).size;
    case 'HGETALL': return [...(live(key) || new Map())].flat();
    case 'HINCRBY': {
      const h = ensure(key, () => new Map());
      const v = Number(h.get(a[0]) || 0) + Number(a[1]); h.set(a[0], String(v)); return v;
    }
    case 'ZINCRBY': {
      const z = ensure(key, () => new Map());
      const v = Number(z.get(a[1]) || 0) + Number(a[0]); z.set(a[1], v); return String(v);
    }
    case 'ZADD': { const z = ensure(key, () => new Map()); z.set(a[1], Number(a[0])); return 1; }
    case 'ZREM': { const z = live(key); let n = 0; for (const m of a) n += z?.delete(m) ? 1 : 0; return n; }
    case 'ZRANGEBYSCORE': {
      const lo = a[0] === '-inf' ? -Infinity : Number(a[0]), hi = a[1] === '+inf' ? Infinity : Number(a[1]);
      let z = [...(live(key) || new Map())].filter(([, s]) => s >= lo && s <= hi).sort((x, y) => x[1] - y[1]);
      const li = a.findIndex(x => String(x).toUpperCase() === 'LIMIT');
      if (li >= 0) z = z.slice(Number(a[li + 1]), Number(a[li + 1]) + Number(a[li + 2]));
      return z.map(([m]) => m);
    }
    case 'ZSCORE': { const z = live(key); return z?.has(a[0]) ? String(z.get(a[0])) : null; }
    case 'ZREVRANGE': {
      const z = [...(live(key) || new Map())].sort((x, y) => y[1] - x[1]);
      const part = z.slice(Number(a[0]), Number(a[1]) + 1);
      return a.includes('WITHSCORES') ? part.flatMap(([m, s]) => [m, String(s)]) : part.map(([m]) => m);
    }
    case 'LPUSH': { const l = ensure(key, () => []); l.unshift(...a.reverse()); return l.length; }
    case 'LRANGE': { const l = live(key) || []; const end = Number(a[1]); return l.slice(Number(a[0]), end < 0 ? l.length + end + 1 : end + 1); }
    case 'LTRIM': { const l = live(key) || []; store.set(key, l.slice(Number(a[0]), Number(a[1]) + 1)); return 'OK'; }
    default: throw new Error('mem: unsupported ' + cmd);
  }
}
