// Spoken replies: Edge neural voice per agent, Google Translate speech as a fallback.
const forSpeech = t => String(t || '')
  .replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ')
  .replace(/[*_`#>|~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 900);

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

async function edge(text, voice) {
  const { EdgeTTS } = await import('edge-tts-universal');
  const result = await withTimeout(new EdgeTTS(text, voice, { rate: '+5%' }).synthesize(), 8000);
  return Buffer.from(await result.audio.arrayBuffer());
}

async function msedge(text, voice) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
  const tts = new MsEdgeTTS();
  await withTimeout(tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3), 6000);
  // The text goes inside SSML: escape XML characters or the service rejects it.
  const safe = text.replace(/&/g, ' va ').replace(/[<>]/g, ' ');
  const out = tts.toStream(safe, { rate: '+5%' });
  const stream = out.audioStream || out;
  const chunks = [];
  await withTimeout(new Promise((res, rej) => { stream.on('data', c => chunks.push(c)); stream.on('end', res); stream.on('close', res); stream.on('error', rej); }), 20000);
  tts.close?.();
  const buf = Buffer.concat(chunks);
  if (buf.length < 1000) throw new Error('bo‘sh audio');
  return buf;
}

// Google has no Uzbek voice (and a Turkish one reading Uzbek sounds robotic), so it is only for ru/en.
async function google(text, voice) {
  if (voice.startsWith('uz')) throw new Error('o‘zbekcha ovoz yo‘q');
  return googleLang(text, voice.slice(0, 2));
}

async function googleLang(text, lang) {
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
export async function speak(text, voice = 'uz-UZ-SardorNeural', only = null) {
  lastTts.error = null; lastTts.engine = null;
  const clean = forSpeech(text);
  if (!clean) return null;
  for (const engine of [msedge, msedge, edge, google].filter(e => !only || e.name === only)) {
    try { const b = await engine(clean, voice); lastTts.engine = engine.name; return b; } catch (e) { lastTts.error = (lastTts.error ? lastTts.error + ' | ' : '') + engine.name + ': ' + e.message; console.error('tts', engine.name, e.message); }
  }
  return null;
}
