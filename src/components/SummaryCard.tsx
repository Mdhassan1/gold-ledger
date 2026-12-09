import { useTheme } from '../theme/ThemeProvider';

export function SummaryCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'success' | 'danger' | 'info' | 'owe';
}) {
  const { theme } = useTheme();
  const toneColor =
    tone === 'success'
      ? theme.colors.success
      : tone === 'danger'
        ? theme.colors.danger
        : tone === 'info' || tone === 'owe'
          ? theme.colors.accent
          : theme.colors.text;

  return (
    <div
      style={{
        flex: 1,
        minWidth: '45%',
        backgroundColor: theme.colors.surface,
        border: `1px solid ${theme.colors.border}`,
        borderRadius: 16,
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: 0.4,
          color: theme.colors.textMuted,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 18,
          fontWeight: 700,
          color: toneColor,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value}
      </div>
      {hint ? (
        <div style={{ fontSize: 12, fontWeight: 500, color: theme.colors.textMuted }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}
