// Morning brief for the owner (Vercel Cron, once a day): weather, exchange rates, notes.
import { rates, weather } from '../lib/info.js';
import { listNotes } from '../lib/notes.js';
import { tg } from '../lib/telegram.js';
import { ownerChatId } from '../lib/owner.js';
import { ensureWebhook } from '../lib/webhook.js';

const DAYS = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

export default async function handler(req, res) {
  // Vercel signs cron calls with CRON_SECRET when it is set; then nobody else can trigger the brief.
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).end();
  }
  try {
    await ensureWebhook(req.headers.host).catch((error) => console.error('webhook check failed:', error.message));
    const chatId = await ownerChatId();
    if (!chatId) return res.status(200).json({ ok: false, error: 'owner unknown' });
    const today = new Date(Date.now() + 5 * 3600_000);
    const notes = await listNotes(chatId).catch(() => []);
    const parts = [
      `☀️ Xayrli tong! Bugun ${today.getUTCDate()}-${MONTHS[today.getUTCMonth()]}, ${DAYS[today.getUTCDay()]}.`,
      await weather().catch(() => null),
      await rates().catch(() => null),
      notes.length ? `📝 Bugungi ishlar:\n${notes.map((n, i) => `${i + 1}. ${n}`).join('\n')}` : '📝 Eslatmalar yo‘q. "eslab qol: ..." deb qo‘shing.',
    ].filter(Boolean);
    await tg('sendMessage', { chat_id: chatId, text: parts.join('\n\n') });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('daily failed:', error.message);
    return res.status(200).json({ ok: false, error: error.message });
  }
}
