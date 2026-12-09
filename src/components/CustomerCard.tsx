import { useTheme } from '../theme/ThemeProvider';
import { balancePresentation, formatGrams, formatINR } from '../utils/goldCalculations';
import { formatDisplayDate } from '../utils/dateUtils';
import { CustomerSummaryRow } from '../services/customerService';

function initials(name: string) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function CustomerCard({
  customer,
  onPress,
}: {
  customer: CustomerSummaryRow;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const balance = balancePresentation(customer.gold_balance_scaled);
  const toneColor =
    balance.tone === 'settled'
      ? theme.colors.success
      : balance.tone === 'excess'
        ? theme.colors.info
        : theme.colors.accent;

  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        width: '100%',
        textAlign: 'left',
        display: 'flex',
        flexDirection: 'row',
        gap: 12,
        border: `1px solid ${theme.colors.border}`,
        borderRadius: 16,
        padding: 14,
        backgroundColor: theme.colors.surface,
        color: theme.colors.text,
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 16,
          backgroundColor: theme.colors.surfaceSecondary,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <span style={{ fontSize: 16, fontWeight: 800, color: theme.colors.accent }}>
          {initials(customer.name)}
        </span>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span
            style={{
              flex: 1,
              fontSize: 16,
              fontWeight: 700,
              color: theme.colors.text,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {customer.name}
          </span>
          <span style={{ fontSize: 15, fontWeight: 700, color: toneColor, flexShrink: 0 }}>
            {formatGrams(customer.gold_balance_scaled)}
          </span>
        </div>
        <div style={{ fontSize: 13, color: theme.colors.textMuted }}>
          {customer.phone || 'No mobile number'}
          {customer.is_archived ? '  ·  Archived' : ''}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: toneColor }}>{balance.shortLabel}</span>
          <span style={{ fontSize: 13, color: theme.colors.textMuted }}>
            Advance {formatINR(customer.advance_balance_paise || 0)}
          </span>
        </div>
        <div style={{ fontSize: 13, color: theme.colors.textMuted }}>
          Last payment {customer.last_payment_date ? formatDisplayDate(customer.last_payment_date) : 'none'}
        </div>
      </div>
    </button>
  );
}
