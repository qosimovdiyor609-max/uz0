import type { Result } from '../../../../core/result/Result';
import type { AiProvider } from '../../../settings/domain/entities/Settings';
import type { Role } from '../entities/Message';

export interface ChatTurn {
  role: Role;
  text: string;
}

export interface CompletionRequest {
  apiKey: string;
  model: string;
  system: string;
  turns: ChatTurn[];
}

/** Port for any large-language-model backend. */
export interface AiGateway {
  complete(request: CompletionRequest): Promise<Result<string>>;
}

export interface AiGatewayResolver {
  resolve(provider: AiProvider): AiGateway;
}
