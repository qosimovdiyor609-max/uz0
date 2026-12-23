// Small shared helpers for templates.
import { r } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn, userLabel } from '../core.js';

export { r, esc, kb, btn, userLabel };

export const back = [btn('⬅️ Orqaga', 'a:home')];
export const panelBtn = [btn('⚙️ Panel', 'a:home')];
export const menu = rows => ({ reply_markup: { keyboard: rows.map(row => row.map(text => ({ text }))), resize_keyboard: true } });
export const money = n => Number(n || 0).toLocaleString('ru-RU').replace(/[\s,]/g, ' ') + ' so‘m';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export const who = ctx => ctx.from.username
  ? `${esc(ctx.from.first_name)} @${esc(ctx.from.username)}`
  : `<a href="tg://user?id=${ctx.uid}">${esc(ctx.from.first_name)}</a> <code>${ctx.uid}</code>`;

export const toOwner = (ctx, text, extra = {}) => ctx.send(text, extra, ctx.ownerId).catch(() => null);

/** Copy the user's message to the owner and remember who sent it, so the owner can reply. */
export async function relay(ctx, head, prefix = 'relay') {
  await toOwner(ctx, head);
  const copy = await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: ctx.update.message.message_id }).catch(() => null);
  if (copy) await r('SET', ctx.k(`${prefix}:${copy.message_id}`), ctx.uid, 'EX', 30 * 86400);
  return copy;
}

export async function topList(ctx, key, title, unit = '') {
  const flat = (await r('ZREVRANGE', ctx.k(key), 0, 9, 'WITHSCORES')) || [];
  if (!flat.length) return ctx.send('Reyting hali bo‘sh.');
  const lines = [];
  for (let i = 0; i < flat.length; i += 2) {
    const info = await r('HGET', ctx.k('info'), flat[i]);
    lines.push(`${['🥇', '🥈', '🥉'][i / 2] || i / 2 + 1 + '.'} ${userLabel(flat[i], info ? JSON.parse(info) : null)} — ${flat[i + 1]}${unit}`);
  }
  return ctx.send(`🏆 <b>${title}</b>\n\n` + lines.join('\n'));
}

/**
 * Owner-editable text settings. `fields` = { key: [buttonText, prompt] }.
 * Returns { rows, onAdmin, onAdminInput } pieces to merge into a template.
 */
export function textSettings(fields) {
  return {
    rows: Object.entries(fields).map(([key, [label]]) => btn(label, 't:set:' + key)),
    async onAdmin(ctx, action, arg) {
      if (action !== 'set' || !fields[arg]) return false;
      const cfg = await ctx.cfg();
      await ctx.setState('t:set', { key: arg });
      await ctx.edit(`${fields[arg][1]}\n\nHozirgisi:\n${esc(cfg[arg] || '—')}`, kb([back]));
      return true;
    },
    async onAdminInput(ctx, st) {
      if (st.step !== 't:set' || !fields[st.data.key]) return false;
      if (!ctx.text) { await ctx.send('Matn yuboring.'); return true; }
      await ctx.saveCfg({ [st.data.key]: ctx.text.slice(0, 3500) });
      await ctx.clearState();
      await ctx.send('✅ Saqlandi.', kb([panelBtn]));
      return true;
    },
  };
}

/** Rows of 2 buttons. */
export const pairs = list => list.reduce((rows, b, i) => (i % 2 ? rows[rows.length - 1].push(b) : rows.push([b]), rows), []);
