import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function SummaryCard({ label, value, hint, tone }) {
  const { theme } = useTheme();
  const valueColor =
    tone === 'owe'
      ? theme.colors.accent
      : tone === 'success'
        ? theme.colors.success
        : tone === 'info'
          ? theme.colors.info
          : tone === 'danger'
            ? theme.colors.danger
            : theme.colors.text;

  return (
    <View
      style={{
        flex: 1,
        padding: 14,
        borderRadius: 16,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 4,
      }}
    >
      <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' }}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: valueColor,
          fontSize: 18,
          fontWeight: '800',
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
      {hint ? (
        <Text numberOfLines={2} style={{ color: theme.colors.textMuted, fontSize: 12, lineHeight: 16 }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
