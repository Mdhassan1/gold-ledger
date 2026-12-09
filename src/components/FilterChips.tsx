import { useTheme } from '../theme/ThemeProvider';

export interface ChipOption {
  id: string;
  label: string;
}

export function FilterChips({
  options,
  value,
  onChange,
}: {
  options: ChipOption[];
  value: string;
  onChange: (id: string) => void;
}) {
  const { theme } = useTheme();
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            style={{
              padding: '9px 14px',
              borderRadius: 12,
              border: `1px solid ${selected ? theme.colors.accent : theme.colors.border}`,
              backgroundColor: selected ? theme.colors.accent : theme.colors.surface,
              color: selected ? theme.colors.accentText : theme.colors.text,
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
