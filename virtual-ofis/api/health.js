// Public status check (no secrets): which parts are configured and whether the database answers.
import { json } from '../lib/http.js';
import { r, hasDb } from '../lib/db.js';
import { probe, stockShape, productShape } from '../lib/uzum.js';
import { speak, lastTts } from '../lib/voice.js';

export default async function handler(req, res) {
  let db = hasDb() ? 'ok' : 'ulanmagan';
  if (hasDb()) {
    try { await r('PING'); } catch (e) { db = 'xato: ' + String(e.message || e).replace(/https?:\/\/\S+/g, '…').slice(0, 120); }
  }
  const uzumTest = new URL(req.url, 'http://x').searchParams.has('uzum') ? await probe() : undefined;
  let ttsTest;
  const q = new URL(req.url, 'http://x').searchParams;
  if (q.has('tts')) { const t0 = Date.now(); const b = await speak(q.get('long') ? 'Bugun Uzumda uchta sotuv bo‘ldi, umumiy tushum ikki yuz qirq sakkiz ming so‘m, komissiya o‘ttiz olti ming so‘m, sof foyda bir yuz yigirma besh ming so‘m. Tasdiqlanmagan buyurtma yo‘q, botlar va saytlar normal ishlayapti.' : 'Salom, men Sardorman.', 'uz-UZ-SardorNeural', ['edge', 'msedge', 'google'].includes(q.get('tts')) ? q.get('tts') : null); ttsTest = { ms: Date.now() - t0, bytes: b?.length || 0, ...lastTts }; }
  return json(res, 200, {
    uzumTest, ttsTest, stock: q.has('stock') ? await stockShape() : undefined, product: q.has('product') ? await productShape() : undefined,
    db, parol: Boolean(process.env.PANEL_PASSWORD), ai: Boolean(process.env.GROQ_API_KEY),
    uzum: Boolean(process.env.UZUM_API_TOKEN), telegram: Boolean(process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID),
  });
}
