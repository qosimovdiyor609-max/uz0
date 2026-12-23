// Feedback / support bot. With `anonymous: true` the owner never sees who wrote.
import { r } from '../db.js';
import { esc } from '../tg.js';

function make({ id, emoji, title, desc, anonymous, startText }) {
  return {
    id, emoji, title, desc, startText,
    adminRows: () => [],

    async onMessage(ctx) {
      const m = ctx.update.message;
      // Owner replies to a relayed message → deliver to that user.
      if (ctx.isOwner) {
        const ref = m.reply_to_message && await r('GET', ctx.k('relay:' + m.reply_to_message.message_id));
        if (!ref) return ctx.send('ℹ️ Foydalanuvchiga javob berish uchun uning xabariga <b>reply</b> qilib yozing. Panel: /admin');
        try {
          await ctx.call('copyMessage', { chat_id: ref, from_chat_id: ctx.chatId, message_id: m.message_id });
          return ctx.send('✅ Javob yuborildi.');
        } catch {
          return ctx.send('❌ Yetkazilmadi — foydalanuvchi botni bloklagan bo‘lishi mumkin.');
        }
      }
      const head = anonymous
        ? '📨 <b>Anonim xabar</b> (javob berish uchun reply qiling)'
        : `📨 <b>${esc([ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' '))}</b>` +
          (ctx.from.username ? ` @${esc(ctx.from.username)}` : '') + ` <code>${ctx.uid}</code>\n(javob berish uchun reply qiling)`;
      try {
        await ctx.send(head, {}, ctx.ownerId);
        const copy = await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id });
        await r('SET', ctx.k('relay:' + copy.message_id), ctx.uid, 'EX', 30 * 86400);
        return ctx.send(anonymous ? '✅ Xabaringiz anonim tarzda yuborildi.' : '✅ Xabaringiz yuborildi, tez orada javob beramiz.');
      } catch {
        return ctx.send('⚠️ Hozir yuborib bo‘lmadi, birozdan keyin urinib ko‘ring.');
      }
    },
  };
}

export const support = make({
  id: 'support',
  emoji: '🆘',
  title: 'Qo‘llab-quvvatlash (support)',
  desc: 'Mijozlar yozadi — xabar sizga keladi, reply qilib javob berasiz. Raqamingiz ko‘rinmaydi.',
  startText: 'Assalomu alaykum, {name}! 👋\nSavolingizni yozing — tez orada javob beramiz.',
  anonymous: false,
});

export const anonim = make({
  id: 'anonim',
  emoji: '🕶',
  title: 'Anonim savol-javob',
  desc: 'Odamlar sizga anonim yozadi, siz reply qilib javob berasiz. Kim yozgani hech kimga ko‘rinmaydi.',
  startText: 'Salom, {name}! 🕶\nMenga anonim xabar yozing — kimligingizni hech kim bilmaydi.',
  anonymous: true,
});
