// Turns the owner's natural-language request ("@ali ga yoz: ertaga kel") into a send command.
import { chatJson } from './groq.js';

const PARSER_PROMPT = (now) =>
  `Hozir Toshkent vaqti: ${now}. ` +
  'Sen buyruq tahlilchisisan. Foydalanuvchi (bot egasi) kimgadir Telegramda xabar yozdirmoqchimi, aniqla. ' +
  'Faqat JSON qaytar: {"action":"send"|"call"|"none","to":"@username yoki raqamli ID yoki null","text":"yuboriladigan matn yoki null",' +
  '"account":"geminiad"|"diyorbek"|null,"when":"YYYY-MM-DD HH:MM (Toshkent vaqti) yoki null"}. ' +
  'action=send: "@x ga yoz/yubor/ayt ..." yoki "@x ni soat 7 da uyg‘ot" kabi. action=call: "@x ga qo‘ng‘iroq qil / telefon qil". Boshqa hamma narsa: none. ' +
  'text — qabul qiluvchiga yuboriladigan tayyor, xushmuomala xabar: egasi "ayt" desa, to‘g‘ridan-to‘g‘ri ' +
  'murojaat qilib yoz (masalan "aliga ayt ertaga kelsin" -> "Ertaga keling"; "@x ni 7 da uyg‘ot, maktabga" -> "Turing, soat 7 bo‘ldi! Maktabga vaqt ⏰"). ' +
  'when: vaqt aytilgan bo‘lsa ("ertaga 7 da", "soat 18:30 da", "1 soatdan keyin") aniq sana-vaqtni hisobla, aytilmasa null. ' +
  'account: matnda "geminiad"/"gemini" dan desa geminiad, "diyorbek"/"o‘zimdan"/"mening akkauntimdan" desa diyorbek, aytilmasa null.';

const tashkentNow = () =>
  new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Tashkent', hour12: false }).slice(0, 16);

/** "YYYY-MM-DD HH:MM" in Tashkent (UTC+5, no DST) -> Date, or null when invalid/past/too far. */
export function parseWhen(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec((value || '').trim());
  if (!match) return null;
  const [, y, mo, d, h, mi] = match.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, h - 5, mi));
  const ahead = date.getTime() - Date.now();
  return ahead > 30_000 && ahead < 360 * 86_400_000 ? date : null;
}

export const formatWhen = (date) =>
  date.toLocaleString('sv-SE', { timeZone: 'Asia/Tashkent', hour12: false }).slice(0, 16);

/**
 * Which of the owner's accounts should send, decided from the words alone ("geminiad dan", "o'zimdan").
 * "@GeminiAd ga yoz" names the recipient, not the sender, so the model's guess is not trusted here.
 */
export function senderAccount(text) {
  const lower = text.toLowerCase().replace(/[‘’`]/g, "'");
  if (/@?gemini\w*\s*(?:akkaunt\w*\s*)?dan\b/.test(lower)) return 'geminiad';
  if (/@?diyorbek\w*\s*(?:akkaunt\w*\s*)?dan\b|o'?zimdan|mening akkauntimdan/.test(lower)) return 'diyorbek';
  return null;
}

const TARGET = /^(@[A-Za-z][\w]{3,31}|\d{5,15})$/;

export async function parseCommand(text) {
  // A target is an @username or a numeric Telegram ID next to a write/call verb.
  if (!/@[A-Za-z][\w]{3,}/.test(text) && !/\b\d{5,15}\b/.test(text)) return { action: 'none' };
  try {
    const parsed = await chatJson(PARSER_PROMPT(tashkentNow()), text);
    if (!['send', 'call'].includes(parsed.action)) return { action: 'none' };
    const valid = (value) => TARGET.test(String(value || ''));
    const to = valid(parsed.to) ? String(parsed.to) : (text.match(/@[A-Za-z][\w]{3,31}|\b\d{5,15}\b/) || [])[0];
    if (!to) return { action: 'none' };
    const account = senderAccount(text);
    const when = parsed.when ? parseWhen(parsed.when) : null;
    return { action: parsed.action, to, text: (parsed.text || '').trim().slice(0, 3500), account, when };
  } catch (error) {
    console.error('parse failed:', error.message);
    return { action: 'none' };
  }
}

/** The confirmation message doubles as storage: the callback re-reads recipient and text from it. */
export const PREVIEW_HEAD = '📨 Kimga: ';
export const PREVIEW_WHEN = '\n⏰ Qachon: ';
export const PREVIEW_BODY = '\n💬 Matn:\n';

export const previewText = (to, text, when) =>
  `${PREVIEW_HEAD}${to}${when ? `${PREVIEW_WHEN}${formatWhen(when)}` : ''}${PREVIEW_BODY}${text}`;

export function readPreview(message) {
  const value = message?.text || '';
  if (!value.startsWith(PREVIEW_HEAD)) return null;
  const split = value.indexOf(PREVIEW_BODY);
  if (split < 0) return null;
  let head = value.slice(PREVIEW_HEAD.length, split);
  let when = null;
  const at = head.indexOf(PREVIEW_WHEN);
  if (at >= 0) {
    when = parseWhen(head.slice(at + PREVIEW_WHEN.length));
    if (!when) return { expired: true };
    head = head.slice(0, at);
  }
  const to = head.trim();
  const text = value.slice(split + PREVIEW_BODY.length).trim();
  return TARGET.test(to) && text ? { to, text, when } : null;
}
