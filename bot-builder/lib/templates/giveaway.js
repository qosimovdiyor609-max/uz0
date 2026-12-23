import { r } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn, userLabel, checkSubscription } from '../core.js';

const MENU = { reply_markup: { keyboard: [[{ text: '🎉 Qatnashish' }, { text: '👥 Ishtirokchilar' }]], resize_keyboard: true } };

export default {
  id: 'giveaway',
  emoji: '🎁',
  title: 'Konkurs / giveaway',
  desc: 'Odamlar bir tugma bilan qatnashadi (majburiy obunani yoqsangiz — avval kanalga a’zo bo‘ladi), g‘olibni bot tasodifiy tanlaydi.',
  startText: 'Salom, {name}! 🎁\nKonkursda qatnashish uchun «🎉 Qatnashish» ni bosing.',
  menu: MENU,

  adminRows: () => [[btn('🎲 G‘olibni aniqlash', 't:pick'), btn('📝 Konkurs sharti', 't:rules')], [btn('🔄 Yangi konkurs', 't:reset')]],

  async onAdmin(ctx, action) {
    if (action === 'pick') {
      await ctx.setState('t:pick');
      await ctx.edit(`Ishtirokchilar: ${await r('SCARD', ctx.k('players'))}\nNechta g‘olib tanlansin? Raqam yozing:`, kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'rules') {
      await ctx.setState('t:rules');
      await ctx.edit('Konkurs sharti va sovrinni yozing:', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'reset') { await r('DEL', ctx.k('players')); await ctx.answer('Ishtirokchilar tozalandi — yangi konkurs boshlandi', true); return true; }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step === 't:rules') {
      await ctx.saveCfg({ rules: ctx.text.slice(0, 2000) });
      await ctx.clearState();
      await ctx.send('✅ Saqlandi.', kb([[btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    if (st.step === 't:pick') {
      const n = Math.max(1, Math.min(50, Number(ctx.text) || 1));
      const winners = (await r('SRANDMEMBER', ctx.k('players'), n)) || [];
      await ctx.clearState();
      if (!winners.length) { await ctx.send('Ishtirokchi yo‘q.'); return true; }
      const lines = [];
      for (const w of winners) {
        const info = await r('HGET', ctx.k('info'), w);
        lines.push('🏆 ' + userLabel(w, info ? JSON.parse(info) : null));
        await ctx.callSafe('sendMessage', { chat_id: w, text: '🎉 Tabriklaymiz! Siz konkurs g‘olibisiz! Tez orada siz bilan bog‘lanamiz.' });
      }
      await ctx.send('🎲 <b>G‘oliblar</b>:\n\n' + lines.join('\n'), kb([[btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onMessage(ctx) {
    if (ctx.text === '🎉 Qatnashish') {
      if (!(await checkSubscription(ctx))) return;
      const added = await r('SADD', ctx.k('players'), ctx.uid);
      const cfg = await ctx.cfg();
      return ctx.send((added ? '✅ Siz konkurs ishtirokchisisiz! Omad!' : 'Siz allaqachon qatnashyapsiz ✅') +
        (cfg.rules ? '\n\n📋 ' + esc(cfg.rules) : ''));
    }
    if (ctx.text === '👥 Ishtirokchilar') return ctx.send(`👥 Ishtirokchilar soni: <b>${await r('SCARD', ctx.k('players'))}</b>`);
    return ctx.send('Tugmalardan foydalaning 👇', MENU);
  },
};
