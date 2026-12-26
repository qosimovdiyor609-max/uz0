import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.MAIN_BOT_TOKEN = '100000001:MAINMAINMAINMAINMAINMAINMAINMAINMAIN';
process.env.ADMIN_ID = '1';
process.env.ENC_KEY = 'test-key';

const { transport, decrypt } = await import('../lib/tg.js');
const { _memReset, getJ, r } = await import('../lib/db.js');
const { handleMain } = await import('../lib/main.js');
const { handleChild } = await import('../lib/child.js');

const BOTS = {
  [process.env.MAIN_BOT_TOKEN]: { id: 100000001, username: 'botyasa_bot', first_name: 'BotYasa' },
  '200000002:CHILDCHILDCHILDCHILDCHILDCHILDCHILD': { id: 200000002, username: 'test_shop_bot', first_name: 'Shop' },
};
let calls = [];
let mid = 1000;
let memberStatus = 'member';
transport.call = async (token, method, params) => {
  calls.push({ token, method, params });
  if (method === 'getMe') return BOTS[token] ? { ok: true, result: BOTS[token] } : { ok: false, error_code: 401, description: 'Unauthorized' };
  if (method === 'getChatMember') return { ok: true, result: { status: params.user_id === 200000002 || params.user_id === 100000001 ? 'administrator' : memberStatus } };
  if (method === 'getChat') return { ok: true, result: { id: -1001, title: 'Kanal', username: 'kanal' } };
  if (['sendMessage', 'copyMessage', 'sendPhoto', 'sendVideo', 'editMessageText'].includes(method)) return { ok: true, result: { message_id: ++mid } };
  return { ok: true, result: true };
};
transport.upload = async () => ({ ok: true, result: { message_id: ++mid } });

const BASE = 'https://builder.example';
const user = (id, name = 'U' + id) => ({ id, first_name: name, username: 'user' + id });
const msg = (from, text, extra = {}) => ({ message: { message_id: ++mid, from, chat: { id: from.id, type: 'private' }, text, ...extra } });
const cb = (from, data) => ({ callback_query: { id: 'q' + ++mid, from, data, message: { message_id: 5, chat: { id: from.id, type: 'private' } } } });
const texts = () => calls.filter(c => ['sendMessage', 'editMessageText'].includes(c.method)).map(c => c.params.text);
const last = () => texts().at(-1) || '';
const CHILD = '200000002:CHILDCHILDCHILDCHILDCHILDCHILDCHILD';

beforeEach(() => { _memReset(); calls = []; memberStatus = 'member'; });

test('user creates a shop bot and the token is stored encrypted', async () => {
  const u = user(2);
  await handleMain(msg(u, '/start'), BASE);
  assert.match(last(), /Tilni tanlang/);
  await handleMain(cb(u, 'm:lang:uz'), BASE);
  assert.match(last(), /Bot yaratish/);
  await handleMain(msg(u, '➕ Bot yaratish'), BASE);
  assert.match(last(), /Shablonni tanlang/);
  await handleMain(cb(u, 'm:tpl:shop'), BASE);
  assert.match(last(), /tokenini yuboring/);
  await handleMain(msg(u, CHILD), BASE);
  assert.match(last(), /Botingiz tayyor/);
  const hook = calls.find(c => c.method === 'setWebhook' && c.token === CHILD);
  assert.equal(hook.params.url, BASE + '/api/bot?id=200000002');
  assert.ok(calls.some(c => c.method === 'deleteMessage'), 'token message is deleted from chat');
  const bot = await getJ('bot:200000002');
  assert.equal(bot.tpl, 'shop');
  assert.ok(!JSON.stringify(bot).includes('CHILDCHILD'), 'token not stored in plain text');
  assert.equal(decrypt(bot.tok), CHILD);
  assert.ok(texts().some(t => t.includes('Yangi bot')), 'admin notified');
});

test('wrong token and missing template are handled', async () => {
  const u = user(3);
  await handleMain(msg(u, '999999999:BADBADBADBADBADBADBADBADBADBADBAD'), BASE);
  assert.match(last(), /noto‘g‘ri/);
  await handleMain(msg(u, CHILD), BASE);
  assert.match(last(), /shablonni tanlang/i);
});

async function makeShop() {
  const owner = user(2);
  await handleMain(cb(owner, 'm:tpl:shop'), BASE);
  await handleMain(msg(owner, CHILD), BASE);
  return owner;
}

test('shop: owner adds product, customer orders, owner gets order', async () => {
  const owner = await makeShop();
  calls = [];
  await handleChild('200000002', msg(owner, '/admin'));
  assert.match(last(), /admin panel/);
  await handleChild('200000002', cb(owner, 't:add'));
  await handleChild('200000002', msg(owner, '-'));
  await handleChild('200000002', msg(owner, 'Olma'));
  await handleChild('200000002', msg(owner, '12 000'));
  assert.match(last(), /Olma.*qo‘shildi/);

  const c = user(7, 'Ali');
  await handleChild('200000002', msg(c, '/start'));
  assert.match(last(), /botyasa_bot orqali yasalgan/);
  await handleChild('200000002', msg(c, '🛍 Katalog'));
  const card = calls.filter(x => x.method === 'sendMessage').at(-1);
  const add = card.params.reply_markup.inline_keyboard[0][0].callback_data;
  await handleChild('200000002', cb(c, add));
  await handleChild('200000002', cb(c, add));
  await handleChild('200000002', msg(c, '🧺 Savat'));
  assert.match(last(), /Olma × 2 = 24 000/);
  await handleChild('200000002', cb(c, 'u:order'));
  await handleChild('200000002', msg(c, '', { contact: { phone_number: '+998901234567' } }));
  await handleChild('200000002', msg(c, 'Chilonzor 5'));
  const order = calls.find(x => x.method === 'sendMessage' && String(x.params.chat_id) === '2' && /Buyurtma #1/.test(x.params.text));
  assert.ok(order, 'owner got the order');
  assert.match(order.params.text, /24 000/);
  assert.match(last(), /qabul qilindi/);
});

test('child admin: broadcast and stranger cannot open /admin', async () => {
  const owner = await makeShop();
  const a = user(8), b = user(9);
  await handleChild('200000002', msg(a, '/start'));
  await handleChild('200000002', msg(b, '/start'));
  await handleChild('200000002', msg(a, '/admin'));
  assert.match(last(), /faqat bot egasi/);
  await handleChild('200000002', cb(owner, 'a:bc'));
  await handleChild('200000002', msg(owner, 'Aksiya!'));
  await handleChild('200000002', cb(owner, 'a:bc_yes'));
  const copies = calls.filter(x => x.method === 'copyMessage' && x.token === CHILD);
  assert.equal(copies.length, 3); // owner + 2 users
  assert.match(last(), /tugadi/);
});

test('mandatory subscription blocks until joined', async () => {
  const owner = await makeShop();
  await handleChild('200000002', cb(owner, 'a:sub_add'));
  await handleChild('200000002', msg(owner, '@kanal'));
  assert.ok(texts().some(t => /majburiy obunaga qo‘shildi/.test(t)));
  memberStatus = 'left';
  const c = user(11);
  await handleChild('200000002', msg(c, '/start'));
  assert.match(last(), /obuna bo‘ling/);
  memberStatus = 'member';
  await handleChild('200000002', cb(c, 's:check'));
  assert.match(last(), /Do‘konimizga xush kelibsiz/);
});

test('super admin: bots list, token reveal, donate card, block', async () => {
  await makeShop();
  const admin = user(1);
  await handleMain(msg(admin, '/admin'), BASE);
  assert.match(last(), /Bosh admin panel/);
  await handleMain(cb(admin, 'a:bot:200000002'), BASE);
  assert.match(last(), /200000002:CH…HILD|200000002:CH…ILD/);
  assert.ok(!last().includes('CHILDCHILDCHILD'), 'token masked by default');
  await handleMain(cb(admin, 'a:bottok:200000002'), BASE);
  assert.ok(last().includes(CHILD), 'full token on explicit request');

  await handleMain(cb(admin, 'a:doncard'), BASE);
  await handleMain(msg(admin, '8600 1234 5678 9012'), BASE);
  await handleMain(cb(admin, 'a:donname'), BASE);
  await handleMain(msg(admin, 'Diyorbek Qosimov'), BASE);
  await handleMain(cb(admin, 'a:dontoggle'), BASE);
  const u = user(5);
  await handleMain(msg(u, '💝 Qo‘llab-quvvatlash'), BASE);
  assert.match(last(), /8600 1234 5678 9012/);
  assert.match(last(), /Diyorbek Qosimov/);
  assert.match(last(), /@Diyorbek_Qsv/);

  await handleMain(cb(admin, 'a:block'), BASE);
  await handleMain(msg(admin, '2'), BASE);
  assert.equal((await getJ('bot:200000002')).blocked, true);
  await handleMain(msg(user(2), '/start'), BASE);
  assert.match(last(), /bloklangansiz/);
});

test('quiz, kino and referal templates work', async () => {
  const owner = user(2);
  for (const tpl of ['quiz']) {
    await handleMain(cb(owner, 'm:tpl:' + tpl), BASE);
    await handleMain(msg(owner, CHILD), BASE);
  }
  await handleChild('200000002', cb(owner, 't:add'));
  await handleChild('200000002', msg(owner, '2+2?'));
  await handleChild('200000002', msg(owner, '3\n4\n5'));
  await handleChild('200000002', msg(owner, '2'));
  const p = user(20);
  await handleChild('200000002', msg(p, '/start'));
  await handleChild('200000002', msg(p, '▶️ Testni boshlash'));
  await handleChild('200000002', cb(p, 'u:a:0.1.0'));
  assert.match(last(), /1\/1/);
  await handleChild('200000002', msg(p, '🏆 Reyting'));
  assert.match(last(), /U20.*— 1/);

  // switch template to kino via main bot
  await handleMain(cb(owner, 'm:settpl:200000002.kino'), BASE);
  assert.equal((await getJ('bot:200000002')).tpl, 'kino');
  await handleChild('200000002', cb(owner, 't:add'));
  await handleChild('200000002', msg(owner, '', { video: { file_id: 'VID1' }, caption: 'Avatar' }));
  await handleChild('200000002', msg(owner, '125'));
  await handleChild('200000002', msg(p, '125'));
  assert.ok(calls.some(c => c.method === 'sendVideo' && c.params.video === 'VID1'));
  await handleChild('200000002', msg(p, '999'));
  assert.match(last(), /topilmadi/);

  await handleMain(cb(owner, 'm:settpl:200000002.referal'), BASE);
  await handleChild('200000002', msg(user(30), '/start ref_20'));
  assert.equal(await r('ZSCORE', 'b:200000002:reftop', '20'), '1');
});

test('anketa, support, anonim, donat, autoreply, giveaway', async () => {
  const owner = user(2);
  await handleMain(cb(owner, 'm:tpl:anketa'), BASE);
  await handleMain(msg(owner, CHILD), BASE);
  const p = user(40, 'Vali');
  await handleChild('200000002', msg(p, '/start'));
  await handleChild('200000002', msg(p, '📝 Ariza topshirish'));
  await handleChild('200000002', msg(p, 'Vali Valiyev'));
  await handleChild('200000002', msg(p, '20'));
  await handleChild('200000002', msg(p, '+998901234567'));
  assert.ok(calls.some(c => c.method === 'sendMessage' && String(c.params.chat_id) === '2' && /Yangi ariza #1/.test(c.params.text) && /Vali Valiyev/.test(c.params.text)));

  for (const tpl of ['support', 'anonim']) {
    await handleMain(cb(owner, 'm:settpl:200000002.' + tpl), BASE);
    calls = [];
    await handleChild('200000002', msg(p, 'Salom, savol bor'));
    const head = calls.find(c => c.method === 'sendMessage' && String(c.params.chat_id) === '2');
    if (tpl === 'anonim') assert.ok(!head.params.text.includes('Vali'), 'anonymous hides name');
    else assert.ok(head.params.text.includes('Vali'));
    const copy = calls.find(c => c.method === 'copyMessage');
    const relayed = mid - 1; // copy result, followed by the confirmation message
    await handleChild('200000002', msg(owner, 'Javob', { reply_to_message: { message_id: relayed } }));
    assert.ok(calls.some(c => c.method === 'copyMessage' && c.params.chat_id === '40'), tpl + ': reply delivered');
    assert.ok(copy);
  }

  await handleMain(cb(owner, 'm:settpl:200000002.donat'), BASE);
  await handleChild('200000002', cb(owner, 't:card'));
  await handleChild('200000002', msg(owner, '9860 0000 1111 2222'));
  await handleChild('200000002', msg(p, '💝 Donat qilish'));
  assert.match(last(), /9860 0000 1111 2222/);

  await handleMain(cb(owner, 'm:settpl:200000002.autoreply'), BASE);
  await handleChild('200000002', cb(owner, 't:add'));
  await handleChild('200000002', msg(owner, 'narx, qancha'));
  await handleChild('200000002', msg(owner, 'Narxi 50 000 so‘m'));
  await handleChild('200000002', msg(p, 'qancha turadi?'));
  assert.match(last(), /Narxi 50 000/);

  await handleMain(cb(owner, 'm:settpl:200000002.giveaway'), BASE);
  await handleChild('200000002', msg(p, '🎉 Qatnashish'));
  assert.match(last(), /ishtirokchisisiz/);
  await handleChild('200000002', cb(owner, 't:pick'));
  await handleChild('200000002', msg(owner, '1'));
  assert.match(last(), /G‘oliblar/);
});

test('premium emoji: admin uploads, texts and buttons use them, menu still works', async () => {
  const admin = user(1);
  await handleMain(msg(admin, '/admin'), BASE);
  await handleMain(cb(admin, 'a:pemoji'), BASE);
  await handleMain(msg(admin, '🤖➕', { entities: [
    { type: 'custom_emoji', offset: 0, length: 2, custom_emoji_id: '111' },
    { type: 'custom_emoji', offset: 2, length: 1, custom_emoji_id: '222' }] }), BASE);
  assert.match(last(), /2 ta premium emoji/);
  calls = [];
  const u = user(50);
  await handleMain(msg(u, '/start'), BASE);
  await handleMain(cb(u, 'm:lang:uz'), BASE);
  const sent = calls.filter(c => c.method === 'sendMessage' && c.params.chat_id === 50).at(-1);
  assert.match(sent.params.text, /<tg-emoji emoji-id="111">🤖<\/tg-emoji>/);
  const first = sent.params.reply_markup.keyboard[0][0];
  assert.equal(first.icon_custom_emoji_id, '222');
  assert.equal(first.text, 'Bot yaratish');
  await handleMain(msg(u, 'Bot yaratish'), BASE); // pressed premium button (no emoji in text)
  assert.match(last(), /Shablonni tanlang/);
});

test('channel: admin links it, new bots and reviews are posted without owner username or token', async () => {
  const admin = user(1);
  await handleMain(cb(admin, 'a:chanset'), BASE);
  await handleMain(msg(admin, '@kanal'), BASE);
  assert.match(texts().join('\n'), /Kanal ulandi/);
  const u = user(7, 'Ali');
  await handleMain(msg(u, '/start'), BASE);
  await handleMain(cb(u, 'm:tpl:shop'), BASE);
  calls = [];
  await handleMain(msg(u, CHILD), BASE);
  const post = calls.find(c => c.method === 'sendMessage' && c.params.chat_id === -1001);
  assert.ok(post, 'new bot posted to channel');
  assert.match(post.params.text, /test_shop_bot/);
  assert.match(post.params.text, /Ali/);
  assert.ok(!post.params.text.includes('user7') && !post.params.text.includes('CHILDCHILD'));
  calls = [];
  await handleMain(msg(u, '⭐ Fikr qoldirish'), BASE);
  await handleMain(cb(u, 'm:rate:5'), BASE);
  await handleMain(msg(u, 'Zo‘r bot!'), BASE);
  const rev = calls.find(c => c.method === 'sendMessage' && c.params.chat_id === -1001);
  assert.match(rev.params.text, /⭐⭐⭐⭐⭐[\s\S]*Zo‘r bot/);
  assert.ok(!rev.params.text.includes('user7'));
  const toAdmin = calls.find(c => c.method === 'sendMessage' && String(c.params.chat_id) === '1');
  assert.match(toAdmin.params.text, /user7/);
  await handleMain(msg(u, '⭐ Fikr qoldirish'), BASE);
  assert.match(last(), /12 soatdan/);
  await handleMain(cb(admin, 'a:revs'), BASE);
  assert.match(last(), /o‘rtacha 5\.0/);
});

test('language: russian user gets russian menu, templates and token help', async () => {
  const u = user(60);
  await handleMain(msg(u, '/start'), BASE);
  await handleMain(cb(u, 'm:lang:ru'), BASE);
  assert.match(last(), /Создать бота/);
  await handleMain(msg(u, '➕ Создать бота'), BASE);
  assert.match(last(), /Выберите шаблон[\s\S]*Магазин/);
  await handleMain(cb(u, 'm:tpl:shop'), BASE);
  assert.match(last(), /отправьте токен/);
  await handleMain(msg(u, '🌐 Язык'), BASE);
  await handleMain(cb(u, 'm:lang:en'), BASE);
  await handleMain(msg(u, '🆘 Help'), BASE);
  assert.match(last(), /Help/);
  await handleMain(msg(u, 'salom'), BASE);
  assert.match(last(), /Use the buttons/);
});

test('extra admins: owner adds by @username, admin gets panel and orders, cannot manage admins, owner removes', async () => {
  const owner = await makeShop();
  const helper = user(8, 'Vali');
  await handleChild('200000002', msg(helper, '/start'));
  await handleChild('200000002', msg(helper, '/admin'));
  assert.match(last(), /faqat bot egasi/);
  await handleChild('200000002', msg(owner, '/admin'));
  assert.match(JSON.stringify(calls.at(-1).params.reply_markup), /a:adm/);
  await handleChild('200000002', cb(owner, 'a:adm_add'));
  await handleChild('200000002', msg(owner, '@user8'));
  assert.ok(texts().some(t => /Vali.*admin qilindi/.test(t)));
  assert.ok(calls.some(c => c.method === 'sendMessage' && c.params.chat_id === '8' && /admin/.test(c.params.text)), 'new admin notified');
  calls = [];
  await handleChild('200000002', msg(helper, '/admin'));
  assert.match(last(), /admin panel/);
  assert.doesNotMatch(JSON.stringify(calls.at(-1).params.reply_markup), /a:adm"/);
  await handleChild('200000002', cb(helper, 'a:adm_add'));
  assert.ok(calls.some(c => c.method === 'answerCallbackQuery' && /egasi/.test(c.params.text || '')));
  // orders go to both
  await handleChild('200000002', cb(owner, 't:add'));
  await handleChild('200000002', msg(owner, '-'));
  await handleChild('200000002', msg(owner, 'Olma'));
  await handleChild('200000002', msg(owner, '1000'));
  const c = user(9, 'Mijoz');
  await handleChild('200000002', msg(c, '/start'));
  await handleChild('200000002', msg(c, '🛍 Katalog'));
  const add = calls.filter(x => x.method === 'sendMessage').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await handleChild('200000002', cb(c, add));
  await handleChild('200000002', cb(c, 'u:order'));
  await handleChild('200000002', msg(c, '', { contact: { phone_number: '+998901234567' } }));
  await handleChild('200000002', msg(c, 'Manzil'));
  const to = calls.filter(x => x.method === 'sendMessage' && /Buyurtma #1/.test(x.params.text)).map(x => String(x.params.chat_id));
  assert.deepEqual(to.sort(), ['2', '8']);
  await handleChild('200000002', cb(owner, 'a:adm_del:8'));
  calls = [];
  await handleChild('200000002', msg(helper, '/admin'));
  assert.match(last(), /faqat bot egasi/);
});
