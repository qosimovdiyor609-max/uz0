import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Task } from '../domain/entities/Task';
import type { ReminderScheduler } from '../domain/ports/ReminderScheduler';

const CHANNEL_ID = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export class ExpoReminderScheduler implements ReminderScheduler {
  private ready: Promise<boolean> | null = null;

  async schedule(task: Task): Promise<string | null> {
    if (task.remindAt === null || !(await this.ensurePermission())) return null;
    try {
      return await Notifications.scheduleNotificationAsync({
        content: { title: 'uz0 eslatmasi', body: task.title, sound: true },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: task.remindAt,
          channelId: CHANNEL_ID,
        },
      });
    } catch {
      return null;
    }
  }

  async cancel(reminderId: string): Promise<void> {
    try {
      await Notifications.cancelScheduledNotificationAsync(reminderId);
    } catch {
      // Already delivered or removed by the system.
    }
  }

  private ensurePermission(): Promise<boolean> {
    this.ready ??= (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
            name: 'Eslatmalar',
            importance: Notifications.AndroidImportance.HIGH,
          });
        }
        const current = await Notifications.getPermissionsAsync();
        if (current.granted) return true;
        return (await Notifications.requestPermissionsAsync()).granted;
      } catch {
        return false;
      }
    })();
    return this.ready.then((granted) => {
      if (!granted) this.ready = null; // Ask again next time.
      return granted;
    });
  }
}
