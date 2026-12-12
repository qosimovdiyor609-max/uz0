import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing } from '../../../../shared/theme/theme';
import type { Message } from '../../domain/entities/Message';

type Props = { message: Message; onSpeak: (text: string) => void };

function MessageBubbleView({ message, onSpeak }: Props) {
  const mine = message.role === 'user';
  return (
    <Pressable
      onLongPress={mine ? undefined : () => onSpeak(message.text)}
      accessibilityHint={mine ? undefined : 'Uzoq bosing — ovoz chiqarib o‘qiydi'}
      style={[styles.bubble, mine ? styles.mine : styles.theirs]}
    >
      <Text selectable style={[styles.text, mine && styles.mineText]}>
        {message.text}
      </Text>
    </Pressable>
  );
}

export const MessageBubble = memo(MessageBubbleView);

const styles = StyleSheet.create({
  bubble: { maxWidth: '86%', paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, borderRadius: radius.lg },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.accent, borderBottomRightRadius: radius.sm },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: radius.sm,
  },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  mineText: { color: colors.accentText },
});
