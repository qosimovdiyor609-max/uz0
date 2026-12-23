// Anonymous chat, daily bonus game, fortune, currency & weather, QR/link tools, AI chat, attendance.
import { getJ, setJ, hgetallJ } from '../db.js';
import { decrypt, encrypt } from '../tg.js';
import { r, esc, kb, btn, back, panelBtn, menu, who, toOwner, topList, textSettings } from './_kit.js';

// ---------------- anonymous chat ----------------
const CHAT_MENU = menu([['🔎 Suhbatdosh topish'], ['⏭ Keyingisi', '⛔ Tugatish']]);
export const anonchat = {
  id: 'anonchat',
  emoji: '🎭',
  title: 'Anonim chat (tasodifiy suhbatdosh)',
  desc: 'Foydalanuvchilar bir-birini tanimasdan tasodifiy suhbatlashadi; xabarlar bot orqali o‘tadi, ism va raqam ko‘rinmaydi.',
  startText: 'Salom, {name}! 🎭\nTasodifiy suhbatdosh bilan anonim gaplashing. «🔎 Suhbatdosh topish» ni bosing.\n\n⚠️ Haqorat va reklama uchun bloklanadi.',
  menu: CHAT_MENU,
  adminRows: () => [[btn('👥 Hozir suhbatda', 't:live')]],
  async onAdmin(ctx, action) {
    if (action !== 'live') return false;
    await ctx.answer(`Kutayotgan: ${(await r('GET', ctx.k('waiting'))) ? 1 : 0}`, true);
    return true;
  },
  async onMessage(ctx) {
    const pairKey = id => ctx.k('pair:' + id);
    const partner = await r('GET', pairKey(ctx.uid));
    const end = async (notify = true) => {
      if (!partner) return;
      await r('DEL', pairKey(ctx.uid), pairKey(partner));
      if (notify) await ctx.callSafe('sendMessage', { chat_id: partner, text: '⛔ Suhbatdosh suhbatni tugatdi. Yangisini topish uchun «🔎 Suhbatdosh topish».' });
    };
    if (ctx.text === '⛔ Tugatish') { await end(); await r('DEL', ctx.k('waiting')); return ctx.send('Suhbat tugadi.', CHAT_MENU); }
    if (ctx.text === '🔎 Suhbatdosh topish' || ctx.text === '⏭ Keyingisi') {
      await end();
      const waiting = await r('GET', ctx.k('waiting'));
      if (waiting && waiting !== ctx.uid) {
        await r('DEL', ctx.k('waiting'));
        await r('SET', pairKey(ctx.uid), waiting, 'EX', 86400);
        await r('SET', pairKey(waiting), ctx.uid, 'EX', 86400);
        await ctx.callSafe('sendMessage', { chat_id: waiting, text: '✅ Suhbatdosh topildi! Yozishingiz mumkin.' });
        return ctx.send('✅ Suhbatdosh topildi! Yozishingiz mumkin.');
      }
      await r('SET', ctx.k('waiting'), ctx.uid, 'EX', 600);
      return ctx.send('⏳ Suhbatdosh qidirilmoqda… Kimdir kirishi bilan ulayman.');
    }
    if (!partner) return ctx.send('Siz hozir hech kim bilan suhbatda emassiz.', CHAT_MENU);
    try {
      await ctx.call('copyMessage', { chat_id: partner, from_chat_id: ctx.chatId, message_id: ctx.update.message.message_id });
    } catch {
      await end(false);
      return ctx.send('Suhbatdosh chiqib ketgan. Yangisini toping.', CHAT_MENU);
    }
  },
};

// ---------------- daily bonus & dice game ----------------
const BONUS_MENU = menu([['🎁 Kunlik bonus', '🎲 Kubik o‘yini'], ['💰 Balans', '🏆 TOP']]);
export const bonus = {
  id: 'bonus',
  emoji: '🎲',
  title: 'Kunlik bonus va o‘yinlar',
  desc: 'Har kuni bonus tanga, kubik o‘yini va TOP reyting — obunachilarni har kuni botga qaytaradi.',
  startText: 'Salom, {name}! 🎲\nHar kuni bonus oling, kubik tashlang va TOPga chiqing!',
  menu: BONUS_MENU,
  adminRows: () => [[btn('🧹 TOPni tozalash', 't:reset')]],
  async onAdmin(ctx, action) {
    if (action !== 'reset') return false;
    await r('DEL', ctx.k('coins'));
    await ctx.answer('Tozalandi', true);
    return true;
  },
  async onMessage(ctx) {
    const bal = async () => Number((await r('ZSCORE', ctx.k('coins'), ctx.uid)) || 0);
    if (ctx.text === '🎁 Kunlik bonus') {
      const key = ctx.k('daily:' + ctx.uid);
      const ttl = await r('GET', key);
      if (ttl) return ctx.send('⏳ Bugungi bonusni olgansiz. Ertaga qaytib keling!');
      const amount = 10 + Math.floor(Math.random() * 91);
      await r('SET', key, '1', 'EX', 20 * 3600);
      await r('ZINCRBY', ctx.k('coins'), amount, ctx.uid);
      return ctx.send(`🎁 +${amount} 🪙 tanga! Balans: ${await bal()} 🪙`);
    }
    if (ctx.text === '🎲 Kubik o‘yini') {
      if ((await bal()) < 10) return ctx.send('O‘ynash uchun 10 🪙 kerak. Avval kunlik bonusni oling.');
      await r('ZINCRBY', ctx.k('coins'), -10, ctx.uid);
      const dice = await ctx.call('sendDice', { chat_id: ctx.chatId, emoji: '🎲' });
      const v = dice.dice?.value || 1;
      const win = v >= 4 ? v * 5 : 0;
      if (win) await r('ZINCRBY', ctx.k('coins'), win, ctx.uid);
      await new Promise(res => setTimeout(res, 3500));
      return ctx.send(win ? `🎉 ${v} tushdi! +${win} 🪙. Balans: ${await bal()} 🪙` : `😔 ${v} tushdi. -10 🪙. Balans: ${await bal()} 🪙\n(4, 5, 6 tushsa yutasiz)`);
    }
    if (ctx.text === '💰 Balans') return ctx.send(`💰 Balansingiz: <b>${await bal()}</b> 🪙`);
    if (ctx.text === '🏆 TOP') return topList(ctx, 'coins', 'Eng boy o‘yinchilar', ' 🪙');
    return ctx.send('Tugmalardan foydalaning 👇', BONUS_MENU);
  },
};

// ---------------- fortune ----------------
const FORTUNES = ['Bugun omadli kun — boshlagan ishingiz yaxshi tugaydi ✨', 'Yaqin orada kutilmagan yaxshi xabar olasiz 📩',
  'Kimdir sizni sog‘inib yuribdi 💌', 'Pulingiz ko‘payadi, lekin isrof qilmang 💰', 'Yangi tanishuv hayotingizni o‘zgartiradi 🤝',
  'Bugun dam oling — kuch to‘playsiz 😌', 'Orzuingiz amalga oshishiga oz qoldi 🌟', 'Ehtiyot bo‘ling: shoshilmang 🐢',
  'Do‘stingiz sizdan yordam kutyapti 🙌', 'Sayohat sizni kutmoqda ✈️', 'Bugun gapirgandan ko‘ra ko‘proq tinglang 👂', 'Kulgingiz — eng zo‘r qurolingiz 😄'];
export const fol = {
  id: 'fol',
  emoji: '🔮',
  title: 'Fol / bashorat (hazil uchun)',
  desc: 'Har kuni bitta qiziqarli «bashorat» — o‘zingiz yangi bashoratlar qo‘shishingiz mumkin. Faqat ko‘ngilochar uchun.',
  startText: 'Salom, {name}! 🔮\nBugungi bashoratingizni bilmoqchimisiz? (faqat hazil uchun 😉)',
  menu: menu([['🔮 Bashorat ochish']]),
  adminRows: () => [[btn('➕ Bashorat qo‘shish', 't:add')]],
  async onAdmin(ctx, action) {
    if (action !== 'add') return false;
    await ctx.setState('t:fadd');
    await ctx.edit('Bashoratlarni har birini yangi qatordan yuboring:', kb([back]));
    return true;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:fadd') return false;
    const all = [...(await getJ(ctx.k('fortunes'), [])), ...ctx.text.split('\n').map(s => s.trim()).filter(Boolean)].slice(-500);
    await setJ(ctx.k('fortunes'), all);
    await ctx.clearState();
    await ctx.send(`✅ Jami o‘zingizniki: ${all.length}`, kb([panelBtn]));
    return true;
  },
  async onMessage(ctx) {
    if (ctx.text !== '🔮 Bashorat ochish') return ctx.send('Tugmani bosing 👇', this.menu);
    const list = [...FORTUNES, ...(await getJ(ctx.k('fortunes'), []))];
    const day = Math.floor((Date.now() + 5 * 3600e3) / 86400e3);
    const pick = list[(Number(ctx.uid) + day) % list.length];
    return ctx.send(`🔮 <b>Bugungi bashoratingiz:</b>\n\n${esc(pick)}\n\n<i>Ertaga yangisi ochiladi 😉</i>`);
  },
};

// ---------------- currency & weather ----------------
async function getJSON(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
const RATES_MENU = menu([['💵 Valyuta kurslari', '🌤 Ob-havo'], ['🔁 Konvertor']]);
export const valyuta = {
  id: 'valyuta',
  emoji: '💱',
  title: 'Valyuta kursi va ob-havo',
  desc: 'Markaziy bank kurslari (USD, EUR, RUB…), konvertor («100 usd») va istalgan shahar ob-havosi.',
  startText: 'Salom, {name}! 💱\nKurslar, konvertor va ob-havo — tugmalardan tanlang.',
  menu: RATES_MENU,
  adminRows: () => [],
  async onMessage(ctx) {
    const st = await ctx.state();
    if (ctx.text === '💵 Valyuta kurslari') {
      try {
        const all = await getJSON('https://cbu.uz/uz/arkhiv-kursov-valyut/json/');
        const pick = ['USD', 'EUR', 'RUB', 'KZT', 'GBP', 'CNY', 'TRY'].map(c => all.find(x => x.Ccy === c)).filter(Boolean);
        return ctx.send(`💵 <b>Markaziy bank kurslari</b> (${esc(pick[0]?.Date || '')})\n\n` +
          pick.map(x => `${x.Ccy}: <b>${Number(x.Rate).toLocaleString('ru-RU')}</b> so‘m (${Number(x.Diff) >= 0 ? '▲' : '▼'}${Math.abs(Number(x.Diff))})`).join('\n'));
      } catch { return ctx.send('⚠️ Kurslarni hozir olib bo‘lmadi, birozdan keyin urinib ko‘ring.'); }
    }
    if (ctx.text === '🔁 Konvertor') return ctx.send('Summani yozing, masalan: <code>100 usd</code>, <code>500000 uzs eur</code>, <code>50 eur</code>');
    if (ctx.text === '🌤 Ob-havo') { await ctx.setState('u:city'); return ctx.send('🏙 Shahar yoki tuman nomini yozing:'); }
    const conv = /^([\d\s.,]+)\s*([a-z]{3})(?:\s+([a-z]{3}))?$/i.exec(ctx.text);
    if (conv) {
      try {
        const all = await getJSON('https://cbu.uz/uz/arkhiv-kursov-valyut/json/');
        const rate = c => c.toUpperCase() === 'UZS' ? 1 : Number(all.find(x => x.Ccy === c.toUpperCase())?.Rate);
        const n = Number(conv[1].replace(/[\s,]/g, ''));
        const from = conv[2], to = conv[3] || (from.toUpperCase() === 'UZS' ? 'USD' : 'UZS');
        if (!rate(from) || !rate(to)) return ctx.send('Bunday valyuta topilmadi.');
        const res = n * rate(from) / rate(to);
        return ctx.send(`🔁 ${n.toLocaleString('ru-RU')} ${from.toUpperCase()} = <b>${res.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} ${to.toUpperCase()}</b>`);
      } catch { return ctx.send('⚠️ Hozir hisoblab bo‘lmadi.'); }
    }
    if (st?.step === 'u:city' || ctx.text) {
      await ctx.clearState();
      try {
        const geo = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=uz&name=${encodeURIComponent(ctx.text)}`);
        const p = geo.results?.[0];
        if (!p) return ctx.send('🏙 Bunday joy topilmadi. Boshqacha yozib ko‘ring (masalan: Toshkent, Samarqand).', RATES_MENU);
        const w = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`);
        const code = w.current.weather_code;
        const icon = code === 0 ? '☀️ Ochiq' : code < 4 ? '⛅ Bulutli' : code < 50 ? '🌫 Tuman' : code < 70 ? '🌧 Yomg‘ir' : code < 80 ? '❄️ Qor' : '⛈ Jala';
        return ctx.send(`🌤 <b>${esc(p.name)}</b>${p.admin1 ? ', ' + esc(p.admin1) : ''}\n\n🌡 Hozir: <b>${Math.round(w.current.temperature_2m)}°C</b> — ${icon}\n` +
          `📈 Kun: ${Math.round(w.daily.temperature_2m_min[0])}…${Math.round(w.daily.temperature_2m_max[0])}°C\n💨 Shamol: ${Math.round(w.current.wind_speed_10m)} km/soat`, RATES_MENU);
      } catch { return ctx.send('⚠️ Ob-havoni hozir olib bo‘lmadi.'); }
    }
    return ctx.send('Tugmalardan foydalaning 👇', RATES_MENU);
  },
};

// ---------------- QR & short links ----------------
export const qr = {
  id: 'qr',
  emoji: '🔳',
  title: 'QR kod va havola qisqartirish',
  desc: 'Matn yoki havoladan QR kod yasaydi va uzun havolalarni qisqartiradi.',
  startText: 'Salom, {name}! 🔳\nMatn yoki havola yuboring — QR kod yasayman. Qisqartirish uchun «🔗 Qisqartirish».',
  menu: menu([['🔳 QR kod', '🔗 Qisqartirish']]),
  adminRows: () => [],
  async onMessage(ctx) {
    const st = await ctx.state();
    if (ctx.text === '🔳 QR kod') { await ctx.setState('u:qr'); return ctx.send('QR kodga aylantiriladigan matn yoki havolani yuboring:'); }
    if (ctx.text === '🔗 Qisqartirish') { await ctx.setState('u:short'); return ctx.send('Qisqartiriladigan havolani yuboring (https:// bilan):'); }
    if (!ctx.text) return ctx.send('Matn yuboring.');
    if (st?.step === 'u:short') {
      await ctx.clearState();
      if (!/^https?:\/\/\S+$/.test(ctx.text)) return ctx.send('Havola https:// bilan boshlanishi kerak.');
      try {
        const res = await fetch('https://is.gd/create.php?format=simple&url=' + encodeURIComponent(ctx.text), { signal: AbortSignal.timeout(8000) });
        const short = (await res.text()).trim();
        if (!short.startsWith('http')) throw new Error(short);
        return ctx.send(`🔗 Qisqa havola:\n${esc(short)}`);
      } catch { return ctx.send('⚠️ Qisqartirib bo‘lmadi.'); }
    }
    await ctx.clearState();
    const url = 'https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=10&data=' + encodeURIComponent(ctx.text.slice(0, 900));
    return ctx.call('sendPhoto', { chat_id: ctx.chatId, photo: url, caption: '🔳 QR kod tayyor' });
  },
};

// ---------------- AI chat (owner's own Groq key) ----------------
export const aichat = {
  id: 'aichat',
  emoji: '🤖',
  title: 'AI chat (sun’iy intellekt)',
  desc: 'ChatGPT kabi javob beruvchi bot. Bepul Groq kalitingizni /admin da qo‘yasiz, botga xarakter va mavzu berasiz.',
  startText: 'Salom, {name}! 🤖\nMen sun’iy intellekt yordamchisiman — istalgan savolingizni yozing.',
  adminRows: () => [[btn('🔑 Groq kaliti', 't:key'), btn('🧠 Bot xarakteri', 't:set:persona')], [btn('🔢 Kunlik limit', 't:set:limit')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'key') {
      await ctx.setState('t:key');
      await ctx.edit('🔑 console.groq.com/keys dan bepul kalit oling va shu yerga yuboring (xabar darhol o‘chiriladi, kalit shifrlanib saqlanadi).', kb([back]));
      return true;
    }
    return textSettings({ persona: ['', 'Bot kim bo‘lsin? Masalan: «Sen ingliz tili o‘qituvchisisan, javoblarni o‘zbekcha tushuntir».'],
      limit: ['', 'Har bir foydalanuvchiga kuniga nechta savol? (raqam, standart 30)'] }).onAdmin(ctx, action, arg);
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:key') {
      await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: ctx.update.message.message_id });
      if (!/^gsk_\w{20,}$/.test(ctx.text)) { await ctx.send('Bu Groq kalitiga o‘xshamaydi (gsk_ bilan boshlanadi).'); return true; }
      await ctx.saveCfg({ groq: encrypt(ctx.text) });
      await ctx.clearState();
      await ctx.send('✅ Kalit saqlandi. Endi bot savollarga javob beradi.', kb([panelBtn]));
      return true;
    }
    return textSettings({ persona: ['', ''], limit: ['', ''] }).onAdminInput(ctx, st);
  },
  async onMessage(ctx) {
    const cfg = await ctx.cfg();
    if (!cfg.groq) return ctx.send(ctx.isOwner ? '⚙️ Avval /admin → «🔑 Groq kaliti» ni qo‘ying.' : 'Bot hali sozlanmagan.');
    if (!ctx.text) return ctx.send('Savolingizni matn bilan yozing.');
    const limit = Number(cfg.limit) || 30;
    const usedKey = ctx.k('ai:' + ctx.uid + ':' + new Date().toISOString().slice(0, 10));
    const used = await r('INCR', usedKey);
    await r('EXPIRE', usedKey, 86400);
    if (used > limit && !ctx.isOwner) return ctx.send(`⏳ Bugungi limit (${limit} ta savol) tugadi. Ertaga davom etamiz!`);
    await ctx.callSafe('sendChatAction', { chat_id: ctx.chatId, action: 'typing' });
    const histKey = ctx.k('aih:' + ctx.uid);
    const history = await getJ(histKey, []);
    const messages = [
      { role: 'system', content: (cfg.persona || 'Sen foydali yordamchisan.') + ' Foydalanuvchi qaysi tilda yozsa, o‘sha tilda qisqa va aniq javob ber.' },
      ...history, { role: 'user', content: ctx.text.slice(0, 2000) }];
    let answer = '';
    for (const model of ['openai/gpt-oss-120b', 'llama-3.1-8b-instant']) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST', signal: AbortSignal.timeout(25000),
          headers: { Authorization: 'Bearer ' + decrypt(cfg.groq), 'content-type': 'application/json' },
          body: JSON.stringify({ model, messages, max_tokens: 900, temperature: 0.6 }),
        });
        const json = await res.json();
        answer = json.choices?.[0]?.message?.content?.trim() || '';
        if (answer) break;
        if (res.status === 401) return ctx.send(ctx.isOwner ? '❌ Groq kaliti noto‘g‘ri. /admin dan yangisini qo‘ying.' : '⚠️ Bot vaqtincha ishlamayapti.');
      } catch { /* try next model */ }
    }
    if (!answer) return ctx.send('⚠️ Hozir juda ko‘p so‘rov, birozdan keyin urinib ko‘ring.');
    await setJ(histKey, [...history, { role: 'user', content: ctx.text.slice(0, 2000) }, { role: 'assistant', content: answer.slice(0, 2000) }].slice(-8), 3600);
    return ctx.call('sendMessage', { chat_id: ctx.chatId, text: answer.slice(0, 4000) });
  },
};

// ---------------- staff attendance ----------------
const ATT_MENU = menu([['✅ Keldim', '🏁 Ketdim'], ['📋 Mening tarixim']]);
const nowT = () => new Date(Date.now() + 5 * 3600e3).toISOString();
export const davomat = {
  id: 'davomat',
  emoji: '🕘',
  title: 'Xodimlar davomati',
  desc: 'Xodimlar «Keldim/Ketdim» bosadi, vaqt yoziladi; sizga xabar keladi, bugungi hisobot va oylik CSV olasiz.',
  startText: 'Salom, {name}! 🕘\nIshga kelganda «✅ Keldim», ketganda «🏁 Ketdim» ni bosing.',
  menu: ATT_MENU,
  adminRows: () => [[btn('📋 Bugungi hisobot', 't:today'), btn('📁 Oylik CSV', 't:csv')], [btn('🔔 Xabarnoma yoq/o‘chir', 't:notify')]],
  async onAdmin(ctx, action) {
    if (action === 'today') {
      const day = nowT().slice(0, 10);
      const log = await hgetallJ(ctx.k('att:' + day));
      const staff = await hgetallJ(ctx.k('staff'));
      const lines = Object.entries(log).map(([id, x]) => `• ${esc(staff[id] || id)}: ${x.in || '—'} → ${x.out || '…'}`);
      await ctx.edit(`📋 <b>${day}</b>\n\n${lines.join('\n') || 'Hali hech kim kelmagan.'}`, kb([back]));
      return true;
    }
    if (action === 'csv') {
      const month = nowT().slice(0, 7);
      const staff = await hgetallJ(ctx.k('staff'));
      const rows = [['sana', 'xodim', 'keldi', 'ketdi']];
      for (let d = 1; d <= 31; d++) {
        const day = `${month}-${String(d).padStart(2, '0')}`;
        const log = await hgetallJ(ctx.k('att:' + day));
        for (const [id, x] of Object.entries(log)) rows.push([day, staff[id] || id, x.in || '', x.out || '']);
      }
      const { sendFile } = await import('../tg.js');
      await sendFile(ctx.token, ctx.chatId, `davomat-${month}.csv`, '\ufeff' + rows.map(r2 => r2.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'));
      await ctx.answer();
      return true;
    }
    if (action === 'notify') {
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ quiet: !cfg.quiet });
      await ctx.answer(cfg.quiet ? 'Xabarnoma yoqildi' : 'Xabarnoma o‘chirildi', true);
      return true;
    }
    return false;
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    const name = await r('HGET', ctx.k('staff'), ctx.uid);
    if (st?.step === 'u:name') {
      if (!ctx.text) return ctx.send('Ism-familiyangizni yozing.');
      await r('HSET', ctx.k('staff'), ctx.uid, JSON.stringify(ctx.text.slice(0, 60)));
      await ctx.clearState();
      return ctx.send(`✅ Rahmat, ${esc(ctx.text)}! Endi tugmalardan foydalaning.`, ATT_MENU);
    }
    if (!name) { await ctx.setState('u:name'); return ctx.send('Avval ism-familiyangizni yozing:'); }
    const staffName = JSON.parse(name);
    const day = nowT().slice(0, 10), time = nowT().slice(11, 16);
    const key = ctx.k('att:' + day);
    const today = JSON.parse((await r('HGET', key, ctx.uid)) || '{}');
    const cfg = await ctx.cfg();
    if (ctx.text === '✅ Keldim' || ctx.text === '🏁 Ketdim') {
      const field = ctx.text === '✅ Keldim' ? 'in' : 'out';
      if (field === 'in' && today.in) return ctx.send(`Siz bugun ${today.in} da kelgansiz.`);
      if (field === 'out' && !today.in) return ctx.send('Avval «✅ Keldim» ni bosing.');
      today[field] = time;
      await r('HSET', key, ctx.uid, JSON.stringify(today));
      await r('EXPIRE', key, 70 * 86400);
      if (!cfg.quiet) await toOwner(ctx, `${field === 'in' ? '✅' : '🏁'} ${esc(staffName)} — ${field === 'in' ? 'keldi' : 'ketdi'} ${time}`);
      return ctx.send(`${field === 'in' ? '✅ Xush kelibsiz' : '🏁 Xayr'}, ${esc(staffName)}! Vaqt: ${time}`);
    }
    if (ctx.text === '📋 Mening tarixim') {
      const lines = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(Date.now() + 5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10);
        const x = JSON.parse((await r('HGET', ctx.k('att:' + d), ctx.uid)) || 'null');
        if (x) lines.push(`${d.slice(5)}: ${x.in || '—'} → ${x.out || '…'}`);
      }
      return ctx.send('📋 <b>Oxirgi 7 kun</b>\n\n' + (lines.join('\n') || 'Yozuv yo‘q.'));
    }
    return ctx.send('Tugmalardan foydalaning 👇', ATT_MENU);
  },
};

export { who };
