// Local preview server with fake AI/Uzum answers (no keys needed): node test/dev.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
process.env.PANEL_PASSWORD ||= 'test';
process.env.GROQ_API_KEY ||= 'fake';
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).includes('api.groq.com')) {
    const b = JSON.parse(opts.body); const sys = b.messages[0].content; const name = /Sen (\S+?)san/.exec(sys)?.[1];
    return new Response(JSON.stringify({ choices: [{ message: { content: `Men ${name}man. Bugun 12 ta buyurtma keldi, 3 tasi tasdiqlanishi kerak.\nVARIANTLAR: Buyurtmalarni ko‘rsat | Foydani ayt` } }] }));
  }
  return realFetch(url, opts);
};
const routes = {};
for (const n of ['login', 'agents', 'chat', 'photo', 'stt', 'tts', 'log', 'report']) routes['/api/' + n] = (await import(`../api/${n}.js`)).default;
http.createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (routes[path]) {
    res.status = c => { res.statusCode = c; return res; };
    return routes[path](req, res);
  }
  const file = path === '/' ? 'index.html' : path.slice(1).replace(/\.\./g, '');
  try {
    const body = await readFile(new URL('../public/' + file, import.meta.url));
    res.setHeader('content-type', file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8');
    res.end(body);
  } catch { res.statusCode = 404; res.end('not found'); }
}).listen(5055, () => console.log('http://localhost:5055'));
