// Spoken replies: Edge neural voice per agent, Google Translate speech as a fallback.
const forSpeech = t => String(t || '')
  .replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ')
  .replace(/[*_`#>|~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 900);

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function edge(text, voice) {
  const { EdgeTTS } = await import('edge-tts-universal');
  const result = await withTimeout(new EdgeTTS(text, voice, { rate: '+5%' }).synthesize(), 9000);
  return Buffer.from(await result.audio.arrayBuffer());
}

async function google(text, voice) {
  const lang = voice.slice(0, 2);
  const chunks = text.match(/.{1,190}(?:\s|$)/g) || [text];
  const parts = [];
  for (const [i, chunk] of chunks.entries()) {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&total=${chunks.length}&idx=${i}&q=${encodeURIComponent(chunk.trim())}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://translate.google.com/' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('audio')) throw new Error('google tts ' + res.status);
    parts.push(Buffer.from(await res.arrayBuffer()));
  }
  return Buffer.concat(parts);
}

export const lastTts = { engine: null, error: null };
/** MP3 bytes or null. */
export async function speak(text, voice = 'uz-UZ-SardorNeural') {
  const clean = forSpeech(text);
  if (!clean) return null;
  for (const engine of [edge, google]) {
    try { const b = await engine(clean, voice); lastTts.engine = engine.name; return b; } catch (e) { lastTts.error = engine.name + ': ' + e.message; console.error('tts', engine.name, e.message); }
  }
  return null;
}
