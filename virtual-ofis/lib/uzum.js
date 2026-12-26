// Uzum Market seller OpenAPI — read-only. Agents may look, never change orders, stock or prices.
import { getJ, setJ } from './db.js';

const BASE = 'https://api-seller.uzum.uz/api/seller-openapi';
const DAY = 86400e3;
const TZ = 5 * 3600e3; // Tashkent

export const hasUzum = () => Boolean(process.env.UZUM_API_TOKEN);

// Uzum allows only about one request per second per token: calls go one by one, spaced out,
// and a 429 is retried after a pause.
const GAP = Number(process.env.UZUM_GAP_MS ?? 1100);
let chain = Promise.resolve();
let last = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function get(path, query = {}) {
  const run = chain.then(async () => {
    for (let attempt = 0; ; attempt++) {
      const wait = last + GAP - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      const out = await getOnce(path, query);
      if (!out.retry || attempt >= 3) return out.retry ? { error: 'Uzum so‘rov limiti tugadi, birozdan keyin.' } : out;
      await sleep(out.retry);
    }
  });
  chain = run.catch(() => {});
  return run;
}

async function getOnce(path, query) {
  if (!hasUzum()) return { error: 'Uzum ulanmagan: sozlash.cmd da Uzum API tokenini kiriting.' };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v == null || v === '') continue;
    for (const x of [].concat(v)) qs.append(k, String(x));
  }
  const res = await fetch(`${BASE}${path}${qs.size ? '?' + qs : ''}`, {
    headers: { Authorization: process.env.UZUM_API_TOKEN, accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  if (res.status === 401) return { error: 'Uzum tokeni noto‘g‘ri yoki eskirgan.' };
  if (res.status === 403) return { error: 'tokenda bu do‘konga ruxsat yo‘q (seller kabinetida tokenga shu do‘konni ham bering)' };
  if (res.status === 429) {
    if (Number(res.headers.get('x-ratelimit-remaining-per-day')) === 0) return { error: 'Uzum kunlik so‘rov limiti tugadi, ertaga.' };
    return { retry: Math.min(5000, (Number(res.headers.get('retry-after')) || 1.5) * 1000) };
  }
  if (!res.ok) return { error: `Uzum ${res.status} xato qaytardi${res.status === 400 && text.startsWith('<') ? ' (server so‘rovni qabul qilmadi)' : ''}.` };
  try { return JSON.parse(text); } catch { return { error: 'Uzum javobini o‘qib bo‘lmadi' }; }
}

const list = d => (Array.isArray(d) ? d : d?.payload?.content || d?.payload?.orders || d?.payload?.orderItems || d?.payload?.items || d?.content || d?.orders || d?.orderItems || d?.items || d?.payload || []);
const arr = x => (Array.isArray(x) ? x : []);

export async function shops() {
  const cached = await getJ('vo:uzum:shops');
  if (cached) return cached;
  const d = await get('/v1/shops');
  if (d.error) return d;
  const out = arr(list(d)).map(s => ({ id: s.id ?? s.shopId, name: s.name ?? s.shopTitle ?? s.title }));
  await setJ('vo:uzum:shops', out, 3600);
  return out;
}

export function period(name = 'today') {
  const now = Date.now();
  const startToday = Math.floor((now + TZ) / DAY) * DAY - TZ;
  const map = {
    today: [startToday, now], yesterday: [startToday - DAY, startToday],
    '7d': [startToday - 6 * DAY, now], '30d': [startToday - 29 * DAY, now],
  };
  return map[name] || map.today;
}

/** Sum the first numeric field whose name matches. Uzum's field names vary by endpoint version. */
function sumBy(items, patterns) {
  let total = 0, found = false;
  for (const it of items) {
    const k = Object.keys(it || {}).find(key => patterns.some(p => p.test(key)) && typeof it[key] === 'number');
    if (k) { total += it[k]; found = true; }
  }
  return found ? Math.round(total) : null;
}

const sample = items => items.slice(0, 4).map(it => {
  const o = {};
  for (const [k, v] of Object.entries(it || {})) if (v == null || typeof v !== 'object') o[k] = v;
  return o;
});

export async function summary(per = 'today') {
  const cacheKey = 'vo:uzum:sum:' + per;
  const cached = await getJ(cacheKey);
  if (cached) return cached;
  const out = await buildSummary(per);
  if (!out.error && !out.xatolar) await setJ(cacheKey, out, 300);
  return out;
}

async function buildSummary(per) {
  const s = await shops();
  if (s.error) return s;
  const [from, to] = period(per);
  // One shop at a time: a single shop the token cannot read makes a multi-shop call fail with 500.
  const sItems = [], eItems = [], errors = [];
  let created = 0, createdKnown = false;
  for (const shop of s) {
    const sales = await get('/v1/finance/orders', { shopIds: shop.id, dateFrom: from, dateTo: to, page: 0, size: 100 });
    const expenses = await get('/v1/finance/expenses', { shopIds: shop.id, dateFrom: from, dateTo: to, page: 0, size: 100 });
    const count = await get('/v2/fbs/orders/count', { shopIds: shop.id, status: 'CREATED' });
    if (sales.error) errors.push(`${shop.name}: sotuvlar — ${sales.error}`); else sItems.push(...arr(list(sales)));
    if (expenses.error) errors.push(`${shop.name}: xarajatlar — ${expenses.error}`); else eItems.push(...arr(list(expenses)));
    const n = count.error ? null : Number(count.payload ?? count);
    if (Number.isFinite(n)) { created += n; createdKnown = true; }
  }
  return {
    davr: per, dokonlar: s.map(x => x.name),
    sotuvlar: {
      soni: sItems.length,
      tushum: sumBy(sItems, [/^sellPrice$/i, /^price$/i, /amount/i]),
      komissiya: sumBy(sItems, [/commission/i]),
      sof_foyda: sumBy(sItems, [/sellerProfit/i, /profit/i]),
      namunalar: sample(sItems),
    },
    xarajatlar: { soni: eItems.length, jami: sumBy(eItems, [/^paymentPrice$/i, /^amount$/i, /price/i]), namunalar: sample(eItems) },
    tasdiqlanmagan_buyurtmalar: createdKnown ? created : 'noma’lum',
    ...(errors.length ? { xatolar: errors.slice(0, 6) } : {}),
  };
}

export async function newOrders() {
  const s = await shops();
  if (s.error) return s;
  const all = [], errors = [];
  for (const shop of s) {
    const d = await get('/v2/fbs/orders', { shopIds: shop.id, status: 'CREATED', page: 0, size: 20 });
    if (d.error) errors.push(`${shop.name}: ${d.error}`); else all.push(...arr(list(d)).map(o => ({ dokon: shop.name, ...o })));
  }
  if (!all.length && errors.length) return { error: errors.join('; ') };
  return { buyurtmalar: sample(all), ...(errors.length ? { xatolar: errors } : {}), eslatma: 'acceptUntil vaqtigacha tasdiqlanmasa, Uzum bekor qiladi. Tasdiqlashni ega seller kabinetida qiladi.' };
}

export async function lowStock(limit = 3) {
  const d = await get('/v3/fbs/sku/stocks', { page: 0, size: 100 });
  if (d.error) return d;
  const items = arr(list(d));
  const low = items.filter(it => typeof it.amount === 'number' && it.amount <= limit)
    .map(it => ({ nom: it.productTitle || it.skuTitle || it.title, barcode: it.barcode, qoldiq: it.amount }));
  return { tekshirildi: items.length, kam_qolgan: low.slice(0, 20) };
}

export async function products(search) {
  const s = await shops();
  if (s.error) return s;
  if (!s[0]) return { error: 'Do‘kon topilmadi' };
  const d = await get(`/v1/product/shop/${s[0].id}`, { size: 20, page: 0, searchQuery: search || undefined });
  if (d.error) return d;
  return { mahsulotlar: sample(arr(list(d)).map(p => ({ ...p, skuList: undefined }))) };
}

/** Diagnostic: status of one cheap call, without any secret in the answer. */
export async function probe() {
  if (!hasUzum()) return 'token yo‘q';
  try {
    const res = await fetch(`${BASE}/v1/shops`, { headers: { Authorization: process.env.UZUM_API_TOKEN, accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    const text = await res.text();
    let perShop;
    if (res.ok) {
      const list2 = (() => { try { const d = JSON.parse(text); return Array.isArray(d) ? d : d.payload || []; } catch { return []; } })();
      const [from, to] = period('7d');
      perShop = [];
      for (const sh of list2.slice(0, 5)) {
        await sleep(GAP);
        const r2 = await fetch(`${BASE}/v1/finance/orders?shopIds=${sh.id ?? sh.shopId}&dateFrom=${from}&dateTo=${to}&page=0&size=1`, { headers: { Authorization: process.env.UZUM_API_TOKEN }, signal: AbortSignal.timeout(15000) });
        perShop.push({ shop: sh.id ?? sh.shopId, keys: Object.keys(sh).slice(0, 8), finance: r2.status });
      }
    }
    return { perShop, status: res.status, html: text.trimStart().startsWith('<'), shops: res.ok ? (() => { try { const d = JSON.parse(text); return (Array.isArray(d) ? d : d.payload || []).length; } catch { return '?'; } })() : undefined, tokenLen: process.env.UZUM_API_TOKEN.length };
  } catch (e) { return { error: e.message }; }
}
