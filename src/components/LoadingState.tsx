import { useTheme } from '../theme/ThemeProvider';

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  const { theme } = useTheme();
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 32,
        gap: 10,
        color: theme.colors.textMuted,
      }}
    >
      <div style={{ fontSize: 15, fontWeight: 600 }}>{label}</div>
    </div>
  );
}
