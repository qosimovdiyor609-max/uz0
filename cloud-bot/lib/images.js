// Text-to-image through Pollinations (needs POLLINATIONS_KEY; without it the bot says so).
import { chat } from './groq.js';

export const wantsImage = (text) =>
  /(rasm|surat|rasmini|suratini)\s*(chiz|yasa|yarat|qil)|chizib ber|draw|generate an image|нарисуй/i.test(text);

export async function makeImage(request) {
  const key = process.env.POLLINATIONS_KEY;
  if (!key) return { error: 'Rasm yasash hali ulanmagan (POLLINATIONS_KEY kerak).' };
  const prompt = await chat(
    'Translate the user request into one short, vivid English image prompt. Reply with the prompt only.',
    request,
  );
  const url = `https://gen.pollinations.ai/image/${encodeURIComponent(prompt.slice(0, 400))}?width=1024&height=1024`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(45_000) });
  const type = response.headers.get('content-type') || '';
  if (!response.ok || !type.startsWith('image/')) return { error: `Rasm yasalmadi (${response.status}).` };
  return { bytes: Buffer.from(await response.arrayBuffer()), type, prompt };
}
