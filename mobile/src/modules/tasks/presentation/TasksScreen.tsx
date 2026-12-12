import { FlatList, StyleSheet, Text } from 'react-native';
import { colors, spacing, typography } from '../../../shared/theme/theme';
import { Screen } from '../../../shared/ui/Screen';
import { AddTaskForm } from './components/AddTaskForm';
import { TaskItem } from './components/TaskItem';
import { useTasks } from './useTasks';

export function TasksScreen() {
  const { tasks, error, notice, add, toggle, remove } = useTasks();
  const open = tasks.filter((t) => !t.done).length;

  return (
    <Screen title="Vazifalar" subtitle={`${open} ta ochiq`}>
      <FlatList
        data={tasks}
        keyExtractor={(t) => t.id}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <AddTaskForm onAdd={add} />
            {error ? <Text style={[styles.message, styles.error]}>{error}</Text> : null}
            {notice ? <Text style={styles.message}>{notice}</Text> : null}
          </>
        }
        renderItem={({ item }) => <TaskItem task={item} onToggle={toggle} onRemove={remove} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={[typography.caption, styles.empty]}>Hozircha vazifa yo‘q.</Text>}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, paddingBottom: spacing.xl, paddingHorizontal: 0 },
  message: { color: colors.textMuted, paddingHorizontal: spacing.lg, fontSize: 13 },
  error: { color: colors.danger },
  empty: { textAlign: 'center', marginTop: spacing.lg, fontSize: 14 },
});
