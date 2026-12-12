export interface SpeechCallbacks {
  onStart?: () => void;
  onDone?: () => void;
}

/** Text-to-speech port, used for voice replies and the talking robot. */
export interface SpeechService {
  speak(text: string, callbacks?: SpeechCallbacks): Promise<void>;
  stop(): Promise<void>;
}
