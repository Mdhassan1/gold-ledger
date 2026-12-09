import { useTheme } from '../theme/ThemeProvider';
import { todayISODate } from '../utils/dateUtils';

export function DateSelector({
  label,
  value,
  onChange,
  max = todayISODate(),
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
  max?: string;
}) {
  const { theme } = useTheme();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label style={{ fontSize: 13, fontWeight: 700, color: theme.colors.text }}>{label}</label>
      <input
        type="date"
        value={value}
        min="2000-01-01"
        max={max}
        onChange={(e) => {
          if (e.target.value) onChange(e.target.value);
        }}
        style={{
          width: '100%',
          minHeight: 48,
          borderRadius: 14,
          padding: '0 14px',
          backgroundColor: theme.colors.surface,
          border: `1px solid ${theme.colors.border}`,
          color: theme.colors.text,
          fontSize: 16,
          outline: 'none',
        }}
      />
    </div>
  );
}
