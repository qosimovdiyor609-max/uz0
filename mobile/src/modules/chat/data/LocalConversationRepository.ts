import type { KeyValueStore } from '../../../core/storage/KeyValueStore';
import type { Message } from '../domain/entities/Message';
import type { ConversationRepository } from '../domain/ports/ConversationRepository';

const KEY = 'conversation';

export class LocalConversationRepository implements ConversationRepository {
  constructor(private readonly store: KeyValueStore) {}

  load(): Promise<Message[]> {
    return this.store.read<Message[]>(KEY, []);
  }

  save(messages: Message[]): Promise<void> {
    return this.store.write(KEY, messages);
  }

  clear(): Promise<void> {
    return this.store.remove(KEY);
  }
}
