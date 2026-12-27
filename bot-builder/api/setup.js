// Connects the main bot's webhook. Safe to call any time: GET /api/setup
import { tg, hookSecret } from '../lib/tg.js';
import { hasDb, r } from '../lib/db.js';
import { baseUrl } from './main.js';

export default async function handler(req, res) {
  const token = process.env.MAIN_BOT_TOKEN;
  const out = { ok: false, db: hasDb(), admin: Boolean(process.env.ADMIN_ID), enc_key: Boolean(process.env.ENC_KEY) };
  if (!token) return res.status(200).json({ ...out, error: 'MAIN_BOT_TOKEN yo‘q — sozlash.cmd ni ishga tushiring' });
  try {
    const me = await tg(token, 'getMe');
    const url = `${baseUrl(req)}/api/main`;
    const info = await tg(token, 'getWebhookInfo');
    if (info.url !== url || !(info.allowed_updates || []).includes('pre_checkout_query')) {
      await tg(token, 'setWebhook', { url, secret_token: hookSecret('main'), allowed_updates: ['message', 'callback_query', 'pre_checkout_query'] });
      await tg(token, 'setMyCommands', { commands: [{ command: 'start', description: 'Boshlash' }] });
    }
    const bots = out.db ? await r('SCARD', 'bots') : 0;
    return res.status(200).json({ ...out, ok: true, bot: '@' + me.username, webhook: url, bots });
  } catch (e) {
    return res.status(200).json({ ...out, error: e.message });
  }
}
