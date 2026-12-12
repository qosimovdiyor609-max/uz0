import { tg, webhookSecret } from '../lib/telegram.js';

/**
 * Points the bot's webhook at this deployment. Safe to open repeatedly:
 * it can only ever set the webhook to this same address.
 */
export default async function handler(req, res) {
  try {
    // Prefer the stable production domain over this deployment's own address.
    const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || req.headers.host;
    const url = `https://${host}/api/telegram`;
    await tg('setWebhook', {
      url,
      secret_token: await webhookSecret(),
      allowed_updates: ['message', 'callback_query', 'business_connection', 'business_message'],
      max_connections: 20,
    });
    const me = await tg('getMe');
    const info = await tg('getWebhookInfo');
    res.status(200).json({
      ok: true,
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
