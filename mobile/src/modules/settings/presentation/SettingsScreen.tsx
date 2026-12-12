import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../../shared/theme/theme';
import { Button } from '../../../shared/ui/Button';
import { Chip } from '../../../shared/ui/Chip';
import { Screen } from '../../../shared/ui/Screen';
import { TextField } from '../../../shared/ui/TextField';
import { PROVIDERS, type AiProvider } from '../domain/entities/Settings';
import { useSettings } from './useSettings';

const PROVIDER_IDS = Object.keys(PROVIDERS) as AiProvider[];

export function SettingsScreen() {
  const { draft, saving, message, update, chooseProvider, save } = useSettings();
  const provider = PROVIDERS[draft.provider];

  return (
    <Screen title="Sozlamalar" subtitle="Kalitlar faqat shu telefonda saqlanadi">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Section title="AI xizmati">
          <View style={styles.row}>
            {PROVIDER_IDS.map((id) => (
              <Chip key={id} label={PROVIDERS[id].label} selected={draft.provider === id} onPress={() => chooseProvider(id)} />
            ))}
          </View>
          <TextField
            label="API kaliti"
            value={draft.apiKey}
            onChangeText={(value) => update('apiKey', value)}
            placeholder="Kalitni shu yerga qo‘ying"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            hint={`Kalitni ${provider.keyUrl} saytidan olasiz.`}
          />
          <Text style={styles.label}>Model</Text>
          <View style={styles.row}>
            {provider.models.map((model) => (
              <Chip key={model} label={model.split('/').pop() ?? model} selected={draft.model === model} onPress={() => update('model', model)} />
            ))}
          </View>
        </Section>

        <Section title="Siz haqingizda">
          <TextField
            label="Ismingiz"
            value={draft.userName}
            onChangeText={(value) => update('userName', value)}
            placeholder="Masalan: Diyorbek"
          />
        </Section>

        <Section title="Ovoz">
          <View style={styles.switchRow}>
            <View style={styles.flex}>
              <Text style={typography.body}>Ovozli javob</Text>
              <Text style={typography.caption}>uz0 javoblarni ovoz chiqarib o‘qiydi</Text>
            </View>
            <Switch
              value={draft.voiceReplies}
              onValueChange={(value) => update('voiceReplies', value)}
              trackColor={{ true: colors.accent, false: colors.border }}
            />
          </View>
        </Section>

        {message ? <Text style={[styles.message, message.error && styles.error]}>{message.text}</Text> : null}
        <Button label="Saqlash" onPress={save} loading={saving} />
        <Text style={[typography.caption, styles.footer]}>uz0 mobil · A01 (MIT) asosida</Text>
      </ScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl * 2 },
  section: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  label: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  message: { color: colors.success, textAlign: 'center' },
  error: { color: colors.danger },
  footer: { textAlign: 'center' },
});
