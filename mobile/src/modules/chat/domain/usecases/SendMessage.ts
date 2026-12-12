import { createId } from '../../../../core/ids/createId';
import { fail, ok, type Result } from '../../../../core/result/Result';
import { isReady } from '../../../settings/domain/entities/Settings';
import type { SettingsRepository } from '../../../settings/domain/ports/SettingsRepository';
import { CONTEXT_WINDOW, HISTORY_LIMIT, type Message } from '../entities/Message';
import { buildSystemPrompt } from '../entities/SystemPrompt';
import type { AiGatewayResolver } from '../ports/AiGateway';
import type { ConversationRepository } from '../ports/ConversationRepository';

export interface SendMessageOutput {
  messages: Message[];
  reply: Message;
}

export class SendMessage {
  constructor(
    private readonly conversations: ConversationRepository,
    private readonly settings: SettingsRepository,
    private readonly gateways: AiGatewayResolver,
  ) {}

  async execute(text: string): Promise<Result<SendMessageOutput>> {
    const content = text.trim();
    if (!content) return fail('Xabar bo‘sh.');

    const settings = await this.settings.load();
    if (!isReady(settings)) return fail('Avval Sozlamalar bo‘limida API kalitini kiriting.');

    const history = await this.conversations.load();
    const question: Message = { id: createId(), role: 'user', text: content, createdAt: Date.now() };
    const withQuestion = [...history, question];
    await this.conversations.save(withQuestion);

    const answer = await this.gateways.resolve(settings.provider).complete({
      apiKey: settings.apiKey,
      model: settings.model,
      system: buildSystemPrompt(settings.userName),
      turns: withQuestion.slice(-CONTEXT_WINDOW).map(({ role, text: turn }) => ({ role, text: turn })),
    });
    if (!answer.ok) return fail(answer.error);

    const reply: Message = { id: createId(), role: 'assistant', text: answer.value, createdAt: Date.now() };
    const messages = [...withQuestion, reply].slice(-HISTORY_LIMIT);
    await this.conversations.save(messages);
    return ok({ messages, reply });
  }
}
