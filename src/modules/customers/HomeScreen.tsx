import { useState } from 'react';
import { Users } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { AppHeader } from '../../components/AppHeader';
import { SummaryCard } from '../../components/SummaryCard';
import { CustomerCard } from '../../components/CustomerCard';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { FloatingActionButton } from '../../components/FloatingActionButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { listCustomers } from '../../services/customerService';
import { getHomeSummary } from '../../services/reportService';
import { getBusinessProfile } from '../../services/settingsService';
import { seedSampleData } from '../../database/seed';
import { balancePresentation, formatGrams, formatINR } from '../../utils/goldCalculations';
import { formatLongDate, todayISODate } from '../../utils/dateUtils';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

export function HomeScreen({ navigation }: { navigation: AppNavigation }) {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const { data, loading, error, reload } = useScreenData(
    () =>
      Promise.all([
        listCustomers(query, { includeArchived }),
        getHomeSummary(todayISODate()),
        getBusinessProfile(),
      ]).then(([customers, summary, business]) => ({ customers, summary, business })),
    [query, includeArchived],
  );

  if (loading && !data) return <LoadingState label="Opening the ledger" />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const summary = data.summary;
  const net = balancePresentation(summary.netScaled);

  const loadSample = async () => {
    setSeeding(true);
    try {
      await seedSampleData();
      reload();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: theme.colors.background,
      }}
    >
      <AppHeader
        title={data.business.name || 'GoldLedger'}
        subtitle={formatLongDate(todayISODate())}
        onSearch={() => setSearchOpen((open) => !open)}
      />

      {searchOpen ? (
        <div style={{ padding: '0 16px 8px' }}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or mobile"
            autoFocus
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
      ) : null}

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 16,
          paddingBottom: 96,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <SummaryCard label="Customers" value={String(summary.totalCustomers)} hint="Active accounts" />
            <SummaryCard label="Pending gold" value={formatGrams(summary.pendingScaled)} hint="Customers owe" tone="owe" />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <SummaryCard label="Today's income" value={formatINR(summary.todayIncomePaise)} hint="Collections" />
            <SummaryCard
              label="Outstanding"
              value={formatGrams(summary.netScaled)}
              hint={net.shortLabel}
              tone={net.tone === 'excess' ? 'info' : net.tone === 'settled' ? 'success' : undefined}
            />
          </div>
          <div>
            <button
              type="button"
              onClick={() => setIncludeArchived((value) => !value)}
              style={{
                background: 'none',
                border: 'none',
                padding: '4px 0',
                color: theme.colors.accent,
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              {includeArchived ? 'Hide archived customers' : 'Show archived customers'}
            </button>
          </div>
        </div>

        {data.customers.length === 0 ? (
          <EmptyState
            icon={<Users size={36} />}
            title={query ? 'No matching customers' : 'No customers yet'}
            message={
              query
                ? 'Try a different name or mobile number.'
                : 'Add the first customer to start the ledger.'
            }
            action={
              !query ? (
                <div style={{ width: 200 }}>
                  <SecondaryButton
                    compact
                    label={seeding ? 'Loading...' : 'Load sample customer'}
                    onPress={loadSample}
                    disabled={seeding}
                  />
                </div>
              ) : undefined
            }
          />
        ) : (
          data.customers.map((item) => (
            <CustomerCard
              key={item.id}
              customer={item}
              onPress={() => navigation.navigate('CustomerDetails', { customerId: item.id })}
            />
          ))
        )}
      </div>

      <FloatingActionButton
        accessibilityLabel="Add customer"
        onPress={() => navigation.navigate('AddCustomer')}
      />
    </div>
  );
}
