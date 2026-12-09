import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function LoadingState({ label = 'Loading' }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
      }}
    >
      <ActivityIndicator size="large" color={theme.colors.accent} />
      <Text style={{ color: theme.colors.textMuted, fontSize: 15, fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );
}
