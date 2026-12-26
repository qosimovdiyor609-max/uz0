import { json, body, guarded } from '../lib/http.js';
import { listAgents, saveAgent, deleteAgent, savePhoto, titleOf, deptOf, MAX_AGENTS } from '../lib/store.js';
import { ROLES, VOICES } from '../lib/roles.js';
import { hasUzum } from '../lib/uzum.js';
import { hasTelegram } from '../lib/tg.js';

const view = a => ({ ...a, titleShown: titleOf(a), deptShown: deptOf(a), emoji: (ROLES[a.role] || ROLES.custom).emoji });

export default guarded(async (req, res) => {
  if (req.method === 'GET') {
    const agents = await listAgents();
    return json(res, 200, {
      agents: agents.map(view),
      roles: Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, { label: v.label, dept: v.dept, emoji: v.emoji, persona: v.persona }])),
      voices: VOICES, max: MAX_AGENTS,
      status: { uzum: hasUzum(), telegram: hasTelegram(), ai: Boolean(process.env.GROQ_API_KEY), owner: process.env.OWNER_NAME || '' },
    });
  }
  if (req.method === 'POST') {
    const b = await body(req);
    let agent;
    try {
      agent = await saveAgent(b.agent || {});
      if (b.photo) agent = await savePhoto(agent.id, b.photo);
    } catch (e) { return json(res, 400, { error: e.message }); }
    return json(res, 200, { agent: view(agent) });
  }
  if (req.method === 'DELETE') {
    const id = new URL(req.url, 'http://x').searchParams.get('id');
    await deleteAgent(String(id || ''));
    return json(res, 200, { ok: true });
  }
  return json(res, 405, { error: 'method' });
});
