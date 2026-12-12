import type { KeyValueStore } from '../../../core/storage/KeyValueStore';
import type { Task } from '../domain/entities/Task';
import type { TaskRepository } from '../domain/ports/TaskRepository';

const KEY = 'tasks';

export class LocalTaskRepository implements TaskRepository {
  constructor(private readonly store: KeyValueStore) {}

  list(): Promise<Task[]> {
    return this.store.read<Task[]>(KEY, []);
  }

  saveAll(tasks: Task[]): Promise<void> {
    return this.store.write(KEY, tasks);
  }
}
