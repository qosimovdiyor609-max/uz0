import { r, getJ, setJ } from '../db.js';
import { esc } from '../tg.js';
import { kb, btn, userLabel } from '../core.js';

const MENU = { reply_markup: { keyboard: [[{ text: '▶️ Testni boshlash' }, { text: '🏆 Reyting' }]], resize_keyboard: true } };
const qsKey = ctx => ctx.k('quiz');

async function ask(ctx, i, score) {
  const qs = await getJ(qsKey(ctx), []);
  if (i >= qs.length) {
    const prev = Number((await r('ZSCORE', ctx.k('rating'), ctx.uid)) || 0);
    if (score > prev) await r('ZADD', ctx.k('rating'), score, ctx.uid);
    return ctx.edit(`🏁 Test tugadi!\n✅ Natija: <b>${score}/${qs.length}</b>${score > prev ? '\n🎉 Yangi rekord!' : ''}`);
  }
  const q = qs[i];
  return ctx.edit(`❓ <b>${i + 1}/${qs.length}.</b> ${esc(q.q)}`, kb(q.o.map((o, j) => [btn(o, `u:a:${i}.${j}.${score}`)])));
}

export default {
  id: 'quiz',
  emoji: '🧠',
  title: 'Test / viktorina',
  desc: 'Savol va javob variantlarini qo‘shasiz, foydalanuvchilar test ishlaydi, eng yaxshi natijalar reytingi yuritiladi.',
  startText: 'Salom, {name}! 🧠\nBilimingizni sinab ko‘ring — «▶️ Testni boshlash» ni bosing.',
  menu: MENU,

  adminRows: () => [[btn('➕ Savol qo‘shish', 't:add'), btn('📋 Savollar', 't:list')], [btn('🧹 Hammasini o‘chirish', 't:clear')]],

  async onAdmin(ctx, action, arg) {
    if (action === 'add') {
      await ctx.setState('t:q');
      await ctx.edit('Savol matnini yozing:', kb([[btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'list') {
      const qs = await getJ(qsKey(ctx), []);
      const text = qs.map((q, i) => `${i + 1}. ${esc(q.q)} — ✅ ${esc(q.o[q.c])}`).join('\n') || 'Savol yo‘q.';
      await ctx.edit('📋 <b>Savollar</b>\n\n' + text.slice(0, 3800), kb([
        ...qs.slice(0, 30).map((q, i) => [btn(`🗑 ${i + 1}. ${q.q.slice(0, 40)}`, 't:del:' + i)]), [btn('⬅️ Orqaga', 'a:home')]]));
      return true;
    }
    if (action === 'del') {
      const qs = await getJ(qsKey(ctx), []);
      qs.splice(Number(arg), 1);
      await setJ(qsKey(ctx), qs);
      return this.onAdmin(ctx, 'list');
    }
    if (action === 'clear') { await setJ(qsKey(ctx), []); await r('DEL', ctx.k('rating')); await ctx.answer('Tozalandi', true); return true; }
    return false;
  },

  async onAdminInput(ctx, st) {
    if (st.step === 't:q') {
      if (!ctx.text) { await ctx.send('Savolni yozing.'); return true; }
      await ctx.setState('t:o', { q: ctx.text.slice(0, 300) });
      await ctx.send('Javob variantlarini <b>har birini yangi qatordan</b> yozing (2–6 ta):');
      return true;
    }
    if (st.step === 't:o') {
      const o = ctx.text.split('\n').map(s => s.trim()).filter(Boolean).map(s => s.slice(0, 60));
      if (o.length < 2 || o.length > 6) { await ctx.send('2 tadan 6 tagacha variant yozing, har biri yangi qatorda.'); return true; }
      await ctx.setState('t:c', { ...st.data, o });
      await ctx.send('To‘g‘ri javob nechanchi? Raqamini yozing:\n' + o.map((x, i) => `${i + 1}. ${esc(x)}`).join('\n'));
      return true;
    }
    if (st.step === 't:c') {
      const c = Number(ctx.text) - 1;
      if (!(c >= 0 && c < st.data.o.length)) { await ctx.send(`1 dan ${st.data.o.length} gacha raqam yozing.`); return true; }
      const qs = await getJ(qsKey(ctx), []);
      qs.push({ ...st.data, c });
      await setJ(qsKey(ctx), qs.slice(0, 100));
      await ctx.clearState();
      await ctx.send(`✅ Savol qo‘shildi. Jami: ${qs.length}`, kb([[btn('➕ Yana', 't:add'), btn('⚙️ Panel', 'a:home')]]));
      return true;
    }
    return false;
  },

  async onMessage(ctx) {
    if (ctx.text === '▶️ Testni boshlash') {
      const qs = await getJ(qsKey(ctx), []);
      if (!qs.length) return ctx.send('Hozircha savollar yo‘q.');
      return ask(ctx, 0, 0);
    }
    if (ctx.text === '🏆 Reyting') {
      const flat = (await r('ZREVRANGE', ctx.k('rating'), 0, 9, 'WITHSCORES')) || [];
      if (!flat.length) return ctx.send('Reyting hali bo‘sh.');
      const lines = [];
      for (let i = 0; i < flat.length; i += 2) {
        const info = await r('HGET', ctx.k('info'), flat[i]);
        lines.push(`${['🥇', '🥈', '🥉'][i / 2] || i / 2 + 1 + '.'} ${userLabel(flat[i], info ? JSON.parse(info) : null)} — ${flat[i + 1]}`);
      }
      return ctx.send('🏆 <b>Reyting</b>\n\n' + lines.join('\n'));
    }
    return ctx.send('Tugmalardan foydalaning 👇', MENU);
  },

  async onCallback(ctx, action, arg) {
    if (action !== 'a') return false;
    const [i, j, score] = arg.split('.').map(Number);
    const qs = await getJ(qsKey(ctx), []);
    const right = qs[i] && qs[i].c === j;
    await ctx.answer(right ? '✅ To‘g‘ri!' : `❌ Noto‘g‘ri. To‘g‘risi: ${qs[i]?.o[qs[i].c] ?? ''}`);
    await ask(ctx, i + 1, score + (right ? 1 : 0));
    return true;
  },
};
