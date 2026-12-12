import { useEffect, useRef } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { colors, spacing, typography } from '../../../shared/theme/theme';
import { Screen } from '../../../shared/ui/Screen';
import type { Message } from '../domain/entities/Message';
import { Composer } from './components/Composer';
import { MessageBubble } from './components/MessageBubble';
import { RobotAvatar } from './components/RobotAvatar';
import { useChat } from './useChat';

type Props = { isActive: boolean; onOpenSettings: () => void };

const STATUS_TEXT = { idle: 'Tayyor', thinking: 'O‘ylayapti…', talking: 'Gapiryapti…' } as const;

export function ChatScreen({ isActive, onOpenSettings }: Props) {
  const { messages, status, error, ready, send, clear, speak, stopSpeaking } = useChat(isActive);
  const list = useRef<FlatList<Message>>(null);

  useEffect(() => {
    if (messages.length) requestAnimationFrame(() => list.current?.scrollToEnd({ animated: true }));
  }, [messages.length]);

  return (
    <Screen
      title="uz0"
      subtitle={STATUS_TEXT[status]}
      right={
        messages.length ? (
          <Pressable accessibilityRole="button" onPress={clear} hitSlop={12}>
            <Text style={styles.headerAction}>Tozalash</Text>
          </Pressable>
        ) : null
      }
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <Pressable
          style={styles.robot}
          onPress={status === 'talking' ? stopSpeaking : undefined}
          accessibilityHint={status === 'talking' ? 'Bosing — ovozni to‘xtatadi' : undefined}
        >
          <RobotAvatar size={messages.length ? 84 : 150} mood={status} />
        </Pressable>

        {!ready ? (
          <Pressable style={styles.notice} onPress={onOpenSettings}>
            <Text style={styles.noticeText}>AI ulanmagan. Sozlamalarda bepul Groq kalitini kiriting →</Text>
          </Pressable>
        ) : null}

        <FlatList
          ref={list}
          style={styles.flex}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => <MessageBubble message={item} onSpeak={speak} />}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={[typography.caption, styles.empty]}>
              Salom! Men uz0 man. Savol bering, reja tuzing yoki shunchaki gaplashing.
            </Text>
          }
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Composer disabled={status === 'thinking'} onSend={send} />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  robot: { alignItems: 'center', paddingTop: spacing.md, paddingBottom: spacing.sm },
  list: { padding: spacing.lg, gap: spacing.sm, flexGrow: 1 },
  empty: { textAlign: 'center', marginTop: spacing.lg, fontSize: 14 },
  headerAction: { color: colors.accent, fontWeight: '600' },
  notice: {
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  noticeText: { color: colors.text, fontSize: 13 },
  error: { color: colors.danger, paddingHorizontal: spacing.lg, paddingBottom: spacing.xs, fontSize: 13 },
});
