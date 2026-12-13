// The owner's private chat id with the bot equals his Telegram user id.
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

export async function ownerChatId() {
  if (process.env.OWNER_ID) return Number(process.env.OWNER_ID);
  const session = process.env.DIYORBEK_SESSION;
  if (!session) return null;
  const client = new TelegramClient(new StringSession(session), Number(process.env.TG_API_ID), process.env.TG_API_HASH, {
    connectionRetries: 2,
  });
  client.setLogLevel('error');
  try {
    await client.connect();
    return Number((await client.getMe()).id);
  } finally {
    await client.disconnect().catch(() => {});
    await client.destroy().catch(() => {});
  }
}
