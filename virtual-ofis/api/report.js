// Daily report from the boss (Vercel cron, once a day) — also runs from the panel button.
import { json, isAuthed } from '../lib/http.js';
import { listAgents, log } from '../lib/store.js';
import { reply } from '../lib/agent.js';
import { sendTelegram, hasTelegram } from '../lib/tg.js';

export default async function handler(req, res) {
  const cron = process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
  if (!cron && !isAuthed(req)) return json(res, 401, { error: 'Parol kerak' });
  try {
    const team = await listAgents();
    const boss = team.find(a => a.role === 'boss') || team[0];
    if (!boss) return json(res, 400, { error: 'Xodim yo‘q' });
    const out = await reply(boss, 'Ertalabki hisobot ber: kecha Uzumda nima bo‘ldi (sotuv, foyda, xarajat), tasdiqlanmagan buyurtmalar, tugayotgan tovarlar, botlar va saytlar holati, va bugun nima qilish kerak. Qisqa bo‘lsin.', team, { all: false });
    await log({ who: boss.name, agentId: boss.id, text: '📋 ' + out.text });
    const sent = hasTelegram() ? await sendTelegram(`📋 Ertalabki hisobot — ${boss.name}\n\n${out.text}`) : false;
    return json(res, 200, { agentId: boss.id, name: boss.name, voice: boss.voice, text: out.text, telegram: sent });
  } catch (e) {
    console.error(e);
    return json(res, 500, { error: e.message });
  }
}
