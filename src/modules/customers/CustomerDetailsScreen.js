import React, { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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

const FILTERS = [
  { id: 'ALL', label: 'All' },
  { id: 'GOLD_GIVEN', label: 'Gold Given' },
  { id: 'GOLD_RETURNED', label: 'Gold Returned' },
  { id: 'INCOME', label: 'Money Received' },
  { id: 'CONVERSION', label: 'Conversions' },
  { id: 'ADVANCE', label: 'Advance' },
];

function Stat({ label, value, hint, color }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        width: '48.5%',
        padding: 12,
        borderRadius: 12,
        backgroundColor: theme.colors.surfaceSecondary,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 3,
      }}
    >
      <Text style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' }}>{label}</Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: color || theme.colors.text,
          fontSize: 16,
          fontWeight: '800',
          fontVariant: ['tabular-nums'],
        }}
      >
        {value}
      </Text>
      {hint ? <Text style={{ color: theme.colors.textMuted, fontSize: 11 }}>{hint}</Text> : null}
    </View>
  );
}

export function CustomerDetailsScreen({ route, navigation }) {
  const customerId = route?.params?.customerId;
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
      onBack={() => navigation.goBack()}
      headerTitle={
        <View>
          <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: '800', color: theme.colors.text }}>
            {data.customer.name}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: theme.colors.textMuted }}>
            {data.customer.phone || 'No mobile number'}
            {data.customer.is_archived ? ' · Archived' : ''}
          </Text>
        </View>
      }
      headerRight={
        <IconButton
          icon={<Ionicons name="create-outline" size={20} color={theme.colors.text} />}
          accessibilityLabel="Edit customer"
          onPress={() => navigation.navigate('EditCustomer', { customerId })}
        />
      }
    >
      <View
        style={{
          padding: 18,
          borderRadius: 18,
          backgroundColor: theme.colors.surface,
          borderWidth: 2,
          borderColor: tone,
          gap: 8,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text
            style={{
              fontSize: 11,
              fontWeight: '800',
              letterSpacing: 0.7,
              color: theme.colors.textMuted,
              textTransform: 'uppercase',
            }}
          >
            Current Outstanding Balance
          </Text>
          <View
            style={{
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: 999,
              backgroundColor: theme.colors.surfaceSecondary,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: tone }}>
              {presentation.shortLabel}
            </Text>
          </View>
        </View>
        <Text
          style={{
            fontSize: 30,
            fontWeight: '800',
            color: tone,
            fontVariant: ['tabular-nums'],
          }}
        >
          {formatGrams(data.balance)}
        </Text>
        <Text style={{ color: theme.colors.text, fontWeight: '600', fontSize: 13 }}>
          {presentation.sentence}
        </Text>
        {detailLine ? (
          <Text style={{ color: theme.colors.textMuted, fontSize: 13 }}>{detailLine}</Text>
        ) : null}
      </View>

      <View
        style={{
          padding: 14,
          borderRadius: 16,
          backgroundColor: theme.colors.surface,
          borderWidth: 1,
          borderColor: theme.colors.border,
          gap: 10,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '800', color: theme.colors.text }}>
          Balance Breakdown
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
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
        </View>
      </View>

      <PrimaryButton
        label="New transaction"
        onPress={() => navigation.navigate('GoldConversion', { customerId })}
      />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            compact
            label="Add income"
            onPress={() => navigation.navigate('AddIncome', { customerId })}
          />
        </View>
        <View style={{ flex: 1 }}>
          <SecondaryButton
            compact
            label="Add advance"
            onPress={() => navigation.navigate('AddAdvance', { customerId })}
          />
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: theme.colors.text, fontWeight: '800', fontSize: 15 }}>Photos</Text>
          <IconButton
            icon={<Ionicons name="images-outline" size={19} color={theme.colors.text} />}
            accessibilityLabel="Customer gallery"
            onPress={() => navigation.navigate('CustomerGallery', { customerId })}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, alignItems: 'center' }}>
          {data.images.map((image) => (
            <Pressable
              key={image.id}
              onPress={() => navigation.navigate('ImageViewer', { customerId, imageId: image.id })}
              style={{
                width: 72,
                height: 72,
                borderRadius: 12,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surfaceSecondary,
              }}
            >
              {image.display_uri ? (
                <Image source={{ uri: image.display_uri }} style={{ width: 72, height: 72 }} resizeMode="cover" />
              ) : null}
            </Pressable>
          ))}
          <Pressable
            onPress={() => navigation.navigate('CustomerGallery', { customerId })}
            style={{
              height: 72,
              paddingHorizontal: 16,
              borderRadius: 12,
              backgroundColor: theme.colors.surfaceSecondary,
              borderWidth: 1,
              borderColor: theme.colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: theme.colors.accent, fontWeight: '700', fontSize: 13 }}>
              {data.images.length ? 'View all' : 'Add photos'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      <SecondaryButton label="View all income" onPress={() => navigation.navigate('IncomeHistory', { customerId })} />

      <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '800', marginTop: 4 }}>
        Transaction History
      </Text>
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />

      {transactions.length === 0 ? (
        <EmptyState
          icon={<Ionicons name="receipt-outline" size={32} color={theme.colors.textMuted} />}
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
