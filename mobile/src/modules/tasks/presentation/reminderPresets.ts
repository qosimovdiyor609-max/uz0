export interface ReminderPreset {
  label: string;
  resolve: (now: Date) => number | null;
}

/** Quick picks keep the UI free of a native date-picker dependency. */
export const REMINDER_PRESETS: ReminderPreset[] = [
  { label: 'Eslatmasiz', resolve: () => null },
  { label: '10 daqiqa', resolve: (now) => now.getTime() + 10 * 60_000 },
  { label: '1 soat', resolve: (now) => now.getTime() + 60 * 60_000 },
  {
    label: 'Ertaga 09:00',
    resolve: (now) => {
      const next = new Date(now);
      next.setDate(next.getDate() + 1);
      next.setHours(9, 0, 0, 0);
      return next.getTime();
    },
  },
];

export const formatReminder = (timestamp: number): string => {
  const date = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
