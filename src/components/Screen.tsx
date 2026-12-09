import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';

export function Screen({
  title,
  headerTitle,
  headerRight,
  onBack,
  footer,
  children,
}: {
  title?: string;
  headerTitle?: React.ReactNode;
  headerRight?: React.ReactNode;
  onBack?: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  const hasHeader = Boolean(title || headerTitle || onBack || headerRight);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: theme.colors.background,
        color: theme.colors.text,
      }}
    >
      {hasHeader ? (
        <header
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            backgroundColor: theme.colors.surface,
            borderBottom: `1px solid ${theme.colors.border}`,
            flexShrink: 0,
          }}
        >
          {onBack ? (
            <button
              type="button"
              aria-label="Back"
              onClick={onBack}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                border: `1px solid ${theme.colors.border}`,
                backgroundColor: theme.colors.surfaceSecondary,
                color: theme.colors.text,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ChevronLeft size={20} />
            </button>
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            {headerTitle || (
              <div style={{ fontSize: 18, fontWeight: 700, color: theme.colors.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {title}
              </div>
            )}
          </div>
          {headerRight ? <div style={{ flexShrink: 0 }}>{headerRight}</div> : null}
        </header>
      ) : null}

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          paddingBottom: footer ? 24 : 32,
        }}
      >
        {children}
      </div>

      {footer ? (
        <div
          style={{
            padding: '12px 16px',
            backgroundColor: theme.colors.surface,
            borderTop: `1px solid ${theme.colors.border}`,
            flexShrink: 0,
          }}
        >
          {footer}
        </div>
      ) : null}
    </div>
  );
}
