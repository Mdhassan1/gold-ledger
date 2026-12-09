import { Plus } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';

export function FloatingActionButton({
  accessibilityLabel,
  onPress,
}: {
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <button
      type="button"
      aria-label={accessibilityLabel}
      onClick={onPress}
      style={{
        position: 'absolute',
        right: 20,
        bottom: 20,
        width: 56,
        height: 56,
        borderRadius: 18,
        border: 'none',
        backgroundColor: theme.colors.accent,
        color: theme.colors.accentText,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 8px 20px rgba(0, 0, 0, 0.25)',
        zIndex: 20,
      }}
    >
      <Plus size={26} strokeWidth={2.5} />
    </button>
  );
}
