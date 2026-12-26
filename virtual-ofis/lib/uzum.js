// Uzum Market seller OpenAPI — read-only. Agents may look, never change orders, stock or prices.
import { r, getJ, setJ } from './db.js';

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
function get(path, query = {}, opts = {}) {
  const run = chain.then(async () => {
    for (let attempt = 0; ; attempt++) {
      const wait = last + GAP - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      const out = await getOnce(path, query, opts);
      if (!out.retry || attempt >= 3) return out.retry ? { error: 'Uzum so‘rov limiti tugadi, birozdan keyin.' } : out;
      await sleep(out.retry);
    }
  });
  chain = run.catch(() => {});
  return run;
}

async function getOnce(path, query, opts = {}) {
  if (!hasUzum()) return { error: 'Uzum ulanmagan: sozlash.cmd da Uzum API tokenini kiriting.' };
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v == null || v === '') continue;
    for (const x of [].concat(v)) qs.append(k, String(x));
  }
  const res = await fetch(`${BASE}${path}${qs.size ? '?' + qs : ''}`, {
    method: opts.method || 'GET',
    headers: { Authorization: process.env.UZUM_API_TOKEN, accept: 'application/json', ...(opts.body ? { 'content-type': 'application/json' } : {}) },
    ...(opts.body ? { body: JSON.stringify(opts.body) } : {}),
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

const list = d => (Array.isArray(d) ? d : d?.payload?.skuAmountList || d?.skuAmountList || d?.payload?.content || d?.payload?.orders || d?.payload?.orderItems || d?.payload?.items || d?.content || d?.orders || d?.orderItems || d?.items || d?.payload || []);
const arr = x => (Array.isArray(x) ? x : []);

async function allShops() {
  const cached = await getJ('vo:uzum:shops');
  if (cached) return cached;
  const d = await get('/v1/shops');
  if (d.error) return d;
  const out = arr(list(d)).map(s => ({ id: s.id ?? s.shopId, name: s.name ?? s.shopTitle ?? s.title }));
  await setJ('vo:uzum:shops', out, 3600);
  return out;
}

/** Shops the owner has not switched off (closed shops are skipped everywhere). */
export async function shops() {
  const all = await allShops();
  if (all.error) return all;
  const skip = (await getJ('vo:uzum:skip', [])).map(String);
  return all.filter(x => !skip.includes(String(x.id)));
}

const normName = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
async function findShop(name) {
  const all = await allShops();
  if (all.error) return all;
  const n = normName(name);
  const hit = all.find(x => String(x.id) === String(name).trim()) || all.find(x => normName(x.name) === n) || all.find(x => n && (normName(x.name).includes(n) || n.includes(normName(x.name))));
  return hit || { error: 'Bunday do‘kon topilmadi. Do‘konlar: ' + all.map(x => x.name).join(', ') };
}

export async function shopList() {
  const all = await allShops();
  if (all.error) return all;
  const skip = (await getJ('vo:uzum:skip', [])).map(String);
  return { dokonlar: all.map(x => ({ nom: x.name, id: x.id, holat: skip.includes(String(x.id)) ? 'o‘chirilgan (hisobga olinmaydi)' : 'faol' })) };
}

async function clearCache() { await r('DEL', 'vo:uzum:sum:today', 'vo:uzum:sum:yesterday', 'vo:uzum:sum:7d', 'vo:uzum:sum:30d', 'vo:uzum:balance'); }

/** Only changes this office's own list — nothing changes on Uzum. */
export async function setShopActive(name, active) {
  const shop = await findShop(name);
  if (shop.error) return shop;
  const skip = new Set((await getJ('vo:uzum:skip', [])).map(String));
  active ? skip.delete(String(shop.id)) : skip.add(String(shop.id));
  await setJ('vo:uzum:skip', [...skip]);
  await clearCache();
  return { ok: true, dokon: shop.name, holat: active ? 'yana hisobga olinadi' : 'endi hisobotlarda hisobga olinmaydi (Uzumda hech narsa o‘zgarmadi)' };
}

export const som = n => (n == null ? null : Math.round(n).toLocaleString('ru-RU').replace(/\s/g, ' ') + ' so‘m');

/** Money on the seller account: sold items waiting for payout, and items still processing. */
export async function balance() {
  const cached = await getJ('vo:uzum:balance');
  if (cached) return cached;
  const s = await shops();
  if (s.error) return s;
  const res = { tayyor: 0, jarayonda: 0, taxminiy: false, xatolar: [] };
  const from = Date.now() - 120 * DAY;
  for (const shop of s) {
    for (const [status, field] of [['TO_WITHDRAW', 'tayyor'], ['PROCESSING', 'jarayonda']]) {
      for (let page = 0; page < 8; page++) {
        const d = await get('/v1/finance/orders', { shopIds: shop.id, statuses: status, dateFrom: from, dateTo: Date.now(), page, size: 100 });
        if (d.error) { res.xatolar.push(`${shop.name}: ${d.error}`); break; }
        const items = arr(list(d));
        res[field] += sumBy(items, [/sellerProfit/i, /profit/i]) || 0;
        if (items.length < 100) break;
        if (page === 7) res.taxminiy = true;
      }
    }
  }
  const out = {
    yechib_olishga_tayyor: som(res.tayyor), jarayonda: som(res.jarayonda), jami: som(res.tayyor + res.jarayonda),
    dokonlar: s.map(x => x.name), izoh: 'Oxirgi 120 kunlik sotuvlardan sotuvchi foydasi bo‘yicha hisoblandi.' + (res.taxminiy ? ' Ro‘yxat juda uzun, taxminiy.' : ''),
    ...(res.xatolar.length ? { xatolar: res.xatolar.slice(0, 4) } : {}),
  };
  if (!res.xatolar.length) await setJ('vo:uzum:balance', out, 600);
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
      matn: `tushum ${som(sumBy(sItems, [/^sellPrice$/i, /^price$/i, /amount/i])) || '0 so‘m'}, komissiya ${som(sumBy(sItems, [/commission/i])) || '0 so‘m'}, sof foyda ${som(sumBy(sItems, [/sellerProfit/i, /profit/i])) || '0 so‘m'}`,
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

// ---------- stock changes: proposed by an agent, carried out only after the owner says "ha" ----------
const skuView = it => ({ nom: it.productTitle || it.skuTitle || it.title || '', sku: it.skuTitle || '', barcode: String(it.barcode ?? ''), skuId: it.skuId, kod: it.sellerSkuCode ? String(it.sellerSkuCode) : '', qoldiq: it.amount });

async function allStock() {
  const out = [];
  for (let page = 0; page < 10; page++) {
    const d = await get('/v3/fbs/sku/stocks', { page, size: 100 });
    if (d.error) return d;
    const items = arr(list(d));
    out.push(...items.map(skuView));
    if (items.length < 100) break;
  }
  return out;
}

const pid = p => String(p?.productId ?? p?.id ?? '');
const skusOf = p => arr(p?.skuList || p?.skus || p?.skuDtoList || []);

/** SKU ids of the product whose Uzum product ID (or product-level seller code) is q. */
async function productSkuIds(q) {
  const s = await shops();
  if (s.error) return [];
  for (const shop of s) {
    for (let page = 0; page < 5; page++) {
      const d = await get(`/v1/product/shop/${shop.id}`, { size: 100, page });
      if (d.error) break;
      const products = arr(d?.productList || d?.payload?.productList || list(d));
      const hit = products.find(p => pid(p) === q || Object.entries(p || {}).some(([k, v]) => /code|article|sku/i.test(k) && typeof v === 'string' && v.toLowerCase() === q));
      if (hit) return skusOf(hit).map(x => String(x.skuId ?? x.id));
      if (products.length < 100) break;
    }
  }
  return [];
}

/** All stock rows matching an ID, barcode, seller code, product ID or name. */
async function findSkus(query) {
  const q = String(query || '').trim().toLowerCase().replace(/^(id|sku)\s*/i, '');
  if (!q) return { error: 'Tovar ID, SKU kodi, shtrix-kod yoki nomini ayting' };
  const stock = await allStock();
  if (stock.error) return stock;
  let m = stock.filter(v => v.barcode === q || String(v.skuId) === q || (v.kod && v.kod.toLowerCase() === q));
  if (!m.length) m = stock.filter(v => v.kod && v.kod.toLowerCase().startsWith(q));
  if (!m.length && /^\d+$/.test(q) || !m.length && /^[a-z0-9-]{4,}$/i.test(q)) {
    const ids = await productSkuIds(q);
    if (ids.length) m = stock.filter(v => ids.includes(String(v.skuId)));
  }
  if (!m.length && q.length >= 3) m = stock.filter(v => `${v.nom} ${v.sku} ${v.kod}`.toLowerCase().includes(q));
  if (!m.length) return { error: 'Bunday tovar topilmadi. Uzum kabinetidagi ID, SKU kodi yoki nomini ayting.' };
  return { matches: m.slice(0, 30) };
}

/** Read-only: how many of a product are in stock, per variant (size/colour). */
export async function stockOf(query) {
  const f = await findSkus(query);
  if (f.error) return f;
  const total = f.matches.reduce((n, v) => n + (Number(v.qoldiq) || 0), 0);
  return { tovar: f.matches[0].nom, jami_qoldiq: total, variantlar: f.matches.map(v => ({ variant: v.sku, skuId: v.skuId, qoldiq: v.qoldiq })) };
}

/** Prepare a stock change; nothing is sent to Uzum until confirmStock(). */
export async function proposeStock({ tovar, yangi, qoshish, hammasi }, agent) {
  const f = await findSkus(tovar);
  if (f.error) return f;
  let rows = f.matches;
  if (rows.length > 1 && !hammasi) {
    return { tanlash_kerak: true, tovar: rows[0].nom, variantlar: rows.map(v => ({ variant: v.sku, skuId: v.skuId, qoldiq: v.qoldiq })),
      eslatma: 'Bir nechta variant (o‘lcham/rang) bor. Egangdan qaysi biri yoki hammasi kerakligini so‘ra; hammasi bo‘lsa hammasi=true bilan qayta chaqir.' };
  }
  const items = rows.map(v => {
    const cur = Number(v.qoldiq) || 0;
    const to = yangi != null && yangi !== '' ? Number(yangi) : cur + Number(qoshish || 0);
    return { ...v, from: cur, to };
  });
  if (items.some(i => !Number.isFinite(i.to) || i.to < 0 || i.to > 100000)) return { error: 'Yangi qoldiq noto‘g‘ri' };
  const pending = { items, nom: items[0].nom, agent: agent?.name || '', agentId: agent?.id || '', t: Date.now() };
  await setJ('vo:pending', pending, 600);
  return { tasdiq_kerak: true, tovar: pending.nom, ozgarish: items.map(i => `${i.sku || i.skuId}: ${i.from} → ${i.to}`),
    eslatma: 'Egangdan "ha" deb tasdiqlashni so‘ra. U "ha" demaguncha Uzumda hech narsa o‘zgarmaydi. 10 daqiqada eskiradi.' };
}

export const pendingStock = () => getJ('vo:pending');
export const cancelStock = () => r('DEL', 'vo:pending');

export async function confirmStock() {
  const p = await pendingStock();
  if (!p) return { error: 'Tasdiqlanadigan o‘zgarish yo‘q (yoki 10 daqiqadan o‘tib eskirgan).' };
  await cancelStock();
  const items = (p.items || [p]).map(i => ({ barcode: i.barcode, amount: i.to, ...(i.skuId ? { skuId: i.skuId } : {}) }));
  const d = await get('/v2/fbs/sku/stocks', {}, { method: 'POST', body: { skuAmountList: items } });
  if (d.error) return { error: d.error, pending: p };
  await clearCache();
  return { ok: true, ...p };
}

/** Diagnostic: shape of the stock list (field names only, no values). */
export async function productShape() {
  const s = await shops();
  if (s.error || !s[0]) return s;
  const d = await get(`/v1/product/shop/${s[0].id}`, { size: 1, page: 0 });
  if (d.error) return d;
  const products = arr(d?.productList || d?.payload?.productList || list(d));
  const p = products[0] || {};
  return { top: Object.keys(d || {}), productKeys: Object.keys(p), skuKeys: Object.keys(skusOf(p)[0] || {}) };
}

export async function stockShape() {
  const d = await get('/v3/fbs/sku/stocks', { page: 0, size: 2 });
  if (d.error) return d;
  const items = arr(list(d));
  return { top: Object.keys(d || {}), payload: d?.payload && typeof d.payload === 'object' ? Object.keys(d.payload) : null, count: items.length, itemKeys: items[0] ? Object.keys(items[0]) : [] };
}
