import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.PANEL_PASSWORD = 'sirli-parol';
process.env.GROQ_API_KEY = 'test';
process.env.UZUM_API_TOKEN = 'uzum-test';
process.env.CRON_SECRET = 'cron';
process.env.UZUM_GAP_MS = '0';

const { _memReset } = await import('../lib/db.js');
const { route } = await import('../lib/route.js');
const { splitOptions } = await import('../lib/agent.js');
const login = (await import('../api/login.js')).default;
const agentsApi = (await import('../api/agents.js')).default;
const chatApi = (await import('../api/chat.js')).default;
const reportApi = (await import('../api/report.js')).default;
const photoApi = (await import('../api/photo.js')).default;
const { listAgents } = await import('../lib/store.js');

let fetchLog = [];
let groqReplies = [];
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  fetchLog.push({ url, opts });
  if (url.includes('api.groq.com')) {
    const body = JSON.parse(opts.body);
    const next = groqReplies.shift() || { content: 'OK: ' + body.messages.at(-1).content.slice(0, 20) };
    return new Response(JSON.stringify({ choices: [{ message: next }] }), { status: 200 });
  }
  if (url.includes('api-seller.uzum.uz')) {
    assert.equal(opts.headers.Authorization, 'uzum-test', 'token without Bearer');
    if (url.includes('/v1/shops')) return new Response(JSON.stringify([{ id: 77, name: 'Mening do‘konim' }]));
    if (url.includes('/v1/finance/orders')) return new Response(JSON.stringify({ payload: { orderItems: [{ sellPrice: 100000, commission: 15000, sellerProfit: 85000 }, { sellPrice: 50000, commission: 7500, sellerProfit: 42500 }] } }));
    if (url.includes('/v1/finance/expenses')) return new Response(JSON.stringify({ payload: { payments: [] } }));
    if (url.includes('/v2/fbs/orders/count')) return new Response(JSON.stringify({ payload: 3 }));
    return new Response('{}');
  }
  return new Response('ok', { status: 200 });
};

function mkRes() {
  const res = { statusCode: 200, headers: {}, body: '' };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = b => { res.body = b; };
  res.json = () => JSON.parse(res.body);
  return res;
}
let cookie = '';
async function call(handler, { method = 'GET', url = '/', body, headers = {} } = {}) {
  const req = { method, url, body, headers: { cookie, ...headers } };
  const res = mkRes();
  await handler(req, res);
  return res;
}

beforeEach(async () => {
  _memReset(); fetchLog = []; groqReplies = []; cookie = '';
  const res = await call(login, { method: 'POST', body: { password: 'sirli-parol' } });
  cookie = res.headers['set-cookie'].split(';')[0];
});

test('wrong password is refused, APIs need the session', async () => {
  const saved = cookie; cookie = '';
  assert.equal((await call(login, { method: 'POST', body: { password: 'xato' } })).statusCode, 401);
  assert.equal((await call(agentsApi)).statusCode, 401);
  cookie = 'vo=9999999999999.forged';
  assert.equal((await call(agentsApi)).statusCode, 401);
  cookie = saved;
  assert.equal((await call(agentsApi)).statusCode, 200);
});

test('default team, add an agent with a photo, edit, delete', async () => {
  const list = (await call(agentsApi)).json();
  assert.equal(list.agents.length, 6);
  assert.equal(list.agents[0].titleShown, 'Bosh menejer');
  const png = 'data:image/jpeg;base64,' + Buffer.from('fakejpegbytes'.repeat(10)).toString('base64');
  const add = await call(agentsApi, { method: 'POST', body: { agent: { name: 'Ukam', role: 'custom', title: 'Yordamchi', persona: 'Hazilkash', voice: 'uz-UZ-SardorNeural' }, photo: png } });
  assert.equal(add.statusCode, 200);
  const a = add.json().agent;
  assert.ok(a.photo);
  const ph = await call(photoApi, { url: '/api/photo?id=' + a.id });
  assert.equal(ph.headers['content-type'], 'image/jpeg');
  const dup = await call(agentsApi, { method: 'POST', body: { agent: { name: 'ukam' } } });
  assert.equal(dup.statusCode, 400);
  await call(agentsApi, { method: 'POST', body: { agent: { ...a, name: 'Ukajon' } } });
  assert.ok((await listAgents()).some(x => x.name === 'Ukajon'));
  await call(agentsApi, { method: 'DELETE', url: '/api/agents?id=' + a.id });
  assert.equal((await listAgents()).length, 6);
});

test('routing: by name (with suffix and typo), by title, everyone, default boss', async () => {
  const team = await listAgents();
  assert.equal(route('Madina, bu oy foyda qancha?', team).agents[0].name, 'Madina');
  assert.equal(route('madinaga ayt hisobot bersin', team).agents[0].name, 'Madina');
  assert.equal(route('Jasut, buyurtmalar bormi', team).agents[0].name, 'Jasur'); // Whisper typo
  assert.equal(route('moliyachi xarajatlar qancha', team).agents[0].role, 'finance');
  assert.equal(route('Uzum menejeri nima gap', team).agents[0].role, 'uzum');
  assert.equal(route('Menejer bugun nima qilamiz', team).agents[0].role, 'boss');
  const all = route('Hamma, yig‘ilish boshlaymiz', team);
  assert.ok(all.all && all.agents.length === 6);
  assert.equal(route('salom qalaysan', team).agents[0].role, 'boss');
  assert.equal(route('salom', team, team[4].id).agents[0].id, team[4].id);
});

test('chat: Uzum manager calls the Uzum tool and answers with real numbers', async () => {
  groqReplies = [
    { content: '', tool_calls: [{ id: 't1', type: 'function', function: { name: 'uzum_hisobot', arguments: '{"davr":"today"}' } }] },
    { content: 'Bugun 2 ta sotuv, sof foyda 127 500 so‘m.' },
  ];
  const res = await call(chatApi, { method: 'POST', body: { text: 'Jasur, bugun Uzumda nima gap?' } });
  const out = res.json();
  assert.equal(out.replies[0].name, 'Jasur');
  assert.match(out.replies[0].text, /127 500/);
  const toolMsg = JSON.parse(fetchLog.filter(f => f.url.includes('groq')).at(-1).opts.body).messages.find(m => m.role === 'tool');
  const data = JSON.parse(toolMsg.content);
  assert.equal(data.sotuvlar.sof_foyda, 127500);
  assert.equal(data.sotuvlar.komissiya, 22500);
  assert.equal(data.tasdiqlanmagan_buyurtmalar, 3);
  // the system prompt forbids "tushunmadim" and forbids writes on Uzum
  const sys = JSON.parse(fetchLog.find(f => f.url.includes('groq')).opts.body).messages[0].content;
  assert.match(sys, /tushunmadim/);
  assert.match(sys, /huquqing yo‘q/);
});

test('chat: marketing agent gets no Uzum tools; options are split out', async () => {
  groqReplies = [{ content: 'Post g‘oyasi tayyor.\nVARIANTLAR: Instagram uchun | Telegram kanal uchun' }];
  const out = (await call(chatApi, { method: 'POST', body: { text: 'Dilnoza, post yoz' } })).json();
  assert.equal(out.replies[0].text, 'Post g‘oyasi tayyor.');
  assert.deepEqual(out.replies[0].options, ['Instagram uchun', 'Telegram kanal uchun']);
  const req = JSON.parse(fetchLog.find(f => f.url.includes('groq')).opts.body);
  assert.equal(req.tools, undefined);
});

test('meeting: everyone answers in turn', async () => {
  const out = (await call(chatApi, { method: 'POST', body: { text: 'Hamma, hisobot bering' } })).json();
  assert.equal(out.replies.length, 6);
});

test('daily report via cron secret, refused without it', async () => {
  const saved = cookie; cookie = '';
  assert.equal((await call(reportApi)).statusCode, 401);
  groqReplies = [{ content: 'Kecha 5 ta sotuv bo‘ldi.' }];
  const res = await call(reportApi, { headers: { authorization: 'Bearer cron' } });
  assert.equal(res.json().name, 'Sardor');
  cookie = saved;
});

test('splitOptions handles plain text', () => {
  assert.deepEqual(splitOptions('Salom'), { text: 'Salom', options: [] });
});

test('closed shop can be switched off by an agent tool; never "tushunmadim"', async () => {
  const { setShopActive, shops, shopList } = await import('../lib/uzum.js');
  const res = await setShopActive('mening do‘konim', false);
  assert.equal(res.ok, true);
  assert.equal((await shops()).length, 0);
  assert.match(JSON.stringify(await shopList()), /o‘chirilgan/);
  await setShopActive('77', true);
  assert.equal((await shops()).length, 1);
  groqReplies = [{ content: 'Kechirasiz, tushunmadim. Savolingizni aniqroq yozing.' }, { content: 'Do‘kon chiqarildi.' }];
  const out = (await call(chatApi, { method: 'POST', body: { text: 'Sardor, men nima dedim' } })).json();
  assert.equal(out.replies[0].text, 'Do‘kon chiqarildi.');
});

test('balance sums seller profit for payout statuses', async () => {
  const { balance } = await import('../lib/uzum.js');
  const b = await balance();
  assert.match(b.yechib_olishga_tayyor, /127 500 so‘m/);
});

test('ask API for Jarves: needs the shared key', async () => {
  const ask = (await import('../api/ask.js')).default;
  process.env.OFFICE_KEY = 'k123';
  const saved = cookie; cookie = '';
  assert.equal((await call(ask, { method: 'POST', body: { text: 'salom' } })).statusCode, 401);
  assert.equal((await call(ask, { method: 'POST', body: { text: 'salom' }, headers: { 'x-office-key': 'xato' } })).statusCode, 401);
  groqReplies = [{ content: 'Bugun 3 ta buyurtma.' }];
  const ok = await call(ask, { method: 'POST', body: { text: 'Jasur, bugun nechta zakaz?' }, headers: { 'x-office-key': 'k123' } });
  assert.equal(ok.json().replies[0].name, 'Jasur');
  cookie = saved;
});

test('stock change: agent proposes, nothing sent until "ha"; "yo‘q" cancels', async () => {
  const realFetch = globalThis.fetch;
  const posts = [];
  globalThis.fetch = async (url, opts = {}) => {
    url = String(url);
    if (url.includes('/v3/fbs/sku/stocks')) return new Response(JSON.stringify({ payload: { skuAmountList: [{ skuId: 555, barcode: '2000000000017', productTitle: 'Qizil ko‘ylak', skuTitle: 'M', amount: 4 }] } }));
    if (url.includes('/v2/fbs/sku/stocks')) { posts.push(JSON.parse(opts.body)); return new Response('{"payload":{}}'); }
    return realFetch(url, opts);
  };
  try {
    groqReplies = [
      { content: '', tool_calls: [{ id: 's1', type: 'function', function: { name: 'uzum_qoldiq_ozgartirish', arguments: '{"tovar":"555","qoshish":10}' } }] },
      { content: 'Qizil ko‘ylak qoldig‘i 4 dan 14 ga. Tasdiqlaysizmi?\nVARIANTLAR: Ha, tasdiqlayman | Yo‘q' },
    ];
    const r1 = (await call(chatApi, { method: 'POST', body: { text: 'Jasur, 555 tovarni 10 taga ko‘paytir' } })).json();
    assert.deepEqual(r1.replies[0].options, ['Ha, tasdiqlayman', 'Yo‘q']);
    assert.equal(posts.length, 0, 'nothing changed before confirmation');
    const r2 = (await call(chatApi, { method: 'POST', body: { text: 'Ha, tasdiqlayman' } })).json();
    assert.match(r2.replies[0].text, /4 tadan 14 taga/);
    assert.deepEqual(posts[0], { skuAmountList: [{ barcode: '2000000000017', amount: 14, skuId: 555 }] });
    // a second "ha" does nothing
    groqReplies = [{ content: 'Salom' }];
    await call(chatApi, { method: 'POST', body: { text: 'ha' } });
    assert.equal(posts.length, 1);
    // cancel path
    groqReplies = [
      { content: '', tool_calls: [{ id: 's2', type: 'function', function: { name: 'uzum_qoldiq_ozgartirish', arguments: '{"tovar":"Qizil","yangi":0}' } }] },
      { content: 'Tasdiqlaysizmi?' },
    ];
    await call(chatApi, { method: 'POST', body: { text: 'Jasur, qizil ko‘ylakni olib tashla' } });
    const r3 = (await call(chatApi, { method: 'POST', body: { text: 'yo‘q' } })).json();
    assert.match(r3.replies[0].text, /Bekor/);
    assert.equal(posts.length, 1);
  } finally { globalThis.fetch = realFetch; }
});
