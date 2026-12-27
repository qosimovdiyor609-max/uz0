// Extra tools every created bot gets in /admin: charts, scheduled posts, payments (Click/Payme
// through Telegram Payments) and an AI helper that answers free-form questions.
import { r, pipe, getJ, setJ } from './db.js';
import { esc, encrypt, decrypt, hookSecret } from './tg.js';
import { kb, btn, today, runBroadcast, Ctx } from './core.js';

const back = [btn('⬅️ Orqaga', 'a:home')];
export const UPDATES = ['message', 'callback_query', 'pre_checkout_query'];
const day = offset => new Date(Date.now() + 5 * 3600e3 - offset * 86400e3).toISOString().slice(0, 10);

export const extrasRows = ctx => (ctx.scope === 'main' ? [] : [
  [btn('📈 Grafik', 'a:chart'), btn('⏰ Rejalashtirilgan post', 'a:sched')],
  [btn('💳 To‘lov (Click/Payme)', 'a:pay'), btn('🤖 AI yordamchi', 'a:ai')],
]);

// ---------------- activity + charts ----------------
export async function trackActive(ctx) {
  if (!ctx.from || !ctx.isPrivate) return;
  const d = today();
  await pipe([
    ['SADD', ctx.k('act:' + d), ctx.uid], ['EXPIRE', ctx.k('act:' + d), String(40 * 86400)],
    ['INCR', ctx.k('msgs:' + d)], ['EXPIRE', ctx.k('msgs:' + d), String(40 * 86400)],
  ]);
}

export async function chartData(ctx, days = 14) {
  const labels = [], fresh = [], active = [], msgs = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = day(i);
    labels.push(d.slice(8, 10) + '.' + d.slice(5, 7));
    const [n, a, m] = await pipe([['GET', ctx.k('day:' + d)], ['SCARD', ctx.k('act:' + d)], ['GET', ctx.k('msgs:' + d)]]);
    fresh.push(Number(n || 0)); active.push(Number(a || 0)); msgs.push(Number(m || 0));
  }
  return { labels, fresh, active, msgs };
}

export function chartUrl({ labels, fresh, active }) {
  const cfg = {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { type: 'line', label: 'Faol foydalanuvchilar', data: active, borderColor: '#22d3ee', backgroundColor: 'rgba(34,211,238,0.15)', fill: true, tension: 0.35 },
        { label: 'Yangi foydalanuvchilar', data: fresh, backgroundColor: '#a78bfa' },
      ],
    },
    options: { plugins: { legend: { labels: { color: '#d8f3ff' } } }, scales: { x: { ticks: { color: '#9cc7d9' } }, y: { beginAtZero: true, ticks: { color: '#9cc7d9', precision: 0 } } } },
  };
  return 'https://quickchart.io/chart?w=900&h=480&bkg=%23081a2a&v=4&c=' + encodeURIComponent(JSON.stringify(cfg));
}

// ---------------- scheduled posts ----------------
function parseWhen(text) {
  const t = String(text || '').trim();
  const now = Date.now() + 5 * 3600e3; // Tashkent clock as UTC fields
  let m = /^(\d{1,2})[.:](\d{2})$/.exec(t);
  if (m) {
    const d = new Date(now); d.setUTCHours(Number(m[1]), Number(m[2]), 0, 0);
    if (d.getTime() <= now + 60e3) d.setUTCDate(d.getUTCDate() + 1);
    return d.getTime() - 5 * 3600e3;
  }
  m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\s+(\d{1,2})[.:](\d{2})$/.exec(t);
  if (m) {
    const y = Number(m[3] || new Date(now).getUTCFullYear());
    return Date.UTC(y, Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5])) - 5 * 3600e3;
  }
  return null;
}
const fmt = ts => new Date(ts + 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

async function schedMenu(ctx) {
  const ids = (await r('SMEMBERS', ctx.k('sched'))) || [];
  const jobs = (await Promise.all(ids.map(id => getJ('sched:' + id)))).filter(Boolean).sort((a, b) => a.at - b.at);
  return ctx.edit('⏰ <b>Rejalashtirilgan postlar</b>\n\nXabar belgilangan vaqtda hamma foydalanuvchilarga o‘zi yuboriladi (±10 daqiqa).\n\n' +
    (jobs.map(j => `• ${fmt(j.at)}`).join('\n') || '— hozircha yo‘q —'), kb([
    [btn('➕ Post rejalashtirish', 'a:sched_add')],
    ...jobs.map(j => [btn(`🗑 ${fmt(j.at)}`, 'a:sched_del:' + j.id)]),
    back,
  ]));
}

/** Runs due scheduled posts (called by /api/tick every few minutes). */
export async function runDue(now = Date.now(), loadBot) {
  const due = (await r('ZRANGEBYSCORE', 'sched', '-inf', String(now), 'LIMIT', '0', '3')) || [];
  const done = [];
  for (const id of due) {
    if (!(await r('ZREM', 'sched', id))) continue; // someone else took it
    const job = await getJ('sched:' + id);
    await r('DEL', 'sched:' + id);
    if (!job) continue;
    await r('SREM', `b:${job.bot}:sched`, id);
    const bot = await loadBot(job.bot);
    if (!bot || bot.blocked) continue;
    const ctx = new Ctx({ token: decrypt(bot.tok), scope: job.bot, bot, me: { id: Number(job.bot), username: bot.username },
      update: { message: { chat: { id: Number(bot.owner), type: 'private' }, from: { id: Number(bot.owner) }, text: '' } } });
    const ids = (await r('SMEMBERS', ctx.k('users'))) || [];
    await runBroadcast(ctx, { ids, pos: 0, ok: 0, fail: 0, from: job.from, mid: job.mid });
    done.push(id);
  }
  return done;
}

// ---------------- payments ----------------
const baseUrl = () => (process.env.PUBLIC_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/$/, '');

/** Make sure Telegram sends this bot payment confirmations too. */
async function enablePaymentUpdates(ctx) {
  const base = baseUrl();
  if (!base) return false;
  const url = ctx.scope === 'main' ? `${base}/api/main` : `${base}/api/bot?id=${ctx.scope}`;
  return ctx.callSafe('setWebhook', { url, secret_token: hookSecret(ctx.scope), allowed_updates: UPDATES });
}

async function payMenu(ctx) {
  const cfg = await ctx.cfg();
  const on = Boolean(cfg.pay?.tok);
  return ctx.edit(`💳 <b>Onlayn to‘lov</b>: ${on ? '✅ ulangan' : '❌ ulanmagan'}\n\n` +
    'Mijoz buyurtma berganda botning o‘zida Click yoki Payme orqali to‘laydi, pul sizning hisobingizga tushadi.\n\n' +
    '<b>Qanday ulanadi:</b>\n1. @BotFather → /mybots → botingiz → <b>Payments</b>\n2. <b>Click</b> yoki <b>Payme</b> ni tanlab, ular bilan shartnoma qiling\n3. BotFather bergan <b>provider token</b> ni shu yerga yuboring\n\n' +
    '<i>Sinov uchun BotFather «TEST» token ham beradi — haqiqiy pul yechilmaydi.</i>', kb([
    [btn(on ? '🔄 Tokenni almashtirish' : '🔑 Provider token kiritish', 'a:pay_tok')],
    ...(on ? [[btn('❌ To‘lovni o‘chirish', 'a:pay_off')]] : []),
    back,
  ]));
}

export async function payToken(ctx) {
  const cfg = await ctx.cfg();
  return cfg.pay?.tok ? decrypt(cfg.pay.tok) : null;
}

/** Sends an invoice for an order if the owner connected payments. Returns true when sent. */
export async function sendInvoice(ctx, { no, title, total, description }) {
  const tok = await payToken(ctx);
  if (!tok || !total) return false;
  const params = {
    chat_id: ctx.chatId, title: String(title || `Buyurtma #${no}`).slice(0, 32), description: String(description || `Buyurtma #${no} uchun to‘lov`).slice(0, 255),
    payload: `order:${no}`, provider_token: tok, currency: 'UZS', prices: [{ label: `Buyurtma #${no}`, amount: Math.round(total * 100) }],
  };
  try {
    await ctx.call('sendInvoice', params);
    return true;
  } catch (e) {
    const why = e.description || e.message || 'xato';
    console.error('sendInvoice', why);
    await ctx.send('⚠️ Onlayn to‘lov hozircha ishlamadi. Iltimos, keyinroq urinib ko‘ring yoki admin bilan bog‘laning.');
    const adm = ctx.scope === 'main' ? process.env.ADMIN_ID : null;
    const msg = `⚠️ <b>Click/Payme ishlamadi</b>\nTelegram javobi: <code>${esc(why)}</code>\n\n` +
      (/PROVIDER|TOKEN|INVALID/i.test(why) ? 'Token aynan SHU bot uchun BotFather → Payments dan olinganini tekshiring (har bir botning tokeni alohida).' : '');
    if (adm) await ctx.callSafe('sendMessage', { chat_id: adm, text: msg, parse_mode: 'HTML' }); else await ctx.notify(msg);
    return true;
  }
}

/** pre_checkout_query and successful_payment. Returns true when the update was a payment one. */
export async function handlePayment(ctx, update) {
  if (update.pre_checkout_query) {
    await ctx.callSafe('answerPreCheckoutQuery', { pre_checkout_query_id: update.pre_checkout_query.id, ok: true });
    return true;
  }
  const paid = update.message?.successful_payment;
  if (!paid) return false;
  const no = String(paid.invoice_payload || '').replace(/^order:/, '');
  const sum = (paid.total_amount / 100).toLocaleString('ru-RU').replace(/\s/g, ' ');
  await r('HSET', ctx.k('payments'), no, JSON.stringify({ uid: ctx.uid, sum: paid.total_amount / 100, t: Date.now(), charge: paid.provider_payment_charge_id }));
  const amount = paid.total_amount / 100;
  const label = no.startsWith('don-') ? 'Donat' : no.startsWith('kurs-') ? 'Kurs' : `Buyurtma #${esc(no)}`;
  const text = `💳 <b>To‘lov tushdi!</b>\n${label}\nSumma: <b>${sum} so‘m</b>\n👤 ${esc(ctx.from.first_name || '')}${ctx.from.username ? ' @' + esc(ctx.from.username) : ''} <code>${ctx.uid}</code>`;
  if (ctx.scope === 'main') { if (process.env.ADMIN_ID) await ctx.callSafe('sendMessage', { chat_id: process.env.ADMIN_ID, text, parse_mode: 'HTML' }); }
  else await ctx.notify(text);
  if (no.startsWith('don-')) {
    if (ctx.scope !== 'main') await r('ZINCRBY', ctx.k('top'), amount, ctx.uid);
    await ctx.send(`💝 Donatingiz qabul qilindi: <b>${sum} so‘m</b>. Katta rahmat! 🙏`);
  } else if (no.startsWith('kurs-')) {
    await r('SADD', ctx.k('paid'), ctx.uid);
    const cfg = await ctx.cfg();
    await ctx.send(`🎉 To‘lov qabul qilindi! Kursga kirish:\n${esc(cfg.link || '(havola tez orada yuboriladi)')}`);
  } else await ctx.send(`✅ To‘lov qabul qilindi! Buyurtma #${esc(no)} — rahmat 🙏`);
  return true;
}

// ---------------- AI helper ----------------
const AI_OK = new Set(['shop', 'restoran', 'bron', 'sartaroshxona', 'klinika', 'sportzal', 'vizitka', 'faq', 'kurs', 'navbat', 'promokod', 'bonus_karta', 'jadval', 'giveaway', 'referal', 'iqtibos']);
const menuTexts = tpl => new Set((tpl.menu?.reply_markup?.keyboard || []).flat().map(b => (typeof b === 'string' ? b : b.text)));

async function aiMenu(ctx) {
  const cfg = await ctx.cfg();
  const ai = cfg.ai || {};
  return ctx.edit(`🤖 <b>AI yordamchi</b>: ${ai.on && ai.key ? '✅ yoqilgan' : '⏸ o‘chiq'}\n\n` +
    'Mijoz tugmalardan boshqa savol yozsa («yetkazib berish bormi?», «qachon ochiqsiz?»), AI siz yozgan ma’lumot asosida javob beradi.\n\n' +
    `🔑 Groq kaliti: ${ai.key ? 'qo‘yilgan' : 'yo‘q'} (console.groq.com — bepul)\n📝 Biznes haqida: ${ai.info ? esc(ai.info.slice(0, 120)) + (ai.info.length > 120 ? '…' : '') : 'yozilmagan'}`, kb([
    [btn('🔑 Groq kaliti', 'a:ai_key'), btn('📝 Biznes haqida', 'a:ai_info')],
    [btn(ai.on ? '⏸ O‘chirish' : '✅ Yoqish', 'a:ai_toggle')],
    back,
  ]));
}

/** Answers a free-form question with AI when the owner turned it on. Returns true when it answered. */
export async function aiFallback(ctx, tpl) {
  if (!AI_OK.has(tpl.id) || !ctx.text || ctx.text.startsWith('/') || ctx.text.length < 3) return false;
  if (menuTexts(tpl).has(ctx.text)) return false;
  const cfg = await ctx.cfg();
  if (!cfg.ai?.on || !cfg.ai.key) return false;
  if (await ctx.state()) return false;
  const used = await r('INCR', ctx.k(`ai:${today()}:${ctx.uid}`));
  if (used === 1) await r('EXPIRE', ctx.k(`ai:${today()}:${ctx.uid}`), '90000');
  if (used > 30) return false;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + decrypt(cfg.ai.key), 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'llama-3.3-70b-versatile', temperature: 0.4, max_tokens: 500,
        messages: [
          { role: 'system', content: `Sen @${ctx.me.username} botining yordamchisisan (${tpl.title}). Biznes haqida ma’lumot: ${cfg.ai.info || 'berilmagan'}. ` +
            'Faqat shu ma’lumot asosida qisqa, muloyim javob ber; bilmasang, egasi bilan bog‘lanishni maslahat ber. Narx va faktlarni o‘ylab topma. Mijoz qaysi tilda yozsa, o‘sha tilda javob ber. Oxirida kerak bo‘lsa pastdagi tugmalardan foydalanishni eslat.' },
          { role: 'user', content: ctx.text.slice(0, 800) },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    const data = await res.json();
    const answer = String(data.choices?.[0]?.message?.content || '').trim();
    if (!answer) return false;
    await ctx.send(esc(answer).slice(0, 3800), tpl.menu || {});
    return true;
  } catch { return false; }
}

// ---------------- admin glue ----------------
export async function extrasCallback(ctx, action, arg) {
  switch (action) {
    case 'chart': {
      const d = await chartData(ctx);
      const sum = a => a.reduce((x, y) => x + y, 0);
      await ctx.answer('📈 Grafik tayyorlanmoqda…');
      const ok = await ctx.callSafe('sendPhoto', { chat_id: ctx.chatId, photo: chartUrl(d), parse_mode: 'HTML',
        caption: `📈 <b>Oxirgi 14 kun</b>\n🆕 Yangi: <b>${sum(d.fresh)}</b>\n🔥 Bugun faol: <b>${d.active.at(-1)}</b>\n💬 Xabarlar (14 kun): <b>${sum(d.msgs)}</b>` });
      if (!ok) await ctx.send(`📈 14 kun: yangi ${sum(d.fresh)}, xabarlar ${sum(d.msgs)}. (Grafik rasmini yuborib bo‘lmadi)`);
      return true;
    }
    case 'sched': await schedMenu(ctx); return true;
    case 'sched_add':
      await ctx.setState('a:sched_msg');
      await ctx.edit('⏰ Rejalashtiriladigan postni yuboring (matn, rasm, video — istalgani). Uni o‘chirmang: o‘sha vaqtda xuddi shu xabar yuboriladi.', kb([back]));
      return true;
    case 'sched_del':
      await r('ZREM', 'sched', arg); await r('DEL', 'sched:' + arg); await r('SREM', ctx.k('sched'), arg);
      await schedMenu(ctx); return true;
    case 'pay': await payMenu(ctx); return true;
    case 'pay_tok':
      await ctx.setState('a:pay_tok');
      await ctx.edit('🔑 BotFather bergan provider tokenni yuboring (xabar darhol o‘chiriladi, token shifrlanib saqlanadi).', kb([back]));
      return true;
    case 'pay_off': await ctx.saveCfg({ pay: null }); await payMenu(ctx); return true;
    case 'ai': await aiMenu(ctx); return true;
    case 'ai_key':
      await ctx.setState('a:ai_key');
      await ctx.edit('🔑 console.groq.com/keys dan bepul kalit oling va shu yerga yuboring (xabar darhol o‘chiriladi, kalit shifrlanib saqlanadi).', kb([back]));
      return true;
    case 'ai_info':
      await ctx.setState('a:ai_info');
      await ctx.edit('📝 Biznesingiz haqida yozing: nima sotasiz, narxlar, manzil, ish vaqti, yetkazib berish, aloqa. AI faqat shu ma’lumot bilan javob beradi.', kb([back]));
      return true;
    case 'ai_toggle': {
      const cfg = await ctx.cfg();
      if (!cfg.ai?.key && !cfg.ai?.on) { await ctx.answer('Avval Groq kalitini qo‘ying', true); return true; }
      await ctx.saveCfg({ ai: { ...(cfg.ai || {}), on: !cfg.ai?.on } });
      await aiMenu(ctx); return true;
    }
    default: return false;
  }
}

export async function extrasInput(ctx, st) {
  const msg = ctx.update.message;
  switch (st.step) {
    case 'a:sched_msg':
      await ctx.setState('a:sched_time', { mid: msg.message_id });
      await ctx.send('🕐 Qachon yuborilsin? Masalan: <code>18:30</code> (bugun/ertaga) yoki <code>31.12 20:00</code>', kb([back]));
      return true;
    case 'a:sched_time': {
      const at = parseWhen(ctx.text);
      if (!at || at < Date.now()) { await ctx.send('Vaqtni <code>18:30</code> yoki <code>31.12 20:00</code> ko‘rinishida yozing.'); return true; }
      if (at > Date.now() + 60 * 86400e3) { await ctx.send('Ko‘pi bilan 60 kun oldinga rejalashtirsa bo‘ladi.'); return true; }
      if (((await r('SCARD', ctx.k('sched'))) || 0) >= 20) { await ctx.send('Ko‘pi bilan 20 ta reja.'); return true; }
      const id = `${ctx.scope}_${Date.now().toString(36)}`;
      await setJ('sched:' + id, { id, bot: ctx.scope, from: ctx.chatId, mid: st.data.mid, at });
      await r('ZADD', 'sched', String(at), id);
      await r('SADD', ctx.k('sched'), id);
      await ctx.clearState();
      await ctx.send(`✅ Post ${fmt(at)} da hamma foydalanuvchilarga yuboriladi.`, kb([[btn('⏰ Rejalar', 'a:sched')]]));
      return true;
    }
    case 'a:pay_tok': {
      await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: msg.message_id });
      const tok = ctx.text.trim();
      if (!/^\d+:(TEST|LIVE):[\w-]+$/.test(tok)) { await ctx.send('Bu provider tokenga o‘xshamaydi (ko‘rinishi: <code>123456:LIVE:abc…</code>). BotFather → Payments dan oling.'); return true; }
      await ctx.saveCfg({ pay: { tok: encrypt(tok), test: tok.includes(':TEST:') } });
      await enablePaymentUpdates(ctx);
      await ctx.clearState();
      await ctx.send(`✅ To‘lov ulandi${tok.includes(':TEST:') ? ' (sinov rejimi)' : ''}. Endi buyurtmadan keyin mijozga «To‘lash» tugmasi chiqadi.`, kb([[btn('💳 To‘lov', 'a:pay')]]));
      return true;
    }
    case 'a:ai_key': {
      await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: msg.message_id });
      if (!/^gsk_\w{20,}$/.test(ctx.text.trim())) { await ctx.send('Bu Groq kalitiga o‘xshamaydi (gsk_ bilan boshlanadi).'); return true; }
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ ai: { ...(cfg.ai || {}), key: encrypt(ctx.text.trim()), on: true } });
      await ctx.clearState();
      await ctx.send('✅ Kalit saqlandi, AI yordamchi yoqildi. Endi «📝 Biznes haqida» ni to‘ldiring.', kb([[btn('🤖 AI yordamchi', 'a:ai')]]));
      return true;
    }
    case 'a:ai_info': {
      const cfg = await ctx.cfg();
      await ctx.saveCfg({ ai: { ...(cfg.ai || {}), info: ctx.text.slice(0, 2000) } });
      await ctx.clearState();
      await ctx.send('✅ Saqlandi.', kb([[btn('🤖 AI yordamchi', 'a:ai')]]));
      return true;
    }
    default: return false;
  }
}

/** Amount buttons for donations paid inside Telegram (Click/Payme). */
export const DON_AMOUNTS = [5000, 10000, 25000, 50000, 100000];
export const donAmountsKb = prefix => ({ inline_keyboard: [
  DON_AMOUNTS.slice(0, 3).map(a => btn(`${a.toLocaleString('ru-RU').replace(/\s/g, ' ')} so‘m`, prefix + a)),
  DON_AMOUNTS.slice(3).map(a => btn(`${a.toLocaleString('ru-RU').replace(/\s/g, ' ')} so‘m`, prefix + a)),
] });
export const sendDonInvoice = (ctx, amount) => sendInvoice(ctx, {
  no: `don-${Date.now().toString(36)}`, title: 'Qo‘llab-quvvatlash 💝', total: amount,
  description: 'Loyihani qo‘llab-quvvatlash uchun ixtiyoriy donat. Rahmat! 🙏',
});
