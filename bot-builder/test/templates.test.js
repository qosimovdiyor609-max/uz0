import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.MAIN_BOT_TOKEN = '100000001:MAINMAINMAINMAINMAINMAINMAINMAINMAIN';
process.env.ADMIN_ID = '1';
process.env.ENC_KEY = 'test-key';
globalThis.fetch = async () => { throw new Error('offline'); };

const { transport } = await import('../lib/tg.js');
const { _memReset } = await import('../lib/db.js');
const { handleMain } = await import('../lib/main.js');
const { handleChild } = await import('../lib/child.js');
const { TEMPLATES } = await import('../lib/templates/index.js');

const CHILD = '200000002:CHILDCHILDCHILDCHILDCHILDCHILDCHILD';
const BOTS = {
  [process.env.MAIN_BOT_TOKEN]: { id: 100000001, username: 'botyasa_bot', first_name: 'BotYasa' },
  [CHILD]: { id: 200000002, username: 'test_bot', first_name: 'T' },
};
let calls = [], mid = 1;
transport.call = async (token, method, params) => {
  calls.push({ token, method, params });
  if (method === 'getMe') return BOTS[token] ? { ok: true, result: BOTS[token] } : { ok: false, error_code: 401, description: 'x' };
  if (method === 'getChatMember') return { ok: true, result: { status: 'member' } };
  if (method === 'sendDice') return { ok: true, result: { message_id: ++mid, dice: { value: 6 } } };
  return { ok: true, result: { message_id: ++mid } };
};
transport.upload = async () => ({ ok: true, result: { message_id: ++mid } });
const BASE = 'https://b.example';
const user = id => ({ id, first_name: 'U' + id, username: 'u' + id });
const msg = (from, text, extra = {}) => ({ message: { message_id: ++mid, from, chat: { id: from.id, type: 'private' }, text, ...extra } });
const cb = (from, data) => ({ callback_query: { id: 'q' + ++mid, from, data, message: { message_id: 5, chat: { id: from.id, type: 'private' } } } });
const texts = () => calls.filter(c => ['sendMessage', 'editMessageText'].includes(c.method)).map(c => c.params.text || '');
const last = () => texts().at(-1) || '';
const owner = user(2);
const C = (u, x) => handleChild('200000002', typeof x === 'string' ? msg(u, x) : x);

async function useTemplate(id) {
  await handleMain(cb(owner, 'm:tpl:' + id), BASE);
  await handleMain(msg(owner, CHILD), BASE);
}

beforeEach(() => { _memReset(); calls = []; });

test('every template: start, menu buttons and admin buttons do not crash', async () => {
  for (const t of TEMPLATES) {
    _memReset(); calls = [];
    await useTemplate(t.id);
    const u = user(77);
    await C(u, '/start');
    const kbd = calls.filter(c => c.method === 'sendMessage').at(-1).params.reply_markup?.keyboard || [];
    for (const row of kbd) for (const b of row) if (!b.request_contact) await C(u, b.text);
    await C(u, 'salom');
    await C(owner, '/admin');
    for (const row of (t.adminRows ? t.adminRows({}) : [])) for (const b of row) await C(owner, cb(owner, b.callback_data));
    assert.ok(texts().length > 2, t.id);
  }
});

test('booking: slot is taken once and owner is notified', async () => {
  await useTemplate('bron');
  await C(owner, cb(owner, 't:sadd'));
  await C(owner, 'Soch olish - 50000');
  const svcBtn = async u => {
    await C(u, '📅 Bron qilish');
    return calls.filter(c => c.method === 'sendMessage').at(-1).params.reply_markup.inline_keyboard[0][0].callback_data;
  };
  const a = user(10), b = user(11);
  const s = await svcBtn(a);
  const tomorrow = new Date(Date.now() + 5 * 3600e3 + 86400e3).toISOString().slice(0, 10);
  const sid = s.split(':')[2];
  await C(a, cb(a, `u:d:${sid}|${tomorrow}`));
  await C(a, cb(a, `u:t:${sid}|${tomorrow}|10:00`));
  await C(a, msg(a, '', { contact: { phone_number: '+998901234567' } }));
  assert.match(last(), /Bron qilindi/);
  assert.ok(texts().some(t => /Yangi bron/.test(t)));
  await C(b, cb(b, `u:d:${sid}|${tomorrow}`));
  const slots = calls.filter(c => c.method === 'editMessageText').at(-1).params.reply_markup.inline_keyboard.flat().map(x => x.text);
  assert.ok(!slots.includes('10:00'), 'taken slot hidden');
});

test('promokod gives one code per user', async () => {
  await useTemplate('promokod');
  await C(owner, cb(owner, 't:add'));
  await C(owner, 'AAA\nBBB');
  const a = user(20);
  await C(a, '🎟 Promokod olish');
  const first = last().match(/<code>(\w+)<\/code>/)[1];
  await C(a, '🎟 Promokod olish');
  assert.equal(last().match(/<code>(\w+)<\/code>/)[1], first);
  await C(user(21), '🎟 Promokod olish');
  await C(user(22), '🎟 Promokod olish');
  assert.match(last(), /tugadi/);
});

test('anonymous chat pairs two users and relays messages', async () => {
  await useTemplate('anonchat');
  const a = user(30), b = user(31);
  await C(a, '🔎 Suhbatdosh topish');
  assert.match(last(), /qidirilmoqda/);
  await C(b, '🔎 Suhbatdosh topish');
  assert.match(last(), /topildi/);
  calls = [];
  await C(a, 'Salom!');
  const copy = calls.find(c => c.method === 'copyMessage');
  assert.equal(copy.params.chat_id, '31');
  assert.ok(!JSON.stringify(calls).includes('u30'), 'identity hidden');
});

test('poll voting once and attendance', async () => {
  await useTemplate('sorovnoma');
  await C(owner, cb(owner, 't:new'));
  await C(owner, 'Qaysi rang?');
  await C(owner, 'Qizil\nKo‘k');
  const a = user(40);
  await C(a, cb(a, 'u:v:1'));
  await C(a, cb(a, 'u:v:0'));
  await C(a, '📊 Natijalar');
  assert.match(last(), /Ko‘k\n▓▓▓▓▓▓▓▓▓▓ 100% \(1\)/);

  await handleMain(cb(owner, 'm:settpl:200000002.davomat'), BASE);
  const w = user(41);
  await C(w, '✅ Keldim');
  await C(w, 'Ali Valiyev');
  await C(w, '✅ Keldim');
  assert.match(last(), /Xush kelibsiz, Ali Valiyev/);
  assert.ok(texts().some(t => /Ali Valiyev — keldi/.test(t)));
  await C(owner, cb(owner, 't:today'));
  assert.match(last(), /Ali Valiyev: \d\d:\d\d/);
});

const gmsg = (from, text, extra = {}) => ({ message: { message_id: ++mid, from, chat: { id: -100555, type: 'supergroup' }, text, ...extra } });

test('moderator: deletes links, welcomes, warns to mute', async () => {
  await useTemplate('moderator');
  transport.call = (orig => async (token, method, params) => {
    if (method === 'getChatMember' && params.chat_id === -100555) return { ok: true, result: { status: params.user_id === 9 ? 'administrator' : 'member' } };
    return orig(token, method, params);
  })(transport.call);
  calls = [];
  const spam = user(70);
  await C(spam, gmsg(spam, 'Kanalimga obuna bo‘ling t.me/reklama'));
  assert.ok(calls.some(c => c.method === 'deleteMessage'), 'link deleted');
  await C(spam, gmsg(spam, '', { new_chat_members: [{ id: 71, first_name: 'Vali' }] }));
  assert.ok(texts().some(t => /Xush kelibsiz/.test(t)));
  const admin = user(9);
  for (let i = 0; i < 3; i++) await C(admin, gmsg(admin, '/warn', { reply_to_message: { message_id: 1, from: { id: 70, first_name: 'S' } } }));
  assert.ok(calls.some(c => c.method === 'restrictChatMember' && c.params.user_id === 70));
});

test('navbat: tickets and calling next; taxi order taken once; faq button', async () => {
  await useTemplate('navbat');
  const a = user(80), b = user(81);
  await C(a, '🎫 Navbat olish'); assert.match(last(), /№1/);
  await C(b, '🎫 Navbat olish'); assert.match(last(), /№2[\s\S]*Oldingizda: 1/);
  await C(owner, cb(owner, 't:next'));
  assert.ok(calls.some(c => c.method === 'sendMessage' && c.params.chat_id === '80' && /navbatingiz keldi/.test(c.params.text)));

  await handleMain(cb(owner, 'm:settpl:200000002.taxi'), BASE);
  await C(a, '🚕 Buyurtma berish');
  await C(a, msg(a, '', { location: { latitude: 41.3, longitude: 69.2 } }));
  await C(a, 'Chorsu bozori');
  await C(a, msg(a, '', { contact: { phone_number: '+998901234567' } }));
  assert.match(last(), /Buyurtma #1 qabul qilindi/);
  const d1 = user(90), d2 = user(91);
  await C(d1, cb(d1, 'u:take:1'));
  assert.ok(calls.some(c => c.method === 'sendMessage' && c.params.chat_id === '80' && /haydovchi topildi/.test(c.params.text)));
  calls = [];
  await C(d2, cb(d2, 'u:take:1'));
  assert.ok(calls.some(c => c.method === 'answerCallbackQuery' && /boshqa haydovchi/.test(c.params.text)));

  await handleMain(cb(owner, 'm:settpl:200000002.faq'), BASE);
  await C(owner, cb(owner, 't:add'));
  await C(owner, '💰 Narxlar');
  await C(owner, 'Narxlar 10 000 so‘mdan');
  await C(a, '/start');
  const start = calls.filter(c => c.method === 'sendMessage').at(-1);
  assert.equal(start.params.reply_markup.keyboard[0][0].text, '💰 Narxlar');
  await C(a, '💰 Narxlar');
  assert.match(last(), /10 000/);
});
