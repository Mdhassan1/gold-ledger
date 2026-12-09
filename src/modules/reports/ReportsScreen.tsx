import { useState } from 'react';
import { ChevronLeft, ChevronRight, Receipt } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { FilterChips } from '../../components/FilterChips';
import { SummaryCard } from '../../components/SummaryCard';
import { TransactionCard } from '../../components/TransactionCard';
import { CustomModal } from '../../components/CustomModal';
import { CustomerSelectList } from '../../components/CustomerSelectList';
import { EmptyState } from '../../components/EmptyState';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { SecondaryButton } from '../../components/SecondaryButton';
import { getReports } from '../../services/reportService';
import { balancePresentation, formatGrams, formatINR } from '../../utils/goldCalculations';
import { shiftPeriodAnchor, todayISODate } from '../../utils/dateUtils';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

const PERIODS = [
  { id: 'day', label: 'Daily' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
];

export function ReportsScreen({ navigation }: { navigation: AppNavigation }) {
  const { theme } = useTheme();
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [anchor, setAnchor] = useState(todayISODate());
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [chooserOpen, setChooserOpen] = useState(false);

  const { data, loading, error, reload } = useScreenData(
    () => getReports({ period, anchor, customerId }),
    [period, anchor, customerId],
  );

  const chooseScope = (id: string) => {
    if (id === 'all') {
      setCustomerId(null);
      setCustomerName('');
      return;
    }
    setChooserOpen(true);
  };

  if (loading && !data) return <LoadingState label="Calculating reports" />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const balance = balancePresentation(data.outstanding.balanceScaled);
  const balanceHint = customerId
    ? `${balance.shortLabel}. Current balance, not limited to this period.`
    : `Customers owe ${formatGrams(data.outstanding.pendingScaled)}. Excess credit ${formatGrams(data.outstanding.excessScaled)}.`;

  return (
    <Screen title="Reports">
      <FilterChips options={PERIODS} value={period} onChange={(val) => setPeriod(val as 'day' | 'week' | 'month')} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button
          type="button"
          aria-label="Previous period"
          onClick={() => setAnchor(shiftPeriodAnchor(period, anchor, -1))}
          style={{
            padding: 8,
            background: 'none',
            border: 'none',
            color: theme.colors.text,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <ChevronLeft size={22} />
        </button>
        <div style={{ color: theme.colors.text, fontWeight: 700, flex: 1, textAlign: 'center', fontSize: 15 }}>
          {data.range.label}
        </div>
        <button
          type="button"
          aria-label="Next period"
          onClick={() => setAnchor(shiftPeriodAnchor(period, anchor, 1))}
          style={{
            padding: 8,
            background: 'none',
            border: 'none',
            color: theme.colors.text,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <ChevronRight size={22} />
        </button>
      </div>

      <FilterChips
        options={[
          { id: 'all', label: 'All customers' },
          { id: 'one', label: 'Choose customer' },
        ]}
        value={customerId ? 'one' : 'all'}
        onChange={chooseScope}
      />

      {customerId ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ color: theme.colors.text, fontWeight: 700, flex: 1 }}>{customerName}</div>
          <div style={{ width: 110 }}>
            <SecondaryButton compact label="Change" onPress={() => setChooserOpen(true)} />
          </div>
        </div>
      ) : (
        <div style={{ color: theme.colors.textMuted, fontSize: 14 }}>
          Combined figures for every active customer.
        </div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <SummaryCard label="Total income" value={formatINR(data.income.totalPaise)} hint={`Collected in this ${period}`} />
        <SummaryCard label="Advance deposits" value={formatINR(data.advance.depositedPaise)} hint="Not included in income" />
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <SummaryCard label="Advance used" value={formatINR(data.advance.consumedPaise)} hint="Used in conversions this period" />
        <SummaryCard
          label="Unconverted income"
          value={formatINR(data.outstanding.unconvertedPaise)}
          hint="Still waiting. Not limited to this period."
        />
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <SummaryCard
          label="Converted gold"
          value={formatGrams(data.gold.convertedScaled)}
          hint={`${data.gold.conversionCount} conversions this period`}
        />
        <SummaryCard
          label="Pending gold"
          value={formatGrams(data.outstanding.balanceScaled)}
          hint={balanceHint}
          tone={balance.tone === 'excess' ? 'info' : balance.tone === 'settled' ? 'success' : 'owe'}
        />
      </div>

      <div style={{ color: theme.colors.textMuted, fontSize: 14 }}>{balance.sentence}</div>

      <div style={{ color: theme.colors.text, fontSize: 18, fontWeight: 700, marginTop: 4 }}>Transactions</div>
      {data.transactions.length === 0 ? (
        <EmptyState
          icon={<Receipt size={32} />}
          title="Nothing in this period"
          message="Income, advance, and gold conversions for the selected customer and dates will appear here."
        />
      ) : (
        data.transactions.map((item) => (
          <TransactionCard
            key={`${item.kind}-${item.id}`}
            transaction={customerId ? { ...item, customer_name: null } : item}
            onPress={() => navigation.navigate('TransactionDetails', { kind: item.kind, id: item.id })}
          />
        ))
      )}

      <CustomModal visible={chooserOpen} title="Choose a customer" onClose={() => setChooserOpen(false)}>
        <CustomerSelectList
          onSelect={(customer) => {
            setCustomerId(customer.id);
            setCustomerName(customer.name);
            setChooserOpen(false);
          }}
        />
      </CustomModal>
    </Screen>
  );
}
