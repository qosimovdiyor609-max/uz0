import { downloadFile } from './telegram.js';
import { transcribe } from './groq.js';

const MAX_MEDIA = 19 * 1024 * 1024; // Telegram bots can download up to 20 MB.
const MAX_IMAGE = 3.5 * 1024 * 1024; // Groq accepts base64 images up to ~4 MB.

/**
 * Turns any supported Telegram message into model input.
 * Returns null for messages the bot should ignore (stickers, files, empty audio...).
 */
export async function understand(msg) {
  const caption = (msg.caption || '').trim();

  const media = msg.voice || msg.audio || msg.video_note || msg.video;
  if (media) {
    const file = await downloadFile(media.file_id, MAX_MEDIA);
    if (!file) return { tooLarge: true };
    // Whisper rejects Telegram's .oga extension; the content is plain Ogg/Opus.
    const name = (file.path.split('/').pop() || (msg.voice ? 'voice.ogg' : 'media.mp4')).replace(/\.oga$/i, '.ogg');
    const transcript = await transcribe(file.bytes, name);
    if (!transcript && !caption) return null;
    const kind = msg.video || msg.video_note ? 'videoxabar' : 'ovozli xabar';
    return {
      transcript,
      content: `(Foydalanuvchi ${kind} yubordi. Matni: "${transcript}")${caption ? `\nIzoh: ${caption}` : ''}`,
    };
  }

  if (msg.photo?.length) {
    const photo = [...msg.photo].reverse().find((size) => !size.file_size || size.file_size <= MAX_IMAGE);
    const file = photo && (await downloadFile(photo.file_id, MAX_IMAGE));
    if (!file) return { tooLarge: true };
    return {
      vision: true,
      summary: `[rasm yubordi]${caption ? ` ${caption}` : ''}`,
      content: [
        { type: 'text', text: caption || 'Bu rasmda nima bor? Qisqa tushuntir.' },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${file.bytes.toString('base64')}` } },
      ],
    };
  }

  const text = (msg.text || caption).trim();
  if (!text || text.length > 4000) return null;
  return { content: text };
}
