import { useTheme } from '../theme/ThemeProvider';

export function CustomInput({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helper,
  multiline = false,
  type = 'text',
  inputMode,
  maxLength,
  autoFocus,
}: {
  label: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder?: string;
  error?: string;
  helper?: string;
  multiline?: boolean;
  type?: string;
  inputMode?: 'text' | 'decimal' | 'numeric' | 'tel';
  maxLength?: number;
  autoFocus?: boolean;
}) {
  const { theme } = useTheme();
  const sharedStyle: React.CSSProperties = {
    width: '100%',
    minHeight: multiline ? 88 : 48,
    borderRadius: 14,
    padding: multiline ? '12px 14px' : '0 14px',
    backgroundColor: theme.colors.surface,
    border: `1px solid ${error ? theme.colors.danger : theme.colors.border}`,
    color: theme.colors.text,
    fontSize: 16,
    outline: 'none',
    resize: multiline ? 'vertical' : 'none',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <label style={{ fontSize: 13, fontWeight: 700, color: theme.colors.text }}>{label}</label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoFocus={autoFocus}
          style={sharedStyle}
        />
      ) : (
        <input
          type={type}
          inputMode={inputMode}
          value={value}
          onChange={(e) => onChangeText(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          autoFocus={autoFocus}
          style={sharedStyle}
        />
      )}
      {error ? (
        <div style={{ fontSize: 13, fontWeight: 600, color: theme.colors.danger }}>{error}</div>
      ) : helper ? (
        <div style={{ fontSize: 12, color: theme.colors.textMuted }}>{helper}</div>
      ) : null}
    </div>
  );
}
