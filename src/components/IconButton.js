import React from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export function IconButton({ icon, onPress, accessibilityLabel, backgroundColor }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        width: 42,
        height: 42,
        borderRadius: 13,
        borderWidth: backgroundColor ? 0 : 1,
        borderColor: theme.colors.border,
        backgroundColor: backgroundColor || theme.colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {icon}
    </Pressable>
  );
}
