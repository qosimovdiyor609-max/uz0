// Sends messages from the owner's own Telegram accounts (GramJS user sessions).
// Sessions are created on the owner's PC with `akkaunt.cmd` and stored as Vercel secrets.
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

export const ACCOUNTS = {
  geminiad: { env: 'GEMINIAD_SESSION', label: '@GeminiAd' },
  diyorbek: { env: 'DIYORBEK_SESSION', label: '@Diyorbek_qsv' },
};

export const isConnected = (account) => Boolean(process.env[ACCOUNTS[account]?.env]);

/** Sends now, or schedules on Telegram's servers when `when` (a Date) is given. */
export async function sendFrom(account, to, text, when = null) {
  const config = ACCOUNTS[account];
  if (!config) throw new Error('unknown account');
  const session = process.env[config.env];
  if (!session) throw new Error(`${config.label} ulanmagan`);
  const client = new TelegramClient(new StringSession(session), Number(process.env.TG_API_ID), process.env.TG_API_HASH, {
    connectionRetries: 2,
    deviceModel: 'uz0 cloud',
  });
  client.setLogLevel('error');
  try {
    await client.connect();
    const me = await client.getMe();
    // Writing to yourself goes to Saved Messages; a scheduled one there rings like a reminder.
    const self = me.username && to.replace(/^@/, '').toLowerCase() === me.username.toLowerCase();
    const peer = self ? 'me' : /^\d+$/.test(to) ? await byId(client, BigInt(to)) : to;
    await client.sendMessage(peer, { message: text, ...(when ? { schedule: Math.floor(when.getTime() / 1000) } : {}) });
  } finally {
    await client.disconnect().catch(() => {});
    await client.destroy().catch(() => {});
  }
}

/** A numeric ID resolves only for people this account has talked to; recent chats teach a fresh session. */
async function byId(client, id) {
  try {
    return await client.getEntity(id);
  } catch {
    await client.getDialogs({ limit: 300 });
    try {
      return await client.getEntity(id);
    } catch {
      throw new Error(`ID ${id} topilmadi — faqat siz bilan yozishgan odamga ID bo‘yicha yozish mumkin`);
    }
  }
}
