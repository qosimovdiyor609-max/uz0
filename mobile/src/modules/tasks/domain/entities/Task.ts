export interface Task {
  id: string;
  title: string;
  done: boolean;
  createdAt: number;
  remindAt: number | null;
  reminderId: string | null;
}

export const MAX_TITLE = 200;

/** Open tasks first (soonest reminder first), then finished ones. */
export const sortTasks = (tasks: Task[]): Task[] =>
  [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.remindAt ?? Number.MAX_SAFE_INTEGER) - (b.remindAt ?? Number.MAX_SAFE_INTEGER) || b.createdAt - a.createdAt;
  });
