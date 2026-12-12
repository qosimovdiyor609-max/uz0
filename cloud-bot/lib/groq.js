// Groq (free tier) for chat, image understanding and speech-to-text.
const BASE = 'https://api.groq.com/openai/v1';
const CHAT_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const VISION_MODEL = process.env.GROQ_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct';
const STT_MODEL = 'whisper-large-v3-turbo';

const apiKey = () => {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new Error('GROQ_API_KEY is not set');
  return key;
};

export async function chat(system, userContent, { vision = false } = {}) {
  const response = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey()}` },
    body: JSON.stringify({
      model: vision ? VISION_MODEL : CHAT_MODEL,
      temperature: 0.6,
      max_tokens: 900,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: userContent },
      ],
    }),
  });
  if (response.status === 429) return 'Hozir juda ko‘p so‘rov bo‘ldi, birozdan keyin yozing.';
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`groq chat ${response.status}: ${data.error?.message || ''}`);
  return (data.choices?.[0]?.message?.content || '').trim();
}

export async function transcribe(bytes, filename) {
  const form = new FormData();
  form.append('model', STT_MODEL);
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
