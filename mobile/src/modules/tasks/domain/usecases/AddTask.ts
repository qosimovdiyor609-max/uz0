import { createId } from '../../../../core/ids/createId';
import { fail, ok, type Result } from '../../../../core/result/Result';
import { MAX_TITLE, sortTasks, type Task } from '../entities/Task';
import type { ReminderScheduler } from '../ports/ReminderScheduler';
import type { TaskRepository } from '../ports/TaskRepository';

export interface AddTaskInput {
  title: string;
  remindAt: number | null;
}

export interface AddTaskOutput {
  tasks: Task[];
  reminderScheduled: boolean;
}

export class AddTask {
  constructor(
    private readonly repository: TaskRepository,
    private readonly reminders: ReminderScheduler,
    private readonly now: () => number = Date.now,
  ) {}

  async execute({ title, remindAt }: AddTaskInput): Promise<Result<AddTaskOutput>> {
    const clean = title.trim();
    if (!clean) return fail('Vazifa nomini yozing.');
    if (clean.length > MAX_TITLE) return fail(`Vazifa ${MAX_TITLE} belgidan oshmasin.`);
    if (remindAt !== null && remindAt <= this.now()) return fail('Eslatma vaqti kelajakda bo‘lsin.');

    const task: Task = { id: createId(), title: clean, done: false, createdAt: this.now(), remindAt, reminderId: null };
    if (remindAt !== null) task.reminderId = await this.reminders.schedule(task);

    const tasks = sortTasks([task, ...(await this.repository.list())]);
    await this.repository.saveAll(tasks);
    return ok({ tasks, reminderScheduled: remindAt === null || task.reminderId !== null });
  }
}
