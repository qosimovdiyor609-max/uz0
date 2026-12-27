import { r } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn, userLabel } from '../core.js';
import { payToken, sendDonInvoice, donAmountsKb, DON_AMOUNTS } from '../extras.js';

const MENU = { reply_markup: { keyboard: [[{ text: '💝 Donat qilish' }, { text: '🏆 TOP donaterlar' }]], resize_keyboard: true } };
const money = n => Number(n || 0).toLocaleString('ru-RU').replace(/[\s,]/g, ' ') + ' so‘m';

export default {
  id: 'donat',
  emoji: '💝',
  title: 'Donat',
  desc: 'Karta raqamingizni ko‘rsatadi, odamlar chek yuboradi. Siz summani tasdiqlaysiz, TOP donaterlar reytingi yuritiladi.',
  startText: 'Salom, {name}! 💝\nLoyihani qo‘llab-quvvatlash uchun «💝 Donat qilish» ni bosing.',
  menu: MENU,

  adminRows: () => [[btn('💳 Karta', 't:card'), btn('👤 Ism-familiya', 't:name')], [btn('🧹 TOPni tozalash', 't:reset')]],

  async onAdmin(ctx, action) {
    if (action === 'card' || action === 'name') {
      await ctx.setState('t:' + action);
      await ctx.edit(action === 'card' ? '💳 Karta raqamini yuboring:' : '👤 Karta egasining ism-familiyasini yuboring:', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'reset') { await r('DEL', ctx.k('top')); await ctx.answer('TOP tozalandi', true); return true; }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step === 't:card') {
      const card = ctx.text.replace(/[^\d ]/g, '').trim();
      if (card.replace(/\D/g, '').length < 12) { await ctx.send('Karta raqamini to‘g‘ri yozing.'); return true; }
      await ctx.saveCfg({ card });
    } else if (st.step === 't:name') {
      if (!ctx.text) { await ctx.send('Ism-familiyani yozing.'); return true; }
      await ctx.saveCfg({ holder: ctx.text.slice(0, 80) });
    } else return false;
    await ctx.clearState();
    await ctx.send('✅ Saqlandi.', kb([[btn('⚙️ Panel', 'a:home')]]));
    return true;
  },

  async onMessage(ctx) {
    const m = ctx.update.message;
    if (ctx.isOwner && m.reply_to_message) {
      const who = await r('GET', ctx.k('chk:' + m.reply_to_message.message_id));
      const sum = Number(ctx.text.replace(/\D/g, ''));
      if (who && sum) {
        await r('ZINCRBY', ctx.k('top'), sum, who);
        await ctx.callSafe('sendMessage', { chat_id: who, text: `💝 Donatingiz tasdiqlandi: ${money(sum)}. Rahmat!` });
        return ctx.send(`✅ ${money(sum)} qayd etildi.`);
      }
    }
    const st = await ctx.state();
    if (st?.step === 'u:check') {
      if (!m.photo && !m.document) return ctx.send('Chek rasmini yuboring.');
      await ctx.clearState();
      await ctx.send(`🧾 Yangi chek — ${userLabel(ctx.uid, { n: ctx.from.first_name, u: ctx.from.username })}\n` +
        'Tasdiqlash uchun shu xabarga <b>reply</b> qilib summani yozing (masalan 50000).', {}, ctx.ownerId).catch(() => {});
      const copy = await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id }).catch(() => null);
      if (copy) await r('SET', ctx.k('chk:' + copy.message_id), ctx.uid, 'EX', 30 * 86400);
      return ctx.send('✅ Chek yuborildi. Tasdiqlangach TOPda ko‘rinasiz. Rahmat! 💝', MENU);
    }
    if (ctx.text === '💝 Donat qilish') {
      const cfg = await ctx.cfg();
      if (await payToken(ctx)) {
        const card = cfg.card ? `\n\nYoki karta orqali: <code>${esc(cfg.card)}</code> ${esc(cfg.holder || '')}` : '';
        const rows = donAmountsKb('u:pay:').inline_keyboard;
        if (cfg.card) rows.push([btn('🧾 Karta chekini yuborish', 'u:check')]);
        return ctx.send(`💝 Summani tanlang — Click yoki Payme orqali shu yerda to‘laysiz 👇${card}`, { reply_markup: { inline_keyboard: rows } });
      }
      if (!cfg.card) return ctx.send('Karta hali qo‘shilmagan.');
      return ctx.send(`💳 Karta: <code>${esc(cfg.card)}</code>\n👤 ${esc(cfg.holder || '')}\n\nTo‘lov qilgach chekni yuboring 👇`,
        kb([[btn('🧾 Chek yuborish', 'u:check')]]));
    }
    if (ctx.text === '🏆 TOP donaterlar') {
      const flat = (await r('ZREVRANGE', ctx.k('top'), 0, 9, 'WITHSCORES')) || [];
      if (!flat.length) return ctx.send('Hali donat yo‘q. Birinchi bo‘ling! 💝');
      const lines = [];
      for (let i = 0; i < flat.length; i += 2) {
        const info = await r('HGET', ctx.k('info'), flat[i]);
        const medal = ['🥇', '🥈', '🥉'][i / 2] || `${i / 2 + 1}.`;
        lines.push(`${medal} ${userLabel(flat[i], info ? JSON.parse(info) : null)} — ${money(flat[i + 1])}`);
      }
      return ctx.send('🏆 <b>TOP donaterlar</b>\n\n' + lines.join('\n'));
    }
    return ctx.send('Tugmalardan foydalaning 👇', MENU);
  },

  async onCallback(ctx, action, arg) {
    if (action === 'pay') {
      const n = Number(arg);
      if (DON_AMOUNTS.includes(n)) await sendDonInvoice(ctx, n);
      await ctx.answer();
      return true;
    }
    if (action !== 'check') return false;
    await ctx.setState('u:check');
    await ctx.answer();
    await ctx.send('🧾 To‘lov chekining rasmini yuboring:');
    return true;
  },
};
