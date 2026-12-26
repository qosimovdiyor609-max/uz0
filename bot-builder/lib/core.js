import { r, pipe, getJ, setJ } from './db.js';
import { tg, tgSafe, esc } from './tg.js';

export const today = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); // Tashkent

/** Everything a handler needs for one update of one bot. `scope` is 'main' or the child bot id. */
export class Ctx {
  constructor({ token, scope, update, bot = null, me = null }) {
    this.token = token;
    this.scope = String(scope);
    this.update = update;
    this.bot = bot; // child bot record
    this.me = me; // { id, username } of the bot handling this update
    this.msg = update.message || update.callback_query?.message || null;
    this.cb = update.callback_query || null;
    this.from = update.message?.from || update.callback_query?.from || null;
    this.chatId = this.msg?.chat?.id;
    this.text = (update.message?.text || '').trim();
    this.isPrivate = this.msg?.chat?.type === 'private';
    this.pemoji = null; // { '🤖': '5368…' } premium emoji map (main bot only)
  }

  get uid() { return this.from ? String(this.from.id) : ''; }
  get ownerId() { return this.scope === 'main' ? String(process.env.ADMIN_ID || '') : String(this.bot?.owner || ''); }
  /** The bot's creator (or ADMIN_ID for the main bot). */
  get isRealOwner() { return Boolean(this.uid) && this.uid === this.ownerId; }
  /** Owner or one of the extra admins the owner added (child bots only). */
  get isOwner() { return this.isRealOwner || (this.scope !== 'main' && Boolean(this.uid) && (this.bot?.admins || []).map(String).includes(this.uid)); }
  get adminIds() { return [this.ownerId, ...(this.scope === 'main' ? [] : (this.bot?.admins || []).map(String))].filter(Boolean); }

  /** Send a notification to the owner and every extra admin; resolves with the owner's message. */
  async notify(text, extra = {}) {
    const res = await Promise.all(this.adminIds.map(id => this.send(text, extra, id).catch(() => null)));
    return res[0];
  }
  k(name) { return `b:${this.scope}:${name}`; }

  call(method, params) { return tg(this.token, method, params); }
  callSafe(method, params) { return tgSafe(this.token, method, params); }

  /** Swap plain emoji for the owner's premium versions; falls back to plain text if Telegram refuses. */
  async withPremium(method, params) {
    if (!this.pemoji || !Object.keys(this.pemoji).length) return this.call(method, params);
    try {
      return await this.call(method, premiumize(params, this.pemoji));
    } catch (e) {
      if (e.code !== 400 || /message is not modified/i.test(e.message)) throw e;
      return this.call(method, params);
    }
  }

  send(text, extra = {}, chatId = this.chatId) {
    return this.withPremium('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
  }

  async edit(text, extra = {}) {
    if (this.cb && this.msg) {
      try {
        return await this.withPremium('editMessageText', {
          chat_id: this.chatId, message_id: this.msg.message_id, text, parse_mode: 'HTML',
          disable_web_page_preview: true, ...extra,
        });
      } catch { /* fall through to a new message */ }
    }
    return this.send(text, extra);
  }

  answer(text = '', alert = false) {
    return this.cb ? this.callSafe('answerCallbackQuery', { callback_query_id: this.cb.id, text, show_alert: alert }) : null;
  }

  // ---- conversation state ----
  state() { return getJ(`st:${this.scope}:${this.uid}`); }
  setState(step, data = {}) { return setJ(`st:${this.scope}:${this.uid}`, { step, data }, 3600); }
  clearState() { return r('DEL', `st:${this.scope}:${this.uid}`); }

  cfg() { return getJ(this.k('cfg'), {}); }
  async saveCfg(patch) {
    const cfg = { ...(await this.cfg()), ...patch };
    await setJ(this.k('cfg'), cfg);
    return cfg;
  }
}

// ---- premium (custom) emoji ----
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function premiumize(params, map) {
  const keys = Object.keys(map).sort((a, b) => b.length - a.length);
  const re = new RegExp(keys.map(escRe).join('|'), 'gu');
  const out = { ...params };
  if (out.text) {
    // only outside of HTML tags
    out.text = out.text.split(/(<[^>]+>)/).map(part => part.startsWith('<') ? part
      : part.replace(re, e => `<tg-emoji emoji-id="${map[e]}">${e}</tg-emoji>`)).join('');
  }
  const fixButton = b => {
    const hit = keys.find(k => b.text.startsWith(k));
    return hit && !b.icon_custom_emoji_id ? { ...b, text: b.text.slice(hit.length).trim() || b.text, icon_custom_emoji_id: map[hit] } : b;
  };
  const rm = out.reply_markup;
  if (rm?.inline_keyboard) out.reply_markup = { ...rm, inline_keyboard: rm.inline_keyboard.map(row => row.map(fixButton)) };
  if (rm?.keyboard) out.reply_markup = { ...rm, keyboard: rm.keyboard.map(row => row.map(fixButton)) };
  return out;
}

/** Collect premium emoji from a message: { plainEmoji: customEmojiId }. */
export function extractPremium(message) {
  const text = message.text || message.caption || '';
  const found = {};
  for (const e of message.entities || message.caption_entities || []) {
    if (e.type === 'custom_emoji') found[text.slice(e.offset, e.offset + e.length)] = e.custom_emoji_id;
  }
  return found;
}

/** Text of a pressed reply button without its leading emoji (premium buttons drop it). */
export const plain = t => String(t || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();

export const kb = rows => ({ reply_markup: { inline_keyboard: rows } });
export const btn = (text, data) => ({ text, callback_data: data });
export const urlBtn = (text, url) => ({ text, url });
export const replyKb = rows => ({ reply_markup: { keyboard: rows.map(r => r.map(t => ({ text: t }))), resize_keyboard: true } });

/** Register a user of this bot; returns true when the user is new. */
export async function touchUser(ctx) {
  if (!ctx.from || !ctx.isPrivate) return false;
  const u = ctx.from;
  const info = JSON.stringify({ n: [u.first_name, u.last_name].filter(Boolean).join(' '), u: u.username || '', t: Date.now() });
  const [added] = await pipe([['SADD', ctx.k('users'), ctx.uid]]);
  if (added) {
    await pipe([
      ['HSET', ctx.k('info'), ctx.uid, info],
      ['INCR', ctx.k('day:' + today())],
      ['EXPIRE', ctx.k('day:' + today()), 60 * 86400],
      ['LPUSH', ctx.k('recent'), ctx.uid],
      ['LTRIM', ctx.k('recent'), 0, 49],
    ]);
  } else if (Math.random() < 0.05) {
    await r('HSET', ctx.k('info'), ctx.uid, info); // keep usernames fresh now and then
  }
  return Boolean(added);
}

export const userLabel = (id, info) => {
  const name = esc(info?.n || 'Nomaʼlum');
  return info?.u ? `${name} (@${esc(info.u)})` : `${name} <code>${id}</code>`;
};

// ---- mandatory subscription ----
const MEMBER = new Set(['member', 'administrator', 'creator']);

export async function checkSubscription(ctx, { quiet = false } = {}) {
  if (ctx.isOwner) return true;
  const cfg = await ctx.cfg();
  const channels = cfg.sub?.on ? cfg.sub.channels || [] : [];
  if (!channels.length) return true;
  const cacheKey = `sub:${ctx.scope}:${ctx.uid}`;
  if (await r('GET', cacheKey)) return true;
  const missing = [];
  for (const ch of channels) {
    const m = await ctx.callSafe('getChatMember', { chat_id: ch.id, user_id: ctx.from.id });
    if (!m || !(MEMBER.has(m.status) || (m.status === 'restricted' && m.is_member))) missing.push(ch);
  }
  if (!missing.length) {
    await r('SET', cacheKey, '1', 'EX', 600);
    return true;
  }
  if (!quiet) {
    await ctx.send('📌 Botdan foydalanish uchun quyidagi kanallarga obuna bo‘ling, so‘ng <b>✅ Tekshirish</b> ni bosing:', kb([
      ...missing.map(ch => [urlBtn('➕ ' + (ch.title || ch.id), ch.link)]),
      [btn('✅ Tekshirish', 's:check')],
    ]));
  }
  return false;
}

export async function addChannel(ctx, input) {
  let chatId = null;
  const fwd = ctx.update.message?.forward_origin?.chat || ctx.update.message?.forward_from_chat;
  if (fwd) chatId = fwd.id;
  else {
    const m = String(input || '').trim().match(/^(?:https?:\/\/)?(?:t\.me\/)?@?([A-Za-z][\w]{3,})$/);
    if (m) chatId = '@' + m[1];
    else if (/^-100\d+$/.test(String(input).trim())) chatId = String(input).trim();
  }
  if (!chatId) return { error: 'Kanalni @username ko‘rinishida yuboring yoki kanaldan bitta postni forward qiling.' };
  const chat = await ctx.callSafe('getChat', { chat_id: chatId });
  if (!chat) return { error: 'Kanal topilmadi. Botni kanalga admin qilib qo‘shganingizni tekshiring.' };
  const meMember = await ctx.callSafe('getChatMember', { chat_id: chat.id, user_id: ctx.me.id });
  if (!meMember || meMember.status !== 'administrator') {
    return { error: `Avval botni (@${esc(ctx.me.username)}) «${esc(chat.title)}» kanaliga <b>admin</b> qilib qo‘shing, keyin qayta yuboring.` };
  }
  let link = chat.username ? `https://t.me/${chat.username}` : chat.invite_link;
  if (!link) link = (await ctx.callSafe('createChatInviteLink', { chat_id: chat.id }))?.invite_link;
  if (!link) return { error: 'Kanal havolasini olib bo‘lmadi: botga «havola orqali taklif qilish» huquqini bering.' };
  const cfg = await ctx.cfg();
  const channels = (cfg.sub?.channels || []).filter(c => String(c.id) !== String(chat.id));
  channels.push({ id: chat.id, title: chat.title, link });
  await ctx.saveCfg({ sub: { on: true, channels } });
  return { chat };
}

// ---- broadcast ----
export async function runBroadcast(ctx, job) {
  const started = Date.now();
  const users = job.ids;
  let i = job.pos || 0;
  while (i < users.length && Date.now() - started < 45_000) {
    const chunk = users.slice(i, i + 25);
    const results = await Promise.all(chunk.map(async id => {
      try {
        await ctx.call('copyMessage', { chat_id: id, from_chat_id: job.from, message_id: job.mid });
        return 'ok';
      } catch (e) {
        if (e.retry) await new Promise(res => setTimeout(res, e.retry * 1000));
        return e.code === 403 || e.code === 400 ? 'gone:' + id : 'fail';
      }
    }));
    for (const res of results) {
      if (res === 'ok') job.ok++;
      else { job.fail++; if (res.startsWith('gone:')) await r('SREM', ctx.k('users'), res.slice(5)); }
    }
    i += chunk.length;
    if (i < users.length) await new Promise(res => setTimeout(res, 1000));
  }
  job.pos = i;
  const done = i >= users.length;
  if (done) await r('DEL', ctx.k('bcjob'));
  else await setJ(ctx.k('bcjob'), job, 86400);
  const text = `📢 Xabar yuborish: ${done ? '<b>tugadi</b>' : 'davom etmoqda'}\n✅ Yetdi: ${job.ok}\n❌ Yetmadi: ${job.fail}\n` +
    (done ? '' : `⏳ Qoldi: ${users.length - i}`);
  await ctx.send(text, done ? {} : kb([[btn('▶️ Davom ettirish', 'a:bc_go')]]));
}

export async function stats(ctx) {
  const [total, d0] = await pipe([['SCARD', ctx.k('users')], ['GET', ctx.k('day:' + today())]]);
  return { total: Number(total || 0), today: Number(d0 || 0) };
}
