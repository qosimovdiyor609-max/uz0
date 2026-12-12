// Sends messages from the owner's own Telegram accounts (GramJS user sessions).
// Sessions are created on the owner's PC with `akkaunt.cmd` and stored as Vercel secrets.
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

export const ACCOUNTS = {
  geminiad: { env: 'GEMINIAD_SESSION', label: '@GeminiAd' },
  diyorbek: { env: 'DIYORBEK_SESSION', label: '@Diyorbek_qsv' },
};

export const isConnected = (account) => Boolean(process.env[ACCOUNTS[account]?.env]);

export async function sendFrom(account, to, text) {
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
    await client.sendMessage(to, { message: text });
  } finally {
    await client.disconnect().catch(() => {});
    await client.destroy().catch(() => {});
  }
}
