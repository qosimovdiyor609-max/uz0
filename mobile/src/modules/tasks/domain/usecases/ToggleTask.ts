import { sortTasks, type Task } from '../entities/Task';
import type { ReminderScheduler } from '../ports/ReminderScheduler';
import type { TaskRepository } from '../ports/TaskRepository';

export class ToggleTask {
  constructor(
    private readonly repository: TaskRepository,
    private readonly reminders: ReminderScheduler,
  ) {}

  async execute(id: string): Promise<Task[]> {
    const tasks = await this.repository.list();
    const updated = await Promise.all(
      tasks.map(async (task) => {
        if (task.id !== id) return task;
        // A finished task should not ring anymore.
        if (!task.done && task.reminderId) await this.reminders.cancel(task.reminderId);
        return { ...task, done: !task.done, reminderId: task.done ? task.reminderId : null };
      }),
    );
    const sorted = sortTasks(updated);
    await this.repository.saveAll(sorted);
    return sorted;
  }
}
