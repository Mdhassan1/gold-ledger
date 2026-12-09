import React from 'react';
import { Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';

export function FloatingActionButton({ onPress, accessibilityLabel = 'Add' }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        position: 'absolute',
        right: 18,
        bottom: 20,
        width: 58,
        height: 58,
        borderRadius: 18,
        backgroundColor: theme.colors.accent,
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons name="add" size={28} color={theme.colors.accentText} />
    </Pressable>
  );
}
