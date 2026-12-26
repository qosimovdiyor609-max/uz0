// Uzum Market seller OpenAPI — read-only. Agents may look, never change orders, stock or prices.
import { getJ, setJ } from './db.js';

const BASE = 'https://api-seller.uzum.uz/api/seller-openapi';
const DAY = 86400e3;
const TZ = 5 * 3600e3; // Tashkent

export const hasUzum = () => Boolean(process.env.UZUM_API_TOKEN);

async function get(path, query = {}) {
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
  if (res.status === 401 || res.status === 403) return { error: 'Uzum tokeni noto‘g‘ri yoki eskirgan.' };
  if (res.status === 429) return { error: 'Uzum so‘rov limiti tugadi, birozdan keyin.' };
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
  const s = await shops();
  if (s.error) return s;
  const ids = s.map(x => x.id).filter(Boolean);
  const [from, to] = period(per);
  const [sales, expenses, created] = await Promise.all([
    get('/v1/finance/orders', { shopIds: ids, dateFrom: from, dateTo: to, page: 0, size: 100, group: false }),
    get('/v1/finance/expenses', { shopIds: ids, dateFrom: from, dateTo: to, page: 0, size: 100 }),
    get('/v2/fbs/orders/count', { shopIds: ids, status: 'CREATED' }),
  ]);
  const sItems = sales.error ? [] : arr(list(sales));
  const eItems = expenses.error ? [] : arr(list(expenses));
  return {
    davr: per, dokonlar: s.map(x => x.name),
    sotuvlar: sales.error ? { error: sales.error } : {
      soni: sItems.length,
      tushum: sumBy(sItems, [/^sellPrice$/i, /^price$/i, /amount/i]),
      komissiya: sumBy(sItems, [/commission/i]),
      sof_foyda: sumBy(sItems, [/sellerProfit/i, /profit/i]),
      namunalar: sample(sItems),
    },
    xarajatlar: expenses.error ? { error: expenses.error } : { soni: eItems.length, jami: sumBy(eItems, [/^paymentPrice$/i, /^amount$/i, /price/i]), namunalar: sample(eItems) },
    tasdiqlanmagan_buyurtmalar: created.error ? { error: created.error } : (created.payload ?? created),
  };
}

export async function newOrders() {
  const s = await shops();
  if (s.error) return s;
  const d = await get('/v2/fbs/orders', { shopIds: s.map(x => x.id), status: 'CREATED', page: 0, size: 20 });
  if (d.error) return d;
  return { buyurtmalar: sample(arr(list(d))), eslatma: 'acceptUntil vaqtigacha tasdiqlanmasa, Uzum bekor qiladi. Tasdiqlashni ega seller kabinetida qiladi.' };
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
