import { useTheme } from '../theme/ThemeProvider';

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
  danger = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  compact?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      style={{
        width: '100%',
        minHeight: compact ? 42 : 48,
        padding: compact ? '0 10px' : '0 16px',
        borderRadius: 14,
        border: `1px solid ${danger ? theme.colors.danger : theme.colors.border}`,
        backgroundColor: theme.colors.surface,
        color: danger ? theme.colors.danger : theme.colors.text,
        fontSize: compact ? 13 : 15,
        fontWeight: 700,
        opacity: disabled ? 0.55 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {label}
    </button>
  );
}
