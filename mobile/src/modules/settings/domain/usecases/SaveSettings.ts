import { fail, ok, type Result } from '../../../../core/result/Result';
import { PROVIDERS, type Settings } from '../entities/Settings';
import type { SettingsRepository } from '../ports/SettingsRepository';

export class SaveSettings {
  constructor(private readonly repository: SettingsRepository) {}

  async execute(input: Settings): Promise<Result<Settings>> {
    const settings: Settings = {
      ...input,
      apiKey: input.apiKey.trim(),
      model: input.model.trim(),
      userName: input.userName.trim().slice(0, 40),
    };
    if (!PROVIDERS[settings.provider]) return fail('Noma’lum AI xizmati.');
    if (!settings.model) return fail('Model nomini kiriting.');
    await this.repository.save(settings);
    return ok(settings);
  }
}
