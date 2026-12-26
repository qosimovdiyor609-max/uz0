// The owner's "ha" / "yo'q" to a pending Uzum stock change. Handled without the AI, so it is exact.
import { pendingStock, confirmStock, cancelStock } from './uzum.js';
import { listAgents, titleOf } from './store.js';

const YES = /^(ha|xa|haa+|ha+,?\s*tasdiqlayman|tasdiqlayman|tasdiq|ok|okey|xop|xo‘p|xo'p|mayli|bajar|qil)\b/i;
const NO = /^(yo‘q|yo'q|yoq|yo`q|bekor|kerak emas|stop|to‘xta|toxta)\b/i;

/** Returns a reply object when the message answered a pending change, else null. */
export async function handleConfirm(text) {
  const t = String(text || '').trim().replace(/[.!]+$/, '');
  if (!YES.test(t) && !NO.test(t)) return null;
  const p = await pendingStock();
  if (!p) return null;
  const team = await listAgents();
  const agent = team.find(a => a.id === p.agentId) || team.find(a => a.role === 'uzum') || team[0];
  const who = { agentId: agent?.id, name: agent?.name || 'Ofis', title: agent ? titleOf(agent) : '', voice: agent?.voice };
  if (NO.test(t)) {
    await cancelStock();
    return { ...who, text: `Bekor qildim. "${p.nom}" qoldig‘i o‘zgarmadi.`, options: [] };
  }
  const r = await confirmStock();
  if (r.error) return { ...who, text: `Uzum o‘zgartirishni qabul qilmadi: ${r.error}`, options: [] };
  const items = p.items || [p];
  const lines = items.map(i => `${i.sku || i.skuId}: ${i.from} → ${i.to} ta`).join(', ');
  return { ...who, text: items.every(i => i.to === 0)
    ? `Bajarildi ✅ "${p.nom}" qoldig‘i 0 qilindi — endi sotuvda ko‘rinmaydi (${lines}).`
    : `Bajarildi ✅ "${p.nom}": ${lines}.`, options: [] };
}
