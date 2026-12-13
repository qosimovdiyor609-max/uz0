// Per-chat notes kept in a pinned bot message: persistent and free, no database needed.
import { tg } from './telegram.js';

const HEADER = '📝 Eslatmalar:';
const EMPTY = '(bo‘sh)';

async function pinned(chatId) {
  const chat = await tg('getChat', { chat_id: chatId });
  const message = chat.pinned_message;
  return message?.text?.startsWith(HEADER) ? message : null;
}

const parse = (message) =>
  (message?.text || '')
    .split('\n')
    .slice(1)
    .map((line) => line.replace(/^\d+\.\s*/, '').trim())
    .filter((line) => line && line !== EMPTY);

const render = (items) => `${HEADER}\n${items.length ? items.map((item, i) => `${i + 1}. ${item}`).join('\n') : EMPTY}`;

export async function listNotes(chatId) {
  return parse(await pinned(chatId));
}

async function save(chatId, items) {
  const message = await pinned(chatId);
  const text = render(items).slice(0, 4000);
  if (message) {
    await tg('editMessageText', { chat_id: chatId, message_id: message.message_id, text }).catch((error) => {
      if (!/not modified/.test(error.message)) throw error;
    });
    return;
  }
  const sent = await tg('sendMessage', { chat_id: chatId, text });
  await tg('pinChatMessage', { chat_id: chatId, message_id: sent.message_id, disable_notification: true });
}

/** Handles note commands; returns a reply text, or null when the message is not about notes. */
export async function handleNotes(chatId, text) {
  const add = text.match(/^(?:eslab qol|yodda tut|eslatma qo['‘’`]?sh|zapomni|запомни)[:,\s]+([\s\S]{2,500})$/i);
  if (add) {
    const items = [...(await listNotes(chatId)), add[1].trim()];
    await save(chatId, items);
    return `✅ Eslab qoldim (${items.length}-raqam). "eslatmalar" deb yozsangiz ro‘yxatni ko‘rasiz.`;
  }
  if (/^(?:eslatmalar(?:im)?|nimalar bor|ro['‘’`]?yxat(?:im)?|заметки)\s*\??$/i.test(text)) {
    const items = await listNotes(chatId);
    return items.length ? render(items) : 'Hozircha eslatma yo‘q. Masalan: "eslab qol: ertaga kitob olish".';
  }
  const remove = text.match(/^(?:o['‘’`]?chir|ochir|bajarildi|udali|удали)\s+(\d{1,3})$/i);
  if (remove) {
    const items = await listNotes(chatId);
    const index = Number(remove[1]) - 1;
    if (!items[index]) return `${remove[1]}-raqamli eslatma yo‘q.`;
    const [removed] = items.splice(index, 1);
    await save(chatId, items);
    return `🗑 O‘chirildi: ${removed}`;
  }
  if (/^(?:eslatmalarni tozala|hammasini o['‘’`]?chir)$/i.test(text)) {
    await save(chatId, []);
    return '🧹 Eslatmalar tozalandi.';
  }
  return null;
}
