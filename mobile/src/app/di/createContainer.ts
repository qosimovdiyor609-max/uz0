import { AsyncStorageStore } from '../../core/storage/AsyncStorageStore';
import { LocalConversationRepository } from '../../modules/chat/data/LocalConversationRepository';
import { ProviderGatewayResolver } from '../../modules/chat/data/ProviderGatewayResolver';
import { ClearConversation } from '../../modules/chat/domain/usecases/ClearConversation';
import { LoadConversation } from '../../modules/chat/domain/usecases/LoadConversation';
import { SendMessage } from '../../modules/chat/domain/usecases/SendMessage';
import { LocalSettingsRepository } from '../../modules/settings/data/LocalSettingsRepository';
import { GetSettings } from '../../modules/settings/domain/usecases/GetSettings';
import { SaveSettings } from '../../modules/settings/domain/usecases/SaveSettings';
import { ExpoSpeechService } from '../../modules/speech/data/ExpoSpeechService';
import type { SpeechService } from '../../modules/speech/domain/SpeechService';
import { ExpoReminderScheduler } from '../../modules/tasks/data/ExpoReminderScheduler';
import { LocalTaskRepository } from '../../modules/tasks/data/LocalTaskRepository';
import { AddTask } from '../../modules/tasks/domain/usecases/AddTask';
import { DeleteTask } from '../../modules/tasks/domain/usecases/DeleteTask';
import { ListTasks } from '../../modules/tasks/domain/usecases/ListTasks';
import { ToggleTask } from '../../modules/tasks/domain/usecases/ToggleTask';

export interface Container {
  chat: { load: LoadConversation; send: SendMessage; clear: ClearConversation };
  tasks: { list: ListTasks; add: AddTask; toggle: ToggleTask; remove: DeleteTask };
  settings: { get: GetSettings; save: SaveSettings };
  speech: SpeechService;
}

/** Composition root: the only place where concrete adapters are wired to use cases. */
export function createContainer(): Container {
  const store = new AsyncStorageStore();
  const settingsRepository = new LocalSettingsRepository(store);
  const conversations = new LocalConversationRepository(store);
  const taskRepository = new LocalTaskRepository(store);
  const reminders = new ExpoReminderScheduler();

  return {
    chat: {
      load: new LoadConversation(conversations),
      send: new SendMessage(conversations, settingsRepository, new ProviderGatewayResolver()),
      clear: new ClearConversation(conversations),
    },
    tasks: {
      list: new ListTasks(taskRepository),
      add: new AddTask(taskRepository, reminders),
      toggle: new ToggleTask(taskRepository, reminders),
      remove: new DeleteTask(taskRepository, reminders),
    },
    settings: { get: new GetSettings(settingsRepository), save: new SaveSettings(settingsRepository) },
    speech: new ExpoSpeechService(),
  };
}
