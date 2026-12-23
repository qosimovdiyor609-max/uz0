import { handleChild } from '../lib/child.js';
import { hookSecret } from '../lib/tg.js';

export default async function handler(req, res) {
  const id = String(req.query?.id || '');
  if (req.method !== 'POST' || !/^\d+$/.test(id)) return res.status(200).send('ok');
  if (req.headers['x-telegram-bot-api-secret-token'] !== hookSecret(id)) return res.status(401).send('no');
  const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  try {
    await handleChild(id, update);
  } catch (e) {
    console.error('bot', id, 'update failed', e);
  }
  return res.status(200).send('ok');
}
