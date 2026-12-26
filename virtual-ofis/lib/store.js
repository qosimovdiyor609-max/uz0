// Staff list, photos, chat history and the activity feed, all in Redis under "vo:".
import { r, getJ, setJ } from './db.js';
import { ROLES, VOICES, DEFAULT_AGENTS } from './roles.js';

export const MAX_AGENTS = 30;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export async function listAgents() {
  let agents = await getJ('vo:agents');
  if (!agents) {
    agents = DEFAULT_AGENTS.map((a, i) => ({ id: 'a' + (i + 1), persona: '', photo: false, ...a }));
    await setJ('vo:agents', agents);
  }
  return agents;
}

const clean = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);

/** Create or update one agent from untrusted panel input. */
export async function saveAgent(input) {
  const agents = await listAgents();
  const existing = agents.find(a => a.id === input.id);
  if (!existing && agents.length >= MAX_AGENTS) throw new Error(`Ko‘pi bilan ${MAX_AGENTS} ta xodim`);
  const name = clean(input.name, 30);
  if (!name) throw new Error('Ism kiriting');
  if (agents.some(a => a.id !== input.id && a.name.toLowerCase() === name.toLowerCase())) throw new Error('Bu ismli xodim bor');
  const role = ROLES[input.role] ? input.role : 'custom';
  const agent = {
    ...(existing || { id: newId(), photo: false }),
    name,
    role,
    title: clean(input.title, 40), // own job title for "custom" or to rename a preset
    dept: clean(input.dept, 40),
    persona: clean(input.persona, 1200),
    voice: VOICES[input.voice] ? input.voice : 'uz-UZ-SardorNeural',
    color: /^#[0-9a-f]{6}$/i.test(input.color || '') ? input.color : existing?.color || '#22d3ee',
  };
  const next = existing ? agents.map(a => (a.id === agent.id ? agent : a)) : [...agents, agent];
  await setJ('vo:agents', next);
  return agent;
}

export async function deleteAgent(id) {
  const agents = await listAgents();
  await setJ('vo:agents', agents.filter(a => a.id !== id));
  await r('DEL', 'vo:photo:' + id, 'vo:hist2:' + id);
}

export async function savePhoto(id, dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('Rasm formati noto‘g‘ri');
  if (m[2].length > 400_000) throw new Error('Rasm juda katta');
  const agents = await listAgents();
  const agent = agents.find(a => a.id === id);
  if (!agent) throw new Error('Xodim topilmadi');
  await r('SET', 'vo:photo:' + id, dataUrl);
  agent.photo = Date.now();
  await setJ('vo:agents', agents);
  return agent;
}

export async function getPhoto(id) {
  const v = await r('GET', 'vo:photo:' + id);
  const m = /^data:(image\/\w+);base64,(.+)$/.exec(v || '');
  return m ? { type: m[1], bytes: Buffer.from(m[2], 'base64') } : null;
}

export const roleOf = a => ROLES[a.role] || ROLES.custom;
export const titleOf = a => a.title || roleOf(a).label;
export const deptOf = a => a.dept || roleOf(a).dept;

// ---- per-agent short memory ----
export const history = id => getJ('vo:hist2:' + id, []);
export async function remember(id, userText, answer) {
  const h = await history(id);
  h.push({ role: 'user', content: userText }, { role: 'assistant', content: answer });
  await setJ('vo:hist2:' + id, h.slice(-12));
}

// ---- activity feed ----
export async function log(entry) {
  await r('LPUSH', 'vo:log', JSON.stringify({ t: Date.now(), ...entry }));
  await r('LTRIM', 'vo:log', '0', '199');
}
export async function recentLog(n = 40) {
  return ((await r('LRANGE', 'vo:log', '0', String(n - 1))) || []).map(s => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
}
