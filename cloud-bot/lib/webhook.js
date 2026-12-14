import { tg, webhookSecret } from './telegram.js';

/** Points the bot's webhook at this deployment if anything removed or changed it. Returns true when repaired. */
export async function ensureWebhook(host, force = false) {
  const url = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || host}/api/telegram`;
  const before = await tg('getWebhookInfo');
  const healed = before.url !== url;
  if (!healed && !force) return { healed, url };
  await tg('setWebhook', {
    url,
    secret_token: await webhookSecret(),
    allowed_updates: ['message', 'callback_query', 'business_connection', 'business_message'],
    max_connections: 20,
  });
  // A copy of the bot polling elsewhere (e.g. on a PC) deletes the webhook; that is what this repairs.
  if (healed) console.warn(`webhook restored (was: ${before.url || 'none'})`);
  return { healed, url };
}
