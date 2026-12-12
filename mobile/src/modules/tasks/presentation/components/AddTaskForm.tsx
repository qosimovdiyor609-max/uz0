import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../../../shared/theme/theme';
import { Button } from '../../../../shared/ui/Button';
import { Chip } from '../../../../shared/ui/Chip';
import { TextField } from '../../../../shared/ui/TextField';
import { REMINDER_PRESETS } from '../reminderPresets';

type Props = { onAdd: (title: string, remindAt: number | null) => Promise<boolean> };

export function AddTaskForm({ onAdd }: Props) {
  const [title, setTitle] = useState('');
  const [preset, setPreset] = useState(0);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const saved = await onAdd(title, REMINDER_PRESETS[preset].resolve(new Date()));
    setSaving(false);
    if (saved) {
      setTitle('');
      setPreset(0);
    }
  };

  return (
    <View style={styles.form}>
      <TextField
        label="Yangi vazifa"
        value={title}
        onChangeText={setTitle}
        placeholder="Masalan: taxta bozoriga qo‘ng‘iroq qilish"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <View style={styles.chips}>
        {REMINDER_PRESETS.map((option, index) => (
          <Chip key={option.label} label={option.label} selected={preset === index} onPress={() => setPreset(index)} />
        ))}
      </View>
      <Button label="Qo‘shish" onPress={submit} loading={saving} disabled={!title.trim()} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.md, padding: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
