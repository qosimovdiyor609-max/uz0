import { r, hgetallJ } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn } from '../core.js';

export default {
  id: 'autoreply',
  emoji: '💬',
  title: 'Avto-javob / kutib olish',
  desc: 'Kalit so‘zlarga tayyor javoblar (narx, manzil, ish vaqti). Mos javob topilmasa xabar sizga yuboriladi.',
  startText: 'Assalomu alaykum, {name}! 👋\nSavolingizni yozing.',

  adminRows: () => [[btn('➕ Javob qo‘shish', 't:add'), btn('📋 Javoblar', 't:list')], [btn('🔕 Topilmasa jim tursin', 't:silent')]],

  async onAdmin(ctx, action, arg) {
    if (action === 'add') {
      await ctx.setState('t:kw');
      await ctx.edit('Kalit so‘zlarni vergul bilan yozing (masalan: <code>narx, qancha, price</code>):', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'list') {
      const all = await hgetallJ(ctx.k('replies'));
      const rows = Object.entries(all).slice(0, 40).map(([id, x]) => [btn('🗑 ' + x.kw.join(', ').slice(0, 50), 't:del:' + id)]);
      await ctx.edit(rows.length ? 'O‘chirish uchun bosing:' : 'Javoblar yo‘q.', kb([...rows, [btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'del') { await r('HDEL', ctx.k('replies'), arg); return this.onAdmin(ctx, 'list'); }
    if (action === 'silent') {
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ silent: !cfg.silent });
      await ctx.answer(!cfg.silent ? 'Topilmasa: jim turadi' : 'Topilmasa: xabar sizga yuboriladi', true);
      return true;
    }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step === 't:kw') {
      const kw = ctx.text.toLowerCase().split(',').map(s => s.trim()).filter(Boolean).slice(0, 15);
      if (!kw.length) { await ctx.send('Kamida bitta so‘z yozing.'); return true; }
      await ctx.setState('t:ans', { kw });
      await ctx.send('Endi javob matnini yozing:');
      return true;
    }
    if (st.step === 't:ans') {
      if (!ctx.text) { await ctx.send('Javob matnini yozing.'); return true; }
      await r('HSET', ctx.k('replies'), Date.now().toString(36), JSON.stringify({ kw: st.data.kw, a: ctx.text.slice(0, 3500) }));
      await ctx.clearState();
      await ctx.send('✅ Qo‘shildi.', kb([[btn('➕ Yana', 't:add'), btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onMessage(ctx) {
    const m = ctx.update.message;
    if (ctx.isOwner && m.reply_to_message) {
      const to = await r('GET', ctx.k('relay:' + m.reply_to_message.message_id));
      if (to) {
        await ctx.call('copyMessage', { chat_id: to, from_chat_id: ctx.chatId, message_id: m.message_id }).catch(() => {});
        return ctx.send('✅ Yuborildi.');
      }
    }
    const text = ctx.text.toLowerCase();
    if (text) {
      const all = Object.values(await hgetallJ(ctx.k('replies')));
      const hit = all.find(x => x.kw.some(k => text.includes(k)));
      if (hit) return ctx.send(esc(hit.a));
    }
    const cfg = await ctx.cfg();
    if (cfg.silent || ctx.isOwner) return;
    await ctx.send(`📨 ${esc(ctx.from.first_name)}${ctx.from.username ? ' @' + esc(ctx.from.username) : ''} yozdi (reply qilib javob bering):`, {}, ctx.ownerId).catch(() => {});
    const copy = await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id }).catch(() => null);
    if (copy) await r('SET', ctx.k('relay:' + copy.message_id), ctx.uid, 'EX', 30 * 86400);
    return ctx.send('✅ Xabaringiz qabul qilindi, tez orada javob beramiz.');
  },
};
