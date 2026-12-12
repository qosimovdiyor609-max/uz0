// Minimal Telegram Bot API client for serverless use (no dependencies).
const API = 'https://api.telegram.org';

export const botToken = () => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
  return token;
};

export async function tg(method, params = {}) {
  const response = await fetch(`${API}/bot${botToken()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method}: ${data.description || response.status}`);
  return data.result;
}

/** Downloads a Telegram file; returns null when it is missing or larger than maxBytes. */
export async function downloadFile(fileId, maxBytes) {
  const file = await tg('getFile', { file_id: fileId });
  if (!file.file_path || (file.file_size && file.file_size > maxBytes)) return null;
  const response = await fetch(`${API}/file/bot${botToken()}/${file.file_path}`);
  if (!response.ok) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return bytes.length > maxBytes ? null : { bytes, path: file.file_path };
}

/** Webhook secret derived from the bot token, so no extra setting is needed. */
export async function webhookSecret() {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`uz0-webhook:${botToken()}`));
  return Buffer.from(digest).toString('hex').slice(0, 48);
}
