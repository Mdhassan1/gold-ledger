import { useTheme } from '../theme/ThemeProvider';
import { SecondaryButton } from './SecondaryButton';

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 14,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 16, fontWeight: 600, color: theme.colors.danger }}>{message}</div>
      {onRetry ? (
        <div style={{ width: 160 }}>
          <SecondaryButton label="Try again" onPress={onRetry} />
        </div>
      ) : null}
    </div>
  );
}
