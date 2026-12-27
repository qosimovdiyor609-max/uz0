// Handles updates for a bot that a user created through the builder.
import { getJ } from './db.js';
import { decrypt } from './tg.js';
import { Ctx, kb, btn, touchUser, checkSubscription } from './core.js';
import { adminHome, adminCallback, adminInput, startText } from './admin.js';
import { byId } from './templates/index.js';
import { trackActive, handlePayment, aiFallback } from './extras.js';

async function footer(ctx) {
  const main = await getJ('b:main:cfg', {});
  if (main.footer === false || !main.username) return '';
  return `\n\n<i>🤖 @${main.username} orqali yasalgan</i>`;
}

export async function handleChild(botId, update) {
  const bot = await getJ('bot:' + botId);
  if (!bot) return;
  const token = decrypt(bot.tok);
  const ctx = new Ctx({ token, scope: botId, update, bot, me: { id: Number(botId), username: bot.username } });
  const tpl = byId[bot.tpl];
  if (!tpl) return;
  // Group / supergroup messages go to templates that work in groups (moderator, birthdays…).
  if (ctx.msg && !ctx.isPrivate && !ctx.cb) {
    if (tpl.onGroup && !bot.blocked && !bot.paused) await tpl.onGroup(ctx);
    return;
  }
  if (!bot.blocked && (await handlePayment(ctx, update))) return;
  if (!ctx.from) return;

  if (bot.blocked) {
    if (ctx.text.startsWith('/start')) await ctx.send('⛔ Bu bot vaqtincha bloklangan.');
    return;
  }
  if (bot.paused && !ctx.isOwner) return;

  const home = () => adminHome(ctx, tpl.adminRows ? tpl.adminRows(ctx) : []);

  // ---- callbacks ----
  if (ctx.cb) {
    const [kind, action, ...rest] = (ctx.cb.data || '').split(':');
    const arg = rest.join(':');
    if (kind === 's' && action === 'check') {
      if (await checkSubscription(ctx, { quiet: true })) {
        await ctx.answer('✅ Rahmat!');
        await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: ctx.msg.message_id });
        await sendStart(ctx, tpl);
      } else await ctx.answer('Hali hamma kanallarga obuna bo‘lmadingiz', true);
      return;
    }
    if (kind === 'a' || kind === 't') {
      if (!ctx.isOwner) return ctx.answer('Faqat bot egasi uchun', true);
      const done = kind === 'a' ? await adminCallback(ctx, action, arg, home) : await tpl.onAdmin?.(ctx, action, arg);
      if (!done) await ctx.answer();
      else await ctx.answer();
      return;
    }
    if (kind === 'u') {
      if (!(await checkSubscription(ctx))) return ctx.answer();
      if (!(await tpl.onCallback?.(ctx, action, arg))) await ctx.answer();
    }
    return;
  }

  // ---- messages ----
  const isNew = await touchUser(ctx);
  await trackActive(ctx);
  if (ctx.text === '/admin') {
    if (!ctx.isOwner) return ctx.send('Bu buyruq faqat bot egasi uchun.');
    await ctx.clearState();
    return home();
  }
  if (ctx.text.startsWith('/start')) {
    await ctx.clearState();
    if (isNew && tpl.onNewUser) await tpl.onNewUser(ctx, ctx.text.split(' ')[1]);
    if (!(await checkSubscription(ctx))) return;
    return sendStart(ctx, tpl);
  }
  if (ctx.isOwner) {
    const st = await ctx.state();
    if (st?.step?.startsWith('a:')) { if (await adminInput(ctx, st, () => home())) return; }
    if (st?.step?.startsWith('t:')) { if (await tpl.onAdminInput?.(ctx, st)) return; }
  }
  if (!(await checkSubscription(ctx))) return;
  if (await aiFallback(ctx, tpl)) return;
  return tpl.onMessage(ctx);
}

async function sendStart(ctx, tpl) {
  const cfg = await ctx.cfg();
  let text = startText(cfg, ctx, tpl.startText) + (await footer(ctx));
  if (ctx.isOwner) text += ctx.isRealOwner ? '\n\n⚙️ Siz bot egasisiz: boshqaruv uchun /admin' : '\n\n⚙️ Siz bot adminisiz: boshqaruv uchun /admin';
  const extra = tpl.onStartExtra ? await tpl.onStartExtra(ctx) : null;
  return ctx.send(text, extra || tpl.menu || { reply_markup: { remove_keyboard: true } });
}

export { kb, btn };
