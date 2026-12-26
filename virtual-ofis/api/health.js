// Public status check (no secrets): which parts are configured and whether the database answers.
import { json } from '../lib/http.js';
import { r, hasDb } from '../lib/db.js';
import { probe } from '../lib/uzum.js';
import { speak, lastTts } from '../lib/voice.js';

export default async function handler(req, res) {
  let db = hasDb() ? 'ok' : 'ulanmagan';
  if (hasDb()) {
    try { await r('PING'); } catch (e) { db = 'xato: ' + String(e.message || e).replace(/https?:\/\/\S+/g, '…').slice(0, 120); }
  }
  const uzumTest = new URL(req.url, 'http://x').searchParams.has('uzum') ? await probe() : undefined;
  let ttsTest;
  if (new URL(req.url, 'http://x').searchParams.has('tts')) { const b = await speak('Salom, men Sardorman.', 'uz-UZ-SardorNeural'); ttsTest = { bytes: b?.length || 0, ...lastTts }; }
  return json(res, 200, {
    uzumTest, ttsTest,
    db, parol: Boolean(process.env.PANEL_PASSWORD), ai: Boolean(process.env.GROQ_API_KEY),
    uzum: Boolean(process.env.UZUM_API_TOKEN), telegram: Boolean(process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID),
  });
}
