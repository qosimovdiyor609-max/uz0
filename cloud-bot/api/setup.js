import { tg } from '../lib/telegram.js';
import { ensureWebhook } from '../lib/webhook.js';

/** Re-attaches the bot to this deployment when needed. Safe to open repeatedly. */
export default async function handler(req, res) {
  try {
    const { healed } = await ensureWebhook(req.headers.host, Boolean(req.query?.force));
    const me = await tg('getMe');
    const info = await tg('getWebhookInfo');
    res.status(200).json({
      ok: true,
      healed,
      bot: `@${me.username}`,
      webhook: info.url,
      pending: info.pending_update_count,
      groq_key: Boolean(process.env.GROQ_API_KEY),
      accounts: { geminiad: Boolean(process.env.GEMINIAD_SESSION), diyorbek: Boolean(process.env.DIYORBEK_SESSION) },
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}
