// Server-to-server questions from Jarves (Telegram). Protected by the shared OFFICE_KEY.
import { createHash, timingSafeEqual } from 'node:crypto';
import { json, body } from '../lib/http.js';
import { listAgents, log, titleOf } from '../lib/store.js';
import { route } from '../lib/route.js';
import { reply } from '../lib/agent.js';
import { tidyTranscript } from '../lib/groq.js';
import { handleConfirm } from '../lib/confirm.js';

const same = (a, b) => timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());

export default async function handler(req, res) {
  const key = process.env.OFFICE_KEY;
  if (req.method !== 'POST' || !key || !same(req.headers['x-office-key'] || '', key)) return json(res, 401, { error: 'ruxsat yo‘q' });
  try {
    const { text, voice } = await body(req);
    let msg = String(text || '').trim().slice(0, 1500);
    if (voice && msg) msg = await tidyTranscript(msg, (await listAgents()).map(a => a.name));
    if (!msg) return json(res, 400, { error: 'bo‘sh' });
    const confirmed = await handleConfirm(msg);
    if (confirmed) {
      await log({ who: 'siz (Telegram)', text: msg });
      return json(res, 200, { replies: [confirmed] });
    }
    const team = await listAgents();
    const r = route(msg, team);
    await log({ who: 'siz (Telegram)', text: msg });
    const replies = [];
    for (const agent of r.agents.slice(0, r.all ? 6 : 1)) {
      const out = await reply(agent, msg, team, { all: r.all });
      replies.push({ name: agent.name, title: titleOf(agent), voice: agent.voice, text: out.text });
      await log({ who: agent.name, agentId: agent.id, text: out.text });
    }
    return json(res, 200, { replies });
  } catch (e) {
    console.error(e);
    return json(res, 500, { error: e.message });
  }
}
