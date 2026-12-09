import React from 'react';
import { useTheme } from '../theme/ThemeProvider';

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  color,
  backgroundColor,
}: {
  icon: React.ReactNode;
  accessibilityLabel: string;
  onPress: () => void;
  color?: string;
  backgroundColor?: string;
}) {
  const { theme } = useTheme();
  return (
    <button
      type="button"
      aria-label={accessibilityLabel}
      onClick={onPress}
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        border: backgroundColor ? 'none' : `1px solid ${theme.colors.border}`,
        backgroundColor: backgroundColor || theme.colors.surface,
        color: color || theme.colors.text,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {icon}
    </button>
  );
}
