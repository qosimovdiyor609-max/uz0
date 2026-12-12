import type { AiProvider } from '../../settings/domain/entities/Settings';
import type { AiGateway, AiGatewayResolver } from '../domain/ports/AiGateway';
import { GeminiGateway } from './GeminiGateway';
import { GroqGateway } from './GroqGateway';

export class ProviderGatewayResolver implements AiGatewayResolver {
  private readonly gateways: Record<AiProvider, AiGateway> = {
    groq: new GroqGateway(),
    gemini: new GeminiGateway(),
  };

  resolve(provider: AiProvider): AiGateway {
    return this.gateways[provider];
  }
}
