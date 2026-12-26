import { json, body, guarded } from '../lib/http.js';
import { transcribe } from '../lib/groq.js';
import { listAgents } from '../lib/store.js';

export default guarded(async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  const { audio, type } = await body(req);
  const bytes = Buffer.from(String(audio || ''), 'base64');
  if (bytes.length < 800) return json(res, 200, { text: '' });
  if (bytes.length > 3_500_000) return json(res, 400, { error: 'Juda uzun yozuv' });
  const names = (await listAgents()).map(a => a.name);
  const ext = /mp4|m4a|aac/.test(type || '') ? 'm4a' : /ogg/.test(type || '') ? 'ogg' : 'webm';
  const text = await transcribe(bytes, 'ovoz.' + ext, names);
  return json(res, 200, { text });
});
