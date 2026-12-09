import { useTheme } from '../theme/ThemeProvider';

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  loading = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
}) {
  const { theme } = useTheme();
  const isDisabled = disabled || loading;
  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onPress}
      style={{
        width: '100%',
        minHeight: compact ? 42 : 50,
        padding: compact ? '0 10px' : '0 16px',
        borderRadius: 14,
        border: 'none',
        backgroundColor: theme.colors.accent,
        color: theme.colors.accentText,
        fontSize: compact ? 13 : 15,
        fontWeight: 700,
        opacity: isDisabled ? 0.55 : 1,
        cursor: isDisabled ? 'not-allowed' : 'pointer',
      }}
    >
      {loading ? 'Please wait...' : label}
    </button>
  );
}
