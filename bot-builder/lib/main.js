// The builder bot itself: users create bots here; ADMIN_ID gets the super admin panel.
import { r, pipe, getJ, setJ } from './db.js';
import { tg, encrypt, decrypt, hookSecret, maskToken, esc, looksLikeToken, sendFile } from './tg.js';
import { Ctx, kb, btn, urlBtn, replyKb, touchUser, checkSubscription, userLabel, stats, extractPremium, plain } from './core.js';
import { adminHome, adminCallback, adminInput, startText } from './admin.js';
import { TEMPLATES, byId } from './templates/index.js';

export const MAX_BOTS = 5;
const MENU = replyKb([['➕ Bot yaratish', '🤖 Botlarim'], ['⭐ Fikr qoldirish', '💝 Qo‘llab-quvvatlash'], ['🆘 Yordam']]);
const MENU_WORDS = ['Bot yaratish', 'Botlarim', 'Fikr qoldirish', 'Qo‘llab-quvvatlash', 'Yordam'];
const support = cfg => (cfg.support || process.env.SUPPORT_USERNAME || 'Diyorbek_Qsv').replace(/^@/, '');

export async function handleMain(update, base) {
  const token = process.env.MAIN_BOT_TOKEN;
  let cfg = await getJ('b:main:cfg', {});
  if (!cfg.username || !cfg.botId || cfg.base !== base) {
    const me = await tg(token, 'getMe');
    cfg = { ...cfg, username: me.username, botId: me.id, base };
    await setJ('b:main:cfg', cfg);
  }
  const ctx = new Ctx({ token, scope: 'main', update, me: { id: cfg.botId, username: cfg.username } });
  if (!ctx.from || (!ctx.isPrivate && !ctx.cb)) return;
  ctx.base = base;
  ctx.pemoji = cfg.pemoji || null;

  if (!ctx.isOwner && await r('SISMEMBER', 'blocked', ctx.uid)) {
    if (!ctx.cb) await ctx.send('⛔ Siz bloklangansiz. Savol bo‘lsa: @' + support(cfg));
    return;
  }

  const home = () => adminHome(ctx, superRows(cfg));

  if (ctx.cb) {
    const [kind, action, ...rest] = (ctx.cb.data || '').split(':');
    const arg = rest.join(':');
    if (kind === 's' && action === 'check') {
      if (await checkSubscription(ctx, { quiet: true })) {
        await ctx.answer('✅ Rahmat!');
        await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: ctx.msg.message_id });
        await welcome(ctx, cfg);
      } else await ctx.answer('Hali hamma kanallarga obuna bo‘lmadingiz', true);
      return;
    }
    if (kind === 'a') {
      if (!ctx.isOwner) return ctx.answer('Faqat admin uchun', true);
      if (!(await adminCallback(ctx, action, arg, home))) await superCallback(ctx, action, arg, home);
      return ctx.answer();
    }
    if (kind === 'm') {
      if (!(await checkSubscription(ctx))) return ctx.answer();
      await userCallback(ctx, action, arg);
      return ctx.answer();
    }
    return ctx.answer();
  }

  const isNew = await touchUser(ctx);
  if (isNew && !ctx.isOwner && process.env.ADMIN_ID && cfg.notifyNew !== false) {
    await ctx.callSafe('sendMessage', {
      chat_id: process.env.ADMIN_ID, parse_mode: 'HTML',
      text: `🆕 Yangi foydalanuvchi: ${userLabel(ctx.uid, { n: ctx.from.first_name, u: ctx.from.username })}`,
    });
  }

  if (ctx.text === '/admin' && ctx.isOwner) { await ctx.clearState(); return home(); }
  if (ctx.text.startsWith('/start')) {
    await ctx.clearState();
    if (!(await checkSubscription(ctx))) return;
    return welcome(ctx, cfg);
  }

  const st = await ctx.state();
  if (ctx.isOwner && st?.step?.startsWith('a:')) {
    if (await adminInput(ctx, st, () => home())) return;
    if (await superInput(ctx, st, () => home())) return;
  }
  if (!(await checkSubscription(ctx))) return;

  if (looksLikeToken(ctx.text)) return createBot(ctx, st?.step === 'm:token' ? st.data.tpl : null);
  if (st?.step === 'm:token') return ctx.send('Bu token emas. @BotFather bergan tokenni to‘liq nusxalab yuboring.');
  if (st?.step === 'm:review' && !MENU_WORDS.includes(plain(ctx.text))) {
    if (!ctx.text) return ctx.send('Fikringizni matn ko‘rinishida yozing ✍️');
    return submitReview(ctx, cfg, st.data.stars, ctx.text);
  }

  switch (plain(ctx.text)) {
    case 'Bot yaratish': return templateList(ctx, 0);
    case 'Botlarim': return myBots(ctx);
    case 'Qo‘llab-quvvatlash': return donate(ctx, cfg);
    case 'Fikr qoldirish': return reviewStart(ctx);
    case 'Yordam': return help(ctx, cfg);
    default: return ctx.send('Quyidagi tugmalardan foydalaning 👇', MENU);
  }
}

async function welcome(ctx, cfg) {
  const fallback = 'Assalomu alaykum, {name}! 🤖\n\nBu bot orqali <b>bepul</b> va <b>dasturlashsiz</b> o‘z Telegram botingizni ' +
    '1 daqiqada yaratasiz: do‘kon, kino, anketa, test, konkurs va boshqalar.\n\n«➕ Bot yaratish» ni bosing 👇';
  let text = startText(cfg, ctx, fallback);
  if (ctx.isOwner) text += '\n\n👑 Admin panel: /admin';
  return ctx.send(text, MENU);
}

// ---------- user side ----------
const PAGE = 7;
async function templateList(ctx, page) {
  const slice = TEMPLATES.slice(page * PAGE, page * PAGE + PAGE);
  const nav = [];
  if (page > 0) nav.push(btn('⬅️', 'm:tpls:' + (page - 1)));
  if ((page + 1) * PAGE < TEMPLATES.length) nav.push(btn('➡️', 'm:tpls:' + (page + 1)));
  return ctx.edit('🧩 <b>Shablonni tanlang</b>\n\n' + slice.map(t => `${t.emoji} <b>${esc(t.title)}</b> — ${esc(t.desc)}`).join('\n\n'), kb([
    ...slice.map(t => [btn(`${t.emoji} ${t.title}`, 'm:tpl:' + t.id)]),
    ...(nav.length ? [nav] : []),
  ]));
}

const TOKEN_HELP = '🔑 Endi bot tokenini yuboring:\n\n' +
  '1. @BotFather ga kiring va <code>/newbot</code> yozing\n2. Botga nom va @username bering\n' +
  '3. BotFather bergan tokenni (<code>123456789:AA...</code>) nusxalab shu yerga yuboring.\n\n' +
  '🔒 Token serverda shifrlangan holda saqlanadi, xabaringiz chatdan o‘chiriladi.';

async function userCallback(ctx, action, arg) {
  if (action === 'tpls') return templateList(ctx, Number(arg) || 0);
  if (action === 'tpl') {
    const t = byId[arg];
    if (!t) return;
    await ctx.setState('m:token', { tpl: t.id });
    return ctx.edit(`${t.emoji} <b>${esc(t.title)}</b>\n${esc(t.desc)}\n\n${TOKEN_HELP}`, kb([
      [urlBtn('🤖 @BotFather ni ochish', 'https://t.me/BotFather')], [btn('⬅️ Boshqa shablon', 'm:tpls:0')]]));
  }
  if (action === 'rate') {
    const stars = Math.min(5, Math.max(1, Number(arg) || 5));
    await ctx.setState('m:review', { stars });
    return ctx.edit(`${'⭐'.repeat(stars)}\n\n✍️ Endi fikringizni yozing (nima yoqdi, nima yetishmayapti):`, kb([[btn('⏭ Izohsiz yuborish', 'm:revskip')]]));
  }
  if (action === 'revskip') {
    const st = await ctx.state();
    if (st?.step !== 'm:review') return;
    return submitReview(ctx, await ctx.cfg(), st.data.stars, '');
  }
  if (action === 'my') return botCard(ctx, arg);
  if (action === 'mylist') return myBots(ctx);
  const bot = await ownedBot(ctx, arg);
  if (!bot) return;
  if (action === 'pause') {
    bot.paused = !bot.paused;
    await setJ('bot:' + bot.id, bot);
    return botCard(ctx, bot.id);
  }
  if (action === 'tpl2') {
    return ctx.edit('Yangi shablonni tanlang (bot ma’lumotlari saqlanadi):', kb([
      ...TEMPLATES.map(t => [btn(`${t.emoji} ${t.title}`, `m:settpl:${bot.id}.${t.id}`)]), [btn('⬅️ Orqaga', 'm:my:' + bot.id)]]));
  }
  if (action === 'del') {
    return ctx.edit(`🗑 @${esc(bot.username)} ni o‘chirasizmi? Barcha ma’lumotlari ham o‘chadi.`, kb([
      [btn('✅ Ha, o‘chir', 'm:del2:' + bot.id), btn('❌ Yo‘q', 'm:my:' + bot.id)]]));
  }
  if (action === 'del2') {
    await deleteBot(bot);
    return ctx.edit(`🗑 @${esc(bot.username)} o‘chirildi.`);
  }
}

async function ownedBot(ctx, arg) {
  const id = String(arg).split('.')[0];
  const bot = await getJ('bot:' + id);
  if (!bot || (String(bot.owner) !== ctx.uid && !ctx.isOwner)) return null;
  if (String(arg).includes('.')) { // settpl
    const tplId = String(arg).split('.')[1];
    if (byId[tplId]) {
      bot.tpl = tplId;
      await setJ('bot:' + id, bot);
      await botCard(ctx, id);
      return null;
    }
  }
  return bot;
}

async function myBots(ctx) {
  const ids = (await r('SMEMBERS', `owner:${ctx.uid}:bots`)) || [];
  const bots = (await Promise.all(ids.map(id => getJ('bot:' + id)))).filter(Boolean);
  if (!bots.length) return ctx.edit('Sizda hali bot yo‘q. «➕ Bot yaratish» ni bosing.');
  return ctx.edit(`🤖 <b>Botlaringiz</b> (${bots.length}/${MAX_BOTS}):`, kb(bots.map(b =>
    [btn(`${b.blocked ? '⛔' : b.paused ? '⏸' : '✅'} @${b.username} — ${byId[b.tpl]?.title || b.tpl}`, 'm:my:' + b.id)])));
}

async function botCard(ctx, id) {
  const bot = await getJ('bot:' + id);
  if (!bot || (String(bot.owner) !== ctx.uid && !ctx.isOwner)) return;
  const users = await r('SCARD', `b:${id}:users`);
  const status = bot.blocked ? '⛔ Bloklangan' : bot.paused ? '⏸ To‘xtatilgan' : '✅ Ishlayapti';
  return ctx.edit(`🤖 <b>@${esc(bot.username)}</b>\n🧩 Shablon: ${esc(byId[bot.tpl]?.title || bot.tpl)}\n👥 Foydalanuvchilar: ${users}\n` +
    `📶 Holat: ${status}\n\n⚙️ Botni sozlash: botingizga kirib <b>/admin</b> yozing.\n🔑 Tokenni yangilash: yangi tokenni shu yerga yuboring.`, kb([
    [urlBtn('↗️ Botni ochish', `https://t.me/${bot.username}`)],
    [btn(bot.paused ? '▶️ Yoqish' : '⏸ To‘xtatish', 'm:pause:' + id), btn('🧩 Shablonni almashtirish', 'm:tpl2:' + id)],
    [btn('🗑 O‘chirish', 'm:del:' + id), btn('⬅️ Botlarim', 'm:mylist')],
  ]));
}

async function createBot(ctx, tplId) {
  const token = ctx.text.trim();
  await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: ctx.update.message.message_id });
  let me;
  try { me = await tg(token, 'getMe'); } catch {
    return ctx.send('❌ Token noto‘g‘ri yoki bekor qilingan. @BotFather dan yangisini olib yuboring.');
  }
  const id = String(me.id);
  if (Number(id) === Number(ctx.me.id)) return ctx.send('❌ Bu tokenni ishlatib bo‘lmaydi.');
  const existing = await getJ('bot:' + id);
  if (existing && String(existing.owner) !== ctx.uid) return ctx.send('❌ Bu bot boshqa foydalanuvchiga ulangan.');
  if (!existing) {
    if (!tplId) return ctx.send('Avval «➕ Bot yaratish» orqali shablonni tanlang, keyin tokenni yuboring.', MENU);
    const count = await r('SCARD', `owner:${ctx.uid}:bots`);
    if (count >= MAX_BOTS && !ctx.isOwner) return ctx.send(`❌ Bitta foydalanuvchi ko‘pi bilan ${MAX_BOTS} ta bot yarata oladi.`);
  }
  const url = `${ctx.base}/api/bot?id=${id}`;
  try {
    await tg(token, 'setWebhook', { url, secret_token: hookSecret(id), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
    await tg(token, 'setMyCommands', { commands: [{ command: 'start', description: 'Boshlash' }] }).catch(() => {});
  } catch (e) {
    return ctx.send('❌ Botni ulab bo‘lmadi: ' + esc(e.message));
  }
  const bot = {
    ...(existing || {}), id, username: me.username, name: me.first_name, owner: ctx.uid,
    ownerName: ctx.from.first_name, ownerUser: ctx.from.username || '', tpl: existing?.tpl || tplId,
    tok: encrypt(token), created: existing?.created || Date.now(), paused: false,
  };
  if (existing && tplId) bot.tpl = tplId;
  await setJ('bot:' + id, bot);
  await pipe([['SADD', 'bots', id], ['SADD', `owner:${ctx.uid}:bots`, id], ['INCR', 'b:main:botsday:' + new Date().toISOString().slice(0, 10)]]);
  await ctx.clearState();
  const tpl = byId[bot.tpl];
  if (!existing) await announceBot(ctx, bot, tpl);
  if (process.env.ADMIN_ID && !ctx.isOwner) {
    await ctx.callSafe('sendMessage', {
      chat_id: process.env.ADMIN_ID, parse_mode: 'HTML',
      text: `${existing ? '🔄 Token yangilandi' : '🆕 Yangi bot'}: @${esc(me.username)} (${esc(tpl?.title)})\n👤 ${userLabel(ctx.uid, { n: ctx.from.first_name, u: ctx.from.username })}`,
    });
  }
  return ctx.send(`✅ <b>${existing ? 'Token yangilandi' : 'Botingiz tayyor!'}</b>\n\n🤖 @${esc(me.username)}\n🧩 ${esc(tpl?.title)}\n\n` +
    `Botingizga kirib <b>/start</b>, so‘ng <b>/admin</b> yozing — u yerdan sozlaysiz.`, kb([[urlBtn('↗️ Botni ochish', `https://t.me/${me.username}`)]]));
}

export async function deleteBot(bot) {
  try { await tg(decrypt(bot.tok), 'deleteWebhook', {}); } catch { /* token may be revoked */ }
  await pipe([['SREM', 'bots', bot.id], ['SREM', `owner:${bot.owner}:bots`, bot.id], ['DEL', 'bot:' + bot.id],
    ['DEL', `b:${bot.id}:users`], ['DEL', `b:${bot.id}:info`], ['DEL', `b:${bot.id}:cfg`]]);
}

async function donate(ctx, cfg) {
  const d = cfg.donate || {};
  if (!d.on || !d.card) return ctx.send(`💝 Loyihani qo‘llab-quvvatlash bo‘yicha: @${support(cfg)}`);
  return ctx.send('💝 <b>Loyihani qo‘llab-quvvatlash</b>\n\nBot bepul va shunday qoladi. Xohlasangiz, rivojlanishiga hissa qo‘shishingiz mumkin — bu majburiy emas 🙏\n\n' +
    `💳 <code>${esc(d.card)}</code>\n👤 ${esc(d.name || '')}\n\nSavol bo‘lsa: @${support(cfg)}`);
}

function help(ctx, cfg) {
  return ctx.send('🆘 <b>Yordam</b>\n\n1. «➕ Bot yaratish» → shablon tanlang\n2. @BotFather da bot oching va tokenni yuboring\n' +
    '3. Botingizga kirib <b>/admin</b> — sozlamalar, hammaga xabar, majburiy obuna\n\n' +
    '📜 Qoidalar: firibgarlik, spam, ruxsatsiz kontent (kino/musiqa qaroqchiligi) va noqonuniy narsalar uchun botlar bloklanadi.\n' +
    `🔒 Tokenlar serverda shifrlangan holda saqlanadi.\n\n👤 Murojaat: @${support(cfg)}`);
}

// ---------- super admin ----------
function superRows(cfg) {
  return [
    [btn('🤖 Botlar', 'a:bots:0'), btn('👥 Foydalanuvchilar', 'a:users')],
    [btn('💝 Donat', 'a:don'), btn('🚫 Bloklash', 'a:block')],
    [btn(cfg.footer === false ? '🏷 Reklama yozuvi: o‘chiq' : '🏷 Reklama yozuvi: yoqiq', 'a:footer'), btn('🆘 Yordam @username', 'a:sup')],
    [btn('📁 Botlar CSV', 'a:csvbots'), btn('📁 Foydalanuvchilar CSV', 'a:csvusers')],
    [btn('📣 Kanal' + (cfg.chan ? ' ✅' : ''), 'a:chan'), btn('⭐ Fikrlar', 'a:revs')],
    [btn('✨ Premium emoji', 'a:pemoji')],
  ];
}

const back = [btn('⬅️ Orqaga', 'a:home')];

async function superCallback(ctx, action, arg, home) {
  const cfg = await ctx.cfg();
  switch (action) {
    case 'bots': {
      const page = Number(arg) || 0;
      const ids = ((await r('SMEMBERS', 'bots')) || []).sort((a, b) => Number(b) - Number(a));
      const slice = ids.slice(page * 10, page * 10 + 10);
      const bots = (await Promise.all(slice.map(id => getJ('bot:' + id)))).filter(Boolean);
      const counts = await pipe(bots.map(b => ['SCARD', `b:${b.id}:users`]));
      const nav = [];
      if (page > 0) nav.push(btn('⬅️', 'a:bots:' + (page - 1)));
      if ((page + 1) * 10 < ids.length) nav.push(btn('➡️', 'a:bots:' + (page + 1)));
      return ctx.edit(`🤖 <b>Botlar</b>: ${ids.length} ta (sahifa ${page + 1})`, kb([
        ...bots.map((b, i) => [btn(`${b.blocked ? '⛔' : b.paused ? '⏸' : '✅'} @${b.username} · ${byId[b.tpl]?.emoji || ''} · 👥${counts[i] || 0}`, 'a:bot:' + b.id)]),
        ...(nav.length ? [nav] : []), back]));
    }
    case 'bot': {
      const b = await getJ('bot:' + arg);
      if (!b) return ctx.answer('Topilmadi');
      const users = await r('SCARD', `b:${b.id}:users`);
      return ctx.edit(`🤖 <b>@${esc(b.username)}</b> (${esc(b.name)})\n🆔 <code>${b.id}</code>\n🧩 ${esc(byId[b.tpl]?.title || b.tpl)}\n` +
        `👤 Egasi: ${userLabel(b.owner, { n: b.ownerName, u: b.ownerUser })} <code>${b.owner}</code>\n👥 Foydalanuvchilar: ${users}\n` +
        `📅 ${new Date(b.created).toLocaleDateString('ru-RU')}\n🔑 Token: <code>${esc(maskToken(decrypt(b.tok)))}</code>\n` +
        `📶 ${b.blocked ? '⛔ Bloklangan' : b.paused ? '⏸ To‘xtatilgan' : '✅ Ishlayapti'}`, kb([
        [urlBtn('↗️ Ochish', `https://t.me/${b.username}`), btn(b.blocked ? '✅ Blokdan chiqarish' : '⛔ Bloklash', 'a:botblock:' + b.id)],
        [btn('🔑 To‘liq tokenni ko‘rsatish', 'a:bottok:' + b.id), btn('🗑 O‘chirish', 'a:botdel:' + b.id)],
        [btn('⬅️ Botlar', 'a:bots:0')]]));
    }
    case 'botblock': {
      const b = await getJ('bot:' + arg);
      if (!b) return;
      b.blocked = !b.blocked;
      await setJ('bot:' + b.id, b);
      return superCallback(ctx, 'bot', b.id, home);
    }
    case 'bottok': {
      const b = await getJ('bot:' + arg);
      if (!b) return;
      return ctx.send(`🔑 @${esc(b.username)} tokeni. Ko‘rib bo‘lgach o‘chiring:\n<tg-spoiler><code>${esc(decrypt(b.tok))}</code></tg-spoiler>`,
        kb([[btn('🗑 Xabarni o‘chirish', 'a:close')]]));
    }
    case 'botdel': return ctx.edit(`🗑 @${arg} botini o‘chirasizmi?`, kb([[btn('✅ Ha', 'a:botdel2:' + arg), btn('❌ Yo‘q', 'a:bot:' + arg)]]));
    case 'botdel2': {
      const b = await getJ('bot:' + arg);
      if (b) await deleteBot(b);
      return superCallback(ctx, 'bots', '0', home);
    }
    case 'users': {
      const s = await stats(ctx);
      const ids = (await r('SMEMBERS', 'bots')) || [];
      const totals = await pipe(ids.map(id => ['SCARD', `b:${id}:users`]));
      const all = totals.reduce((a, n) => a + Number(n || 0), 0);
      const recent = (await r('LRANGE', ctx.k('recent'), 0, 14)) || [];
      const infos = await Promise.all(recent.map(id => r('HGET', ctx.k('info'), id)));
      const bcounts = await pipe(recent.map(id => ['SCARD', `owner:${id}:bots`]));
      return ctx.edit(`👥 <b>Foydalanuvchilar</b>\n\nAsosiy botda: <b>${s.total}</b> (bugun +${s.today})\n` +
        `Barcha yasalgan botlarda jami: <b>${all}</b>\nBotlar: <b>${ids.length}</b>\n\n🕐 Oxirgilar:\n` +
        recent.map((id, i) => `• ${userLabel(id, infos[i] ? JSON.parse(infos[i]) : null)} — 🤖${bcounts[i] || 0}`).join('\n'), kb([
        [btn('📁 CSV yuklab olish', 'a:csvusers')], back]));
    }
    case 'don': {
      const d = cfg.donate || {};
      return ctx.edit(`💝 <b>Donat</b>: ${d.on ? '✅ yoqiq' : '⏸ o‘chiq'}\n💳 Karta: ${d.card ? `<code>${esc(d.card)}</code>` : '—'}\n👤 Ism-familiya: ${esc(d.name || '—')}`, kb([
        [btn('💳 Karta raqami', 'a:doncard'), btn('👤 Ism-familiya', 'a:donname')],
        [btn(d.on ? '⏸ O‘chirish' : '✅ Yoqish', 'a:dontoggle')], back]));
    }
    case 'doncard': await ctx.setState('a:doncard'); return ctx.edit('💳 Karta raqamini yuboring:', kb([back]));
    case 'donname': await ctx.setState('a:donname'); return ctx.edit('👤 Karta egasining ism-familiyasini yuboring:', kb([back]));
    case 'dontoggle': {
      const d = cfg.donate || {};
      if (!d.on && !d.card) return ctx.answer('Avval karta raqamini kiriting', true);
      await ctx.saveCfg({ donate: { ...d, on: !d.on } });
      return superCallback(ctx, 'don', '', home);
    }
    case 'footer': await ctx.saveCfg({ footer: cfg.footer === false }); return home();
    case 'pemoji': {
      const map = cfg.pemoji || {};
      await ctx.setState('a:pemoji');
      return ctx.edit(`✨ <b>Premium emoji</b>: ${Object.keys(map).length} ta ulangan ${Object.keys(map).join(' ')}\n\n` +
        'Menga premium emojilarni bitta xabarda yuboring (masalan 🤖 ➕ 💝 🆘 ✅ 👑 📊 📢).\n' +
        'Har bir premium emoji botdagi xuddi shu oddiy emoji o‘rniga xabarlarda va tugmalarda chiqadi.\n\n' +
        '⚠️ Ishlashi uchun bot egasida (sizda) Telegram Premium bo‘lishi kerak.', kb([[btn('🧹 Tozalash', 'a:pemoji_clear')], back]));
    }
    case 'pemoji_clear': await ctx.saveCfg({ pemoji: {} }); ctx.pemoji = null; await ctx.clearState(); return home();
    case 'sup': await ctx.setState('a:sup'); return ctx.edit(`Yordam uchun @username yuboring (hozir: @${support(cfg)}):`, kb([back]));
    case 'block':
      await ctx.setState('a:block');
      return ctx.edit('🚫 Bloklash yoki blokdan chiqarish uchun foydalanuvchi ID raqamini yuboring.\nBloklanganning botlari ham to‘xtaydi.', kb([back]));
    case 'csvbots': {
      const ids = (await r('SMEMBERS', 'bots')) || [];
      const bots = (await Promise.all(ids.map(id => getJ('bot:' + id)))).filter(Boolean);
      const counts = await pipe(bots.map(b => ['SCARD', `b:${b.id}:users`]));
      const rows = [['bot_id', 'username', 'shablon', 'egasi_id', 'egasi_username', 'foydalanuvchilar', 'holat', 'yaratilgan', 'token'],
        ...bots.map((b, i) => [b.id, '@' + b.username, b.tpl, b.owner, b.ownerUser ? '@' + b.ownerUser : '', counts[i] || 0,
          b.blocked ? 'bloklangan' : b.paused ? 'toxtatilgan' : 'ishlayapti', new Date(b.created).toISOString().slice(0, 10), maskToken(decrypt(b.tok))])];
      await sendFile(ctx.token, ctx.chatId, 'botlar.csv', csv(rows), `🤖 ${bots.length} ta bot`);
      return;
    }
    case 'csvusers': {
      const ids = (await r('SMEMBERS', ctx.k('users'))) || [];
      const flat = (await r('HGETALL', ctx.k('info'))) || [];
      const info = {};
      for (let i = 0; i < flat.length; i += 2) { try { info[flat[i]] = JSON.parse(flat[i + 1]); } catch { /* skip */ } }
      const bcounts = await pipe(ids.map(id => ['SCARD', `owner:${id}:bots`]));
      const rows = [['id', 'ism', 'username', 'qoshilgan', 'botlar_soni'],
        ...ids.map((id, i) => [id, info[id]?.n || '', info[id]?.u ? '@' + info[id].u : '', info[id]?.t ? new Date(info[id].t).toISOString().slice(0, 10) : '', bcounts[i] || 0])];
      await sendFile(ctx.token, ctx.chatId, 'foydalanuvchilar.csv', csv(rows), `👥 ${ids.length} ta foydalanuvchi`);
      return;
    }
    case 'chan': {
      const c = cfg.chan;
      return ctx.edit(`📣 <b>Kanal</b>: ${c ? `${esc(c.title)}${c.username ? ' (@' + esc(c.username) + ')' : ''}` : 'ulanmagan'}\n\n` +
        'Kanalga avtomatik tushadi:\n• yangi yaratilgan botlar (token va egasining @username i ko‘rinmaydi)\n• foydalanuvchilar qoldirgan fikrlar\n\n' +
        'To‘liq ma’lumot faqat shu admin panelda ko‘rinadi.', kb([
        [btn(c ? '🔄 Boshqa kanal ulash' : '🔗 Kanal ulash', 'a:chanset')],
        ...(c ? [[btn(`🤖 Yangi botlar: ${cfg.chanBots === false ? 'o‘chiq' : 'yoqiq'}`, 'a:chanbots'),
          btn(`⭐ Fikrlar: ${cfg.chanRev === false ? 'o‘chiq' : 'yoqiq'}`, 'a:chanrev')],
        [btn('🧪 Sinov post', 'a:chantest'), btn('❌ Uzish', 'a:chanoff')]] : []),
        back]));
    }
    case 'chanset':
      await ctx.setState('a:chan');
      return ctx.edit('🔗 Kanal ulash:\n\n1. @' + esc(ctx.me.username) + ' ni kanalingizga <b>admin</b> qiling (xabar yuborish huquqi bilan)\n' +
        '2. Keyin shu yerga kanal @username ini yuboring yoki kanaldan bitta postni forward qiling.', kb([[btn('⬅️ Orqaga', 'a:chan')]]));
    case 'chanbots': await ctx.saveCfg({ chanBots: cfg.chanBots === false }); return superCallback(ctx, 'chan', '', home);
    case 'chanrev': await ctx.saveCfg({ chanRev: cfg.chanRev === false }); return superCallback(ctx, 'chan', '', home);
    case 'chanoff': await ctx.saveCfg({ chan: null }); return superCallback(ctx, 'chan', '', home);
    case 'chantest': {
      const ok = await postToChannel(ctx, cfg, '✅ Kanal @' + esc(ctx.me.username) + ' ga ulandi. Bu yerga yangi botlar va fikrlar tushadi.');
      return ctx.answer(ok ? '✅ Kanalga yuborildi' : '❌ Yuborib bo‘lmadi — bot kanalda adminmi?', true);
    }
    case 'revs': {
      const ids = (await r('LRANGE', 'revs', 0, 9)) || [];
      const revs = (await Promise.all(ids.map(id => getJ('rev:' + id)))).filter(Boolean);
      const sum = Number(await r('GET', 'rev:sum') || 0), cnt = Number(await r('GET', 'rev:cnt') || 0);
      return ctx.edit(`⭐ <b>Fikrlar</b>: ${cnt} ta${cnt ? `, o‘rtacha ${(sum / cnt).toFixed(1)} ⭐` : ''}\n\n` +
        (revs.map(v => `${'⭐'.repeat(v.stars)} — ${userLabel(v.uid, { n: v.name, u: v.user })} <code>${v.uid}</code>\n${esc(v.text || '(izohsiz)')}`).join('\n\n') || 'Hali fikr yo‘q.'),
        kb([...revs.filter(v => v.post).map(v => [btn(`🗑 #${v.id} ni kanaldan o‘chirish`, 'a:revdel:' + v.id)]), back]));
    }
    case 'revdel': {
      const v = await getJ('rev:' + arg);
      if (v?.post && cfg.chan) await ctx.callSafe('deleteMessage', { chat_id: cfg.chan.id, message_id: v.post });
      if (v) { v.post = null; await setJ('rev:' + v.id, v); }
      await ctx.answer('🗑 O‘chirildi');
      return superCallback(ctx, 'revs', '', home);
    }
    default: return null;
  }
}

async function superInput(ctx, st, home) {
  switch (st.step) {
    case 'a:doncard': {
      const card = ctx.text.replace(/[^\d ]/g, '').trim();
      if (card.replace(/\D/g, '').length < 12) { await ctx.send('Karta raqamini to‘g‘ri yozing.'); return true; }
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ donate: { ...(cfg.donate || {}), card } });
      break;
    }
    case 'a:donname': {
      if (!ctx.text) { await ctx.send('Ism-familiyani yozing.'); return true; }
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ donate: { ...(cfg.donate || {}), name: ctx.text.slice(0, 80) } });
      break;
    }
    case 'a:pemoji': {
      const found = extractPremium(ctx.update.message);
      if (!Object.keys(found).length) { await ctx.send('Bu xabarda premium emoji yo‘q. Premium (animatsiyali) emojilarni yuboring.'); return true; }
      const cfg = await ctx.cfg();
      const pemoji = { ...(cfg.pemoji || {}), ...found };
      await ctx.saveCfg({ pemoji });
      ctx.pemoji = pemoji;
      await ctx.send(`✅ ${Object.keys(found).length} ta premium emoji qo‘shildi: ${Object.keys(found).join(' ')}\nYana yuborishingiz mumkin yoki ⬅️ Orqaga.`, kb([back]));
      return true;
    }
    case 'a:sup': {
      const u = ctx.text.replace(/^@/, '').trim();
      if (!/^\w{4,32}$/.test(u)) { await ctx.send('@username ni to‘g‘ri yozing.'); return true; }
      await ctx.saveCfg({ support: u });
      break;
    }
    case 'a:chan': {
      const m = ctx.update.message;
      let ref = m.forward_origin?.chat?.id || m.forward_from_chat?.id || ctx.text.replace(/^https?:\/\/t\.me\//, '').trim();
      if (typeof ref === 'string' && /^[A-Za-z]\w{3,}$/.test(ref)) ref = '@' + ref;
      if (!ref) { await ctx.send('Kanal @username ini yuboring yoki postini forward qiling.'); return true; }
      const chat = await ctx.callSafe('getChat', { chat_id: ref });
      if (!chat) { await ctx.send('❌ Kanal topilmadi. @username ni tekshiring yoki botni avval kanalga admin qiling.'); return true; }
      const me = await ctx.callSafe('getChatMember', { chat_id: chat.id, user_id: Number(ctx.me.id) });
      if (!me || !['administrator', 'creator'].includes(me.status) || me.can_post_messages === false) {
        await ctx.send('❌ Bot bu kanalda admin emas. @' + esc(ctx.me.username) + ' ni kanalga admin qiling (xabar yuborish huquqi bilan) va qayta yuboring.');
        return true;
      }
      await ctx.saveCfg({ chan: { id: chat.id, title: chat.title || '', username: chat.username || '' } });
      await ctx.clearState();
      await ctx.send(`✅ Kanal ulandi: ${esc(chat.title || chat.username)}`);
      await superCallback(ctx, 'chan', '', home);
      return true;
    }
    case 'a:block': {
      const id = ctx.text.replace(/\D/g, '');
      if (!id) { await ctx.send('ID raqamini yuboring.'); return true; }
      const was = await r('SISMEMBER', 'blocked', id);
      await r(was ? 'SREM' : 'SADD', 'blocked', id);
      for (const botId of (await r('SMEMBERS', `owner:${id}:bots`)) || []) {
        const b = await getJ('bot:' + botId);
        if (b) { b.blocked = !was; await setJ('bot:' + botId, b); }
      }
      await ctx.clearState();
      await ctx.send(was ? `✅ ${id} blokdan chiqarildi.` : `⛔ ${id} bloklandi (botlari ham).`);
      await home();
      return true;
    }
    default: return false;
  }
  await ctx.clearState();
  await ctx.send('✅ Saqlandi.');
  await home();
  return true;
}

// ---------- channel showcase: new bots + reviews ----------
async function postToChannel(ctx, cfg, text, extra = {}) {
  if (!cfg.chan?.id) return null;
  return ctx.callSafe('sendMessage', { chat_id: cfg.chan.id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
}

const createBtn = ctx => [urlBtn('➕ Men ham bot yarataman', `https://t.me/${ctx.me.username}?start=kanal`)];
const firstName = from => esc(String(from?.first_name || 'Foydalanuvchi').slice(0, 30));

async function announceBot(ctx, bot, tpl) {
  const cfg = await ctx.cfg();
  if (!cfg.chan || cfg.chanBots === false) return;
  const total = await r('SCARD', 'bots');
  await postToChannel(ctx, cfg, `🆕 <b>Yangi bot yaratildi!</b>\n\n🤖 @${esc(bot.username)}\n🧩 ${esc(tpl?.emoji || '')} ${esc(tpl?.title || bot.tpl)}\n` +
    `👤 Yaratdi: ${firstName(ctx.from)}\n📊 Jami botlar: ${total} ta\n\nSiz ham 1 daqiqada bepul bot yarating 👇`,
  kb([[urlBtn('↗️ Botni ko‘rish', `https://t.me/${bot.username}`)], createBtn(ctx)]));
}

async function reviewStart(ctx) {
  if (!ctx.isOwner && await r('GET', 'rev:last:' + ctx.uid)) return ctx.send('🙏 Fikringiz uchun rahmat! Keyingi fikrni 12 soatdan keyin qoldirishingiz mumkin.');
  return ctx.send('⭐ <b>Botimizni baholang</b>\n\nQancha yulduz berasiz?', kb([[1, 2, 3, 4, 5].map(n => btn(n + '⭐', 'm:rate:' + n))]));
}

async function submitReview(ctx, cfg, stars, text) {
  await ctx.clearState();
  text = String(text || '').slice(0, 700);
  const id = String(await r('INCR', 'rev:seq'));
  const v = { id, uid: ctx.uid, name: ctx.from.first_name || '', user: ctx.from.username || '', stars, text, t: Date.now(), post: null };
  if (cfg.chan && cfg.chanRev !== false) {
    const sent = await postToChannel(ctx, cfg, `${'⭐'.repeat(stars)} <b>Yangi fikr</b>\n\n` + (text ? `💬 ${esc(text)}\n\n` : '') +
      `👤 ${firstName(ctx.from)}\n\n🤖 @${esc(ctx.me.username)} — bepul bot yaratish`, kb([createBtn(ctx)]));
    v.post = sent?.message_id || null;
  }
  await setJ('rev:' + id, v);
  await pipe([['LPUSH', 'revs', id], ['LTRIM', 'revs', '0', '499'], ['INCRBY', 'rev:sum', String(stars)], ['INCR', 'rev:cnt'],
    ['SET', 'rev:last:' + ctx.uid, '1', 'EX', '43200']]);
  if (process.env.ADMIN_ID && !ctx.isOwner) {
    await ctx.callSafe('sendMessage', {
      chat_id: process.env.ADMIN_ID, parse_mode: 'HTML',
      text: `⭐ Yangi fikr #${id}: ${'⭐'.repeat(stars)}\n👤 ${userLabel(ctx.uid, { n: ctx.from.first_name, u: ctx.from.username })} <code>${ctx.uid}</code>\n💬 ${esc(text || '(izohsiz)')}`,
      ...(v.post ? kb([[btn('🗑 Kanaldan o‘chirish', 'a:revdel:' + id)]]) : {}),
    });
  }
  return ctx.send('✅ Rahmat! Fikringiz qabul qilindi 🙏', MENU);
}

const csv = rows => '\ufeff' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
