// Groq (free tier): chat with tool calls, and Whisper speech-to-text.
const BASE = 'https://api.groq.com/openai/v1';
const MODELS = [process.env.GROQ_MODEL, 'openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'].filter(Boolean);
let working = null;

const key = () => {
  if (!process.env.GROQ_API_KEY) throw Object.assign(new Error('Groq kaliti qo‘yilmagan (sozlash.cmd)'), { status: 503 });
  return process.env.GROQ_API_KEY;
};

async function call(model, messages, tools) {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key()}` },
    body: JSON.stringify({
      model, messages, temperature: 0.5, max_tokens: 900,
      ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
      ...(tools?.length ? { tools, tool_choice: 'auto' } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? { ok: true, msg: data.choices?.[0]?.message || {} } : { ok: false, status: res.status, error: data.error?.message || '' };
}

/**
 * Chat with optional tools. `runTool(name, args)` returns any JSON-able value.
 * Returns the final assistant text.
 */
export async function chat(messages, { tools = [], runTool } = {}) {
  const convo = [...messages];
  for (let round = 0; round < 4; round++) {
    let result = null;
    for (const model of working ? [working] : MODELS) {
      result = await call(model, convo, round < 3 ? tools : []);
      if (result.ok) { working = model; break; }
      if (result.status === 429) throw Object.assign(new Error('Groq limiti tugadi, birozdan keyin urinib ko‘ring'), { status: 429 });
      if (result.status === 401) throw Object.assign(new Error('Groq kaliti noto‘g‘ri'), { status: 503 });
      if (![400, 403, 404].includes(result.status)) break;
    }
    if (!result?.ok) throw new Error('AI javob bermadi: ' + (result?.error || result?.status));
    const msg = result.msg;
    if (!msg.tool_calls?.length) return String(msg.content || '').trim();
    convo.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
    for (const tc of msg.tool_calls) {
      let args = {};
      try { args = JSON.parse(tc.function?.arguments || '{}'); } catch { /* keep empty */ }
      let out;
      try { out = await runTool(tc.function?.name, args); } catch (e) { out = { error: e.message }; }
      convo.push({ role: 'tool', tool_call_id: tc.id, content: JSON.stringify(out).slice(0, 8000) });
    }
  }
  return '';
}

export async function transcribe(bytes, filename = 'ovoz.webm', names = []) {
  const form = new FormData();
  form.append('model', 'whisper-large-v3-turbo');
  form.append('language', process.env.STT_LANGUAGE || 'uz');
  // Priming with the staff names helps Whisper spell them right.
  form.append('prompt', `Assalomu alaykum. ${names.join(', ')}. Uzum, buyurtma, sotuv, foyda, hisobot. Rahmat.`);
  form.append('file', new Blob([bytes]), filename);
  const res = await fetch(`${BASE}/audio/transcriptions`, { method: 'POST', headers: { authorization: `Bearer ${key()}` }, body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Ovozni tanib bo‘lmadi: ' + (data.error?.message || res.status));
  return String(data.text || '').trim();
}
