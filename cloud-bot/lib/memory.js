// Short conversation memory per chat.
// Uses Upstash Redis (Vercel Marketplace, free) when connected; otherwise keeps
// history in the warm function instance, which survives only while it stays warm.
const MAX_TURNS = 16;
const TTL_SECONDS = 7 * 24 * 3600;

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const local = new Map();

export const persistent = Boolean(url && token);

async function redis(command) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(`redis: ${data.error || response.status}`);
  return data.result;
}

/** Returns [{role, content}] oldest first. Never throws: memory is best-effort. */
export async function loadHistory(key) {
  try {
    if (!persistent) return local.get(key) || [];
    const raw = await redis(['GET', `chat:${key}`]);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error(error.message);
    return [];
  }
}

export async function remember(key, history, userText, answer) {
  const next = [...history, { role: 'user', content: userText }, { role: 'assistant', content: answer }].slice(
    -MAX_TURNS,
  );
  try {
    if (!persistent) {
      local.set(key, next);
      return;
    }
    await redis(['SET', `chat:${key}`, JSON.stringify(next), 'EX', TTL_SECONDS]);
  } catch (error) {
    console.error(error.message);
  }
}

export async function forget(key) {
  local.delete(key);
  if (persistent) await redis(['DEL', `chat:${key}`]).catch(() => {});
}
