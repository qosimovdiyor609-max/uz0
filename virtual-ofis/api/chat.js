import { json, body, guarded } from '../lib/http.js';
import { listAgents, log, titleOf } from '../lib/store.js';
import { route } from '../lib/route.js';
import { reply } from '../lib/agent.js';
import { handleConfirm } from '../lib/confirm.js';

export default guarded(async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  const { text, to } = await body(req);
  const msg = String(text || '').trim().slice(0, 1500);
  if (!msg) return json(res, 400, { error: 'Bo‘sh xabar' });
  const confirmed = await handleConfirm(msg);
  if (confirmed) {
    await log({ who: 'siz', text: msg });
    await log({ who: confirmed.name, agentId: confirmed.agentId, text: confirmed.text });
    return json(res, 200, { all: false, replies: [confirmed] });
  }
  const team = await listAgents();
  const r = route(msg, team, to);
  if (!r.agents.length) return json(res, 400, { error: 'Avval xodim qo‘shing' });
  await log({ who: 'siz', text: msg });
  const replies = [];
  // "Hamma" meetings: answers one after another so each can be short and on topic.
  for (const agent of r.agents) {
    const out = await reply(agent, msg, team, { all: r.all });
    replies.push({ agentId: agent.id, name: agent.name, title: titleOf(agent), voice: agent.voice, ...out });
    await log({ who: agent.name, agentId: agent.id, text: out.text });
  }
  return json(res, 200, { all: r.all, replies });
});
