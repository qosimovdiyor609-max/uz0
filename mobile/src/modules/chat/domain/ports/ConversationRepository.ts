import type { Message } from '../entities/Message';

export interface ConversationRepository {
  load(): Promise<Message[]>;
  save(messages: Message[]): Promise<void>;
  clear(): Promise<void>;
}
