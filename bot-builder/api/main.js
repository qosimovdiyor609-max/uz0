import { handleMain } from '../lib/main.js';
import { hookSecret } from '../lib/tg.js';

// Always use the stable production domain so webhooks survive new deployments.
export const baseUrl = req =>
  process.env.PUBLIC_URL?.replace(/\/$/, '') ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
  `https://${req.headers['x-forwarded-host'] || req.headers.host}`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).send('uz0 bot builder: ok');
  if (req.headers['x-telegram-bot-api-secret-token'] !== hookSecret('main')) return res.status(401).send('no');
  const update = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  try {
    await handleMain(update, baseUrl(req));
  } catch (e) {
    console.error('main update failed', e);
  }
  return res.status(200).send('ok');
}
