import * as Speech from 'expo-speech';
import type { SpeechCallbacks, SpeechService } from '../domain/SpeechService';

const PREFERRED_LANGUAGES = ['uz', 'tr', 'ru'];

export class ExpoSpeechService implements SpeechService {
  private voice: Promise<string | undefined> | null = null;

  async speak(text: string, { onStart, onDone }: SpeechCallbacks = {}): Promise<void> {
    await Speech.stop();
    const voice = await this.pickVoice();
    Speech.speak(stripMarkdown(text), {
      voice,
      language: voice ? undefined : 'uz-UZ',
      rate: 1.0,
      onStart,
      onDone,
      onStopped: onDone,
      onError: onDone,
    });
  }

  stop(): Promise<void> {
    return Speech.stop();
  }

  /** Uzbek voices are rare on phones; fall back to the closest installed language. */
  private pickVoice(): Promise<string | undefined> {
    this.voice ??= Speech.getAvailableVoicesAsync()
      .then((voices) => {
        for (const language of PREFERRED_LANGUAGES) {
          const match = voices.find((v) => v.language.toLowerCase().startsWith(language));
          if (match) return match.identifier;
        }
        return undefined;
      })
      .catch(() => undefined);
    return this.voice;
  }
}

const stripMarkdown = (text: string): string => text.replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim();
