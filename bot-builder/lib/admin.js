// Admin panel shared by every bot: the main builder bot (super admin) and each created bot (its owner).
import { r, getJ, setJ, hgetallJ } from './db.js';
import { esc } from './tg.js';
import { kb, btn, stats, runBroadcast, addChannel, userLabel } from './core.js';
import { extrasRows, extrasCallback, extrasInput } from './extras.js';

const back = [btn('⬅️ Orqaga', 'a:home')];

export async function adminHome(ctx, extraRows = []) {
  const s = await stats(ctx);
  const title = ctx.scope === 'main' ? '👑 <b>Bosh admin panel</b>' : `⚙️ <b>@${esc(ctx.me.username)} — admin panel</b>`;
  return ctx.edit(`${title}\n\n👥 Foydalanuvchilar: <b>${s.total}</b>\n🆕 Bugun: <b>${s.today}</b>`, kb([
    [btn('📊 Statistika', 'a:stats'), btn('📢 Hammaga xabar', 'a:bc')],
    [btn('📌 Majburiy obuna', 'a:sub'), btn('✏️ Start matni', 'a:start_text')],
    ...extraRows,
    ...extrasRows(ctx),
    ...(ctx.scope !== 'main' && ctx.isRealOwner ? [[btn(`👮 Adminlar (${(ctx.bot?.admins || []).length})`, 'a:adm')]] : []),
    [btn('❌ Yopish', 'a:close')],
  ]));
}

async function subMenu(ctx) {
  const cfg = await ctx.cfg();
  const sub = cfg.sub || { on: false, channels: [] };
  const list = (sub.channels || []).map((c, i) => `${i + 1}. ${esc(c.title || c.id)}`).join('\n') || '— kanal qo‘shilmagan —';
  return ctx.edit(`📌 <b>Majburiy obuna</b>: ${sub.on ? '✅ yoqilgan' : '⏸ o‘chirilgan'}\n\n${list}\n\n` +
    'Kanal qo‘shish uchun avval botni o‘sha kanalga admin qiling.', kb([
    [btn('➕ Kanal qo‘shish', 'a:sub_add'), btn(sub.on ? '⏸ O‘chirish' : '✅ Yoqish', 'a:sub_toggle')],
    ...(sub.channels || []).map((c, i) => [btn('🗑 ' + (c.title || c.id), 'a:sub_del:' + i)]),
    back,
  ]));
}

/** Generic admin callbacks. Returns true when handled. */
export async function adminCallback(ctx, action, arg, home) {
  switch (action) {
    case 'home': await ctx.clearState(); await home(); return true;
    case 'close': await ctx.clearState(); await ctx.callSafe('deleteMessage', { chat_id: ctx.chatId, message_id: ctx.msg.message_id }); return true;
    case 'stats': {
      const s = await stats(ctx);
      const days = [];
      for (let d = 1; d <= 6; d++) {
        const day = new Date(Date.now() + 5 * 3600e3 - d * 86400e3).toISOString().slice(0, 10);
        days.push(`${day.slice(5)}: ${Number((await r('GET', ctx.k('day:' + day))) || 0)}`);
      }
      const recent = (await r('LRANGE', ctx.k('recent'), 0, 9)) || [];
      const infos = await Promise.all(recent.map(id => r('HGET', ctx.k('info'), id)));
      const lastList = recent.map((id, i) => '• ' + userLabel(id, infos[i] ? JSON.parse(infos[i]) : null)).join('\n');
      await ctx.edit(`📊 <b>Statistika</b>\n\n👥 Jami: <b>${s.total}</b>\n🆕 Bugun: <b>${s.today}</b>\n` +
        `📅 Oldingi kunlar:\n${days.join('\n')}\n\n🕐 Oxirgi qo‘shilganlar:\n${lastList || '—'}`, kb([back]));
      return true;
    }
    case 'bc': {
      const job = await getJ(ctx.k('bcjob'));
      if (job) {
        await ctx.edit(`📢 Tugallanmagan xabar bor: ${job.pos}/${job.ids.length} yuborilgan.`, kb([
          [btn('▶️ Davom ettirish', 'a:bc_go'), btn('🗑 Bekor qilish', 'a:bc_cancel')], back]));
        return true;
      }
      await ctx.setState('a:bc');
      await ctx.edit('📢 Hamma foydalanuvchilarga yuboriladigan xabarni yuboring (matn, rasm, video — istalgani).', kb([back]));
      return true;
    }
    case 'bc_go': {
      const job = await getJ(ctx.k('bcjob'));
      if (!job) { await ctx.answer('Yuboriladigan xabar yo‘q'); return true; }
      await ctx.answer('Davom etyapti…');
      await runBroadcast(ctx, job);
      return true;
    }
    case 'bc_cancel': await r('DEL', ctx.k('bcjob')); await home(); return true;
    case 'bc_yes': {
      const st = await ctx.state();
      if (st?.step !== 'a:bc_confirm') { await ctx.answer('Eskirgan'); return true; }
      await ctx.clearState();
      const ids = (await r('SMEMBERS', ctx.k('users'))) || [];
      const job = { from: ctx.chatId, mid: st.data.mid, ids, pos: 0, ok: 0, fail: 0 };
      await ctx.edit(`⏳ ${ids.length} ta foydalanuvchiga yuborilmoqda…`);
      await runBroadcast(ctx, job);
      return true;
    }
    case 'sub': await subMenu(ctx); return true;
    case 'sub_add':
      await ctx.setState('a:sub_add');
      await ctx.edit('Kanal @username ni yuboring yoki kanaldan bitta postni forward qiling.\n\n' +
        `⚠️ Avval @${esc(ctx.me.username)} ni kanalga <b>admin</b> qiling.`, kb([back]));
      return true;
    case 'sub_toggle': {
      const cfg = await ctx.cfg();
      const sub = cfg.sub || { channels: [] };
      if (!sub.on && !(sub.channels || []).length) { await ctx.answer('Avval kanal qo‘shing', true); return true; }
      await ctx.saveCfg({ sub: { ...sub, on: !sub.on } });
      await subMenu(ctx);
      return true;
    }
    case 'sub_del': {
      const cfg = await ctx.cfg();
      const channels = (cfg.sub?.channels || []).filter((_, i) => i !== Number(arg));
      await ctx.saveCfg({ sub: { on: Boolean(cfg.sub?.on && channels.length), channels } });
      await subMenu(ctx);
      return true;
    }
    case 'start_text': {
      const cfg = await ctx.cfg();
      await ctx.setState('a:start_text');
      await ctx.edit('✏️ /start bosilganda chiqadigan yangi matnni yuboring.\n<code>{name}</code> — foydalanuvchi ismi.\n\n' +
        `Hozirgisi:\n${esc(cfg.startText || '(standart matn)')}`, kb([[btn('♻️ Standartga qaytarish', 'a:start_reset')], back]));
      return true;
    }
    case 'adm': await adminsMenu(ctx); return true;
    case 'adm_add':
      if (!ctx.isRealOwner) { await ctx.answer('Faqat bot egasi uchun', true); return true; }
      if ((ctx.bot.admins || []).length >= MAX_ADMINS) { await ctx.answer(`Ko‘pi bilan ${MAX_ADMINS} ta admin`, true); return true; }
      await ctx.setState('a:adm_add');
      await ctx.edit('👮 Yangi admin qo‘shish:\n\n• uning <b>ID raqamini</b> yuboring,\n• yoki <b>@username</b> ini (u avval botga /start bosgan bo‘lishi kerak),\n' +
        '• yoki uning biror xabarini shu yerga <b>forward</b> qiling.\n\nAdmin botni to‘liq boshqara oladi (panel, hammaga xabar, mahsulotlar), buyurtma va arizalar unga ham keladi. ' +
        'Adminlarni faqat siz qo‘sha va o‘chira olasiz.', kb([[btn('⬅️ Orqaga', 'a:adm')]]));
      return true;
    case 'adm_del': {
      if (!ctx.isRealOwner) { await ctx.answer('Faqat bot egasi uchun', true); return true; }
      ctx.bot.admins = (ctx.bot.admins || []).map(String).filter(id => id !== String(arg));
      await setJ('bot:' + ctx.scope, ctx.bot);
      await ctx.callSafe('sendMessage', { chat_id: arg, text: `ℹ️ Siz @${ctx.me.username} botining adminlari ro‘yxatidan chiqarildingiz.` });
      await ctx.answer('🗑 O‘chirildi');
      await adminsMenu(ctx);
      return true;
    }
    case 'start_reset': await ctx.saveCfg({ startText: '' }); await ctx.answer('Standart matn qo‘yildi'); await home(); return true;
    default: return extrasCallback(ctx, action, arg);
  }
}

/** Generic admin text inputs (state steps that start with "a:"). */
export async function adminInput(ctx, st, home) {
  const m = ctx.update.message;
  switch (st.step) {
    case 'a:bc':
      await ctx.setState('a:bc_confirm', { mid: m.message_id });
      await ctx.send('Shu xabarni hammaga yuboraymi?', kb([[btn('✅ Ha, yubor', 'a:bc_yes'), btn('❌ Yo‘q', 'a:home')]]));
      return true;
    case 'a:sub_add': {
      const res = await addChannel(ctx, ctx.text);
      if (res.error) { await ctx.send('⚠️ ' + res.error); return true; }
      await ctx.clearState();
      await ctx.send(`✅ «${esc(res.chat.title)}» majburiy obunaga qo‘shildi.`);
      await home(true);
      return true;
    }
    case 'a:adm_add': {
      if (!ctx.isRealOwner) return false;
      const info = await hgetallJ(ctx.k('info'));
      let id = m.forward_origin?.sender_user?.id || m.forward_from?.id || '';
      const t = ctx.text.trim();
      if (!id && /^\d{5,15}$/.test(t)) id = t;
      if (!id && /^@?\w{4,32}$/.test(t)) {
        const u = t.replace(/^@/, '').toLowerCase();
        id = Object.keys(info).find(k => String(info[k]?.u || '').toLowerCase() === u) || '';
        if (!id) { await ctx.send('❌ Bu @username botda topilmadi. U avval botga /start bossin yoki ID raqamini yuboring.'); return true; }
      }
      if (!id && m.forward_origin?.type === 'hidden_user') { await ctx.send('❌ Bu odam profilida forwardni yopgan. ID raqamini yuboring.'); return true; }
      if (!id) { await ctx.send('ID raqam, @username yoki forward xabar yuboring.'); return true; }
      id = String(id);
      if (id === ctx.ownerId) { await ctx.send('Siz allaqachon bot egasisiz 🙂'); return true; }
      const admins = (ctx.bot.admins || []).map(String);
      if (!admins.includes(id)) admins.push(id);
      ctx.bot.admins = admins.slice(0, MAX_ADMINS);
      await setJ('bot:' + ctx.scope, ctx.bot);
      await ctx.clearState();
      const ok = await ctx.callSafe('sendMessage', { chat_id: id, parse_mode: 'HTML',
        text: `👮 Siz @${esc(ctx.me.username)} botiga <b>admin</b> qilib tayinlandingiz.\nBoshqarish uchun: /admin` });
      await ctx.send(`✅ ${userLabel(id, info[id])} admin qilindi.` + (ok ? '' : '\n⚠️ Unga xabar yetmadi — u botga /start bosishi kerak.'));
      await adminsMenu(ctx);
      return true;
    }
    case 'a:start_text':
      if (!ctx.text) { await ctx.send('Matn yuboring.'); return true; }
      await ctx.saveCfg({ startText: ctx.text.slice(0, 3500) });
      await ctx.clearState();
      await ctx.send('✅ Start matni saqlandi.');
      await home(true);
      return true;
    default: return extrasInput(ctx, st);
  }
}

const MAX_ADMINS = 10;

async function adminsMenu(ctx) {
  if (!ctx.isRealOwner) return ctx.answer('Faqat bot egasi uchun', true);
  const admins = (ctx.bot.admins || []).map(String);
  const info = await hgetallJ(ctx.k('info'));
  return ctx.edit(`👮 <b>Adminlar</b> (${admins.length}/${MAX_ADMINS})\n\n👑 Egasi: siz\n` +
    (admins.map((id, i) => `${i + 1}. ${userLabel(id, info[id])} <code>${id}</code>`).join('\n') || 'Hali qo‘shimcha admin yo‘q.'), kb([
    [btn('➕ Admin qo‘shish', 'a:adm_add')],
    ...admins.map(id => [btn(`🗑 ${info[id]?.n || id} ni o‘chirish`, 'a:adm_del:' + id)]),
    back]));
}

export const startText = (cfg, ctx, fallback) =>
  (cfg.startText ? esc(cfg.startText) : fallback).replace(/\{name\}/g, esc(ctx.from?.first_name || ''));

export { setJ };
