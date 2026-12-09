import { useState } from 'react';
import { useTheme } from '../theme/ThemeProvider';
import { listCustomers, CustomerSummaryRow } from '../services/customerService';
import { useScreenData } from '../hooks/useScreenData';
import { formatGrams } from '../utils/goldCalculations';

export function CustomerSelectList({
  onSelect,
}: {
  onSelect: (customer: CustomerSummaryRow) => void;
}) {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const { data } = useScreenData(() => listCustomers(query), [query]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name or mobile"
        style={{
          width: '100%',
          minHeight: 44,
          borderRadius: 12,
          padding: '0 12px',
          backgroundColor: theme.colors.background,
          border: `1px solid ${theme.colors.border}`,
          color: theme.colors.text,
          fontSize: 15,
          outline: 'none',
        }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
        {!data?.length ? (
          <div style={{ color: theme.colors.textMuted, fontSize: 14, padding: '12px 0', textAlign: 'center' }}>
            No matching customers
          </div>
        ) : (
          data.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => onSelect(customer)}
              style={{
                textAlign: 'left',
                padding: 12,
                borderRadius: 12,
                border: `1px solid ${theme.colors.border}`,
                backgroundColor: theme.colors.background,
                color: theme.colors.text,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{customer.name}</div>
                <div style={{ fontSize: 12, color: theme.colors.textMuted }}>{customer.phone || 'No mobile'}</div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: theme.colors.accent }}>
                {formatGrams(customer.gold_balance_scaled)}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
