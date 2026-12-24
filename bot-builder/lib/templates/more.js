// Group moderator, FAQ menu, queue, channel suggestions, ratings, taxi, loyalty card, business card, birthdays.
import { getJ, setJ, hgetallJ } from '../db.js';
import { r, esc, kb, btn, back, panelBtn, menu, uid, who, toOwner, topList, textSettings, pairs } from './_kit.js';
import { userLabel } from '../core.js';

const nowT = () => new Date(Date.now() + 5 * 3600e3);
const today = () => nowT().toISOString().slice(0, 10);

// ======================= group moderator =======================
const LINK = /(https?:\/\/|www\.|t\.me\/|telegram\.me\/|@\w{5,})/i;
const modText = textSettings({
  welcome: ['👋 Kutib olish matni', 'Yangi a’zo kirganda chiqadigan matn ({name} — ismi). O‘chirish uchun «-».'],
  words: ['🤬 Taqiqlangan so‘zlar', 'Taqiqlangan so‘zlarni vergul bilan yozing (bunday xabarlar o‘chiriladi):'],
  rules: ['📜 Guruh qoidalari', '/rules buyrug‘ida chiqadigan qoidalar matni:'],
});
async function isAdmin(ctx, userId) {
  const key = ctx.k(`adm:${ctx.chatId}:${userId}`);
  const cached = await r('GET', key);
  if (cached) return cached === '1';
  const m = await ctx.callSafe('getChatMember', { chat_id: ctx.chatId, user_id: userId });
  const yes = ['administrator', 'creator'].includes(m?.status) || String(userId) === ctx.ownerId;
  await r('SET', key, yes ? '1' : '0', 'EX', 600);
  return yes;
}
const say = (ctx, text, extra = {}) => ctx.call('sendMessage', { chat_id: ctx.chatId, text, parse_mode: 'HTML', ...extra }).catch(() => null);
async function tempNotice(ctx, text) { await say(ctx, text); }

export const moderator = {
  id: 'moderator',
  emoji: '🛡',
  title: 'Guruh moderatori',
  desc: 'Guruhga qo‘shasiz (admin qilib): yangi a’zolarni kutib oladi, reklama havolalari va so‘kinishlarni o‘chiradi, /mute /ban /warn, 3 ogohlantirishda jim qiladi.',
  startText: 'Salom, {name}! 🛡\nMeni guruhingizga qo‘shing va <b>admin</b> qiling — tartibni o‘zim saqlayman.\n\nBuyruqlar (xabarga reply qilib): /warn, /mute, /unmute, /ban, /unban, /rules',
  adminRows: () => [...pairs(modText.rows), [btn('🔗 Havolalar: o‘chirilsinmi?', 't:links')]],
  async onAdmin(ctx, action, arg) {
    if (await modText.onAdmin(ctx, action, arg)) return true;
    if (action === 'links') {
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ allowLinks: !cfg.allowLinks });
      await ctx.answer(cfg.allowLinks ? 'Havolalar endi o‘chiriladi' : 'Havolalarga ruxsat berildi', true);
      return true;
    }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:set' && st.data.key === 'welcome' && ctx.text === '-') { await ctx.saveCfg({ welcome: '' }); await ctx.clearState(); await ctx.send('Kutib olish o‘chirildi.'); return true; }
    return modText.onAdminInput(ctx, st);
  },
  async onMessage(ctx) { return ctx.send(this.startText.replace('{name}', esc(ctx.from.first_name)), { reply_markup: { inline_keyboard: [[{ text: '➕ Guruhga qo‘shish', url: `https://t.me/${ctx.me.username}?startgroup=1` }]] } }); },
  async onGroup(ctx) {
    const m = ctx.update.message;
    if (!m) return;
    const cfg = await ctx.cfg();
    const del = () => ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: m.message_id });
    if (m.new_chat_members || m.left_chat_member) {
      await del();
      if (m.new_chat_members && cfg.welcome !== '') for (const u of m.new_chat_members) {
        if (u.is_bot) continue;
        const name = `<a href="tg://user?id=${u.id}">${esc(u.first_name)}</a>`;
        await say(ctx, (cfg.welcome ? esc(cfg.welcome) : 'Xush kelibsiz, {name}! 👋 Qoidalar: /rules').replace(/\{name\}/g, name));
      }
      return;
    }
    if (!ctx.from) return;
    const text = (m.text || m.caption || '').trim();
    const admin = await isAdmin(ctx, ctx.from.id);
    const cmd = text.split(/[\s@]/)[0].toLowerCase();
    if (cmd === '/rules') return say(ctx, esc(cfg.rules || 'Qoidalar hali yozilmagan. Admin /admin orqali qo‘shishi mumkin.'));
    if (admin && m.reply_to_message && ['/warn', '/mute', '/unmute', '/ban', '/unban'].includes(cmd)) {
      const target = m.reply_to_message.from;
      if (!target || target.is_bot || await isAdmin(ctx, target.id)) return say(ctx, 'Adminga nisbatan buyruq ishlamaydi.');
      const name = `<a href="tg://user?id=${target.id}">${esc(target.first_name)}</a>`;
      const until = Math.floor(Date.now() / 1000) + 3600;
      const muteP = { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false };
      const freeP = Object.fromEntries(Object.keys(muteP).map(k => [k, true]));
      await del();
      if (cmd === '/warn') {
        const n = await r('HINCRBY', ctx.k('warns:' + ctx.chatId), String(target.id), 1);
        if (n >= 3) {
          await r('HDEL', ctx.k('warns:' + ctx.chatId), String(target.id));
          await ctx.callSafe('restrictChatMember', { chat_id: ctx.chatId, user_id: target.id, permissions: muteP, until_date: until });
          return say(ctx, `🔇 ${name} 3 ta ogohlantirish oldi va 1 soatga jim qilindi.`);
        }
        return say(ctx, `⚠️ ${name}, ogohlantirish: ${n}/3`);
      }
      if (cmd === '/mute') { await ctx.callSafe('restrictChatMember', { chat_id: ctx.chatId, user_id: target.id, permissions: muteP, until_date: until }); return say(ctx, `🔇 ${name} 1 soatga jim qilindi.`); }
      if (cmd === '/unmute') { await ctx.callSafe('restrictChatMember', { chat_id: ctx.chatId, user_id: target.id, permissions: freeP }); return say(ctx, `🔊 ${name} endi yoza oladi.`); }
      if (cmd === '/ban') { await ctx.callSafe('banChatMember', { chat_id: ctx.chatId, user_id: target.id }); return say(ctx, `⛔ ${name} guruhdan chiqarildi.`); }
      if (cmd === '/unban') { await ctx.callSafe('unbanChatMember', { chat_id: ctx.chatId, user_id: target.id, only_if_banned: true }); return say(ctx, `✅ ${name} blokdan chiqarildi.`); }
    }
    if (admin) return;
    const words = String(cfg.words || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    const bad = words.some(w => text.toLowerCase().includes(w));
    const link = !cfg.allowLinks && (LINK.test(text) || (m.entities || m.caption_entities || []).some(e => ['url', 'text_link', 'mention'].includes(e.type)) || m.forward_origin?.type === 'channel');
    if (bad || link) {
      await del();
      return tempNotice(ctx, `🧹 <a href="tg://user?id=${ctx.from.id}">${esc(ctx.from.first_name)}</a>, ${bad ? 'odobsiz so‘zlar' : 'reklama/havolalar'} mumkin emas.`);
    }
  },
};

// ======================= FAQ menu =======================
export const faq = {
  id: 'faq',
  emoji: '📋',
  title: 'Savol-javob menyusi (FAQ)',
  desc: 'Tugmalardan iborat menyu: «Narxlar», «Manzil», «Yetkazib berish» kabi tugmani bosgan odam tayyor javobni (rasm bilan ham) oladi.',
  startText: 'Assalomu alaykum, {name}! 📋\nKerakli savolni pastdagi tugmalardan tanlang 👇',
  adminRows: () => [[btn('➕ Tugma qo‘shish', 't:add'), btn('🗑 Tugmalar', 't:list')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'add') { await ctx.setState('t:q'); await ctx.edit('Tugma nomini yozing (masalan: 💰 Narxlar):', kb([back])); return true; }
    if (action === 'list') {
      const all = await hgetallJ(ctx.k('faq'));
      await ctx.edit(Object.keys(all).length ? 'O‘chirish uchun bosing:' : 'Tugma yo‘q.', kb([...Object.entries(all).map(([id, f]) => [btn('🗑 ' + f.q, 't:del:' + id)]), back]));
      return true;
    }
    if (action === 'del') { await r('HDEL', ctx.k('faq'), arg); return this.onAdmin(ctx, 'list'); }
    return false;
  },
  async onAdminInput(ctx, st) {
    const m = ctx.update.message;
    if (st.step === 't:q') { if (!ctx.text) { await ctx.send('Tugma nomini yozing.'); return true; } await ctx.setState('t:a', { q: ctx.text.slice(0, 40) }); await ctx.send('Endi javobni yuboring (matn yoki izohli rasm):'); return true; }
    if (st.step === 't:a') {
      const photo = m.photo ? m.photo[m.photo.length - 1].file_id : null;
      const a = (m.caption || ctx.text || '').slice(0, 3500);
      if (!a && !photo) { await ctx.send('Javob yuboring.'); return true; }
      await r('HSET', ctx.k('faq'), uid(), JSON.stringify({ q: st.data.q, a, photo }));
      await ctx.clearState();
      await ctx.send('✅ Tugma qo‘shildi. /start bosib ko‘ring.', kb([[btn('➕ Yana', 't:add')], panelBtn]));
      return true;
    }
    return false;
  },
  async onMessage(ctx) {
    const all = Object.values(await hgetallJ(ctx.k('faq')));
    const keyboard = all.length ? { reply_markup: { keyboard: pairs(all.map(f => ({ text: f.q }))), resize_keyboard: true } } : {};
    const hit = all.find(f => f.q === ctx.text);
    if (!hit) return ctx.send(all.length ? 'Savolni tugmalardan tanlang 👇' : 'Menyu hali tayyor emas.', keyboard);
    if (hit.photo) return ctx.call('sendPhoto', { chat_id: ctx.chatId, photo: hit.photo, caption: hit.a.slice(0, 1024), ...keyboard });
    return ctx.send(esc(hit.a), keyboard);
  },
};
// Start message of FAQ must carry the dynamic keyboard.
faq.onStartExtra = async ctx => {
  const all = Object.values(await hgetallJ(ctx.k('faq')));
  return all.length ? { reply_markup: { keyboard: pairs(all.map(f => ({ text: f.q }))), resize_keyboard: true } } : null;
};

// ======================= electronic queue =======================
const Q_MENU = menu([['🎫 Navbat olish', '📊 Navbat holati']]);
export const navbat = {
  id: 'navbat',
  emoji: '🎫',
  title: 'Elektron navbat',
  desc: 'Mijoz bot orqali navbat raqamini oladi, oldida nechta odam borligini ko‘radi; siz «Keyingisi» bosganingizda bot uni chaqiradi.',
  startText: 'Salom, {name}! 🎫\nNavbatga yozilish uchun «🎫 Navbat olish» ni bosing.',
  menu: Q_MENU,
  adminRows: () => [[btn('▶️ Keyingisini chaqirish', 't:next')], [btn('📋 Navbatdagilar', 't:list'), btn('🔄 Navbatni yangilash', 't:reset')]],
  async onAdmin(ctx, action) {
    const k = ctx.k('q:' + today());
    if (action === 'next') {
      const cur = Number((await r('HGET', k, 'cur')) || 0) + 1;
      const last = Number((await r('HGET', k, 'last')) || 0);
      if (cur > last) { await ctx.answer('Navbatda hech kim yo‘q', true); return true; }
      await r('HSET', k, 'cur', cur);
      const user = await r('HGET', k, 'n' + cur);
      if (user) await ctx.callSafe('sendMessage', { chat_id: user, text: `🔔 Sizning navbatingiz keldi! Raqam: ${cur}` });
      const next = await r('HGET', k, 'n' + (cur + 1));
      if (next) await ctx.callSafe('sendMessage', { chat_id: next, text: '⏳ Tayyorlaning — keyingi navbat sizniki!' });
      await ctx.edit(`▶️ Chaqirildi: <b>№${cur}</b>\nNavbatda qoldi: ${last - cur}`, kb([[btn('▶️ Keyingisi', 't:next')], back]));
      return true;
    }
    if (action === 'list') {
      const cur = Number((await r('HGET', k, 'cur')) || 0), last = Number((await r('HGET', k, 'last')) || 0);
      await ctx.answer(`Hozirgi: ${cur}\nOxirgi berilgan: ${last}\nKutayotganlar: ${Math.max(0, last - cur)}`, true);
      return true;
    }
    if (action === 'reset') { await r('DEL', k); await ctx.answer('Navbat 0 dan boshlandi', true); return true; }
    return false;
  },
  async onMessage(ctx) {
    const k = ctx.k('q:' + today());
    const cur = Number((await r('HGET', k, 'cur')) || 0);
    if (ctx.text === '🎫 Navbat olish') {
      const mine = Number((await r('HGET', k, 'u' + ctx.uid)) || 0);
      if (mine > cur) return ctx.send(`Sizda allaqachon navbat bor: <b>№${mine}</b>\nOldingizda: ${mine - cur - 1} kishi`);
      const n = await r('HINCRBY', k, 'last', 1);
      await r('HSET', k, 'n' + n, ctx.uid, 'u' + ctx.uid, n);
      await r('EXPIRE', k, 2 * 86400);
      await toOwner(ctx, `🎫 Yangi navbat №${n} — ${who(ctx)}`);
      return ctx.send(`✅ Navbat raqamingiz: <b>№${n}</b>\nOldingizda: ${n - cur - 1} kishi\n\nNavbatingiz kelganda xabar beraman 🔔`);
    }
    if (ctx.text === '📊 Navbat holati') {
      const last = Number((await r('HGET', k, 'last')) || 0), mine = Number((await r('HGET', k, 'u' + ctx.uid)) || 0);
      return ctx.send(`📊 Hozir: <b>№${cur}</b>\nKutayotganlar: ${Math.max(0, last - cur)}${mine > cur ? `\nSizning raqamingiz: №${mine}` : ''}`);
    }
    return ctx.send('Tugmalardan foydalaning 👇', Q_MENU);
  },
};

// ======================= channel suggestions =======================
export const taklif = {
  id: 'taklif',
  emoji: '📮',
  title: 'Kanalga post taklif qilish',
  desc: 'Obunachilar post (rasm, video, matn) yuboradi, siz bir tugma bilan tasdiqlaysiz — post kanalingizga chiqadi, muallifga xabar boradi.',
  startText: 'Salom, {name}! 📮\nKanalga chiqarmoqchi bo‘lgan postingizni yuboring — admin ko‘rib chiqadi.',
  adminRows: () => [[btn('📢 Kanalni ulash', 't:chan'), btn('✍️ Imzo qo‘shish', 't:sign')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'chan') { await ctx.setState('t:chan'); await ctx.edit('Kanal @username ni yuboring (botni kanalga admin qiling):', kb([back])); return true; }
    if (action === 'sign') { const cfg = await ctx.cfg(); await ctx.saveCfg({ sign: !cfg.sign }); await ctx.answer(cfg.sign ? 'Muallif imzosi o‘chirildi' : 'Postga muallif imzosi qo‘shiladi', true); return true; }
    if (action === 'ok' || action === 'no') {
      const [user, mid] = arg.split('.');
      const cfg = await ctx.cfg();
      if (action === 'ok') {
        if (!cfg.channel) { await ctx.answer('Avval /admin → Kanalni ulash', true); return true; }
        const res = await ctx.call('copyMessage', { chat_id: cfg.channel, from_chat_id: user, message_id: Number(mid) }).catch(e => ({ error: e.message }));
        if (res?.error) { await ctx.answer('Kanalga yuborilmadi: ' + res.error, true); return true; }
        if (cfg.sign) await ctx.callSafe('sendMessage', { chat_id: cfg.channel, text: '✍️ Muallif: obunachimiz', reply_to_message_id: res.message_id });
      }
      await ctx.callSafe('sendMessage', { chat_id: user, text: action === 'ok' ? '🎉 Postingiz kanalga joylandi!' : '😔 Postingiz bu safar qabul qilinmadi.' });
      await ctx.callSafe('editMessageReplyMarkup', { chat_id: ctx.chatId, message_id: ctx.msg.message_id, reply_markup: { inline_keyboard: [[btn(action === 'ok' ? '✅ Joylandi' : '❌ Rad etildi', 't:noop')]] } });
      await ctx.answer();
      return true;
    }
    if (action === 'noop') { await ctx.answer(); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:chan') return false;
    const ch = '@' + ctx.text.replace(/^(https?:\/\/)?(t\.me\/)?@?/, '').trim();
    const me = await ctx.callSafe('getChatMember', { chat_id: ch, user_id: ctx.me.id });
    if (me?.status !== 'administrator') { await ctx.send(`Avval @${esc(ctx.me.username)} ni ${esc(ch)} kanaliga admin qiling.`); return true; }
    await ctx.saveCfg({ channel: ch });
    await ctx.clearState();
    await ctx.send(`✅ Kanal ulandi: ${esc(ch)}`, kb([panelBtn]));
    return true;
  },
  async onMessage(ctx) {
    if (ctx.isOwner) return ctx.send('ℹ️ Obunachilar shu botga post yuboradi, ular sizga keladi. Sozlash: /admin');
    const m = ctx.update.message;
    const day = ctx.k('tk:' + ctx.uid + ':' + today());
    if (Number(await r('INCR', day)) > 10) return ctx.send('Bugun yetarlicha post yubordingiz, ertaga yana kuting 🙂');
    await r('EXPIRE', day, 86400);
    await toOwner(ctx, `📮 Yangi taklif — ${who(ctx)}`);
    await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id,
      reply_markup: { inline_keyboard: [[btn('✅ Kanalga joylash', `t:ok:${ctx.uid}.${m.message_id}`), btn('❌ Rad etish', `t:no:${ctx.uid}.${m.message_id}`)]] } }).catch(() => {});
    return ctx.send('✅ Postingiz adminga yuborildi. Tasdiqlansa — xabar beraman!');
  },
};

// ======================= ratings =======================
const RATE_MENU = menu([['⭐ Baho berish', '📊 Reyting']]);
export const baho = {
  id: 'baho',
  emoji: '⭐',
  title: 'Baho va fikr-mulohaza',
  desc: 'Mijoz 1–5 yulduz bilan baholaydi va izoh qoldiradi; har bir fikr sizga keladi, o‘rtacha reyting hisoblanadi.',
  startText: 'Salom, {name}! ⭐\nXizmatimizni baholang — fikringiz biz uchun muhim!',
  menu: RATE_MENU,
  adminRows: () => [[btn('📊 Statistika', 't:stat'), btn('🧹 Tozalash', 't:clear')]],
  async onAdmin(ctx, action) {
    if (action === 'stat') {
      const all = Object.values(await hgetallJ(ctx.k('rates'))).map(Number);
      const avg = all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(1) : '—';
      const dist = [5, 4, 3, 2, 1].map(s => `${'⭐'.repeat(s)} — ${all.filter(x => x === s).length}`).join('\n');
      await ctx.edit(`📊 <b>O‘rtacha baho: ${avg}</b> (${all.length} ta)\n\n${dist}`, kb([back]));
      return true;
    }
    if (action === 'clear') { await r('DEL', ctx.k('rates')); await ctx.answer('Tozalandi', true); return true; }
    return false;
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    if (st?.step === 'u:comment') {
      await ctx.clearState();
      const stars = '⭐'.repeat(st.data.s);
      await toOwner(ctx, `${stars} <b>Yangi baho: ${st.data.s}/5</b>\n👤 ${who(ctx)}\n💬 ${esc(ctx.text === '-' ? '(izohsiz)' : ctx.text || '(izohsiz)')}`);
      return ctx.send('🙏 Rahmat! Fikringiz qabul qilindi.', RATE_MENU);
    }
    if (ctx.text === '⭐ Baho berish') return ctx.send('Xizmatimizni baholang:', kb([[1, 2, 3, 4, 5].map(s => btn(s + ' ⭐', 'u:s:' + s))]));
    if (ctx.text === '📊 Reyting') {
      const all = Object.values(await hgetallJ(ctx.k('rates'))).map(Number);
      if (!all.length) return ctx.send('Hali baho yo‘q. Birinchi bo‘ling!');
      const avg = all.reduce((a, b) => a + b, 0) / all.length;
      return ctx.send(`⭐ <b>${avg.toFixed(1)} / 5</b>\n${'⭐'.repeat(Math.round(avg))}\n\n${all.length} ta baho asosida`);
    }
    return ctx.send('Tugmalardan foydalaning 👇', RATE_MENU);
  },
  async onCallback(ctx, action, arg) {
    if (action !== 's') return false;
    const s = Math.max(1, Math.min(5, Number(arg)));
    await r('HSET', ctx.k('rates'), ctx.uid, s);
    await ctx.setState('u:comment', { s });
    await ctx.edit(`Bahongiz: ${'⭐'.repeat(s)}\n\n💬 Qisqa izoh yozing (yoki «-»):`);
    return true;
  },
};

// ======================= taxi / delivery order =======================
export const taxi = {
  id: 'taxi',
  emoji: '🚕',
  title: 'Taksi / yetkazib berish buyurtmasi',
  desc: 'Mijoz lokatsiya, manzil va telefon yuboradi; buyurtma haydovchilar guruhiga (yoki sizga) tushadi, kim «Qabul qildim» bossa — mijozga xabar boradi.',
  startText: 'Salom, {name}! 🚕\nBuyurtma berish uchun «🚕 Buyurtma berish» ni bosing.',
  menu: menu([['🚕 Buyurtma berish']]),
  adminRows: () => [[btn('👥 Haydovchilar guruhini ulash', 't:grp')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'grp') { await ctx.setState('t:grp'); await ctx.edit('Botni haydovchilar guruhiga qo‘shing, guruhda /id yozing va chiqqan raqamni shu yerga yuboring. (Bo‘sh qolsa, buyurtmalar sizga keladi.)', kb([back])); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:grp') return false;
    const id = ctx.text.trim();
    if (!/^-\d+$/.test(id)) { await ctx.send('Guruh ID si «-100…» ko‘rinishida bo‘ladi.'); return true; }
    await ctx.saveCfg({ group: id });
    await ctx.clearState();
    await ctx.send('✅ Buyurtmalar endi shu guruhga tushadi.', kb([panelBtn]));
    return true;
  },
  async onGroup(ctx) {
    if ((ctx.text || '').split('@')[0] === '/id') await ctx.callSafe('sendMessage', { chat_id: ctx.chatId, text: `Guruh ID: ${ctx.chatId}` });
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    const m = ctx.update.message;
    if (ctx.text === '🚕 Buyurtma berish') {
      await ctx.setState('u:from');
      return ctx.send('📍 Qayerdan? Lokatsiyangizni yuboring yoki manzilni yozing:', { reply_markup: { keyboard: [[{ text: '📍 Lokatsiyani yuborish', request_location: true }]], resize_keyboard: true, one_time_keyboard: true } });
    }
    if (st?.step === 'u:from') {
      const from = m.location ? `https://maps.google.com/?q=${m.location.latitude},${m.location.longitude}` : ctx.text;
      if (!from) return ctx.send('Manzil yoki lokatsiya yuboring.');
      await ctx.setState('u:to', { from });
      return ctx.send('🏁 Qayerga?', { reply_markup: { remove_keyboard: true } });
    }
    if (st?.step === 'u:to') {
      if (!ctx.text) return ctx.send('Manzilni yozing.');
      await ctx.setState('u:tel', { ...st.data, to: ctx.text.slice(0, 200) });
      return ctx.send('📞 Telefon raqamingiz:', { reply_markup: { keyboard: [[{ text: '📞 Raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } });
    }
    if (st?.step === 'u:tel') {
      const tel = m.contact?.phone_number || ctx.text;
      if (!tel) return ctx.send('Telefon raqam yuboring.');
      await ctx.clearState();
      const cfg = await ctx.cfg();
      const no = await r('INCR', ctx.k('orderno'));
      await setJ(ctx.k('ord:' + no), { user: ctx.uid, taken: null }, 86400);
      await ctx.call('sendMessage', { chat_id: cfg.group || ctx.ownerId, parse_mode: 'HTML',
        text: `🚕 <b>Buyurtma #${no}</b>\n📍 Qayerdan: ${esc(st.data.from)}\n🏁 Qayerga: ${esc(st.data.to)}\n📞 ${esc(tel)}\n👤 ${who(ctx)}`,
        reply_markup: { inline_keyboard: [[btn('✅ Qabul qildim', 'u:take:' + no)]] } }).catch(() => {});
      return ctx.send(`✅ Buyurtma #${no} qabul qilindi! Haydovchi topilishi bilan xabar beraman.`, this.menu);
    }
    return ctx.send('Tugmani bosing 👇', this.menu);
  },
  async onCallback(ctx, action, arg) {
    if (action !== 'take') return false;
    const o = await getJ(ctx.k('ord:' + arg));
    if (!o) { await ctx.answer('Buyurtma eskirgan', true); return true; }
    if (o.taken) { await ctx.answer('Bu buyurtmani boshqa haydovchi oldi', true); return true; }
    o.taken = ctx.uid;
    await setJ(ctx.k('ord:' + arg), o, 86400);
    const driver = ctx.from.username ? '@' + ctx.from.username : ctx.from.first_name;
    await ctx.callSafe('sendMessage', { chat_id: o.user, text: `🚕 Buyurtma #${arg}: haydovchi topildi — ${driver}. Tez orada bog‘lanadi!` });
    await ctx.callSafe('editMessageReplyMarkup', { chat_id: ctx.chatId, message_id: ctx.msg.message_id, reply_markup: { inline_keyboard: [[btn('✅ Oldi: ' + driver, 'u:noop:0')]] } });
    await ctx.answer('Buyurtma sizniki!');
    return true;
  },
};

// ======================= loyalty card =======================
const LEVELS = [[0, '🥉 Bronza'], [500, '🥈 Kumush'], [2000, '🥇 Oltin'], [5000, '💎 Platina']];
const level = p => [...LEVELS].reverse().find(([min]) => p >= min)[1];
export const bonus_karta = {
  id: 'bonus_karta',
  emoji: '💳',
  title: 'Bonus karta (loyalty)',
  desc: 'Har bir mijozda raqamli bonus karta; xariddan keyin siz ball qo‘shasiz, mijoz darajasini (Bronza→Platina) va balansini ko‘radi.',
  startText: 'Salom, {name}! 💳\nSizning bonus kartangiz tayyor — «💳 Kartam» ni bosing.',
  menu: menu([['💳 Kartam', '🏆 TOP mijozlar'], ['🎁 Bonuslar haqida']]),
  adminRows: () => [[btn('➕ Ball qo‘shish', 't:add'), btn('➖ Ball yechish', 't:sub')], [btn('🎁 Bonus shartlari', 't:set:about')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'add' || action === 'sub') {
      await ctx.setState('t:pts', { sign: action === 'add' ? 1 : -1 });
      await ctx.edit(`Karta raqami va ballni yozing, masalan: <code>4821 150</code>\n(karta raqamini mijoz «💳 Kartam» da ko‘radi)`, kb([back]));
      return true;
    }
    return textSettings({ about: ['', 'Bonus shartlari (masalan: har 10 000 so‘m = 100 ball, 1000 ball = 10% chegirma):'] }).onAdmin(ctx, action, arg);
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:pts') {
      const [card, pts] = ctx.text.split(/\s+/);
      const user = await r('HGET', ctx.k('cards'), card);
      if (!user || !Number(pts)) { await ctx.send('Karta topilmadi yoki ball noto‘g‘ri. Masalan: <code>4821 150</code>'); return true; }
      const total = Number(await r('ZINCRBY', ctx.k('pts'), st.data.sign * Number(pts), user));
      await ctx.callSafe('sendMessage', { chat_id: user, text: `${st.data.sign > 0 ? '➕' : '➖'} ${pts} ball. Balans: ${total} · ${level(total)}` });
      await ctx.send(`✅ Karta ${card}: ${total} ball (${level(total)})`, kb([[btn('➕ Yana', 't:add')], panelBtn]));
      return true;
    }
    return textSettings({ about: ['', ''] }).onAdminInput(ctx, st);
  },
  async onMessage(ctx) {
    if (ctx.text === '💳 Kartam') {
      let card = await r('HGET', ctx.k('cardOf'), ctx.uid);
      if (!card) { card = String(1000 + Number(await r('INCR', ctx.k('cardno')))); await r('HSET', ctx.k('cardOf'), ctx.uid, card); await r('HSET', ctx.k('cards'), card, ctx.uid); }
      const p = Number((await r('ZSCORE', ctx.k('pts'), ctx.uid)) || 0);
      const next = LEVELS.find(([min]) => min > p);
      return ctx.send(`💳 <b>Bonus karta № ${card}</b>\n\n💰 Balans: <b>${p}</b> ball\n🏅 Daraja: ${level(p)}${next ? `\n⬆️ Keyingi darajagacha: ${next[0] - p} ball` : ''}\n\nXarid paytida karta raqamini ayting 😉`);
    }
    if (ctx.text === '🏆 TOP mijozlar') return topList(ctx, 'pts', 'TOP mijozlar', ' ball');
    if (ctx.text === '🎁 Bonuslar haqida') { const cfg = await ctx.cfg(); return ctx.send(esc(cfg.about || 'Shartlar tez orada e’lon qilinadi.')); }
    return ctx.send('Tugmalardan foydalaning 👇', this.menu);
  },
};

// ======================= business card =======================
const VIZ = textSettings({
  about: ['ℹ️ Biz haqimizda', 'Kompaniya / xizmat haqida matn:'],
  phone: ['📞 Telefon', 'Telefon raqam(lar):'],
  hours: ['🕘 Ish vaqti', 'Ish vaqti, masalan: Du–Sha 9:00–19:00'],
  links: ['🌐 Havolalar', 'Har qatorga «Nom - havola», masalan:\nInstagram - https://instagram.com/...'],
});
export const vizitka = {
  id: 'vizitka',
  emoji: '📇',
  title: 'Biznes vizitka',
  desc: 'Biznesingizning raqamli vizitkasi: biz haqimizda, telefon, xaritada manzil, ish vaqti va ijtimoiy tarmoqlar tugmalari.',
  startText: 'Assalomu alaykum, {name}! 📇\nBiz haqimizda bilish uchun tugmalardan foydalaning 👇',
  menu: menu([['ℹ️ Biz haqimizda', '📞 Aloqa'], ['📍 Manzil', '🕘 Ish vaqti'], ['🌐 Ijtimoiy tarmoqlar']]),
  adminRows: () => [...pairs(VIZ.rows), [btn('📍 Manzil (lokatsiya)', 't:loc')]],
  async onAdmin(ctx, action, arg) {
    if (await VIZ.onAdmin(ctx, action, arg)) return true;
    if (action === 'loc') { await ctx.setState('t:loc'); await ctx.edit('📎 → Lokatsiya orqali manzilingizni yuboring (yoki manzilni matn bilan yozing):', kb([back])); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:loc') {
      const l = ctx.update.message.location;
      await ctx.saveCfg(l ? { lat: l.latitude, lon: l.longitude } : { address: ctx.text.slice(0, 300) });
      await ctx.clearState();
      await ctx.send('✅ Manzil saqlandi.', kb([panelBtn]));
      return true;
    }
    return VIZ.onAdminInput(ctx, st);
  },
  async onMessage(ctx) {
    const cfg = await ctx.cfg();
    const none = 'Hali qo‘shilmagan.';
    switch (ctx.text) {
      case 'ℹ️ Biz haqimizda': return ctx.send(esc(cfg.about || none));
      case '📞 Aloqa': return ctx.send('📞 ' + esc(cfg.phone || none));
      case '🕘 Ish vaqti': return ctx.send('🕘 ' + esc(cfg.hours || none));
      case '📍 Manzil':
        if (cfg.lat) return ctx.call('sendLocation', { chat_id: ctx.chatId, latitude: cfg.lat, longitude: cfg.lon });
        return ctx.send('📍 ' + esc(cfg.address || none));
      case '🌐 Ijtimoiy tarmoqlar': {
        const links = String(cfg.links || '').split('\n').map(l => l.split(/\s+-\s+/)).filter(([n, u]) => n && /^https?:\/\//.test(u || ''));
        return links.length ? ctx.send('🌐 Bizni kuzatib boring:', kb(links.map(([n, u]) => [{ text: n.slice(0, 40), url: u.trim() }]))) : ctx.send(none);
      }
      default: return ctx.send('Tugmalardan foydalaning 👇', this.menu);
    }
  },
};

// ======================= birthdays =======================
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const tugilgan = {
  id: 'tugilgan',
  emoji: '🎂',
  title: 'Tug‘ilgan kunlar',
  desc: 'Jamoa, sinf yoki guruh a’zolari tug‘ilgan kunini yozib qo‘yadi; bot bugungi va yaqin 30 kundagi tug‘ilgan kunlarni ko‘rsatadi, tabrik yuborishga yordam beradi.',
  startText: 'Salom, {name}! 🎂\nTug‘ilgan kuningizni yozib qo‘ying — jamoangiz sizni unutmaydi!',
  menu: menu([['🎂 Tug‘ilgan kunimni yozish'], ['📅 Bugun', '🗓 Yaqin kunlar']]),
  adminRows: () => [[btn('📋 Hammasi', 't:all')]],
  async onAdmin(ctx, action) {
    if (action !== 'all') return false;
    const all = Object.values(await hgetallJ(ctx.k('bd'))).sort((a, b) => a.md.localeCompare(b.md));
    await ctx.edit('🎂 <b>Ro‘yxat</b>\n\n' + (all.map(x => `${x.d} ${MONTHS[x.m - 1]} — ${esc(x.n)}`).join('\n') || 'Bo‘sh'), kb([back]));
    return true;
  },
  async onGroup(ctx) {
    if ((ctx.text || '').split('@')[0] === '/bugun') return listDays(ctx, 0, ctx.chatId);
    if ((ctx.text || '').split('@')[0] === '/yaqin') return listDays(ctx, 30, ctx.chatId);
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    if (st?.step === 'u:bd') {
      const m = /^(\d{1,2})[./-](\d{1,2})/.exec(ctx.text);
      if (!m || +m[1] > 31 || +m[2] > 12 || +m[1] < 1 || +m[2] < 1) return ctx.send('Sanani <b>kun.oy</b> ko‘rinishida yozing, masalan: <code>15.03</code>');
      const d = +m[1], mo = +m[2];
      await r('HSET', ctx.k('bd'), ctx.uid, JSON.stringify({ n: [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' '), u: ctx.from.username || '', d, m: mo, md: `${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` }));
      await ctx.clearState();
      return ctx.send(`✅ Saqlandi: ${d} ${MONTHS[mo - 1]} 🎂`, this.menu);
    }
    if (ctx.text === '🎂 Tug‘ilgan kunimni yozish') { await ctx.setState('u:bd'); return ctx.send('Tug‘ilgan kuningiz (kun.oy), masalan: <code>15.03</code>'); }
    if (ctx.text === '📅 Bugun') return listDays(ctx, 0);
    if (ctx.text === '🗓 Yaqin kunlar') return listDays(ctx, 30);
    return ctx.send('Tugmalardan foydalaning 👇', this.menu);
  },
};
async function listDays(ctx, span, chat = ctx.chatId) {
  const all = Object.values(await hgetallJ(ctx.k('bd')));
  const out = [];
  for (let i = 0; i <= span; i++) {
    const d = new Date(nowT().getTime() + i * 86400e3);
    const md = d.toISOString().slice(5, 10);
    for (const x of all.filter(x => x.md === md)) out.push(`${i === 0 ? '🎉 Bugun' : `📅 ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`} — ${esc(x.n)}${x.u ? ' @' + esc(x.u) : ''}`);
  }
  const text = out.length ? (span ? '🗓 <b>Yaqin 30 kunda</b>\n\n' : '🎂 <b>Bugun tug‘ilganlar</b>\n\n') + out.join('\n') + (span ? '' : '\n\nTabriklashni unutmang! 🎁')
    : span ? 'Yaqin 30 kunda tug‘ilgan kun yo‘q.' : 'Bugun hech kimning tug‘ilgan kuni emas.';
  return ctx.call('sendMessage', { chat_id: chat, text, parse_mode: 'HTML' }).catch(() => null);
}

export { userLabel };
