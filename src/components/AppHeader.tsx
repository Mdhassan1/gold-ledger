import { Search } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider';

export function AppHeader({
  title,
  subtitle,
  onSearch,
}: {
  title: string;
  subtitle?: string;
  onSearch?: () => void;
}) {
  const { theme } = useTheme();
  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '14px 16px 10px',
        backgroundColor: theme.colors.background,
        flexShrink: 0,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 22, fontWeight: 800, color: theme.colors.text, letterSpacing: -0.3 }}>
          {title}
        </div>
        {subtitle ? (
          <div style={{ fontSize: 13, color: theme.colors.textMuted, marginTop: 2 }}>
            {subtitle}
          </div>
        ) : null}
      </div>
      {onSearch ? (
        <button
          type="button"
          aria-label="Search customers"
          onClick={onSearch}
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            border: `1px solid ${theme.colors.border}`,
            backgroundColor: theme.colors.surface,
            color: theme.colors.text,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Search size={20} />
        </button>
      ) : null}
    </header>
  );
}
