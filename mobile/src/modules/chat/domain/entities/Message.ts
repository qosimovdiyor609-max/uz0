export type Role = 'user' | 'assistant';

export interface Message {
  id: string;
  role: Role;
  text: string;
  createdAt: number;
}

/** Only the most recent turns are sent to the model to keep requests small. */
export const CONTEXT_WINDOW = 20;
export const HISTORY_LIMIT = 200;
