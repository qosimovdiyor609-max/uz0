// File library, vacancies, polls, quotes, dictionary, timetable.
import { getJ, setJ, hgetallJ } from '../db.js';
import { r, esc, kb, btn, back, panelBtn, menu, uid, who, toOwner, textSettings, pairs } from './_kit.js';

// ---------------- file library ----------------
const fileOf = m =>
  m.document ? { type: 'document', id: m.document.file_id, name: m.document.file_name }
    : m.audio ? { type: 'audio', id: m.audio.file_id, name: [m.audio.performer, m.audio.title].filter(Boolean).join(' — ') }
      : m.video ? { type: 'video', id: m.video.file_id } : m.photo ? { type: 'photo', id: m.photo[m.photo.length - 1].file_id }
        : m.voice ? { type: 'voice', id: m.voice.file_id } : null;
const SEND = { document: 'sendDocument', audio: 'sendAudio', video: 'sendVideo', photo: 'sendPhoto', voice: 'sendVoice' };

export const fayl = {
  id: 'fayl',
  emoji: '📚',
  title: 'Fayl / kitob / musiqa kutubxonasi',
  desc: 'Kitob (PDF), musiqa, fayllarni nom va kod bilan joylaysiz; foydalanuvchi ro‘yxatdan tanlaydi yoki nomini/kodini yozib topadi.',
  startText: 'Salom, {name}! 📚\nKerakli fayl nomini yoki kodini yozing, yoki «📚 Ro‘yxat» ni bosing.',
  menu: menu([['📚 Ro‘yxat']]),
  adminRows: () => [[btn('➕ Fayl qo‘shish', 't:add'), btn('🗑 Fayllar', 't:list')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'add') { await ctx.setState('t:fadd'); await ctx.edit('Faylni yuboring (PDF, musiqa, video, rasm — istalgani):', kb([back])); return true; }
    if (action === 'list') {
      const all = await hgetallJ(ctx.k('files'));
      await ctx.edit(Object.keys(all).length ? 'O‘chirish uchun bosing:' : 'Fayl yo‘q.', kb([
        ...Object.entries(all).slice(0, 50).map(([code, f]) => [btn(`🗑 ${code} — ${f.title}`.slice(0, 60), 't:del:' + code)]), back]));
      return true;
    }
    if (action === 'del') { await r('HDEL', ctx.k('files'), arg); return this.onAdmin(ctx, 'list'); }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:fadd') {
      const f = fileOf(ctx.update.message);
      if (!f) { await ctx.send('Fayl yuboring.'); return true; }
      await ctx.setState('t:ftitle', f);
      await ctx.send(`Fayl nomini yozing${f.name ? ` (yoki «-» — «${esc(f.name)}» qoladi)` : ''}:`);
      return true;
    }
    if (st.step === 't:ftitle') {
      const title = (ctx.text === '-' && st.data.name) ? st.data.name : ctx.text;
      if (!title) { await ctx.send('Nomini yozing.'); return true; }
      const code = String(Number(await r('INCR', ctx.k('fileno'))));
      await r('HSET', ctx.k('files'), code, JSON.stringify({ ...st.data, title: title.slice(0, 100) }));
      await ctx.clearState();
      await ctx.send(`✅ Qo‘shildi. Kod: <code>${code}</code>`, kb([[btn('➕ Yana', 't:add')], panelBtn]));
      return true;
    }
    return false;
  },
  async onMessage(ctx) {
    const all = await hgetallJ(ctx.k('files'));
    if (ctx.text === '📚 Ro‘yxat') {
      const list = Object.entries(all);
      if (!list.length) return ctx.send('Hozircha fayl yo‘q.');
      return ctx.send('📚 <b>Ro‘yxat</b> — kodini yozing yoki bosing:\n\n' + list.slice(0, 60).map(([c, f]) => `<code>${c}</code> — ${esc(f.title)}`).join('\n'),
        kb(pairs(list.slice(0, 30).map(([c]) => btn(c, 'u:f:' + c)))));
    }
    const q = ctx.text.toLowerCase();
    if (!q) return ctx.send('Fayl nomi yoki kodini yozing.');
    const hit = all[q] ? [[q, all[q]]] : Object.entries(all).filter(([, f]) => f.title.toLowerCase().includes(q)).slice(0, 10);
    if (!hit.length) return ctx.send('❌ Topilmadi. «📚 Ro‘yxat» ni ko‘ring.');
    if (hit.length === 1) return sendFile(ctx, hit[0][1]);
    return ctx.send('Topildi, tanlang:', kb(hit.map(([c, f]) => [btn(f.title.slice(0, 60), 'u:f:' + c)])));
  },
  async onCallback(ctx, action, arg) {
    if (action !== 'f') return false;
    const f = await r('HGET', ctx.k('files'), arg);
    await ctx.answer();
    if (f) await sendFile(ctx, JSON.parse(f));
    return true;
  },
};
const sendFile = (ctx, f) => ctx.call(SEND[f.type], { chat_id: ctx.chatId, [f.type]: f.id, caption: f.title });

// ---------------- vacancies ----------------
export const vakansiya = {
  id: 'vakansiya',
  emoji: '💼',
  title: 'Ish e’lonlari (vakansiya)',
  desc: 'Vakansiyalarni joylaysiz; nomzod ro‘yxatdan tanlab, ism, telefon va o‘zi haqida (yoki rezyume fayl) yuboradi — ariza sizga keladi.',
  startText: 'Salom, {name}! 💼\nBo‘sh ish o‘rinlarini ko‘rish uchun «💼 Vakansiyalar» ni bosing.',
  menu: menu([['💼 Vakansiyalar']]),
  adminRows: () => [[btn('➕ Vakansiya qo‘shish', 't:add'), btn('🗑 Vakansiyalar', 't:list')]],
  async onAdmin(ctx, action, arg) {
    if (action === 'add') { await ctx.setState('t:vtitle'); await ctx.edit('Lavozim nomini yozing (masalan: Sotuvchi):', kb([back])); return true; }
    if (action === 'list') {
      const all = await hgetallJ(ctx.k('vac'));
      await ctx.edit(Object.keys(all).length ? 'O‘chirish uchun bosing:' : 'Vakansiya yo‘q.', kb([...Object.entries(all).map(([id, v]) => [btn('🗑 ' + v.title, 't:del:' + id)]), back]));
      return true;
    }
    if (action === 'del') { await r('HDEL', ctx.k('vac'), arg); return this.onAdmin(ctx, 'list'); }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:vtitle') { await ctx.setState('t:vdesc', { title: ctx.text.slice(0, 60) }); await ctx.send('Talablar, maosh, ish vaqti va manzilni yozing:'); return true; }
    if (st.step === 't:vdesc') {
      await r('HSET', ctx.k('vac'), uid(), JSON.stringify({ ...st.data, desc: ctx.text.slice(0, 2500) }));
      await ctx.clearState();
      await ctx.send('✅ Vakansiya qo‘shildi.', kb([[btn('➕ Yana', 't:add')], panelBtn]));
      return true;
    }
    return false;
  },
  async onMessage(ctx) {
    const st = await ctx.state();
    const m = ctx.update.message;
    const steps = ['Ism-familiyangiz?', 'Telefon raqamingiz?', 'Tajribangiz va o‘zingiz haqingizda qisqacha yozing (yoki rezyume faylini yuboring):'];
    if (st?.step === 'u:vapp') {
      const ans = [...st.data.ans, ctx.text || (m.document ? '[rezyume fayl]' : '-')];
      if (ans.length < steps.length) { await ctx.setState('u:vapp', { ...st.data, ans }); return ctx.send(steps[ans.length]); }
      await ctx.clearState();
      await toOwner(ctx, `💼 <b>Ariza: ${esc(st.data.title)}</b>\n👤 ${who(ctx)}\n\n<b>Ism:</b> ${esc(ans[0])}\n<b>Tel:</b> ${esc(ans[1])}\n<b>Haqida:</b> ${esc(ans[2])}`);
      if (m.document) await ctx.call('copyMessage', { chat_id: ctx.ownerId, from_chat_id: ctx.chatId, message_id: m.message_id }).catch(() => {});
      return ctx.send('✅ Arizangiz yuborildi! Mos kelsa, siz bilan bog‘lanamiz.', this.menu);
    }
    if (ctx.text === '💼 Vakansiyalar') {
      const all = Object.entries(await hgetallJ(ctx.k('vac')));
      if (!all.length) return ctx.send('Hozircha bo‘sh ish o‘rni yo‘q.');
      return ctx.send('💼 Vakansiyani tanlang:', kb(all.map(([id, v]) => [btn(v.title, 'u:v:' + id)])));
    }
    return ctx.send('Tugmani bosing 👇', this.menu);
  },
  async onCallback(ctx, action, arg) {
    const v = JSON.parse((await r('HGET', ctx.k('vac'), arg)) || 'null');
    if (!v) { await ctx.answer('Vakansiya yopilgan', true); return true; }
    if (action === 'v') { await ctx.edit(`💼 <b>${esc(v.title)}</b>\n\n${esc(v.desc)}`, kb([[btn('📩 Ariza topshirish', 'u:a:' + arg)]])); return true; }
    if (action === 'a') { await ctx.setState('u:vapp', { title: v.title, ans: [] }); await ctx.answer(); await ctx.send('Ism-familiyangiz?'); return true; }
    return false;
  },
};

// ---------------- poll ----------------
const bar = (n, total) => '▓'.repeat(Math.round((total ? n / total : 0) * 10)).padEnd(10, '░');
export const sorovnoma = {
  id: 'sorovnoma',
  emoji: '🗳',
  title: 'So‘rovnoma / ovoz berish',
  desc: 'Savol va variantlar yozasiz; har kim bir marta ovoz beradi, natijalar foizda ko‘rinadi.',
  startText: 'Salom, {name}! 🗳\nOvoz berish uchun «🗳 Ovoz berish» ni bosing.',
  menu: menu([['🗳 Ovoz berish', '📊 Natijalar']]),
  adminRows: () => [[btn('🆕 Yangi so‘rovnoma', 't:new'), btn('📊 Natijalar', 't:res')]],
  async onAdmin(ctx, action) {
    if (action === 'new') { await ctx.setState('t:pq'); await ctx.edit('Savolni yozing (eski so‘rovnoma o‘chadi):', kb([back])); return true; }
    if (action === 'res') { await showPoll(ctx, true); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step === 't:pq') { await ctx.setState('t:po', { q: ctx.text.slice(0, 250) }); await ctx.send('Variantlarni har birini yangi qatordan yozing (2–10 ta):'); return true; }
    if (st.step === 't:po') {
      const o = ctx.text.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10).map(s => s.slice(0, 50));
      if (o.length < 2) { await ctx.send('Kamida 2 ta variant.'); return true; }
      await setJ(ctx.k('poll'), { q: st.data.q, o });
      await r('DEL', ctx.k('votes'));
      await ctx.clearState();
      await ctx.send('✅ So‘rovnoma tayyor. Hammaga xabar orqali e’lon qilishingiz mumkin.', kb([panelBtn]));
      return true;
    }
    return false;
  },
  async onMessage(ctx) {
    if (ctx.text === '🗳 Ovoz berish') {
      const poll = await getJ(ctx.k('poll'));
      if (!poll) return ctx.send('Hozircha so‘rovnoma yo‘q.');
      if (await r('HGET', ctx.k('votes'), ctx.uid)) return showPoll(ctx);
      return ctx.send(`🗳 <b>${esc(poll.q)}</b>`, kb(poll.o.map((o, i) => [btn(o, 'u:v:' + i)])));
    }
    if (ctx.text === '📊 Natijalar') return showPoll(ctx);
    return ctx.send('Tugmalardan foydalaning 👇', this.menu);
  },
  async onCallback(ctx, action, arg) {
    if (action !== 'v') return false;
    const poll = await getJ(ctx.k('poll'));
    if (!poll || !poll.o[Number(arg)]) { await ctx.answer('So‘rovnoma yopilgan', true); return true; }
    if (await r('HGET', ctx.k('votes'), ctx.uid)) { await ctx.answer('Siz allaqachon ovoz bergansiz', true); return true; }
    await r('HSET', ctx.k('votes'), ctx.uid, arg);
    await ctx.answer('✅ Ovozingiz qabul qilindi');
    await showPoll(ctx);
    return true;
  },
};
async function showPoll(ctx, edit = false) {
  const poll = await getJ(ctx.k('poll'));
  if (!poll) return ctx.send('So‘rovnoma yo‘q.');
  const votes = Object.values(await hgetallJ(ctx.k('votes'))).map(Number);
  const total = votes.length;
  const lines = poll.o.map((o, i) => {
    const n = votes.filter(v => v === i).length;
    return `${esc(o)}\n${bar(n, total)} ${total ? Math.round(n * 100 / total) : 0}% (${n})`;
  });
  const text = `📊 <b>${esc(poll.q)}</b>\n\n${lines.join('\n\n')}\n\n👥 Jami: ${total}`;
  return edit ? ctx.edit(text, kb([back])) : ctx.send(text);
}

// ---------------- quotes ----------------
const DEFAULT_QUOTES = ['Har bir katta ish kichik qadamdan boshlanadi.', 'Bugun qilgan mehnating — ertangi g‘alabang.',
  'Xato qilmagan odam hech narsa qilmagan odamdir.', 'Bilim — eng yaxshi boylik.', 'Sabr — muvaffaqiyat kaliti.'];
export const iqtibos = {
  id: 'iqtibos',
  emoji: '💭',
  title: 'Iqtiboslar / kunlik maslahat',
  desc: 'O‘zingiz iqtibos, maslahat yoki faktlar qo‘shasiz; foydalanuvchi tasodifiy yoki «kun iqtibosi»ni oladi.',
  startText: 'Salom, {name}! 💭\nIlhom kerakmi? Tugmani bosing.',
  menu: menu([['💭 Iqtibos', '📅 Kun iqtibosi']]),
  adminRows: () => [[btn('➕ Iqtiboslar qo‘shish', 't:add'), btn('🧹 Tozalash', 't:clear')]],
  async onAdmin(ctx, action) {
    if (action === 'add') { await ctx.setState('t:qadd'); await ctx.edit('Iqtiboslarni yuboring — har birini yangi qatordan:', kb([back])); return true; }
    if (action === 'clear') { await setJ(ctx.k('quotes'), []); await ctx.answer('Tozalandi (standart iqtiboslar ishlaydi)', true); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:qadd') return false;
    const add = ctx.text.split('\n').map(s => s.trim()).filter(Boolean);
    const all = [...(await getJ(ctx.k('quotes'), [])), ...add].slice(-1000);
    await setJ(ctx.k('quotes'), all);
    await ctx.clearState();
    await ctx.send(`✅ ${add.length} ta qo‘shildi. Jami: ${all.length}`, kb([panelBtn]));
    return true;
  },
  async onMessage(ctx) {
    const list = (await getJ(ctx.k('quotes'), [])).length ? await getJ(ctx.k('quotes'), []) : DEFAULT_QUOTES;
    if (ctx.text === '💭 Iqtibos') return ctx.send('💭 ' + esc(list[Math.floor(Math.random() * list.length)]));
    if (ctx.text === '📅 Kun iqtibosi') {
      const day = Math.floor((Date.now() + 5 * 3600e3) / 86400e3);
      return ctx.send('📅 <b>Kun iqtibosi</b>\n\n' + esc(list[day % list.length]));
    }
    return ctx.send('Tugmalardan foydalaning 👇', this.menu);
  },
};

// ---------------- dictionary ----------------
export const lugat = {
  id: 'lugat',
  emoji: '🔤',
  title: 'Lug‘at va so‘z yodlash',
  desc: 'So‘z juftlarini qo‘shasiz (apple - olma); foydalanuvchi so‘z yozib tarjimasini oladi yoki mashq (test) ishlaydi.',
  startText: 'Salom, {name}! 🔤\nSo‘z yozing — tarjimasini aytaman. Yoki «🎯 Mashq» qiling.',
  menu: menu([['🎯 Mashq', '📖 So‘zlar soni']]),
  adminRows: () => [[btn('➕ So‘zlar qo‘shish', 't:add'), btn('🧹 Tozalash', 't:clear')]],
  async onAdmin(ctx, action) {
    if (action === 'add') { await ctx.setState('t:wadd'); await ctx.edit('So‘zlarni <code>so‘z - tarjima</code> ko‘rinishida, har birini yangi qatordan yuboring:', kb([back])); return true; }
    if (action === 'clear') { await r('DEL', ctx.k('words')); await ctx.answer('Tozalandi', true); return true; }
    return false;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:wadd') return false;
    const pairsIn = ctx.text.split('\n').map(l => l.split(/\s+[-—–=]\s+/)).filter(p => p.length === 2 && p[0] && p[1]);
    if (!pairsIn.length) { await ctx.send('Format: <code>apple - olma</code>'); return true; }
    for (const [a, b] of pairsIn) await r('HSET', ctx.k('words'), a.trim().toLowerCase(), b.trim());
    await ctx.clearState();
    await ctx.send(`✅ ${pairsIn.length} ta so‘z qo‘shildi. Jami: ${await r('HLEN', ctx.k('words'))}`, kb([panelBtn]));
    return true;
  },
  async onMessage(ctx) {
    const words = await hgetallJ(ctx.k('words'));
    if (ctx.text === '📖 So‘zlar soni') return ctx.send(`📖 Lug‘atda ${Object.keys(words).length} ta so‘z bor.`);
    if (ctx.text === '🎯 Mashq') return quizWord(ctx, words);
    const q = ctx.text.toLowerCase();
    if (!q) return;
    if (words[q]) return ctx.send(`🔤 <b>${esc(q)}</b> — ${esc(words[q])}`);
    const back2 = Object.entries(words).find(([, v]) => String(v).toLowerCase() === q);
    if (back2) return ctx.send(`🔤 <b>${esc(q)}</b> — ${esc(back2[0])}`);
    return ctx.send('❌ Bu so‘z lug‘atda yo‘q.');
  },
  async onCallback(ctx, action, arg) {
    if (action !== 'w') return false;
    const [ok] = arg.split('.');
    await ctx.answer(ok === '1' ? '✅ To‘g‘ri!' : '❌ Noto‘g‘ri');
    await quizWord(ctx, await hgetallJ(ctx.k('words')), true);
    return true;
  },
};
async function quizWord(ctx, words, edit = false) {
  const keys = Object.keys(words);
  if (keys.length < 4) return ctx.send('Mashq uchun lug‘atda kamida 4 ta so‘z bo‘lishi kerak.');
  const shuffle = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
  const [right, ...others] = shuffle(keys);
  const options = shuffle([right, ...others.slice(0, 3)]);
  const text = `🎯 <b>${esc(right)}</b> — tarjimasi qaysi?`;
  const markup = kb(options.map(k => [btn(String(words[k]).slice(0, 50), `u:w:${k === right ? 1 : 0}.${options.indexOf(k)}`)]));
  return edit ? ctx.edit(text, markup) : ctx.send(text, markup);
}

// ---------------- timetable ----------------
const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];
export const jadval = {
  id: 'jadval',
  emoji: '🗓',
  title: 'Dars / ish jadvali',
  desc: 'Har bir kun uchun jadvalni yozasiz; foydalanuvchi «Bugun», «Ertaga» yoki kunni tanlab ko‘radi.',
  startText: 'Salom, {name}! 🗓\nJadvalni ko‘rish uchun tugmani bosing.',
  menu: menu([['📅 Bugun', '➡️ Ertaga'], ['🗓 Haftalik']]),
  adminRows: () => pairs(DAYS.map((d, i) => btn('✏️ ' + d, 't:day:' + i))),
  async onAdmin(ctx, action, arg) {
    if (action !== 'day') return false;
    const cfg = await ctx.cfg();
    await ctx.setState('t:day', { i: Number(arg) });
    await ctx.edit(`✏️ <b>${DAYS[arg]}</b> jadvalini yozing (dam olish bo‘lsa «-»):\n\nHozirgi:\n${esc(cfg.days?.[arg] || '—')}`, kb([back]));
    return true;
  },
  async onAdminInput(ctx, st) {
    if (st.step !== 't:day') return false;
    const cfg = await ctx.cfg();
    const days = [...(cfg.days || Array(7).fill(''))];
    days[st.data.i] = ctx.text === '-' ? '' : ctx.text.slice(0, 1500);
    await ctx.saveCfg({ days });
    await ctx.clearState();
    await ctx.send(`✅ ${DAYS[st.data.i]} saqlandi.`, kb([panelBtn]));
    return true;
  },
  async onMessage(ctx) {
    const cfg = await ctx.cfg();
    const dayIdx = off => (new Date(Date.now() + 5 * 3600e3 + off * 86400e3).getUTCDay() + 6) % 7;
    const show = i => `🗓 <b>${DAYS[i]}</b>\n\n${esc(cfg.days?.[i] || 'Dam olish 😊')}`;
    if (ctx.text === '📅 Bugun') return ctx.send(show(dayIdx(0)));
    if (ctx.text === '➡️ Ertaga') return ctx.send(show(dayIdx(1)));
    if (ctx.text === '🗓 Haftalik') return ctx.send(DAYS.map((d, i) => `<b>${d}</b>\n${esc(cfg.days?.[i] || '—')}`).join('\n\n'));
    return ctx.send('Tugmalardan foydalaning 👇', this.menu);
  },
};
