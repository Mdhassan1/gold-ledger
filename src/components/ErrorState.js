import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { SecondaryButton } from './SecondaryButton';

export function ErrorState({ message = 'Something went wrong.', onRetry }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 14,
      }}
    >
      <Ionicons name="alert-circle-outline" size={38} color={theme.colors.danger} />
      <Text
        style={{
          color: theme.colors.text,
          fontSize: 16,
          fontWeight: '600',
          textAlign: 'center',
          lineHeight: 22,
        }}
      >
        {message}
      </Text>
      {onRetry ? (
        <View style={{ minWidth: 140 }}>
          <SecondaryButton compact label="Try again" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}
