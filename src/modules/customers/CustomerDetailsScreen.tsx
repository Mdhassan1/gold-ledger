import { useState } from 'react';
import { Edit3, Images, Receipt } from 'lucide-react';
import { useTheme } from '../../theme/ThemeProvider';
import { Screen } from '../../components/Screen';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';
import { IconButton } from '../../components/IconButton';
import { FilterChips } from '../../components/FilterChips';
import { TransactionCard } from '../../components/TransactionCard';
import { EmptyState } from '../../components/EmptyState';
import { LoadingState } from '../../components/LoadingState';
import { ErrorState } from '../../components/ErrorState';
import { getCustomer } from '../../services/customerService';
import { getIncomeSummary } from '../../services/incomeService';
import { getAdvanceSummary } from '../../services/advanceService';
import { getGoldBalance, getTimeline } from '../../services/ledgerService';
import { getCustomerGoldMovementTotals } from '../../services/goldMovementService';
import { listCustomerImages } from '../../services/galleryService';
import { balancePresentation, formatGrams, formatINR } from '../../utils/goldCalculations';
import { userMessage } from '../../utils/errors';
import { useScreenData } from '../../hooks/useScreenData';
import { AppNavigation } from '../../navigation/types';

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'GOLD_GIVEN', label: 'Gold Given' },
  { id: 'GOLD_RETURNED', label: 'Gold Returned' },
  { id: 'INCOME', label: 'Money Received' },
  { id: 'CONVERSION', label: 'Conversions' },
  { id: 'ADVANCE', label: 'Advance' },
];

function Stat({
  label,
  value,
  hint,
  color,
}: {
  label: string;
  value: string;
  hint?: string;
  color?: string;
}) {
  const { theme } = useTheme();
  return (
    <div
      style={{
        flex: '1 1 46%',
        padding: 12,
        borderRadius: 12,
        backgroundColor: theme.colors.surfaceSecondary,
        border: `1px solid ${theme.colors.border}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
      }}
    >
      <div style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: 700 }}>{label}</div>
      <div
        style={{
          color: color || theme.colors.text,
          fontSize: 16,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
      {hint ? <div style={{ color: theme.colors.textMuted, fontSize: 11 }}>{hint}</div> : null}
    </div>
  );
}

export function CustomerDetailsScreen({
  customerId,
  navigation,
}: {
  customerId?: string;
  navigation: AppNavigation;
}) {
  const { theme } = useTheme();
  const [filter, setFilter] = useState('ALL');
  const { data, loading, error, reload } = useScreenData(async () => {
    if (!customerId) return null;
    const [customer, balance, income, advance, timeline, movementTotals, images] = await Promise.all([
      getCustomer(customerId),
      getGoldBalance(customerId),
      getIncomeSummary(customerId),
      getAdvanceSummary(customerId),
      getTimeline(customerId),
      getCustomerGoldMovementTotals(customerId),
      listCustomerImages(customerId),
    ]);
    const converted = timeline
      .filter((item) => item.kind === 'CONVERSION' && item.status === 'COMPLETED')
      .reduce((sum, item) => sum + Number(item.grams_scaled || 0), 0);
    return { customer, balance, income, advance, timeline, movementTotals, converted, images };
  }, [customerId]);

  if (!customerId) return <ErrorState message="This customer could not be opened." />;
  if (loading && !data) return <LoadingState />;
  if (error && !data) return <ErrorState message={userMessage(error)} onRetry={reload} />;
  if (!data) return null;

  const presentation = balancePresentation(data.balance);
  const tone =
    presentation.tone === 'settled'
      ? theme.colors.success
      : presentation.tone === 'excess'
        ? theme.colors.info
        : theme.colors.accent;
  const transactions = data.timeline.filter((item) => filter === 'ALL' || item.kind === filter);
  const detailLine = [data.customer.address, data.customer.notes].filter(Boolean).join(' · ');

  return (
    <Screen
      onBack={navigation.goBack}
      headerTitle={
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, color: theme.colors.text }}>{data.customer.name}</div>
          <div style={{ fontSize: 13, color: theme.colors.textMuted }}>
            {data.customer.phone || 'No mobile number'}
            {data.customer.is_archived ? ' · Archived' : ''}
          </div>
        </div>
      }
      headerRight={
        <IconButton
          icon={<Edit3 size={18} />}
          accessibilityLabel="Edit customer"
          onPress={() => navigation.navigate('EditCustomer', { customerId })}
        />
      }
    >
      <div
        style={{
          padding: 18,
          borderRadius: 18,
          backgroundColor: theme.colors.surface,
          border: `2px solid ${tone}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.06em',
              color: theme.colors.textMuted,
              textTransform: 'uppercase',
            }}
          >
            Current Outstanding Balance
          </span>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: tone,
              padding: '3px 9px',
              borderRadius: 999,
              backgroundColor: theme.colors.surfaceSecondary,
              border: `1px solid ${theme.colors.border}`,
            }}
          >
            {presentation.shortLabel}
          </span>
        </div>
        <div
          style={{
            fontSize: 30,
            fontWeight: 700,
            color: tone,
            fontVariantNumeric: 'tabular-nums',
            lineHeight: 1.15,
          }}
        >
          {formatGrams(data.balance)}
        </div>
        <div style={{ color: theme.colors.text, fontWeight: 600, fontSize: 13 }}>{presentation.sentence}</div>
        {detailLine ? <div style={{ color: theme.colors.textMuted, fontSize: 13 }}>{detailLine}</div> : null}
      </div>

      <div
        style={{
          padding: 14,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
          border: `1px solid ${theme.colors.border}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, color: theme.colors.text }}>Balance Breakdown</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Stat
            label="Total actual gold given"
            value={formatGrams(data.movementTotals.actualGivenScaled)}
            hint={`${data.movementTotals.givenCount} transactions`}
          />
          <Stat
            label="Total credited gold"
            value={formatGrams(data.movementTotals.creditedGivenScaled)}
            hint="After agreed percentage"
            color={theme.colors.accent}
          />
          <Stat
            label="Total gold returned"
            value={formatGrams(data.movementTotals.returnedScaled)}
            hint={`${data.movementTotals.returnedCount} settlements`}
            color={theme.colors.success}
          />
          <Stat
            label="Total money received"
            value={formatINR(data.income.totalPaise)}
            hint={`${data.income.paymentCount} payments`}
          />
          <Stat
            label="Grams settled (money)"
            value={formatGrams(data.converted)}
            hint="Converted from ₹"
            color={theme.colors.success}
          />
          <Stat
            label="Unconverted income"
            value={formatINR(data.income.unconvertedPaise)}
            hint="Pending conversion"
          />
          <Stat
            label="Advance balance"
            value={formatINR(data.advance.availablePaise)}
            hint={`Deposited ${formatINR(data.advance.depositedPaise)} · Used ${formatINR(data.advance.consumedPaise)}`}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <div style={{ flex: 1 }}>
          <PrimaryButton
            compact
            label="New transaction"
            onPress={() => navigation.navigate('GoldConversion', { customerId })}
          />
        </div>
        <div style={{ flex: 1 }}>
          <SecondaryButton compact label="Add income" onPress={() => navigation.navigate('AddIncome', { customerId })} />
        </div>
        <div style={{ flex: 1 }}>
          <SecondaryButton compact label="Add advance" onPress={() => navigation.navigate('AddAdvance', { customerId })} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ color: theme.colors.text, fontWeight: 700, fontSize: 15 }}>Photos</div>
          <IconButton
            icon={<Images size={18} />}
            accessibilityLabel="Customer gallery"
            onPress={() => navigation.navigate('CustomerGallery', { customerId })}
          />
        </div>
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', alignItems: 'center', paddingBottom: 2 }}>
          {data.images.map((image) => (
            <button
              key={image.id}
              type="button"
              onClick={() => navigation.navigate('ImageViewer', { customerId, imageId: image.id })}
              style={{
                width: 72,
                height: 72,
                borderRadius: 12,
                overflow: 'hidden',
                padding: 0,
                border: `1px solid ${theme.colors.border}`,
                backgroundColor: theme.colors.surfaceSecondary,
                flexShrink: 0,
              }}
            >
              {image.display_uri ? (
                <img
                  src={image.display_uri}
                  alt={image.image_name}
                  style={{ width: 72, height: 72, objectFit: 'cover', display: 'block' }}
                />
              ) : null}
            </button>
          ))}
          <button
            type="button"
            onClick={() => navigation.navigate('CustomerGallery', { customerId })}
            style={{
              height: 72,
              padding: '0 14px',
              borderRadius: 12,
              backgroundColor: theme.colors.surfaceSecondary,
              border: `1px solid ${theme.colors.border}`,
              color: theme.colors.accent,
              fontWeight: 700,
              fontSize: 13,
              flexShrink: 0,
            }}
          >
            {data.images.length ? 'View all' : 'Add photos'}
          </button>
        </div>
      </div>

      <SecondaryButton label="View all income" onPress={() => navigation.navigate('IncomeHistory', { customerId })} />

      <div style={{ color: theme.colors.text, fontSize: 16, fontWeight: 700, marginTop: 4 }}>
        Transaction History
      </div>
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />

      {transactions.length === 0 ? (
        <EmptyState
          icon={<Receipt size={32} />}
          title="No transactions"
          message="Gold given, gold returned, money received, advances, and conversions will appear here."
        />
      ) : (
        transactions.map((item) => (
          <TransactionCard
            key={`${item.kind}-${item.id}`}
            transaction={item}
            onPress={() => navigation.navigate('TransactionDetails', { customerId, kind: item.kind, id: item.id })}
          />
        ))
      )}
    </Screen>
  );
}
