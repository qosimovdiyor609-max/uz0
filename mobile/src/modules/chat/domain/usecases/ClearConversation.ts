import type { ConversationRepository } from '../ports/ConversationRepository';

export class ClearConversation {
  constructor(private readonly repository: ConversationRepository) {}

  execute(): Promise<void> {
    return this.repository.clear();
  }
}
