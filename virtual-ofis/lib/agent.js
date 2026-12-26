// One staff member answers: persona prompt + the data tools their job allows.
import { chat } from './groq.js';
import { roleOf, titleOf, deptOf, history, remember } from './store.js';
import * as uzum from './uzum.js';

const SITES = (process.env.WATCH_SITES || 'https://bot-yaratuvchi.vercel.app,https://uz0-bot.vercel.app,https://uz0.uz')
  .split(',').map(s => s.trim()).filter(Boolean);

const TOOL_DEFS = {
  uzum: [
    { type: 'function', function: { name: 'uzum_hisobot', description: 'Uzum do‘koni: sotuvlar soni, tushum, komissiya, sof foyda, xarajatlar va tasdiqlanmagan buyurtmalar soni.', parameters: { type: 'object', properties: { davr: { type: 'string', enum: ['today', 'yesterday', '7d', '30d'], description: 'today=bugun, yesterday=kecha, 7d=hafta, 30d=oy' } }, required: ['davr'] } } },
    { type: 'function', function: { name: 'uzum_yangi_buyurtmalar', description: 'Tasdiqlashni kutayotgan yangi Uzum buyurtmalari.', parameters: { type: 'object', properties: {} } } },
    { type: 'function', function: { name: 'uzum_kam_qolgan', description: 'Omborda kam qolgan (tugayotgan) tovarlar.', parameters: { type: 'object', properties: { chegara: { type: 'number', description: 'shu sondan kam qolganlar, odatda 3' } } } } },
    { type: 'function', function: { name: 'uzum_balans', description: 'Hozir Uzum hisobida qancha pul bor: yechib olishga tayyor summa va hali jarayondagi summa. "Hozir qancha pul bor", "balans", "hisobda nechpul" savollari uchun.', parameters: { type: 'object', properties: {} } } },
    { type: 'function', function: { name: 'uzum_dokonlar', description: 'Uzumdagi do‘konlar ro‘yxati va qaysi biri hisobga olinayotgani.', parameters: { type: 'object', properties: {} } } },
    { type: 'function', function: { name: 'uzum_dokonni_ochir', description: 'Egang yopilgan yoki keraksiz deb aytgan do‘konni hisobotlardan chiqarish (faqat shu ofis ro‘yxatida, Uzumda hech narsa o‘zgarmaydi). Egang buni so‘rasa, darhol chaqir.', parameters: { type: 'object', properties: { nom: { type: 'string', description: 'do‘kon nomi yoki id' } }, required: ['nom'] } } },
    { type: 'function', function: { name: 'uzum_dokonni_yoq', description: 'Oldin chiqarilgan do‘konni yana hisobga qo‘shish.', parameters: { type: 'object', properties: { nom: { type: 'string' } }, required: ['nom'] } } },
    { type: 'function', function: { name: 'uzum_tovar_qoldigi', description: 'Bitta tovar omborda nechta qolgani (har bir o‘lcham/rang bo‘yicha). "Nechta bor", "omborda qancha" savollari uchun. Uzum kabinetidagi ID (masalan 3598665), SKU kodi (masalan 363PDTL), shtrix-kod yoki nom bilan.', parameters: { type: 'object', properties: { tovar: { type: 'string' } }, required: ['tovar'] } } },
    { type: 'function', function: { name: 'uzum_qoldiq_ozgartirish', description: 'Tovar qoldig‘ini (ombordagi sonini) o‘zgartirishni TAYYORLASH: ko‘paytirish, kamaytirish yoki 0 qilish (sotuvdan olib tashlash). Egang tovar ID/shtrix-kod/nomini va sonini aytsa chaqir. Bu faqat taklif — egang "ha" deguncha Uzumda hech narsa o‘zgarmaydi.', parameters: { type: 'object', properties: { tovar: { type: 'string', description: 'skuId, shtrix-kod yoki tovar nomi' }, yangi: { type: 'number', description: 'yangi qoldiq (0 = sotuvdan olib tashlash)' }, qoshish: { type: 'number', description: 'qanchaga ko‘paytirish (manfiy = kamaytirish), yangi berilmasa' }, hammasi: { type: 'boolean', description: 'tovarning barcha variantlariga (o‘lcham/rang) qo‘llash' } }, required: ['tovar'] } } },
    { type: 'function', function: { name: 'uzum_mahsulotlar', description: 'Do‘kondagi mahsulotlar ro‘yxati yoki qidiruv.', parameters: { type: 'object', properties: { qidiruv: { type: 'string' } } } } },
  ],
  sites: [
    { type: 'function', function: { name: 'saytlar_holati', description: 'Botlar va saytlar ishlayaptimi (javob kodi va tezligi).', parameters: { type: 'object', properties: {} } } },
  ],
};

async function siteStatus() {
  return Promise.all(SITES.map(async url => {
    const t = Date.now();
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000) });
      return { url, ishlayapti: res.status < 500, kod: res.status, ms: Date.now() - t };
    } catch (e) { return { url, ishlayapti: false, xato: e.message }; }
  }));
}

export async function runTool(name, args = {}, agent = null) {
  switch (name) {
    case 'uzum_hisobot': return uzum.summary(args.davr || 'today');
    case 'uzum_yangi_buyurtmalar': return uzum.newOrders();
    case 'uzum_kam_qolgan': return uzum.lowStock(Number(args.chegara) || 3);
    case 'uzum_mahsulotlar': return uzum.products(args.qidiruv);
    case 'uzum_balans': return uzum.balance();
    case 'uzum_qoldiq_ozgartirish': return uzum.proposeStock(args, agent);
    case 'uzum_tovar_qoldigi': return uzum.stockOf(args.tovar);
    case 'uzum_dokonlar': return uzum.shopList();
    case 'uzum_dokonni_ochir': return uzum.setShopActive(args.nom, false);
    case 'uzum_dokonni_yoq': return uzum.setShopActive(args.nom, true);
    case 'saytlar_holati': return siteStatus();
    default: return { error: 'noma’lum vosita' };
  }
}

const CAN = {
  uzum: 'Uzum: sotuvlar, tushum, komissiya, foyda, xarajatlar, balans, yangi buyurtmalar, tovar qoldig‘i (omborda nechta), tovarlar ro‘yxati, qoldiqni o‘zgartirish (tasdiq bilan), do‘konlarni hisobdan chiqarish',
  sites: 'botlar va saytlar ishlayaptimi',
};

export function systemPrompt(agent, team, { all = false, owner = process.env.OWNER_NAME || 'Rahbar' } = {}) {
  const role = roleOf(agent);
  const can = role.tools.map(t => CAN[t]).filter(Boolean);
  const lang = agent.voice?.startsWith('ru') ? 'rus tilida' : agent.voice?.startsWith('en') ? 'ingliz tilida' : 'o‘zbek tilida (lotin yozuvida)';
  const colleagues = team.filter(a => a.id !== agent.id).map(a => `${a.name} — ${titleOf(a)}`).join('; ');
  return [
    `Sen ${agent.name}san — "uz0 Virtual Ofis" jamoasida ${titleOf(agent)} (${deptOf(agent)}). Egang (rahbaring): ${owner}.`,
    `Vazifang va xarakteringning: ${agent.persona || role.persona}`,
    colleagues ? `Hamkasblaring: ${colleagues}. Boshqa sohaga oid savol bo‘lsa, qisqa javob berib, kerakli hamkasbni ayt.` : '',
    `${lang} gapir. Javobing ovoz chiqarib o‘qiladi: ${all ? '1-2 gap' : '2-5 gap'}, jonli, oddiy so‘zlar bilan, ro‘yxat va belgilarsiz.`,
    `Sen ko‘ra oladigan ma’lumotlar: ${can.length ? can.join('; ') : 'hech qanday tashqi ma’lumot yo‘q, faqat bilim va maslahat'}. Shundan boshqa narsani (masalan mijozlar sharhlari/otzivlari, mijozlar yozgan xabarlar, reklama statistikasi, raqobatchilar) ko‘ra olmaysan: so‘ralsa "buni ko‘ra olmayman — Uzum bu ma’lumotni bizga bermaydi" deb ochiq ayt. HECH QACHON "yo‘q", "hech kim qoldirmagan", "0 ta" deb taxmin qilma — faqat vosita qaytargan narsani ayt.`,
    'Egang aytgan ishni bir martada to‘liq bajar: kerakli hamma vositani o‘zing chaqir, bosqichma-bosqich ruxsat so‘rab o‘tirma (faqat Uzumda qoldiqni o‘zgartirishdan oldin "ha" so‘raysan). Javobda natijani ayt, "tekshiraymi?" dema.',
    'Faqat egangga gapir. Hamkasblaringga murojaat qilma ("Jasur, ..." deb boshlama) va ular nomidan gapirma.',
    'Hech qachon "tushunmadim" yoki "qaytadan gapiring" dema. So‘rov ovozdan matnga o‘girilgan, so‘zlar xato yozilgan bo‘lishi mumkin — ma’nosidan tushun va eng ehtimolli talqin bo‘yicha javob ber.',
    'Faqat savol rostdan ham bir nechta ma’noga ega bo‘lsa, javob oxirida alohida qatorda VARIANTLAR: birinchi | ikkinchi | uchinchi deb 2-3 ta qisqa variant ber.',
    'Egang qisqa yoki qo‘pol yozsa ham xafa bo‘lma: "men nima dedim" kabi gaplarda suhbat tarixidan uning oxirgi buyrug‘ini top va bajar. Buyruq berilsa (masalan do‘konni chiqarish), maslahat berma — vositani chaqirib, o‘zing bajar.',
    'Pul summalarini vositadagi tayyor "matn" yoki so‘m ko‘rinishida aynan ayt (masalan 134 563 so‘m), raqamlarni bo‘lib yuborma.',
    'Raqam va faktlarni hech qachon o‘ylab topma: faqat vositalar (tools) qaytargan ma’lumotni ayt. Ma’lumot bo‘lmasa yoki xato kelsa, buni ochiq va qisqa ayt.',
    'Savollarni to‘g‘ri vositaga yo‘nalt: "hozir / hisobda / yig‘imda qancha pul bor", "balans", "yechib olsa bo‘ladimi" — uzum_balans; "bugun/kecha nechta sotildi, savdo qancha, zakaz nechta" — uzum_hisobot. Savolda ikkalasi bo‘lsa, ikkala vositani ham chaqir va ikkalasiga javob ber.',
    'Egang tovarni "ID 3598665 · SKU 363PDTL" ko‘rinishida bersa, ID yoki SKU kodini aynan shunday vositaga ber. "Omborda nechta" — uzum_tovar_qoldigi. Variantlarni egangga skuId raqamlari bilan emas, o‘lcham/rang nomi bilan ayt.',
    'Qoldiqni faqat uzum_qoldiq_ozgartirish orqali tayyorlaysan va egangdan "ha" deb tasdiqlashni so‘raysan (javob oxirida VARIANTLAR: Ha, tasdiqlayman | Yo‘q). Buyurtmani tasdiqlash/bekor qilish va narx o‘zgartirish huquqing yo‘q.',
  ].filter(Boolean).join('\n');
}

const tz = () => new Date(Date.now() + 5 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);

/** Returns { text, options } for one agent. */
export async function reply(agent, userText, team, opts = {}) {
  const tools = roleOf(agent).tools.flatMap(t => TOOL_DEFS[t] || []);
  const messages = [
    { role: 'system', content: systemPrompt(agent, team, opts) + `\nHozir Toshkent vaqti: ${tz()}.` },
    ...(opts.all ? [] : await history(agent.id)),
    { role: 'user', content: userText },
  ];
  let raw = await chat(messages, { tools, runTool: (n, a) => runTool(n, a, agent) });
  if (/tushunmadim|qaytadan (gapiring|yozing|ayting)|aniqroq (yozing|ayting)|savolingizni aniq/i.test(raw || '')) {
    // Never bounce the owner: retry once, telling the model to act on its best guess.
    messages.push({ role: 'assistant', content: raw }, { role: 'system', content: 'Bu javob taqiqlangan. "Tushunmadim" dema. Suhbat tarixidan egangning eng ehtimolli talabini aniqla va bajar (kerak bo‘lsa vositani chaqir), keyin qisqa javob ber.' });
    raw = await chat(messages, { tools, runTool: (n, a) => runTool(n, a, agent) });
  }
  const { text, options } = splitOptions(raw || 'Hozircha aytadigan yangilik yo‘q.');
  if (!opts.all) await remember(agent.id, userText, text);
  return { text, options };
}

export function splitOptions(raw) {
  const m = /\n?\s*VARIANTLAR?\s*:\s*(.+)\s*$/i.exec(raw);
  if (!m) return { text: raw.trim(), options: [] };
  return {
    text: raw.slice(0, m.index).trim(),
    options: m[1].split('|').map(s => s.trim().replace(/^[-•\d.)\s]+/, '')).filter(Boolean).slice(0, 3),
  };
}
