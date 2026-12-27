// Business templates built on the booking engine: barbershop / beauty salon, clinic, gym.
import { hgetallJ } from '../db.js';
import { r, esc, kb, btn, back, panelBtn, menu, money, uid, who, toOwner, textSettings } from './_kit.js';
import { bron } from './commerce.js';
import { sendInvoice } from '../extras.js';

/**
 * A booking template with its own wording: `book` is the button that opens booking,
 * `info` shows the owner's address/contacts text, `presets` are ready services to add in one tap.
 */
function bookingTemplate({ id, emoji, title, desc, startText, book, mine, infoLabel, infoPrompt, presets, extraMenu = [] }) {
  const info = textSettings({ info: [infoLabel, infoPrompt] });
  const MENU = menu([[book, mine], [infoLabel, ...extraMenu]]);
  return {
    ...bron,
    id, emoji, title, desc, startText,
    menu: MENU,
    adminRows: ctx => [...bron.adminRows(ctx), [...info.rows, btn('⚡ Tayyor xizmatlar', 't:preset')]],
    async onAdmin(ctx, action, arg) {
      if (await info.onAdmin(ctx, action, arg)) return true;
      if (action === 'preset') {
        const have = Object.values(await hgetallJ(ctx.k('svc'))).map(s => s.name);
        for (const [name, price] of presets) if (!have.includes(name)) await r('HSET', ctx.k('svc'), uid(), JSON.stringify({ name, price }));
        await ctx.edit(`✅ Qo‘shildi:\n${presets.map(([n, p]) => `• ${esc(n)} — ${money(p)}`).join('\n')}\n\nNarxlarni o‘zgartirish uchun o‘chirib, qaytadan qo‘shing.`, kb([back]));
        return true;
      }
      return bron.onAdmin.call(this, ctx, action, arg);
    },
    async onAdminInput(ctx, st) {
      if (await info.onAdminInput(ctx, st)) return true;
      return bron.onAdminInput.call(this, ctx, st);
    },
    async onMessage(ctx) {
      const M = this?.menu || MENU;
      if (ctx.text === infoLabel) {
        const cfg = await ctx.cfg();
        const svc = Object.values(await hgetallJ(ctx.k('svc')));
        const list = svc.length ? '\n\n💈 <b>Xizmatlar va narxlar:</b>\n' + svc.map(s => `• ${esc(s.name)}${s.price ? ' — ' + money(s.price) : ''}`).join('\n') : '';
        const head = cfg.info ? '📍 ' + esc(cfg.info) : '';
        return ctx.send((head + list).trim() || 'Ma’lumot hali qo‘shilmagan.', M);
      }
      // the booking engine knows its own button names
      if (ctx.text === book) ctx.text = '📅 Bron qilish';
      if (ctx.text === mine) ctx.text = '📋 Bronlarim';
      const sendOrig = ctx.send.bind(ctx);
      ctx.send = (text, extra = {}, chatId) => sendOrig(text, extra?.reply_markup?.keyboard && !extra.reply_markup.keyboard.flat().some(b => b.request_contact) ? { ...extra, ...M } : extra, chatId);
      return bron.onMessage.call(this, ctx);
    },
  };
}

export const sartaroshxona = bookingTemplate({
  id: 'sartaroshxona', emoji: '💈', title: 'Sartaroshxona / go‘zallik saloni',
  desc: 'Mijoz xizmatni (soch olish, soqol, manikyur…), kun va bo‘sh vaqtni tanlab yoziladi; bron sizga keladi. Manzil va narxlar ham.',
  startText: 'Assalomu alaykum, {name}! 💈\nQulay vaqtga yoziling — «✂️ Yozilish» ni bosing.',
  book: '✂️ Yozilish', mine: '📋 Yozilishlarim', infoLabel: '📍 Manzil va narxlar',
  infoPrompt: 'Manzil, mo‘ljal, ish vaqti, telefon va narxlar ro‘yxatini yozing:',
  presets: [['Soch olish', 50000], ['Soqol olish', 30000], ['Soch + soqol', 70000], ['Bolalar soch olishi', 35000], ['Manikyur', 80000]],
});

export const klinika = bookingTemplate({
  id: 'klinika', emoji: '🏥', title: 'Klinika / shifokorga navbat',
  desc: 'Bemor shifokorni tanlaydi, kun va bo‘sh vaqtga yoziladi; qabul sizga keladi. Manzil, ish vaqti va xizmatlar ham.',
  startText: 'Assalomu alaykum, {name}! 🏥\nShifokor qabuliga yozilish uchun «🩺 Qabulga yozilish» ni bosing.',
  book: '🩺 Qabulga yozilish', mine: '📋 Qabullarim', infoLabel: '📍 Manzil va ish vaqti',
  infoPrompt: 'Klinika manzili, ish vaqti, telefon va xizmatlar haqida yozing:',
  presets: [['Terapevt', 100000], ['Stomatolog', 150000], ['Pediatr', 100000], ['Kardiolog', 150000], ['UZI', 120000]],
});

// ---------------- gym ----------------
const gymInfo = textSettings({
  info: ['📍 Manzil va aloqa', 'Zal manzili, ish vaqti, telefon:'],
  schedule: ['📅 Jadval', 'Mashg‘ulotlar jadvalini yozing (masalan: Du/Chor/Ju 18:00 — boks):'],
});
const gymBook = bookingTemplate({
  id: 'sportzal', emoji: '🏋️', title: 'Sport zal / fitnes',
  desc: '', startText: '', book: '🏋️ Trenerga yozilish', mine: '📋 Yozilishlarim', infoLabel: '📍 Manzil va aloqa',
  infoPrompt: '', presets: [['Shaxsiy trener (1 soat)', 100000], ['Boks', 80000], ['Yoga', 70000]],
});
const GYM_MENU = menu([['💪 Abonementlar', '🏋️ Trenerga yozilish'], ['📅 Jadval', '📍 Manzil va aloqa']]);

export const sportzal = {
  ...gymBook,
  id: 'sportzal', emoji: '🏋️', title: 'Sport zal / fitnes',
  desc: 'Abonement turlari va narxlari, onlayn ariza (to‘lov ulangan bo‘lsa — botda to‘lash), trenerga yozilish, jadval va manzil.',
  startText: 'Salom, {name}! 🏋️\nAbonement oling yoki trenerga yoziling 👇',
  menu: GYM_MENU,
  adminRows: ctx => [[btn('➕ Abonement', 't:padd'), btn('🗑 Abonementlar', 't:plist')], [...gymInfo.rows], ...gymBook.adminRows(ctx).slice(0, 2)],
  async onAdmin(ctx, action, arg) {
    if (await gymInfo.onAdmin(ctx, action, arg)) return true;
    if (action === 'padd') { await ctx.setState('t:padd'); await ctx.edit('Abonement nomi va narxi: <code>Oylik (12 mashg‘ulot) - 250000</code>', kb([back])); return true; }
    if (action === 'plist') {
      const plans = await hgetallJ(ctx.k('plans'));
      await ctx.edit(Object.keys(plans).length ? 'O‘chirish uchun bosing:' : 'Abonement yo‘q.', kb([...Object.entries(plans).map(([id, p]) => [btn('🗑 ' + p.name, 't:pdel:' + id)]), back]));
      return true;
    }
    if (action === 'pdel') { await r('HDEL', ctx.k('plans'), arg); return this.onAdmin(ctx, 'plist'); }
    return gymBook.onAdmin.call(this, ctx, action, arg);
  },
  async onAdminInput(ctx, st) {
    if (await gymInfo.onAdminInput(ctx, st)) return true;
    if (st.step === 't:padd') {
      const [name, price] = ctx.text.split(/\s+-\s+/);
      if (!name) { await ctx.send('Nomini yozing.'); return true; }
      await r('HSET', ctx.k('plans'), uid(), JSON.stringify({ name: name.slice(0, 60), price: Number(String(price || '').replace(/\D/g, '')) || 0 }));
      await ctx.clearState();
      await ctx.send('✅ Abonement qo‘shildi.', kb([[btn('➕ Yana', 't:padd')], panelBtn]));
      return true;
    }
    return gymBook.onAdminInput.call(this, ctx, st);
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    if (st?.step === 'u:gphone') {
      const phone = ctx.update.message.contact?.phone_number || ctx.text;
      if (!phone || phone.replace(/\D/g, '').length < 9) return ctx.send('Telefon raqamingizni yuboring.');
      const no = await r('INCR', ctx.k('orderno'));
      await ctx.clearState();
      await toOwner(ctx, `💪 <b>Abonement arizasi #${no}</b>\n${esc(st.data.name)} — ${money(st.data.price)}\n👤 ${who(ctx)}\n📞 ${esc(phone)}`);
      await ctx.send(`✅ Arizangiz qabul qilindi (#${no}). Tez orada bog‘lanamiz!`, GYM_MENU);
      await sendInvoice(ctx, { no, title: st.data.name, total: st.data.price });
      return;
    }
    if (ctx.text === '💪 Abonementlar') {
      const plans = Object.entries(await hgetallJ(ctx.k('plans')));
      if (!plans.length) return ctx.send('Abonementlar hali qo‘shilmagan.', GYM_MENU);
      return ctx.send('💪 <b>Abonementlar</b> — tanlang:', kb(plans.map(([id, p]) => [btn(`${p.name} — ${money(p.price)}`, 'u:plan:' + id)])));
    }
    if (ctx.text === '📅 Jadval') { const cfg = await ctx.cfg(); return ctx.send(cfg.schedule ? esc(cfg.schedule) : 'Jadval hali qo‘shilmagan.', GYM_MENU); }
    return gymBook.onMessage.call(this, ctx);
  },
  async onCallback(ctx, action, arg) {
    if (action === 'plan') {
      const p = JSON.parse((await r('HGET', ctx.k('plans'), arg)) || 'null');
      if (!p) { await ctx.answer('Topilmadi'); return true; }
      await ctx.setState('u:gphone', p);
      await ctx.answer();
      await ctx.send(`💪 ${esc(p.name)} — ${money(p.price)}\n📞 Ariza uchun telefon raqamingizni yuboring:`, {
        reply_markup: { keyboard: [[{ text: '📞 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
      return true;
    }
    return gymBook.onCallback.call(this, ctx, action, arg);
  },
};
