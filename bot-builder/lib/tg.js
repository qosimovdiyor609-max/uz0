import crypto from 'node:crypto';

// Tests can replace this to capture calls without touching Telegram.
export const transport = {
  async call(token, method, params) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
    });
    return res.json();
  },
  async upload(token, method, form) {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', body: form });
    return res.json();
  },
};

export class TgError extends Error {
  constructor(json) {
    super(json.description || 'Telegram xatosi');
    this.code = json.error_code;
    this.retry = json.parameters?.retry_after;
  }
}

export async function tg(token, method, params = {}) {
  const json = await transport.call(token, method, params);
  if (!json.ok) throw new TgError(json);
  return json.result;
}

export async function tgSafe(token, method, params = {}) {
  try { return await tg(token, method, params); } catch { return null; }
}

/** Send a CSV/text file as a document. */
export async function sendFile(token, chatId, name, text, caption = '') {
  const form = new FormData();
  form.append('chat_id', String(chatId));
  if (caption) form.append('caption', caption);
  form.append('document', new Blob([text], { type: 'text/csv' }), name);
  const json = await transport.upload(token, 'sendDocument', form);
  if (!json.ok) throw new TgError(json);
  return json.result;
}

// ---- secrets ----
function key() {
  const raw = process.env.ENC_KEY || process.env.MAIN_BOT_TOKEN || 'dev-key';
  return crypto.createHash('sha256').update('uz0-builder:' + raw).digest();
}

export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString('base64url')).join('.');
}

export function decrypt(blob) {
  const [iv, tag, data] = blob.split('.').map(s => Buffer.from(s, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
}

export const hookSecret = name =>
  crypto.createHmac('sha256', key()).update('hook:' + name).digest('hex').slice(0, 48);

export const maskToken = t => (t ? t.replace(/^(\d+):(.{2}).*(.{3})$/, '$1:$2…$3') : '');

export const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export const looksLikeToken = s => /^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(String(s || '').trim());
