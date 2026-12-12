import type { Settings } from '../entities/Settings';
import type { SettingsRepository } from '../ports/SettingsRepository';

export class GetSettings {
  constructor(private readonly repository: SettingsRepository) {}

  execute(): Promise<Settings> {
    return this.repository.load();
  }
}
