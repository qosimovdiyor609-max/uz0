import { json, body, guarded } from '../lib/http.js';
import { speak } from '../lib/voice.js';
import { VOICES } from '../lib/roles.js';

export default guarded(async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'method' });
  const { text, voice } = await body(req);
  const mp3 = await speak(String(text || ''), VOICES[voice] ? voice : 'uz-UZ-SardorNeural');
  if (!mp3) return json(res, 503, { error: 'Ovoz chiqmadi' });
  res.statusCode = 200;
  res.setHeader('content-type', 'audio/mpeg');
  res.setHeader('cache-control', 'no-store');
  res.end(mp3);
});
