// Owner-only bridge to the uz0 Virtual Ofis: business questions (Uzum orders, money, reports)
// are answered by the office staff. Never used for anyone but the owner.
const URL_ = () => (process.env.OFFICE_URL || 'https://virtual-ofis.vercel.app').replace(/\/$/, '');
const NAMES = () => (process.env.OFFICE_NAMES || 'sardor,jasur,madina,dilnoza,aziz,bobur').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

const BUSINESS = /uzum|seller|zakaz|заказ|buyurtma|sotuv|savdo|продаж|foyda|daromad|tushum|balans|баланс|hisobot|отчёт|отчет|komissiya|xarajat|qoldiq|tovar|do['‘’`]?kon|magazin|ofis|xodim|nechpul|qancha pul|pul (?:bor|tushdi|qoldi)/i;

export const officeEnabled = () => Boolean(process.env.OFFICE_KEY);

export function isOfficeQuestion(text) {
  const t = String(text || '').toLowerCase();
  if (!t.trim()) return false;
  const first = t.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).slice(0, 3);
  if (first.some(w => NAMES().some(n => w === n || w.startsWith(n)))) return true;
  return BUSINESS.test(t);
}

/** Returns [{ name, title, text }] or throws. */
export async function askOffice(text, voice = false) {
  const res = await fetch(`${URL_()}/api/ask`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-office-key': process.env.OFFICE_KEY },
    body: JSON.stringify({ text, voice }),
    signal: AbortSignal.timeout(55000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `ofis ${res.status}`);
  return data.replies || [];
}
