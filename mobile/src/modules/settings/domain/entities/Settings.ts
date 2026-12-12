export type AiProvider = 'groq' | 'gemini';

export interface Settings {
  provider: AiProvider;
  apiKey: string;
  model: string;
  userName: string;
  voiceReplies: boolean;
}

export const PROVIDERS: Record<AiProvider, { label: string; keyUrl: string; models: string[] }> = {
  groq: {
    label: 'Groq (bepul)',
    keyUrl: 'console.groq.com/keys',
    models: ['llama-3.3-70b-versatile', 'meta-llama/llama-4-scout-17b-16e-instruct', 'llama-3.1-8b-instant'],
  },
  gemini: {
    label: 'Google Gemini',
    keyUrl: 'aistudio.google.com/apikey',
    models: ['gemini-3.5-flash-lite', 'gemini-3.5-flash'],
  },
};

export const DEFAULT_SETTINGS: Settings = {
  provider: 'groq',
  apiKey: '',
  model: PROVIDERS.groq.models[0],
  userName: '',
  voiceReplies: true,
};

export const isReady = (settings: Settings): boolean => settings.apiKey.trim().length > 0;
