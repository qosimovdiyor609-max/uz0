import type { Task } from '../entities/Task';
import type { ReminderScheduler } from '../ports/ReminderScheduler';
import type { TaskRepository } from '../ports/TaskRepository';

export class DeleteTask {
  constructor(
    private readonly repository: TaskRepository,
    private readonly reminders: ReminderScheduler,
  ) {}

  async execute(id: string): Promise<Task[]> {
    const tasks = await this.repository.list();
    const target = tasks.find((task) => task.id === id);
    if (target?.reminderId) await this.reminders.cancel(target.reminderId);
    const remaining = tasks.filter((task) => task.id !== id);
    await this.repository.saveAll(remaining);
    return remaining;
  }
}
