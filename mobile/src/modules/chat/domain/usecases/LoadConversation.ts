import type { Message } from '../entities/Message';
import type { ConversationRepository } from '../ports/ConversationRepository';

export class LoadConversation {
  constructor(private readonly repository: ConversationRepository) {}

  execute(): Promise<Message[]> {
    return this.repository.load();
  }
}
