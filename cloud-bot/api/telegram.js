import { chat } from '../lib/groq.js';
import { forget, loadHistory, remember } from '../lib/memory.js';
import { botPrompt, strangerPrompt } from '../lib/persona.js';
import { sendFormatted, tg, tgUpload, webhookSecret } from '../lib/telegram.js';
import { parseCommand, previewText, readPreview } from '../lib/commands.js';
import { liveFacts } from '../lib/info.js';
import { wantsImage } from '../lib/images.js';
import { handleNotes } from '../lib/notes.js';
import { officeEnabled, isOfficeQuestion, askOffice } from '../lib/office.js';

// GramJS and the TTS client are heavy; load them only for the few updates that need them,
// so ordinary messages start (and answer) fast.
const ACCOUNTS = {
  geminiad: { env: 'GEMINIAD_SESSION', label: '@GeminiAd' },
  diyorbek: { env: 'DIYORBEK_SESSION', label: '@Diyorbek_qsv' },
};
const isConnected = (account) => Boolean(process.env[ACCOUNTS[account]?.env]);
const sendFrom = async (...args) => (await import('../lib/accounts.js')).sendFrom(...args);
const lookupUser = async (target) => (await import('../lib/lookup.js')).lookupUser(target);
const speak = async (text) => (await import('../lib/voice.js')).speak(text);
const wantsVoice = (text) =>
  /golosov|голосов|ovozli|ovozda|ovoz bilan|voice|audio(?:da)?\b/i.test(text || '');
const makeImage = async (request) => (await import('../lib/images.js')).makeImage(request);
import { understand } from '../lib/understand.js';

const TELEGRAM_SERVICE_ID = 777000;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(200).send('uz0 bot ishlayapti');
  if (req.headers['x-telegram-bot-api-secret-token'] !== (await webhookSecret())) {
    return res.status(401).end();
  }
  const started = Date.now();
  try {
    const update = req.body || {};
    if (update.callback_query) await onCallback(update.callback_query);
    else if (update.business_message) await onBusinessMessage(update.business_message);
    else if (update.message) await onMessage(update.message);
  } catch (error) {
    console.error('update failed:', error.message);
  }
  console.log(`update handled in ${Date.now() - started} ms`);
  // Always 200: Telegram would otherwise retry the same update again and again.
  return res.status(200).json({ ok: true });
}

const isAutomated = (msg) =>
  Boolean(msg.from?.is_bot || msg.sender_chat || msg.from?.id === TELEGRAM_SERVICE_ID);

async function onMessage(msg) {
  if (msg.chat?.type !== 'private' || isAutomated(msg)) return;
  const chatId = msg.chat.id;

  if (msg.text?.startsWith('/start') || msg.text?.startsWith('/yangi')) {
    await forget(`bot:${chatId}`);
    await tg('sendMessage', {
      chat_id: chatId,
      text: 'Salom! Men uz0 — AI yordamchiman. Yozing, ovozli xabar, video yoki rasm yuboring, javob beraman.',
    });
    return;
  }

  await tg('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
  const input = await understand(msg);
  if (!input) return;
  if (input.tooLarge) {
    await tg('sendMessage', { chat_id: chatId, text: 'Fayl juda katta (20 MB dan oshmasin).' });
    return;
  }
  if (isOwner(msg.from)) {
    const target = lookupTarget(msg, input);
    if (target) {
      const report = await lookupUser(target).catch((e) => `Tekshirib bo‘lmadi: ${e.message}`);
      await sendFormatted({ chat_id: chatId }, report);
      return;
    }
    if (typeof input.content === 'string' && (await handleCommand(chatId, input.content))) return;
    // Business questions go to the Virtual Ofis staff — owner only, so nobody else ever sees Uzum data.
    const asked = input.transcript || (typeof input.content === 'string' ? input.content : '');
    if (asked && officeEnabled() && isOfficeQuestion(asked)) {
      await answerFromOffice(msg, input);
      return;
    }
  }

  if (typeof input.content === 'string') {
    const noteReply = await handleNotes(chatId, input.content.trim()).catch((e) => `Eslatmada xato: ${e.message}`);
    if (noteReply) {
      await tg('sendMessage', { chat_id: chatId, text: noteReply });
      return;
    }
    if (wantsImage(input.content)) {
      await tg('sendChatAction', { chat_id: chatId, action: 'upload_photo' }).catch(() => {});
      const image = await makeImage(input.content).catch((e) => ({ error: `Rasm yasalmadi: ${e.message}` }));
      if (image.error) await tg('sendMessage', { chat_id: chatId, text: image.error });
      else await tgUpload('sendPhoto', { chat_id: chatId, caption: '🎨 uz0' }, 'photo', image.bytes, 'uz0.jpg', image.type);
      return;
    }
  }

  const memoryKey = `bot:${chatId}`;
  const history = await loadHistory(memoryKey);
  const facts = typeof input.content === 'string' ? await liveFacts(input.content) : '';
  const system = facts ? `${botPrompt()}\n\nAniq ma’lumot (shundan foydalan, raqamlarni o‘zgartirma):\n${facts}` : botPrompt();
  const answer = await chat(system, input.content, { vision: input.vision, history });
  if (!answer) return;
  await remember(memoryKey, history, textOf(input), answer);
  const heard = input.transcript ? `🎙 «${input.transcript.slice(0, 300)}»\n\n` : '';
  await sendFormatted(
    {
      chat_id: chatId,
      reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true },
      link_preview_options: { is_disabled: true },
    },
    (heard + answer).slice(0, 3800),
  );
  if (input.transcript || wantsVoice(typeof input.content === 'string' ? input.content : '')) {
    await sendVoice({ chat_id: chatId }, answer);
  }
}

async function answerFromOffice(msg, input) {
  const chatId = msg.chat.id;
  const asked = input.transcript || input.content;
  let replies;
  try { replies = await askOffice(asked, Boolean(input.transcript)); } catch (error) {
    await tg('sendMessage', { chat_id: chatId, text: `⚠️ Ofis javob bermadi: ${error.message.slice(0, 200)}` });
    return;
  }
  const text = replies.map(r => `${r.name}: ${r.text}`).join('\n\n') || 'Ofisdan javob kelmadi.';
  const reply = { reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true } };
  // One message only: a voice question gets one voice note with the answer as its caption.
  if (input.transcript) {
    await tg('sendChatAction', { chat_id: chatId, action: 'record_voice' }).catch(() => {});
    const audio = await speak(replies.map(r => r.text).join(' ')).catch(() => null);
    if (audio) {
      const sent = await tgUpload('sendVoice', { chat_id: chatId, caption: text.slice(0, 1000), ...reply }, 'voice', audio, 'uz0.mp3', 'audio/mpeg').catch(() => null);
      if (sent) return;
    }
  }
  await tg('sendMessage', { chat_id: chatId, text: text.slice(0, 3900), ...reply });
}

/** Voice messages get a voice answer too (best-effort; the text reply is already sent). */
async function sendVoice(target, text) {
  await tg('sendChatAction', { ...target, action: 'record_voice' }).catch(() => {});
  const audio = await speak(text);
  if (!audio) return;
  await tgUpload('sendVoice', target, 'voice', audio, 'uz0.mp3', 'audio/mpeg').catch((error) =>
    console.error('sendVoice failed:', error.message),
  );
}

async function onBusinessMessage(msg) {
  if (isAutomated(msg)) return;
  const connectionId = msg.business_connection_id;
  const connection = await tg('getBusinessConnection', { business_connection_id: connectionId });
  if (!connection.is_enabled) return;
  // The owner's own messages to customers are not answered.
  if (msg.from?.id === connection.user?.id) return;
  // Never answer the owner's other accounts: two assistants would reply to each other forever.
  if (isOwnAccount(msg.from)) return;

  const chatId = msg.chat.id;
  await tg('sendChatAction', { chat_id: chatId, action: 'typing', business_connection_id: connectionId }).catch(
    () => {},
  );
  const input = await understand(msg);
  if (!input || input.tooLarge) return;
  const memoryKey = `biz:${connectionId}:${chatId}`;
  const history = await loadHistory(memoryKey);
  const suspicious = Number(msg.from?.id) > 7_500_000_000;
  const answer = await chat(strangerPrompt({ suspicious }), input.content, { vision: input.vision, history });
  if (!answer) return;
  await remember(memoryKey, history, textOf(input), answer);
  await sendFormatted(
    { chat_id: chatId, business_connection_id: connectionId, link_preview_options: { is_disabled: true } },
    answer.slice(0, 3500),
  );
  if (input.transcript || wantsVoice(typeof input.content === 'string' ? input.content : '')) {
    await sendVoice({ chat_id: chatId, business_connection_id: connectionId }, answer);
  }

  if (process.env.NOTIFY_OWNER === '0') return;
  const name = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ') || 'Kimdir';
  const said0 = textOf(input).toLowerCase();
  // Bot API ids grow over time: very high ids are brand-new accounts, a common sign of scammers.
  const fresh = suspicious ? '⚠️ Juda yangi akkaunt (2025+) — ehtiyot bo‘ling!\n' : '';
  const summons = /chaqir|qo['‘’`]?ng['‘’`]?iroq|telefon qil|позвон|звонок|call/.test(said0);
  const said = textOf(input);
  await tg('sendMessage', {
    chat_id: connection.user_chat_id,
    text: `${summons ? '🔔 Sizni chaqiryapti!\n' : ''}${fresh}💼 ${name}${msg.from?.username ? ` (@${msg.from.username})` : ''} yozdi:\n${said.slice(0, 400)}\n\n🤖 uz0 javobi:\n${answer.slice(0, 400)}`,
  }).catch(() => {});
}

/** Plain-text form of a message for memory and owner notices (images become a short note). */
const textOf = (input) => input.summary || (typeof input.content === 'string' ? input.content : '[rasm]');

/** Only the owner may make the bot write from his accounts. */
function isOwner(user) {
  if (!user) return false;
  if (process.env.OWNER_ID) return String(user.id) === process.env.OWNER_ID;
  const username = (process.env.OWNER_USERNAME || 'Diyorbek_qsv').toLowerCase();
  return (user.username || '').toLowerCase() === username;
}

/** Returns true when the message was a command (handled here, no chat reply). */
async function handleCommand(chatId, text) {
  const command = await parseCommand(text);
  if (command.action === 'none') return false;
  if (command.action === 'call') {
    await tg('sendMessage', {
      chat_id: chatId,
      text: `📞 ${command.to} ga qo‘ng‘iroqni faqat kompyuterdagi uz0 qila oladi (u yoqiq bo‘lishi kerak). ` +
        `Uyg‘otish uchun esa xabar qo‘ying, masalan: "${command.to} ga ertaga 7:00 da yoz: Tur, maktabga!"`,
    });
    return true;
  }
  if (!command.text) {
    await tg('sendMessage', { chat_id: chatId, text: `${command.to} ga nima deb yozay? Masalan: "${command.to} ga yoz: Salom"` });
    return true;
  }
  // Without an explicit sender, offer only the accounts that can actually send.
  const connected = Object.keys(ACCOUNTS).filter(isConnected);
  const choices = command.account ? [command.account] : connected.length ? connected : Object.keys(ACCOUNTS);
  const buttons = choices.map((account) => ({
    text: `${isConnected(account) ? '✅' : '⚠️'} ${ACCOUNTS[account].label} dan`,
    callback_data: `send:${account}`,
  }));
  await tg('sendMessage', {
    chat_id: chatId,
    text: previewText(command.to, command.text, command.when),
    reply_markup: { inline_keyboard: [buttons, [{ text: '❌ Bekor', callback_data: 'cancel' }]] },
  });
  return true;
}

async function onCallback(query) {
  const answer = (text) => tg('answerCallbackQuery', { callback_query_id: query.id, text }).catch(() => {});
  const message = query.message;
  if (!isOwner(query.from) || !message) return answer('Ruxsat yo‘q');
  const edit = (text) =>
    tg('editMessageText', { chat_id: message.chat.id, message_id: message.message_id, text }).catch(() => {});

  if (query.data === 'cancel') {
    await edit(`${message.text}\n\n❌ Bekor qilindi`);
    return answer('Bekor qilindi');
  }
  const account = query.data?.startsWith('send:') ? query.data.slice(5) : null;
  const preview = readPreview(message);
  if (preview?.expired) return answer('Vaqti o‘tib ketgan — buyruqni qaytadan yozing');
  if (!account || !ACCOUNTS[account] || !preview) return answer('Eskirgan tugma');
  if (!isConnected(account)) {
    return answer(`${ACCOUNTS[account].label} hali ulanmagan — akkaunt.cmd ni ishga tushiring`);
  }
  try {
    await sendFrom(account, preview.to, preview.text, preview.when);
    const done = preview.when ? 'rejalashtirildi (o‘z vaqtida boradi)' : 'yuborildi';
    await edit(`${message.text}\n\n✅ ${ACCOUNTS[account].label} dan ${done}`);
    return answer(preview.when ? 'Rejalashtirildi' : 'Yuborildi');
  } catch (error) {
    console.error('send failed:', error.message);
    await edit(`${message.text}\n\n⚠️ Yuborilmadi: ${error.message.slice(0, 200)}`);
    return answer('Yuborilmadi');
  }
}

/** Owner's accounts (main + helper). OWN_ACCOUNTS env: comma-separated usernames. */
function isOwnAccount(user) {
  const own = (process.env.OWN_ACCOUNTS || 'Diyorbek_qsv,GeminiAd')
    .split(',')
    .map((name) => name.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean);
  return isOwner(user) || own.includes((user?.username || '').toLowerCase());
}

/**
 * Owner asks "who is this?": a bare @username, "/tekshir @x", "@x kim", or a forwarded message.
 * Returns the username to check, or null.
 */
function lookupTarget(msg, input) {
  const origin = msg.forward_origin;
  if (origin?.type === 'user' && origin.sender_user) {
    return origin.sender_user.username ? `@${origin.sender_user.username}` : String(origin.sender_user.id);
  }
  const text = typeof input.content === 'string' ? input.content.trim() : '';
  const match = text.match(/^(?:\/?tekshir\s+|kim\s+|id:?\s*)?(@[A-Za-z][\w]{3,31}|\d{5,15})(?:\s+(?:kim|kimligi|tekshir)\??)?\s*\??$/i);
  return match ? match[1] : null;
}
