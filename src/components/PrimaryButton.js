import React from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function PrimaryButton({ label, onPress, disabled = false, loading = false, compact = false }) {
  const { theme } = useTheme();
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => ({
        minHeight: compact ? 42 : 48,
        paddingHorizontal: compact ? 12 : 16,
        borderRadius: 14,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors.accentText} size="small" />
      ) : (
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.accentText,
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
