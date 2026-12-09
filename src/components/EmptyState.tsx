import React from 'react';
import { useTheme } from '../theme/ThemeProvider';

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <div
      style={{
        borderRadius: 16,
        border: `1px dashed ${theme.colors.border}`,
        backgroundColor: theme.colors.surface,
        padding: '28px 20px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 8,
      }}
    >
      <div style={{ color: theme.colors.accent, marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color: theme.colors.text }}>{title}</div>
      <div style={{ fontSize: 14, color: theme.colors.textMuted, maxWidth: 320, lineHeight: 1.4 }}>{message}</div>
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}
