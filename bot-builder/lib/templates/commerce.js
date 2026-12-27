import { sendInvoice } from '../extras.js';
// Restaurant, booking, classifieds, course sales, promo codes.
import { getJ, setJ, hgetallJ } from '../db.js';
import { r, esc, kb, btn, back, panelBtn, menu, money, uid, who, toOwner, textSettings, pairs } from './_kit.js';
import shop from './shop.js';

export const restoran = {
  ...shop,
  id: 'restoran',
  emoji: '🍔',
  title: 'Restoran / yetkazib berish',
  desc: 'Taomlar menyusi (rasm, nom, narx), savat, telefon va manzil bilan buyurtma — buyurtmalar sizga keladi.',
  startText: 'Assalomu alaykum, {name}! 🍔\nMazali taomlarni buyurtma qiling — «🛍 Katalog» ni bosing.',
};

// ---------------- booking ----------------
const bronKeys = ctx => ({ svc: ctx.k('svc'), booked: d => ctx.k('booked:' + d), mine: ctx.k('mybron:' + ctx.uid) });
const dayList = () => Array.from({ length: 7 }, (_, i) => new Date(Date.now() + 5 * 3600e3 + i * 86400e3).toISOString().slice(0, 10));
const BRON_MENU = menu([['📅 Bron qilish', '📋 Bronlarim']]);
const bronText = textSettings({ slots: ['🕐 Ish vaqtlari', 'Bron vaqtlarini vergul bilan yozing, masalan: 09:00, 10:00, 11:00, 14:00, 15:00'] });

export const bron = {
  id: 'bron',
  emoji: '📅',
  title: 'Xizmat bron qilish',
  desc: 'Sartarosh, stomatolog, kurs va boshqalar uchun: mijoz xizmat, kun va bo‘sh vaqtni tanlaydi — bron sizga keladi.',
  startText: 'Assalomu alaykum, {name}! 📅\nQulay vaqtga yoziling — «📅 Bron qilish» ni bosing.',
  menu: BRON_MENU,
  adminRows: () => [[btn('➕ Xizmat qo‘shish', 't:sadd'), btn('🗑 Xizmatlar', 't:slist')], bronText.rows],

  async onAdmin(ctx, action, arg) {
    if (await bronText.onAdmin(ctx, action, arg)) return true;
    if (action === 'sadd') { await ctx.setState('t:sadd'); await ctx.edit('Xizmat nomi va narxini yozing, masalan: <code>Soch olish - 50000</code>', kb([back])); return true; }
    if (action === 'slist') {
      const svc = await hgetallJ(bronKeys(ctx).svc);
      await ctx.edit(Object.keys(svc).length ? 'O‘chirish uchun bosing:' : 'Xizmat yo‘q.', kb([
        ...Object.entries(svc).map(([id, s]) => [btn(`🗑 ${s.name}`, 't:sdel:' + id)]), back]));
      return true;
    }
    if (action === 'sdel') { await r('HDEL', bronKeys(ctx).svc, arg); return this.onAdmin(ctx, 'slist'); }
    if (action === 'bc') {
      const [date, time, user] = arg.split('|');
      await r('HDEL', bronKeys(ctx).booked(date), time);
      await ctx.callSafe('sendMessage', { chat_id: user, text: `❌ ${date} ${time} dagi broningiz bekor qilindi.` });
      await ctx.edit(`❌ Bekor qilindi: ${date} ${time}`);
      return true;
    }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (await bronText.onAdminInput(ctx, st)) return true;
    if (st.step !== 't:sadd') return false;
    const [name, price] = ctx.text.split(/\s+-\s+/);
    if (!name) { await ctx.send('Nomini yozing.'); return true; }
    await r('HSET', bronKeys(ctx).svc, uid(), JSON.stringify({ name: name.slice(0, 60), price: Number(String(price || '').replace(/\D/g, '')) || 0 }));
    await ctx.clearState();
    await ctx.send('✅ Xizmat qo‘shildi.', kb([[btn('➕ Yana', 't:sadd')], panelBtn]));
    return true;
  },

  async onMessage(ctx) {
    const st = await ctx.state();
    if (st?.step === 'u:bphone') {
      const phone = ctx.update.message.contact?.phone_number || ctx.text;
      if (!phone || phone.replace(/\D/g, '').length < 9) return ctx.send('Telefon raqamingizni yuboring.');
      const { svc, date, time } = st.data;
      const ok = await r('HGET', bronKeys(ctx).booked(date), time);
      if (ok) { await ctx.clearState(); return ctx.send('😔 Bu vaqt hozirgina band bo‘ldi, boshqasini tanlang.', BRON_MENU); }
      await r('HSET', bronKeys(ctx).booked(date), time, ctx.uid);
      await r('LPUSH', bronKeys(ctx).mine, `${date} ${time} — ${svc}`);
      await r('LTRIM', bronKeys(ctx).mine, 0, 9);
      await ctx.clearState();
      await toOwner(ctx, `📅 <b>Yangi bron</b>\n${esc(svc)}\n🗓 ${date} ⏰ ${time}\n👤 ${who(ctx)}\n📞 ${esc(phone)}`,
        kb([[btn('❌ Bekor qilish', `t:bc:${date}|${time}|${ctx.uid}`)]]));
      await ctx.send(`✅ Bron qilindi!\n${esc(svc)}\n🗓 ${date} ⏰ ${time}\n\nKutib qolamiz!`, BRON_MENU);
      if (st.data.price) {
        const no = await r('INCR', ctx.k('orderno'));
        await sendInvoice(ctx, { no, title: svc, total: st.data.price });
      }
      return;
    }
    if (ctx.text === '📅 Bron qilish') {
      const svc = await hgetallJ(bronKeys(ctx).svc);
      const list = Object.entries(svc);
      if (!list.length) return ctx.send('Hozircha xizmatlar qo‘shilmagan.');
      return ctx.send('Xizmatni tanlang:', kb(list.map(([id, s]) => [btn(`${s.name}${s.price ? ' — ' + money(s.price) : ''}`, 'u:s:' + id)])));
    }
    if (ctx.text === '📋 Bronlarim') {
      const mine = (await r('LRANGE', bronKeys(ctx).mine, 0, 9)) || [];
      return ctx.send(mine.length ? '📋 <b>Bronlaringiz</b>\n\n' + mine.map(esc).join('\n') : 'Sizda bron yo‘q.');
    }
    return ctx.send('Tugmalardan foydalaning 👇', BRON_MENU);
  },

  async onCallback(ctx, action, arg) {
    if (action === 's') {
      await ctx.edit('Kunni tanlang:', kb(pairs(dayList().map(d => btn(d.slice(5).split('-').reverse().join('.'), `u:d:${arg}|${d}`)))));
      return true;
    }
    if (action === 'd') {
      const [sid, date] = arg.split('|');
      const cfg = await ctx.cfg();
      const slots = String(cfg.slots || '09:00, 10:00, 11:00, 12:00, 14:00, 15:00, 16:00, 17:00').split(',').map(s => s.trim()).filter(Boolean);
      const taken = await hgetallJ(bronKeys(ctx).booked(date));
      const nowT = new Date(Date.now() + 5 * 3600e3).toISOString();
      const free = slots.filter(t => !taken[t] && (date !== nowT.slice(0, 10) || t > nowT.slice(11, 16)));
      if (!free.length) { await ctx.answer('Bu kunda bo‘sh vaqt yo‘q', true); return true; }
      await ctx.edit(`🗓 ${date} — bo‘sh vaqtni tanlang:`, kb(pairs(free.map(t => btn(t, `u:t:${sid}|${date}|${t}`)))));
      return true;
    }
    if (action === 't') {
      const [sid, date, time] = arg.split('|');
      const s = JSON.parse((await r('HGET', bronKeys(ctx).svc, sid)) || '{"name":"Xizmat"}');
      await ctx.setState('u:bphone', { svc: s.name, price: s.price || 0, date, time });
      await ctx.answer();
      await ctx.send(`🗓 ${date} ⏰ ${time}\n📞 Tasdiqlash uchun telefon raqamingizni yuboring:`, {
        reply_markup: { keyboard: [[{ text: '📞 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
      return true;
    }
    return false;
  },
};

// ---------------- classifieds ----------------
const ELON_MENU = menu([['➕ E’lon berish', '📋 E’lonlar']]);
export const elon = {
  id: 'elon',
  emoji: '📰',
  title: 'E’lonlar taxtasi',
  desc: 'Foydalanuvchilar e’lon beradi (rasm, matn, narx), siz tasdiqlaysiz — e’lon botda va xohlasangiz kanalingizda chiqadi.',
  startText: 'Salom, {name}! 📰\nE’lon bering yoki boshqalarnikini ko‘ring.',
  menu: ELON_MENU,
  adminRows: () => [[btn('📢 Kanal ulash', 't:chan'), btn('🧹 E’lonlarni tozalash', 't:clear')]],

  async onAdmin(ctx, action, arg) {
    if (action === 'chan') { await ctx.setState('t:chan'); await ctx.edit('Tasdiqlangan e’lonlar chiqadigan kanal @username ini yuboring (botni kanalga admin qiling). O‘chirish uchun «-».', kb([back])); return true; }
    if (action === 'clear') { await r('DEL', ctx.k('ads')); await ctx.answer('Tozalandi', true); return true; }
    if (action === 'ok' || action === 'no') {
      const ad = await getJ(ctx.k('pending:' + arg));
      if (!ad) { await ctx.answer('Allaqachon ko‘rib chiqilgan'); return true; }
      await r('DEL', ctx.k('pending:' + arg));
      if (action === 'ok') {
        await r('LPUSH', ctx.k('ads'), JSON.stringify(ad));
        await r('LTRIM', ctx.k('ads'), 0, 199);
        const cfg = await ctx.cfg();
        if (cfg.channel) await postAd(ctx, cfg.channel, ad);
      }
      await ctx.callSafe('sendMessage', { chat_id: ad.user, text: action === 'ok' ? '✅ E’loningiz tasdiqlandi va joylandi!' : '❌ E’loningiz rad etildi.' });
      await ctx.callSafe('editMessageReplyMarkup', { chat_id: ctx.chatId, message_id: ctx.msg.message_id, reply_markup: { inline_keyboard: [] } });
      await ctx.answer(action === 'ok' ? 'Tasdiqlandi' : 'Rad etildi');
      return true;
    }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step !== 't:chan') return false;
    const ch = ctx.text === '-' ? '' : '@' + ctx.text.replace(/^(https?:\/\/)?(t\.me\/)?@?/, '');
    await ctx.saveCfg({ channel: ch });
    await ctx.clearState();
    await ctx.send(ch ? `✅ Kanal: ${esc(ch)}` : 'Kanal o‘chirildi.', kb([panelBtn]));
    return true;
  },

  async onMessage(ctx) {
    const st = await ctx.state();
    const m = ctx.update.message;
    if (st?.step === 'u:ephoto') {
      const photo = m.photo ? m.photo[m.photo.length - 1].file_id : null;
      if (!photo && ctx.text !== '-') return ctx.send('Rasm yuboring yoki «-» yozing.');
      await ctx.setState('u:etext', { photo });
      return ctx.send('📝 E’lon matnini yozing (nima, holati, manzil):');
    }
    if (st?.step === 'u:etext') {
      if (!ctx.text) return ctx.send('Matn yozing.');
      await ctx.setState('u:eprice', { ...st.data, text: ctx.text.slice(0, 800) });
      return ctx.send('💰 Narxini yozing (yoki «kelishiladi»):');
    }
    if (st?.step === 'u:eprice') {
      const id = uid();
      const ad = { ...st.data, price: ctx.text.slice(0, 60), user: ctx.uid, contact: ctx.from.username ? '@' + ctx.from.username : '' };
      if (!ad.contact) { await ctx.setState('u:ephone', ad); return ctx.send('📞 Bog‘lanish uchun telefon raqamingizni yozing:'); }
      return submitAd(ctx, id, ad);
    }
    if (st?.step === 'u:ephone') return submitAd(ctx, uid(), { ...st.data, contact: ctx.text.slice(0, 30) });
    if (ctx.text === '➕ E’lon berish') {
      await ctx.setState('u:ephoto');
      return ctx.send('📷 E’lon rasmini yuboring (yoki «-»):', { reply_markup: { remove_keyboard: true } });
    }
    if (ctx.text === '📋 E’lonlar') {
      const ads = ((await r('LRANGE', ctx.k('ads'), 0, 9)) || []).map(x => JSON.parse(x));
      if (!ads.length) return ctx.send('Hozircha e’lon yo‘q.');
      for (const ad of ads) await postAd(ctx, ctx.chatId, ad);
      return;
    }
    return ctx.send('Tugmalardan foydalaning 👇', ELON_MENU);
  },
};

const adText = ad => `${esc(ad.text)}\n\n💰 ${esc(ad.price)}\n📞 ${esc(ad.contact)}`;
async function postAd(ctx, chat, ad, extra = {}) {
  return ad.photo
    ? ctx.callSafe('sendPhoto', { chat_id: chat, photo: ad.photo, caption: adText(ad).slice(0, 1024), parse_mode: 'HTML', ...extra })
    : ctx.callSafe('sendMessage', { chat_id: chat, text: adText(ad), parse_mode: 'HTML', ...extra });
}
async function submitAd(ctx, id, ad) {
  await setJ(ctx.k('pending:' + id), ad, 14 * 86400);
  await ctx.clearState();
  await toOwner(ctx, `📰 Yangi e’lon — ${who(ctx)}`);
  await postAd(ctx, ctx.ownerId, ad, kb([[btn('✅ Tasdiqlash', 't:ok:' + id), btn('❌ Rad etish', 't:no:' + id)]]));
  return ctx.send('✅ E’loningiz moderatsiyaga yuborildi. Tasdiqlangach joylanadi.', ELON_MENU);
}

// ---------------- course sales ----------------
const KURS_MENU = menu([['📚 Kurs haqida', '💳 Sotib olish'], ['🎓 Mening kursim']]);
const kursText = textSettings({
  about: ['📝 Kurs tavsifi', 'Kurs haqida matn yozing (nimalar o‘rgatiladi, davomiyligi):'],
  price: ['💰 Narx', 'Kurs narxini yozing (masalan 200 000 so‘m):'],
  card: ['💳 Karta', 'To‘lov kartasi raqami va egasining ismini yozing:'],
  link: ['🔗 Yopiq kanal havolasi', 'To‘lovdan keyin beriladigan yopiq kanal/guruh havolasini yuboring:'],
});
export const kurs = {
  id: 'kurs',
  emoji: '🎓',
  title: 'Kurs sotish',
  desc: 'Kurs tavsifi va narxi, karta orqali to‘lov va chek; siz tasdiqlasangiz, bot o‘quvchiga yopiq kanal havolasini beradi.',
  startText: 'Salom, {name}! 🎓\nKursimiz haqida bilish uchun «📚 Kurs haqida» ni bosing.',
  menu: KURS_MENU,
  adminRows: () => pairs(kursText.rows),
  async onAdmin(ctx, action, arg) {
    if (await kursText.onAdmin(ctx, action, arg)) return true;
    if (action === 'grant' || action === 'deny') {
      const cfg = await ctx.cfg();
      if (action === 'grant') {
        await r('SADD', ctx.k('paid'), arg);
        await ctx.callSafe('sendMessage', { chat_id: arg, text: `🎉 To‘lov tasdiqlandi! Kursga kirish:\n${cfg.link || '(havola tez orada yuboriladi)'}` });
      } else await ctx.callSafe('sendMessage', { chat_id: arg, text: '❌ To‘lov tasdiqlanmadi. Savol bo‘lsa, bot orqali yozing.' });
      await ctx.callSafe('editMessageReplyMarkup', { chat_id: ctx.chatId, message_id: ctx.msg.message_id, reply_markup: { inline_keyboard: [] } });
      await ctx.answer(action === 'grant' ? 'Ruxsat berildi' : 'Rad etildi');
      return true;
    }
    return false;
  },
  onAdminInput: (ctx, st) => kursText.onAdminInput(ctx, st),
  async onMessage(ctx) {
    const cfg = await ctx.cfg();
    const st = await ctx.state();
    const m = ctx.update.message;
    if (st?.step === 'u:kcheck') {
      if (!m.photo && !m.document) return ctx.send('Chek rasmini yuboring.');
      await ctx.clearState();
      await toOwner(ctx, `🧾 Kurs uchun to‘lov — ${who(ctx)}`);
      await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id,
        reply_markup: { inline_keyboard: [[btn('✅ Ruxsat berish', 't:grant:' + ctx.uid), btn('❌ Rad etish', 't:deny:' + ctx.uid)]] } }).catch(() => {});
      return ctx.send('✅ Chek yuborildi. Tasdiqlangach kurs havolasi keladi.', KURS_MENU);
    }
    if (ctx.text === '📚 Kurs haqida') return ctx.send(`${esc(cfg.about || 'Kurs tavsifi hali yozilmagan.')}\n\n💰 Narx: ${esc(cfg.price || '—')}`);
    if (ctx.text === '💳 Sotib olish') {
      const sum = Number(String(cfg.price || '').replace(/\D/g, ''));
      if (sum && await sendInvoice(ctx, { no: `kurs-${ctx.uid}`, title: 'Kurs 🎓', total: sum, description: 'Kursga kirish uchun to‘lov. To‘lovdan keyin havola darhol keladi.' })) return;
      if (!cfg.card) return ctx.send('To‘lov ma’lumotlari hali qo‘shilmagan.');
      await ctx.setState('u:kcheck');
      return ctx.send(`💳 To‘lov:\n<code>${esc(cfg.card)}</code>\n💰 ${esc(cfg.price || '')}\n\nTo‘lagach, chek rasmini shu yerga yuboring 👇`);
    }
    if (ctx.text === '🎓 Mening kursim') {
      return ctx.send(await r('SISMEMBER', ctx.k('paid'), ctx.uid) ? `🎓 Kursga kirish:\n${esc(cfg.link || '—')}` : 'Siz hali kursni sotib olmagansiz.');
    }
    return ctx.send('Tugmalardan foydalaning 👇', KURS_MENU);
  },
};

// ---------------- promo codes ----------------
export const promokod = {
  id: 'promokod',
  emoji: '🎟',
  title: 'Promokod tarqatish',
  desc: 'Promokodlar ro‘yxatini yuklaysiz, har bir foydalanuvchi bittadan oladi (majburiy obuna bilan — obunachi yig‘ish uchun zo‘r).',
  startText: 'Salom, {name}! 🎟\nSizga maxsus promokod bor — «🎟 Promokod olish» ni bosing.',
  menu: menu([['🎟 Promokod olish']]),
  adminRows: () => [[btn('➕ Kodlar qo‘shish', 't:add'), btn('📊 Qoldiq', 't:left')], [btn('✏️ Kod bilan birga matn', 't:set:note')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'add') { await ctx.setState('t:add'); await ctx.edit('Promokodlarni yuboring — har birini yangi qatordan:', kb([back])); return true; }
    if (action === 'left') { await ctx.answer(`Qolgan kodlar: ${await r('SCARD', ctx.k('codes'))}\nBerilgan: ${await r('HLEN', ctx.k('given'))}`, true); return true; }
    return textSettings({ note: ['', 'Kod bilan birga chiqadigan matn (qayerda ishlatish, muddati):'] }).onAdmin(ctx, action, arg);
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:add') {
      const codes = ctx.text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 2000);
      if (!codes.length) { await ctx.send('Kodlarni yuboring.'); return true; }
      await r('SADD', ctx.k('codes'), ...codes);
      await ctx.clearState();
      await ctx.send(`✅ ${codes.length} ta kod qo‘shildi. Jami: ${await r('SCARD', ctx.k('codes'))}`, kb([panelBtn]));
      return true;
    }
    return textSettings({ note: ['', ''] }).onAdminInput(ctx, st);
  },
  async onMessage(ctx) {
    if (ctx.text !== '🎟 Promokod olish') return ctx.send('Tugmani bosing 👇', this.menu);
    const cfg = await ctx.cfg();
    let code = await r('HGET', ctx.k('given'), ctx.uid);
    if (!code) {
      code = await r('SPOP', ctx.k('codes'));
      if (!code) return ctx.send('😔 Promokodlar tugadi. Keyingi aksiyani kuting!');
      await r('HSET', ctx.k('given'), ctx.uid, code);
    }
    return ctx.send(`🎟 Sizning promokodingiz:\n<code>${esc(code)}</code>${cfg.note ? '\n\n' + esc(cfg.note) : ''}`);
  },
};

export { money };
