import { r } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn } from '../core.js';

const MENU = { reply_markup: { keyboard: [[{ text: '📝 Ariza topshirish' }]], resize_keyboard: true } };
const DEFAULT_Q = ['Ism-familiyangiz?', 'Yoshingiz?', 'Telefon raqamingiz?'];

export default {
  id: 'anketa',
  emoji: '📝',
  title: 'Anketa / ariza',
  desc: 'Savollarni o‘zingiz yozasiz, foydalanuvchi ketma-ket javob beradi, to‘liq ariza sizga keladi.',
  startText: 'Assalomu alaykum, {name}! 📝\nAriza topshirish uchun pastdagi tugmani bosing.',
  menu: MENU,

  adminRows: () => [[btn('❓ Savollar', 't:qs'), btn('➕ Savol qo‘shish', 't:qadd')], [btn('🧹 Savollarni tozalash', 't:qclear')]],

  async onAdmin(ctx, action) {
    const cfg = await ctx.cfg();
    if (action === 'qs') {
      const qs = cfg.questions?.length ? cfg.questions : DEFAULT_Q;
      await ctx.edit(`❓ <b>Savollar</b>${cfg.questions?.length ? '' : ' (standart)'}:\n\n${qs.map((q, i) => `${i + 1}. ${esc(q)}`).join('\n')}`,
        kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'qadd') {
      await ctx.setState('t:qadd');
      await ctx.edit('Yangi savolni yozing:', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'qclear') { await ctx.saveCfg({ questions: [] }); await ctx.answer('Tozalandi (standart savollar ishlaydi)', true); return true; }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step !== 't:qadd') return false;
    if (!ctx.text) { await ctx.send('Savolni matn bilan yozing.'); return true; }
    const cfg = await ctx.cfg();
    const questions = [...(cfg.questions || []), ctx.text.slice(0, 300)].slice(0, 25);
    await ctx.saveCfg({ questions });
    await ctx.clearState();
    await ctx.send(`✅ Qo‘shildi. Jami savollar: ${questions.length}`, kb([[btn('➕ Yana', 't:qadd'), btn('⚙️ Panel', 'a:home')]]));
    return true;
  },

  async onMessage(ctx) {
    const cfg = await ctx.cfg();
    const qs = cfg.questions?.length ? cfg.questions : DEFAULT_Q;
    const st = await ctx.state();
    if (st?.step === 'u:ans') {
      const answer = ctx.text || (ctx.update.message.contact?.phone_number) || '[fayl/rasm]';
      const answers = [...st.data.answers, answer.slice(0, 1000)];
      if (answers.length < qs.length) {
        await ctx.setState('u:ans', { answers });
        return ctx.send(`${answers.length + 1}/${qs.length}. ${esc(qs[answers.length])}`);
      }
      await ctx.clearState();
      const no = await r('INCR', ctx.k('appno'));
      const who = ctx.from.username ? '@' + esc(ctx.from.username) : `<a href="tg://user?id=${ctx.uid}">${esc(ctx.from.first_name)}</a>`;
      const body = qs.map((q, i) => `<b>${esc(q)}</b>\n${esc(answers[i])}`).join('\n\n');
      await ctx.send(`📥 <b>Yangi ariza #${no}</b> — ${who}\n\n${body}`, {}, ctx.ownerId).catch(() => {});
      return ctx.send('✅ Arizangiz qabul qilindi! Tez orada javob beramiz.', MENU);
    }
    if (ctx.text === '📝 Ariza topshirish') {
      await ctx.setState('u:ans', { answers: [] });
      return ctx.send(`1/${qs.length}. ${esc(qs[0])}`, { reply_markup: { remove_keyboard: true } });
    }
    return ctx.send('Ariza topshirish uchun tugmani bosing 👇', MENU);
  },
};
