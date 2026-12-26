// Who should answer: the agent you named, everyone ("hamma"), or the boss by default.
import { titleOf } from './store.js';

const norm = s => String(s || '').toLowerCase()
  .replace(/[ʻʼ‘’`´']/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Uzbek case endings so "Sardorga", "Madinaning" still match the name.
const SUFFIX = /(ning|niki|dagi|ga|ka|qa|ni|dan|da|jon|aka|opa|xon)$/;
const stem = w => (w.length > 5 ? w.replace(SUFFIX, '') : w);
const ALL = /^(hamma|hammangiz|hammasi|barcha|barchangiz|jamoa|yigilish|majlis)/;

const ROLE_WORDS = {
  boss: ['bosh menejer', 'menejer', 'direktor', 'boshliq', 'rahbar'],
  uzum: ['uzum menejer', 'uzum', 'sotuv', 'zakaz', 'buyurtma', 'savdo'], finance: ['moliyachi', 'moliya', 'buxgalter', 'hisobchi', 'balans', 'foyda', 'xarajat'],
  marketing: ['marketolog', 'marketing', 'reklamachi', 'smm'], support: ['support', 'operator', 'yordamchi'],
  dev: ['dasturchi', 'programmist', 'texnik'],
};

/** Returns { agents: [...], all: bool, text } — text has the leading name removed. */
export function route(text, agents, preferId) {
  const n = norm(text);
  const words = n.split(' ');
  const head = words.slice(0, 4);
  if (head.some(w => ALL.test(w))) return { agents: agents.slice(0, 8), all: true, text };
  // 1) a name in the first words (fuzzy: Whisper often mishears one letter)
  for (const w of head) {
    const s = stem(w);
    const hit = agents.find(a => { const nm = norm(a.name); return nm === w || nm === s || (nm.length >= 4 && lev(nm, s) <= 1); });
    if (hit) return { agents: [hit], all: false, text };
  }
  // 2) a job title ("moliyachi, ...", "Uzum menejeri ...")
  const headStr = head.join(' ');
  let best = null, bestLen = 0;
  for (const a of agents) {
    for (const t of [norm(titleOf(a)), ...(ROLE_WORDS[a.role] || [])]) {
      const score = t ? (headStr.includes(t) ? t.length : 0) : 0;
      if (score > bestLen) { best = a; bestLen = score; }
    }
  }
  if (best) return { agents: [best], all: false, text };
  // 3) the agent the owner tapped, else the boss, else the first one
  const pref = agents.find(a => a.id === preferId) || agents.find(a => a.role === 'boss') || agents[0];
  return { agents: pref ? [pref] : [], all: false, text };
}
