import type { Task } from '../entities/Task';

/** Schedules device notifications. Returns null when the user denies permission. */
export interface ReminderScheduler {
  schedule(task: Task): Promise<string | null>;
  cancel(reminderId: string): Promise<void>;
}
