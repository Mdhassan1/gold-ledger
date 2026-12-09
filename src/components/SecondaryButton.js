import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  danger = false,
  compact = false,
}) {
  const { theme } = useTheme();
  const isDisabled = disabled || loading;
  const fg = danger ? theme.colors.danger : theme.colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => ({
        minHeight: compact ? 42 : 48,
        paddingHorizontal: compact ? 12 : 16,
        borderRadius: 14,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: danger ? theme.colors.danger : theme.colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: isDisabled ? 0.55 : pressed ? 0.8 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <Text
          numberOfLines={1}
          style={{
            color: fg,
            fontSize: compact ? 14 : 15,
            fontWeight: '700',
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
