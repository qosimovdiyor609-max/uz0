import { sortTasks, type Task } from '../entities/Task';
import type { TaskRepository } from '../ports/TaskRepository';

export class ListTasks {
  constructor(private readonly repository: TaskRepository) {}

  async execute(): Promise<Task[]> {
    return sortTasks(await this.repository.list());
  }
}
