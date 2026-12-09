import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
import { IconButton } from '../../components/IconButton';
import { DailyIncomeChart } from '../../components/Charts';
import { getReports, shareReport } from '../../services/reportService';
import { balancePresentation, formatGrams, formatINR } from '../../utils/goldCalculations';
import { shiftPeriodAnchor, todayISODate } from '../../utils/dateUtils';
import { isAppError, userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';

const PERIODS = [
  { id: 'day', label: 'Daily' },
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
];

export function ReportsScreen({ navigation }) {
  const { theme } = useTheme();
  const [period, setPeriod] = useState('day');
  const [anchor, setAnchor] = useState(todayISODate());
  const [customerId, setCustomerId] = useState(null);
  const [customerName, setCustomerName] = useState('');
  const [chooserOpen, setChooserOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState('');

  const { data, loading, error, reload } = useScreenData(
    () => getReports({ period, anchor, customerId }),
    [period, anchor, customerId],
  );

  const chooseScope = (id) => {
    if (id === 'all') {
      setCustomerId(null);
      setCustomerName('');
      return;
    }
    setChooserOpen(true);
  };

  const exportCsv = async () => {
    setSharing(true);
    setShareNote('');
    try {
      await shareReport({ period, anchor, customerId });
      setShareNote('CSV report ready to share.');
    } catch (shareError) {
      setShareNote(isAppError(shareError) ? shareError.message : userMessage(shareError));
    } finally {
      setSharing(false);
    }
  };

  if (loading && !data) return <LoadingState label="Calculating reports" />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const balance = balancePresentation(data.outstanding.balanceScaled);
  const balanceHint = customerId
    ? `${balance.shortLabel}. Current balance, not limited to this period.`
    : `Customers owe ${formatGrams(data.outstanding.pendingScaled)}. Excess credit ${formatGrams(data.outstanding.excessScaled)}.`;

  return (
    <Screen
      title="Reports"
      headerRight={
        <IconButton
          icon={<Ionicons name="share-outline" size={20} color={theme.colors.text} />}
          accessibilityLabel="Share CSV report"
          onPress={exportCsv}
        />
      }
    >
      <FilterChips options={PERIODS} value={period} onChange={setPeriod} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <IconButton
          icon={<Ionicons name="chevron-back" size={20} color={theme.colors.text} />}
          accessibilityLabel="Previous period"
          onPress={() => setAnchor(shiftPeriodAnchor(period, anchor, -1))}
        />
        <Text style={{ color: theme.colors.text, fontWeight: '800', flex: 1, textAlign: 'center', fontSize: 15 }}>
          {data.range.label}
        </Text>
        <IconButton
          icon={<Ionicons name="chevron-forward" size={20} color={theme.colors.text} />}
          accessibilityLabel="Next period"
          onPress={() => setAnchor(shiftPeriodAnchor(period, anchor, 1))}
        />
      </View>

      <FilterChips
        options={[
          { id: 'all', label: 'All customers' },
          { id: 'one', label: 'Choose customer' },
        ]}
        value={customerId ? 'one' : 'all'}
        onChange={chooseScope}
      />

      {customerId ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Text style={{ color: theme.colors.text, fontWeight: '800', flex: 1, fontSize: 15 }}>
            {customerName}
          </Text>
          <View style={{ width: 110 }}>
            <SecondaryButton compact label="Change" onPress={() => setChooserOpen(true)} />
          </View>
        </View>
      ) : (
        <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>
          Combined figures for every active customer.
        </Text>
      )}

      {shareNote ? <Text style={{ color: theme.colors.accent, fontSize: 13, fontWeight: '700' }}>{shareNote}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <SummaryCard label="Total income" value={formatINR(data.income.totalPaise)} hint={`Collected in this ${period}`} />
        <SummaryCard label="Advance deposits" value={formatINR(data.advance.depositedPaise)} hint="Not included in income" />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <SummaryCard label="Advance used" value={formatINR(data.advance.consumedPaise)} hint="Used in conversions this period" />
        <SummaryCard
          label="Unconverted income"
          value={formatINR(data.outstanding.unconvertedPaise)}
          hint="Still waiting. Not limited to this period."
        />
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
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
      </View>

      <Text style={{ color: theme.colors.textMuted, fontSize: 14 }}>{balance.sentence}</Text>

      <DailyIncomeChart days={data.income.daily} />

      <SecondaryButton label={sharing ? 'Exporting...' : 'Share CSV report'} onPress={exportCsv} disabled={sharing} />

      <Text style={{ color: theme.colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 }}>
        Transactions
      </Text>
      {data.transactions.length === 0 ? (
        <EmptyState
          icon={<Ionicons name="receipt-outline" size={32} color={theme.colors.textMuted} />}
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
