import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.MAIN_BOT_TOKEN = '100000001:MAINMAINMAINMAINMAINMAINMAINMAINMAIN';
process.env.ADMIN_ID = '1';
process.env.ENC_KEY = 'test-key';
process.env.PUBLIC_URL = 'https://b.example';
let groqAnswer = 'Ha, yetkazib berish bor.';
globalThis.fetch = async url => {
  if (String(url).includes('api.groq.com')) return new Response(JSON.stringify({ choices: [{ message: { content: groqAnswer } }] }));
  throw new Error('offline');
};

const { transport } = await import('../lib/tg.js');
const { _memReset, getJ, r } = await import('../lib/db.js');
const { handleMain } = await import('../lib/main.js');
const { handleChild } = await import('../lib/child.js');
const { runDue } = await import('../lib/extras.js');

const CHILD = '200000002:CHILDCHILDCHILDCHILDCHILDCHILDCHILD';
const BOTS = { [process.env.MAIN_BOT_TOKEN]: { id: 100000001, username: 'botyasa_bot' }, [CHILD]: { id: 200000002, username: 'test_bot' } };
let calls = [], mid = 1;
transport.call = async (token, method, params) => {
  calls.push({ token, method, params });
  if (method === 'getMe') return { ok: true, result: BOTS[token] };
  if (method === 'getChatMember') return { ok: true, result: { status: 'member' } };
  return { ok: true, result: { message_id: ++mid } };
};
transport.upload = async () => ({ ok: true, result: { message_id: ++mid } });
const user = id => ({ id, first_name: 'U' + id, username: 'u' + id });
const msg = (from, text, extra = {}) => ({ message: { message_id: ++mid, from, chat: { id: from.id, type: 'private' }, text, ...extra } });
const cb = (from, data) => ({ callback_query: { id: 'q' + ++mid, from, data, message: { message_id: 5, chat: { id: from.id, type: 'private' } } } });
const texts = () => calls.filter(c => ['sendMessage', 'editMessageText'].includes(c.method)).map(c => c.params.text || '');
const owner = user(2);
const C = (u, x) => handleChild('200000002', typeof x === 'string' ? msg(u, x) : x);
async function useTemplate(id) { await handleMain(cb(owner, 'm:tpl:' + id), 'https://b.example'); await handleMain(msg(owner, CHILD), 'https://b.example'); }

beforeEach(() => { _memReset(); calls = []; });

test('barbershop: ready services, booking with the custom button, info text', async () => {
  await useTemplate('sartaroshxona');
  await C(owner, cb(owner, 't:preset'));
  assert.match(texts().at(-1), /Soch olish/);
  await C(owner, cb(owner, 't:set:info'));
  await C(owner, 'Chilonzor 5, 09:00–20:00');
  const u = user(9);
  await C(u, '/start');
  await C(u, '📍 Manzil va narxlar');
  assert.match(texts().at(-1), /Chilonzor/);
  await C(u, '✂️ Yozilish');
  const svc = calls.filter(c => c.method === 'sendMessage').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, svc));
  const day = calls.at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, day.replace(/\|.*/, '|2099-01-01')));
  const slot = calls.filter(c => c.method === 'editMessageText').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, slot));
  calls = [];
  await C(u, msg(u, '', { contact: { phone_number: '+998901234567' } }));
  assert.ok(calls.some(c => String(c.params.chat_id) === '2' && /Yangi bron/.test(c.params.text || '')));
});

test('gym: plan request sends an invoice when Click/Payme is connected; payment notifies the owner', async () => {
  await useTemplate('sportzal');
  await C(owner, cb(owner, 't:padd'));
  await C(owner, 'Oylik - 250000');
  await C(owner, cb(owner, 'a:pay_tok'));
  await C(owner, '381764678:TEST:abcdef');
  assert.ok(calls.some(c => c.method === 'setWebhook' && c.params.allowed_updates.includes('pre_checkout_query')));
  const u = user(9);
  await C(u, '/start');
  await C(u, '💪 Abonementlar');
  const plan = calls.filter(c => c.method === 'sendMessage').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, plan));
  calls = [];
  await C(u, msg(u, '', { contact: { phone_number: '+998901234567' } }));
  const inv = calls.find(c => c.method === 'sendInvoice');
  assert.equal(inv.params.prices[0].amount, 25000000);
  assert.equal(inv.params.currency, 'UZS');
  await C(u, { pre_checkout_query: { id: 'pc1', from: u, invoice_payload: inv.params.payload } });
  assert.ok(calls.some(c => c.method === 'answerPreCheckoutQuery' && c.params.ok));
  calls = [];
  await C(u, msg(u, '', { successful_payment: { invoice_payload: inv.params.payload, total_amount: 25000000, currency: 'UZS', provider_payment_charge_id: 'x' } }));
  assert.ok(calls.some(c => String(c.params.chat_id) === '2' && /To‘lov tushdi/.test(c.params.text || '')));
});

test('scheduled post goes out to every user at its time', async () => {
  await useTemplate('shop');
  for (const id of [9, 10]) await C(user(id), '/start');
  await C(owner, cb(owner, 'a:sched_add'));
  await C(owner, 'Yangi yil aksiyasi!');
  await C(owner, '23:59');
  assert.match(texts().at(-1), /yuboriladi/);
  calls = [];
  await runDue(Date.now() + 2 * 86400e3, id => getJ('bot:' + id));
  const copies = calls.filter(c => c.method === 'copyMessage').map(c => String(c.params.chat_id));
  assert.ok(copies.includes('9') && copies.includes('10'));
  calls = [];
  await runDue(Date.now() + 3 * 86400e3, id => getJ('bot:' + id));
  assert.equal(calls.filter(c => c.method === 'copyMessage').length, 0, 'sent only once');
});

test('AI helper answers free questions only when switched on; menu buttons still work', async () => {
  await useTemplate('shop');
  const u = user(9);
  await C(u, '/start');
  await C(u, 'yetkazib berish bormi?');
  assert.doesNotMatch(texts().at(-1), /yetkazib berish bor\./);
  await C(owner, cb(owner, 'a:ai_key'));
  await C(owner, 'gsk_' + 'a'.repeat(30));
  calls = [];
  await C(u, 'yetkazib berish bormi?');
  assert.match(texts().at(-1), /yetkazib berish bor/);
  await C(u, '🧺 Savat');
  assert.doesNotMatch(texts().at(-1), /yetkazib berish bor/);
});

test('chart: admin gets a picture with the last 14 days', async () => {
  await useTemplate('shop');
  await C(user(9), '/start');
  await C(owner, cb(owner, 'a:chart'));
  const photo = calls.find(c => c.method === 'sendPhoto');
  assert.match(photo.params.photo, /^https:\/\/quickchart\.io\/chart\?/);
  assert.match(photo.params.caption, /14 kun/);
});

test('barbershop: after booking, an invoice for the service price is sent when payments are on', async () => {
  await useTemplate('sartaroshxona');
  await C(owner, cb(owner, 't:preset'));
  await C(owner, cb(owner, 'a:pay_tok'));
  await C(owner, '381764678:TEST:abcdef');
  const u = user(9);
  await C(u, '/start');
  await C(u, '✂️ Yozilish');
  const svc = calls.filter(c => c.method === 'sendMessage').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, svc));
  const day = calls.at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, day.replace(/\|.*/, '|2099-01-01')));
  const slot = calls.filter(c => c.method === 'editMessageText').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  await C(u, cb(u, slot));
  calls = [];
  await C(u, msg(u, '', { contact: { phone_number: '+998901234567' } }));
  const inv = calls.find(c => c.method === 'sendInvoice');
  assert.ok(inv && inv.params.prices[0].amount > 0);
});

test('main bot: super admin connects Click, "support" opens amount buttons and an invoice', async () => {
  const admin = user(1);
  await handleMain(msg(admin, '/start'), 'https://b.example');
  await handleMain(cb(admin, 'm:lang:uz'), 'https://b.example');
  await handleMain(cb(admin, 'a:pay_tok'), 'https://b.example');
  await handleMain(msg(admin, '381764678:TEST:abcdef'), 'https://b.example');
  assert.ok(calls.some(c => c.method === 'setWebhook' && c.params.url.endsWith('/api/main') && c.params.allowed_updates.includes('pre_checkout_query')));
  const u = user(9);
  await handleMain(msg(u, '/start'), 'https://b.example');
  await handleMain(cb(u, 'm:lang:uz'), 'https://b.example');
  calls = [];
  await handleMain(cb(u, 'm:pay:10000'), 'https://b.example');
  const inv = calls.find(c => c.method === 'sendInvoice');
  assert.equal(inv.params.prices[0].amount, 1000000);
  calls = [];
  await handleMain({ message: { message_id: 99, from: u, chat: { id: 9, type: 'private' }, successful_payment: { invoice_payload: inv.params.payload, total_amount: 1000000, currency: 'UZS' } } }, 'https://b.example');
  assert.ok(calls.some(c => String(c.params.chat_id) === '1' && /To‘lov tushdi/.test(c.params.text || '')));
  assert.ok(calls.some(c => String(c.params.chat_id) === '9' && /Donatingiz qabul/.test(c.params.text || '')));
});

test('course: paying with Click gives the course link right away', async () => {
  await useTemplate('kurs');
  await C(owner, cb(owner, 'a:pay_tok'));
  await C(owner, '381764678:TEST:abcdef');
  for (const [k, v] of [['price', '200 000 so‘m'], ['link', 'https://t.me/+kurs']]) {
    await C(owner, cb(owner, 't:set:' + k)); await C(owner, v);
  }
  const u = user(9);
  await C(u, '/start');
  calls = [];
  await C(u, '💳 Sotib olish');
  const inv = calls.find(c => c.method === 'sendInvoice');
  assert.equal(inv.params.prices[0].amount, 20000000);
  calls = [];
  await C(u, msg(u, '', { successful_payment: { invoice_payload: inv.params.payload, total_amount: 20000000, currency: 'UZS' } }));
  assert.ok(texts().some(t => t.includes('https://t.me/+kurs')));
});
