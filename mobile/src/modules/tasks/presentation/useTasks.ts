import { useCallback, useEffect, useState } from 'react';
import { useContainer } from '../../../app/di/ContainerContext';
import type { Task } from '../domain/entities/Task';

export function useTasks() {
  const { tasks: useCases } = useContainer();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    useCases.list.execute().then(setTasks);
  }, [useCases]);

  const add = useCallback(
    async (title: string, remindAt: number | null): Promise<boolean> => {
      setError(null);
      setNotice(null);
      const result = await useCases.add.execute({ title, remindAt });
      if (!result.ok) {
        setError(result.error);
        return false;
      }
      setTasks(result.value.tasks);
      if (!result.value.reminderScheduled) setNotice('Vazifa saqlandi, lekin bildirishnomaga ruxsat berilmadi.');
      return true;
    },
    [useCases],
  );

  const toggle = useCallback(async (id: string) => setTasks(await useCases.toggle.execute(id)), [useCases]);
  const remove = useCallback(async (id: string) => setTasks(await useCases.remove.execute(id)), [useCases]);

  return { tasks, error, notice, add, toggle, remove };
}
