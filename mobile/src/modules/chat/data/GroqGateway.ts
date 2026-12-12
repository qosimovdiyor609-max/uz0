import { postJson } from '../../../core/http/postJson';
import { fail, ok, type Result } from '../../../core/result/Result';
import type { AiGateway, CompletionRequest } from '../domain/ports/AiGateway';

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

interface OpenAiResponse {
  choices?: { message?: { content?: string } }[];
}

/** Groq exposes an OpenAI-compatible chat completions API. */
export class GroqGateway implements AiGateway {
  async complete({ apiKey, model, system, turns }: CompletionRequest): Promise<Result<string>> {
    const response = await postJson<OpenAiResponse>(
      ENDPOINT,
      {
        model,
        temperature: 0.6,
        messages: [{ role: 'system', content: system }, ...turns.map((t) => ({ role: t.role, content: t.text }))],
      },
      { Authorization: `Bearer ${apiKey}` },
    );
    if (!response.ok) return response;
    const text = response.value.choices?.[0]?.message?.content?.trim();
    return text ? ok(text) : fail('AI bo‘sh javob qaytardi.');
  }
}
