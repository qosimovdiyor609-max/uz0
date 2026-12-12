import { useCallback, useEffect, useState } from 'react';
import { useContainer } from '../../../app/di/ContainerContext';
import type { Message } from '../domain/entities/Message';

export type ChatStatus = 'idle' | 'thinking' | 'talking';

export function useChat(isActive: boolean) {
  const { chat, settings, speech } = useContainer();
  const [messages, setMessages] = useState<Message[]>([]);
  const [status, setStatus] = useState<ChatStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [voiceReplies, setVoiceReplies] = useState(true);
  const [ready, setReady] = useState(true);

  useEffect(() => {
    chat.load.execute().then(setMessages);
  }, [chat]);

  // Settings can change in another tab; refresh when this screen is shown again.
  useEffect(() => {
    if (!isActive) return;
    settings.get.execute().then((s) => {
      setVoiceReplies(s.voiceReplies);
      setReady(s.apiKey.length > 0);
    });
  }, [isActive, settings]);

  const speak = useCallback(
    (text: string) =>
      speech.speak(text, { onStart: () => setStatus('talking'), onDone: () => setStatus('idle') }),
    [speech],
  );

  const send = useCallback(
    async (text: string) => {
      if (status === 'thinking') return;
      setError(null);
      setStatus('thinking');
      const optimistic: Message = { id: 'pending', role: 'user', text: text.trim(), createdAt: Date.now() };
      setMessages((current) => [...current, optimistic]);

      const result = await chat.send.execute(text);
      if (!result.ok) {
        setError(result.error);
        setStatus('idle');
        setMessages(await chat.load.execute());
        return;
      }
      setMessages(result.value.messages);
      setStatus('idle');
      if (voiceReplies) await speak(result.value.reply.text);
    },
    [chat, speak, status, voiceReplies],
  );

  const clear = useCallback(async () => {
    await speech.stop();
    await chat.clear.execute();
    setMessages([]);
    setError(null);
    setStatus('idle');
  }, [chat, speech]);

  const stopSpeaking = useCallback(async () => {
    await speech.stop();
    setStatus('idle');
  }, [speech]);

  return { messages, status, error, ready, send, clear, speak, stopSpeaking };
}
