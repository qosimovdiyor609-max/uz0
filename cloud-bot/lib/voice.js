// Spoken replies via Microsoft Edge's free online voices (Uzbek: uz-UZ-*Neural).
import { EdgeTTS } from 'edge-tts-universal';

const TIMEOUT_MS = 20_000;
const MAX_CHARS = 900;

const pickVoice = (text) => {
  if (process.env.TTS_VOICE) return process.env.TTS_VOICE;
  // Cyrillic text reads badly with the Uzbek Latin voice.
  return /[А-Яа-яЁё]/.test(text) ? 'ru-RU-DmitryNeural' : 'uz-UZ-SardorNeural';
};

const forSpeech = (text) =>
  text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>|~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHARS);

/** Returns MP3 bytes, or null when speech could not be made (the text reply still goes out). */
export async function speak(text) {
  const clean = forSpeech(text);
  if (!clean) return null;
  try {
    const tts = new EdgeTTS(clean, pickVoice(clean), { rate: '+5%' });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('tts timeout')), TIMEOUT_MS));
    const result = await Promise.race([tts.synthesize(), timeout]);
    return Buffer.from(await result.audio.arrayBuffer());
  } catch (error) {
    console.error('tts failed:', error.message);
    return null;
  }
}
