import { sendInvoice } from '../extras.js';
import { r, getJ, setJ, hgetallJ } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn } from '../core.js';

const money = n => Number(n || 0).toLocaleString('ru-RU').replace(/[\s,]/g, ' ') + ' so‘m';
const cartKey = ctx => ctx.k('cart:' + ctx.uid);
const MENU = { reply_markup: { keyboard: [[{ text: '🛍 Katalog' }, { text: '🧺 Savat' }], [{ text: '📞 Aloqa' }]], resize_keyboard: true } };

async function showCart(ctx) {
  const cart = await getJ(cartKey(ctx), {});
  const products = await hgetallJ(ctx.k('products'));
  const lines = []; let total = 0;
  for (const [id, qty] of Object.entries(cart)) {
    const p = products[id];
    if (!p) continue;
    total += p.price * qty;
    lines.push(`• ${esc(p.name)} × ${qty} = ${money(p.price * qty)}`);
  }
  if (!lines.length) return ctx.send('🧺 Savat bo‘sh. «🛍 Katalog» dan mahsulot tanlang.');
  return ctx.send(`🧺 <b>Savat</b>\n\n${lines.join('\n')}\n\n💰 Jami: <b>${money(total)}</b>`, kb([
    [btn('✅ Buyurtma berish', 'u:order')], [btn('🗑 Savatni tozalash', 'u:clear')]]));
}

export default {
  id: 'shop',
  emoji: '🛒',
  title: 'Do‘kon',
  desc: 'Katalog, savat va buyurtma. Mahsulotlarni rasm, nom va narx bilan qo‘shasiz, buyurtmalar sizga keladi.',
  startText: 'Assalomu alaykum, {name}! 🛒\nDo‘konimizga xush kelibsiz. «🛍 Katalog» ni bosing.',
  menu: MENU,

  adminRows: () => [[btn('➕ Mahsulot qo‘shish', 't:add'), btn('🗑 Mahsulot o‘chirish', 't:list')], [btn('📞 Aloqa matni', 't:contact')]],

  async onAdmin(ctx, action, arg) {
    if (action === 'add') {
      await ctx.setState('t:p_photo', {});
      await ctx.edit('📷 Mahsulot rasmini yuboring (yoki «-» yozing, rasmsiz).', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'list') {
      const products = await hgetallJ(ctx.k('products'));
      const rows = Object.entries(products).slice(0, 40).map(([id, p]) => [btn(`🗑 ${p.name} — ${money(p.price)}`, 't:pdel:' + id)]);
      await ctx.edit(rows.length ? 'O‘chirish uchun mahsulotni bosing:' : 'Mahsulot yo‘q.', kb([...rows, [btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'pdel') {
      await r('HDEL', ctx.k('products'), arg);
      await ctx.answer('O‘chirildi');
      return this.onAdmin(ctx, 'list');
    }
    if (action === 'contact') {
      await ctx.setState('t:contact');
      await ctx.edit('«📞 Aloqa» bosilganda chiqadigan matnni yuboring (telefon, manzil, ish vaqti).', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onAdminInput(ctx, st) {
    const m = ctx.update.message;
    if (st.step === 't:p_photo') {
      const photo = m.photo ? m.photo[m.photo.length - 1].file_id : null;
      if (!photo && ctx.text !== '-') { await ctx.send('Rasm yuboring yoki «-» yozing.'); return true; }
      await ctx.setState('t:p_name', { photo });
      await ctx.send('Mahsulot nomini yozing:');
      return true;
    }
    if (st.step === 't:p_name') {
      if (!ctx.text) { await ctx.send('Nomini yozing.'); return true; }
      await ctx.setState('t:p_price', { ...st.data, name: ctx.text.slice(0, 100) });
      await ctx.send('Narxini so‘mda yozing (faqat raqam):');
      return true;
    }
    if (st.step === 't:p_price') {
      const price = Number(ctx.text.replace(/\D/g, ''));
      if (!price) { await ctx.send('Narxni raqam bilan yozing, masalan 25000.'); return true; }
      const id = Date.now().toString(36);
      await r('HSET', ctx.k('products'), id, JSON.stringify({ ...st.data, price }));
      await ctx.clearState();
      await ctx.send(`✅ «${esc(st.data.name)}» qo‘shildi — ${money(price)}`, kb([[btn('➕ Yana', 't:add'), btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    if (st.step === 't:contact') {
      await ctx.saveCfg({ contact: ctx.text.slice(0, 1500) });
      await ctx.clearState();
      await ctx.send('✅ Saqlandi.', kb([[btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onMessage(ctx) {
    const st = await ctx.state();
    if (st?.step === 'u:phone') {
      const phone = ctx.update.message.contact?.phone_number || ctx.text;
      if (!phone || phone.replace(/\D/g, '').length < 9) return ctx.send('Telefon raqamingizni yuboring.');
      await ctx.setState('u:addr', { phone });
      return ctx.send('📍 Yetkazib berish manzilini yozing (yoki lokatsiya yuboring):', { reply_markup: { remove_keyboard: true } });
    }
    if (st?.step === 'u:addr') {
      const loc = ctx.update.message.location;
      const address = loc ? `https://maps.google.com/?q=${loc.latitude},${loc.longitude}` : ctx.text;
      if (!address) return ctx.send('Manzilni yozing.');
      const cart = await getJ(cartKey(ctx), {});
      const products = await hgetallJ(ctx.k('products'));
      let total = 0; const lines = [];
      for (const [id, qty] of Object.entries(cart)) {
        const p = products[id]; if (!p) continue;
        total += p.price * qty; lines.push(`• ${esc(p.name)} × ${qty}`);
      }
      const no = await r('INCR', ctx.k('orderno'));
      const who = ctx.from.username ? '@' + esc(ctx.from.username) : `<a href="tg://user?id=${ctx.uid}">${esc(ctx.from.first_name)}</a>`;
      await ctx.notify(`🆕 <b>Buyurtma #${no}</b>\n👤 ${who}\n📞 ${esc(st.data.phone)}\n📍 ${esc(address)}\n\n${lines.join('\n')}\n\n💰 <b>${money(total)}</b>`);
      await r('DEL', cartKey(ctx));
      await ctx.clearState();
      await ctx.send(`✅ Buyurtmangiz qabul qilindi (#${no}). Tez orada siz bilan bog‘lanamiz!`, MENU);
      // If the owner connected Click/Payme, offer to pay right away.
      await sendInvoice(ctx, { no, title: `Buyurtma #${no}`, total });
      return;
    }
    if (ctx.text === '🛍 Katalog') {
      const products = Object.entries(await hgetallJ(ctx.k('products')));
      if (!products.length) return ctx.send('Hozircha mahsulot yo‘q.');
      for (const [id, p] of products.slice(0, 20)) {
        const caption = `<b>${esc(p.name)}</b>\n💰 ${money(p.price)}`;
        const extra = kb([[btn('🛒 Savatga qo‘shish', 'u:add:' + id)]]);
        if (p.photo) await ctx.call('sendPhoto', { chat_id: ctx.chatId, photo: p.photo, caption, parse_mode: 'HTML', ...extra });
        else await ctx.send(caption, extra);
      }
      return;
    }
    if (ctx.text === '🧺 Savat') return showCart(ctx);
    if (ctx.text === '📞 Aloqa') {
      const cfg = await ctx.cfg();
      return ctx.send(esc(cfg.contact || 'Aloqa ma’lumoti hali qo‘shilmagan.'));
    }
    return ctx.send('Quyidagi tugmalardan foydalaning 👇', MENU);
  },

  async onCallback(ctx, action, arg) {
    if (action === 'add') {
      const cart = await getJ(cartKey(ctx), {});
      cart[arg] = (cart[arg] || 0) + 1;
      await setJ(cartKey(ctx), cart, 7 * 86400);
      await ctx.answer(`Savatga qo‘shildi (${cart[arg]} ta)`);
      return true;
    }
    if (action === 'clear') { await r('DEL', cartKey(ctx)); await ctx.edit('🧺 Savat tozalandi.'); return true; }
    if (action === 'order') {
      const cart = await getJ(cartKey(ctx), {});
      if (!Object.keys(cart).length) { await ctx.answer('Savat bo‘sh', true); return true; }
      await ctx.setState('u:phone');
      await ctx.answer();
      await ctx.send('📞 Telefon raqamingizni yuboring:', {
        reply_markup: { keyboard: [[{ text: '📞 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
      });
      return true;
    }
    return false;
  },
};
