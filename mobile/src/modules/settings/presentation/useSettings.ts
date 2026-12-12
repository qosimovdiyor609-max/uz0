import { useCallback, useEffect, useState } from 'react';
import { useContainer } from '../../../app/di/ContainerContext';
import { DEFAULT_SETTINGS, PROVIDERS, type AiProvider, type Settings } from '../domain/entities/Settings';

export function useSettings() {
  const { settings: useCases } = useContainer();
  const [draft, setDraft] = useState<Settings>(DEFAULT_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  useEffect(() => {
    useCases.get.execute().then(setDraft);
  }, [useCases]);

  const update = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setMessage(null);
    setDraft((current) => ({ ...current, [key]: value }));
  }, []);

  const chooseProvider = useCallback((provider: AiProvider) => {
    setMessage(null);
    // Each provider has its own key and model names.
    setDraft((current) =>
      current.provider === provider ? current : { ...current, provider, apiKey: '', model: PROVIDERS[provider].models[0] },
    );
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    const result = await useCases.save.execute(draft);
    setSaving(false);
    if (result.ok) {
      setDraft(result.value);
      setMessage({ text: 'Saqlandi ✓', error: false });
    } else {
      setMessage({ text: result.error, error: true });
    }
  }, [draft, useCases]);

  return { draft, saving, message, update, chooseProvider, save };
}
