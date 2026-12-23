import { r } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn, userLabel } from '../core.js';

const MENU = { reply_markup: { keyboard: [[{ text: '🔗 Mening havolam' }, { text: '🏆 TOP' }], [{ text: '📋 Shartlar' }]], resize_keyboard: true } };

export default {
  id: 'referal',
  emoji: '👥',
  title: 'Referal (do‘st taklif qilish)',
  desc: 'Har kim o‘z havolasini oladi, taklif qilgan do‘stlari soni hisoblanadi, TOP reyting yuritiladi.',
  startText: 'Salom, {name}! 👥\nDo‘stlaringizni taklif qiling va sovrin yuting!',
  menu: MENU,

  adminRows: () => [[btn('📋 Shartlar matni', 't:rules'), btn('🧹 TOPni tozalash', 't:reset')]],

  async onAdmin(ctx, action) {
    if (action === 'rules') {
      await ctx.setState('t:rules');
      await ctx.edit('Shartlar va sovrinlarni yozing:', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'reset') { await r('DEL', ctx.k('reftop')); await ctx.answer('TOP tozalandi', true); return true; }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step !== 't:rules') return false;
    await ctx.saveCfg({ rules: ctx.text.slice(0, 2000) });
    await ctx.clearState();
    await ctx.send('✅ Saqlandi.', kb([[btn('⚙️ Panel', 'a:home')]]));
    return true;
  },

  /** Called by the router with the /start payload when the user is new. */
  async onNewUser(ctx, payload) {
    const ref = /^ref_(\d+)$/.exec(payload || '')?.[1];
    if (!ref || ref === ctx.uid || !(await r('SISMEMBER', ctx.k('users'), ref))) return;
    const n = await r('ZINCRBY', ctx.k('reftop'), 1, ref);
    await ctx.callSafe('sendMessage', { chat_id: ref, text: `🎉 Sizning havolangiz orqali yangi do‘st qo‘shildi! Jami: ${n}` });
  },

  async onMessage(ctx) {
    if (ctx.text === '🔗 Mening havolam') {
      const n = Number((await r('ZSCORE', ctx.k('reftop'), ctx.uid)) || 0);
      const link = `https://t.me/${ctx.me.username}?start=ref_${ctx.uid}`;
      return ctx.send(`🔗 Sizning havolangiz:\n${link}\n\n👥 Taklif qilganlaringiz: <b>${n}</b>`);
    }
    if (ctx.text === '🏆 TOP') {
      const flat = (await r('ZREVRANGE', ctx.k('reftop'), 0, 9, 'WITHSCORES')) || [];
      if (!flat.length) return ctx.send('Hali hech kim taklif qilmagan.');
      const lines = [];
      for (let i = 0; i < flat.length; i += 2) {
        const info = await r('HGET', ctx.k('info'), flat[i]);
        lines.push(`${['🥇', '🥈', '🥉'][i / 2] || i / 2 + 1 + '.'} ${userLabel(flat[i], info ? JSON.parse(info) : null)} — ${flat[i + 1]}`);
      }
      return ctx.send('🏆 <b>TOP taklif qilganlar</b>\n\n' + lines.join('\n'));
    }
    if (ctx.text === '📋 Shartlar') {
      const cfg = await ctx.cfg();
      return ctx.send(esc(cfg.rules || 'Shartlar hali yozilmagan.'));
    }
    return ctx.send('Tugmalardan foydalaning 👇', MENU);
  },
};
