import React from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { PrimaryButton } from './PrimaryButton';
import { SecondaryButton } from './SecondaryButton';

export function ConfirmationDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onCancel,
  onConfirm,
  children,
}: {
  visible: boolean;
  title: string;
  message?: string | null;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  children?: React.ReactNode;
}) {
  const { theme } = useTheme();
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: theme.colors.overlay,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 110,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 420,
          backgroundColor: theme.colors.surface,
          borderRadius: 20,
          border: `1px solid ${theme.colors.border}`,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, color: theme.colors.text }}>{title}</div>
        {message ? (
          <div style={{ fontSize: 15, color: theme.colors.textMuted, lineHeight: 1.45 }}>{message}</div>
        ) : null}
        {children}
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <SecondaryButton label={cancelLabel} onPress={onCancel} disabled={loading} />
          </div>
          <div style={{ flex: 1 }}>
            {destructive ? (
              <button
                type="button"
                disabled={loading}
                onClick={onConfirm}
                style={{
                  width: '100%',
                  minHeight: 48,
                  padding: '0 16px',
                  borderRadius: 14,
                  border: 'none',
                  backgroundColor: theme.colors.danger,
                  color: '#FFFFFF',
                  fontSize: 15,
                  fontWeight: 700,
                  opacity: loading ? 0.55 : 1,
                }}
              >
                {loading ? 'Please wait...' : confirmLabel}
              </button>
            ) : (
              <PrimaryButton label={confirmLabel} onPress={onConfirm} loading={loading} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
