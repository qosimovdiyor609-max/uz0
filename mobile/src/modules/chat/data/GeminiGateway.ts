import { postJson } from '../../../core/http/postJson';
import { fail, ok, type Result } from '../../../core/result/Result';
import type { AiGateway, CompletionRequest } from '../domain/ports/AiGateway';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

export class GeminiGateway implements AiGateway {
  async complete({ apiKey, model, system, turns }: CompletionRequest): Promise<Result<string>> {
    const response = await postJson<GeminiResponse>(
      `${BASE}/${encodeURIComponent(model)}:generateContent`,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.text }] })),
      },
      { 'x-goog-api-key': apiKey },
    );
    if (!response.ok) return response;
    const parts = response.value.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => p.text ?? '').join('').trim();
    return text ? ok(text) : fail('AI bo‘sh javob qaytardi.');
  }
}
