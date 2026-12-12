import type { KeyValueStore } from '../../../core/storage/KeyValueStore';
import { DEFAULT_SETTINGS, type Settings } from '../domain/entities/Settings';
import type { SettingsRepository } from '../domain/ports/SettingsRepository';

const KEY = 'settings';

export class LocalSettingsRepository implements SettingsRepository {
  constructor(private readonly store: KeyValueStore) {}

  async load(): Promise<Settings> {
    const saved = await this.store.read<Partial<Settings>>(KEY, {});
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  save(settings: Settings): Promise<void> {
    return this.store.write(KEY, settings);
  }
}
