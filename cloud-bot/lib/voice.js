// Spoken replies. Edge's free neural voices sound best but often time out from serverless hosts,
// so Google Translate's speech endpoint is the fallback.
const MAX_CHARS = 900;

const isCyrillic = (text) => /[А-Яа-яЁё]/.test(text);

const forSpeech = (text) =>
  text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>|~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHARS);

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

async function edgeVoice(text) {
  const { EdgeTTS } = await import('edge-tts-universal');
  const voice = process.env.TTS_VOICE || (isCyrillic(text) ? 'ru-RU-DmitryNeural' : 'uz-UZ-SardorNeural');
  const result = await withTimeout(new EdgeTTS(text, voice, { rate: '+5%' }).synthesize(), 8000);
  return Buffer.from(await result.audio.arrayBuffer());
}

/** msedge-tts reaches the same Edge neural voices and answers fast from Vercel. */
async function msEdgeVoice(text) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');
  const voice = process.env.TTS_VOICE || (isCyrillic(text) ? 'ru-RU-DmitryNeural' : 'uz-UZ-SardorNeural');
  const tts = new MsEdgeTTS();
  await withTimeout(tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3), 6000);
  // SSML: XML characters must not reach the service.
  const out = tts.toStream(text.replace(/&/g, ' va ').replace(/[<>]/g, ' '), { rate: '+5%' });
  const stream = out.audioStream || out;
  const chunks = [];
  await withTimeout(new Promise((resolve, reject) => {
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', resolve);
    stream.on('close', resolve);
    stream.on('error', reject);
  }), 20000);
  tts.close?.();
  const audio = Buffer.concat(chunks);
  if (audio.length < 1000) throw new Error('empty audio');
  return audio;
}

/** Google Translate speech: up to ~200 characters per request, so long text is spoken in pieces. */
async function googleVoice(text) {
  const chunks = text.match(/.{1,190}(?:\s|$)/g) || [text];
  // No Uzbek voice there, and Turkish reading Uzbek sounds robotic: Google only speaks Russian.
  const languages = isCyrillic(text) ? ['ru'] : [];
  for (const language of languages) {
    try {
      const parts = [];
      for (const [index, chunk] of chunks.entries()) {
        const url =
          'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob' +
          `&tl=${language}&total=${chunks.length}&idx=${index}&q=${encodeURIComponent(chunk.trim())}`;
        const response = await fetch(url, {
          headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://translate.google.com/' },
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok || !(response.headers.get('content-type') || '').includes('audio')) {
          throw new Error(`google tts ${language} ${response.status}`);
        }
        parts.push(Buffer.from(await response.arrayBuffer()));
      }
      return Buffer.concat(parts); // MP3 frames concatenate into one playable file.
    } catch (error) {
      console.error(error.message);
    }
  }
  throw new Error('google tts unavailable');
}

/** Returns MP3 bytes, or null when no voice could be made (the text reply is still sent). */
export async function speak(text) {
  const clean = forSpeech(text);
  if (!clean) return null;
  for (const engine of [msEdgeVoice, msEdgeVoice, edgeVoice, googleVoice]) {
    try {
      return await engine(clean);
    } catch (error) {
      console.error(`tts ${engine.name} failed: ${error.message}`);
    }
  }
  return null;
}
