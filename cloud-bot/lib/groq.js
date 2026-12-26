// Groq (free tier) for chat, image understanding and speech-to-text.
const BASE = 'https://api.groq.com/openai/v1';
// The full model hears Uzbek noticeably better than the turbo one; still well within the free tier.
const STT_MODEL = process.env.STT_MODEL || 'whisper-large-v3';

// Groq retires models often; try each until one answers and remember it per instance.
const CHAT_MODELS = [process.env.GROQ_MODEL, 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'].filter(Boolean);
const VISION_MODELS = [process.env.GROQ_VISION_MODEL, 'meta-llama/llama-4-scout-17b-16e-instruct', 'qwen/qwen3.8-27b', 'meta-models/muse-spark-open'].filter(Boolean);
const working = { chat: null, vision: null };

const apiKey = () => {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is not set');
  return key;
};

const RATE_LIMITED = 'Hozir juda ko‘p so‘rov bo‘ldi, birozdan keyin yozing.';

export async function chat(system, userContent, { vision = false, history = [] } = {}) {
  const kind = vision ? 'vision' : 'chat';
  const candidates = working[kind] ? [working[kind]] : vision ? VISION_MODELS : CHAT_MODELS;
  const started = Date.now();
  let lastError = 'no model';
  for (const model of candidates) {
    const result = await complete(model, system, userContent, history);
    if (result.status === 429) return RATE_LIMITED;
    if (result.ok) {
      working[kind] = model;
      console.log(`groq ${model} ${Date.now() - started} ms`);
      return result.text;
    }
    lastError = `${model} ${result.status}: ${result.error}`;
    // Only an unknown/unavailable model or rejected input is worth trying the next model for.
    if (![400, 403, 404].includes(result.status)) break;
  }
  working[kind] = null;
  if (vision) return 'Kechirasiz, hozir rasmni o‘qiy olmadim. Rasmda nima borligini yozib bering.';
  throw new Error(`groq chat failed: ${lastError}`);
}

/** Single JSON-object answer (command parsing). */
export async function chatJson(system, userText) {
  for (const model of working.chat ? [working.chat] : CHAT_MODELS) {
    const result = await complete(model, system, userText, [], { response_format: { type: 'json_object' } });
    if (result.ok) {
      working.chat = model;
      return JSON.parse(result.text);
    }
    if (![400, 403, 404].includes(result.status)) throw new Error(`json ${result.status}: ${result.error}`);
  }
  throw new Error('no model for json');
}

async function complete(model, system, userContent, history, extra = {}) {
  const reasoning = model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {};
  const response = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey()}` },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      max_tokens: 1500,
      ...reasoning,
      ...extra,
      messages: [
        { role: 'system', content: system },
        ...history,
        { role: 'user', content: userContent },
      ],
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return { ok: false, status: response.status, error: data.error?.message || '' };
  const text = (data.choices?.[0]?.message?.content || '').trim();
  return text ? { ok: true, text } : { ok: false, status: 502, error: 'empty answer' };
}

export async function transcribe(bytes, filename) {
  const form = new FormData();
  form.append('model', STT_MODEL);
  // Whisper often mistakes short Uzbek clips for Turkish or Kazakh; pin the language
  // (STT_LANGUAGE=auto turns detection back on) and prime it with Uzbek text.
  const language = process.env.STT_LANGUAGE || 'uz';
  if (language !== 'auto') form.append('language', language);
  form.append('prompt', process.env.STT_PROMPT || 'Assalomu alaykum. Bugun Uzumda nechta zakaz tushdi? Savdo qancha bo‘ldi, umumiy summa necha so‘m? Hozir hisobda nechpul bor? Sardor, Jasur, Madina, hisobot ber. Tovar qoldig‘ini ko‘paytir. Rahmat.');
  form.append('file', new Blob([bytes]), filename);
  const response = await fetch(`${BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`groq stt ${response.status}: ${data.error?.message || ''}`);
  return (data.text || '').trim();
}
