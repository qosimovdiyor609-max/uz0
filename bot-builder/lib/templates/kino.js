import { r, getJ, setJ } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn } from '../core.js';

const media = m =>
  m.video ? { type: 'video', file_id: m.video.file_id }
    : m.document ? { type: 'document', file_id: m.document.file_id }
      : m.animation ? { type: 'animation', file_id: m.animation.file_id } : null;

export default {
  id: 'kino',
  emoji: '🎬',
  title: 'Kino (kod bo‘yicha)',
  desc: 'Foydalanuvchi kino kodini yozadi — bot videoni yuboradi. Kinolarni o‘zingiz kanal yoki fayldan qo‘shasiz.',
  startText: 'Assalomu alaykum, {name}! 🎬\nKino kodini yuboring — videoni darhol yuboraman.',

  adminRows: () => [[btn('➕ Kino qo‘shish', 't:add'), btn('🗑 Kino o‘chirish', 't:del')], [btn('📋 Kinolar soni', 't:count')]],

  async onAdmin(ctx, action) {
    if (action === 'add') {
      await ctx.setState('t:kino_file');
      await ctx.edit('🎬 Kino videosini (yoki faylini) yuboring yoki kanaldan forward qiling. Izoh (caption) ham saqlanadi.', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'del') {
      await ctx.setState('t:kino_del');
      await ctx.edit('O‘chiriladigan kino kodini yuboring.', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'count') {
      await ctx.answer(`Jami kinolar: ${await r('HLEN', ctx.k('kino'))}`, true);
      return true;
    }
    return false;
  },

  async onAdminInput(ctx, st) {
    const m = ctx.update.message;
    if (st.step === 't:kino_file') {
      const file = media(m);
      if (!file) { await ctx.send('Video yoki fayl yuboring.'); return true; }
      await ctx.setState('t:kino_code', { ...file, caption: m.caption || '' });
      await ctx.send('Endi shu kino uchun kod yozing (masalan: <code>125</code>).');
      return true;
    }
    if (st.step === 't:kino_code') {
      const code = ctx.text.toLowerCase();
      if (!code || code.length > 40) { await ctx.send('Qisqa kod yozing.'); return true; }
      await r('HSET', ctx.k('kino'), code, JSON.stringify(st.data));
      await ctx.clearState();
      await ctx.send(`✅ Saqlandi. Kod: <code>${esc(code)}</code>`, kb([[btn('➕ Yana qo‘shish', 't:add'), btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    if (st.step === 't:kino_del') {
      const n = await r('HDEL', ctx.k('kino'), ctx.text.toLowerCase());
      await ctx.clearState();
      await ctx.send(n ? '🗑 O‘chirildi.' : 'Bunday kod topilmadi.', kb([[btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onMessage(ctx) {
    if (!ctx.text) return ctx.send('Kino kodini matn ko‘rinishida yuboring.');
    const raw = await r('HGET', ctx.k('kino'), ctx.text.toLowerCase());
    if (!raw) return ctx.send('❌ Bunday kodli kino topilmadi. Kodni tekshirib qayta yuboring.');
    const f = JSON.parse(raw);
    const method = { video: 'sendVideo', document: 'sendDocument', animation: 'sendAnimation' }[f.type];
    await r('HINCRBY', ctx.k('kino_views'), ctx.text.toLowerCase(), 1);
    return ctx.call(method, { chat_id: ctx.chatId, [f.type]: f.file_id, caption: f.caption?.slice(0, 1024) || undefined });
  },
};

export { getJ, setJ };
