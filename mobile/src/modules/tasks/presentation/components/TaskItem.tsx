import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../../shared/theme/theme';
import type { Task } from '../../domain/entities/Task';
import { formatReminder } from '../reminderPresets';

type Props = { task: Task; onToggle: (id: string) => void; onRemove: (id: string) => void };

function TaskItemView({ task, onToggle, onRemove }: Props) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: task.done }}
        onPress={() => onToggle(task.id)}
        style={[styles.check, task.done && styles.checked]}
        hitSlop={8}
      >
        {task.done ? <Text style={styles.tick}>✓</Text> : null}
      </Pressable>
      <View style={styles.content}>
        <Text style={[styles.title, task.done && styles.doneTitle]}>{task.title}</Text>
        {task.remindAt ? (
          <Text style={typography.caption}>
            {task.reminderId || task.done ? '⏰ ' : '⚠︎ '}
            {formatReminder(task.remindAt)}
          </Text>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="O‘chirish" onPress={() => onRemove(task.id)} hitSlop={10}>
        <Text style={styles.remove}>✕</Text>
      </Pressable>
    </View>
  );
}

export const TaskItem = memo(TaskItemView);

const styles = StyleSheet.create({
  row: {
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.accent },
  tick: { color: colors.accentText, fontWeight: '800' },
  content: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 15 },
  doneTitle: { color: colors.textMuted, textDecorationLine: 'line-through' },
  remove: { color: colors.textMuted, fontSize: 16, paddingHorizontal: spacing.xs },
});
