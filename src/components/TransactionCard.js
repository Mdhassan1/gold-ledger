import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { formatGrams, formatINR, formatPercentage } from '../utils/goldCalculations';
import { formatDisplayDate, formatTimestamp } from '../utils/dateUtils';
import { paymentMethodLabel } from '../utils/constants';

function describe(transaction) {
  if (transaction.kind === 'GOLD_GIVEN') {
    const isReversed = transaction.status === 'REVERSED';
    const modeLabel = transaction.mode === 'MONEY_TO_GRAM' ? 'Money to Gram' : 'Gram Only';
    const actualText =
      transaction.actual_grams_scaled !== undefined && transaction.actual_grams_scaled !== null
        ? `Actual ${formatGrams(transaction.actual_grams_scaled)}`
        : null;
    const pctText =
      transaction.percentage_bps !== undefined && transaction.percentage_bps !== null
        ? `× ${formatPercentage(transaction.percentage_bps)}`
        : null;
    const calcSummary = [actualText, pctText].filter(Boolean).join(' ');
    return {
      title: 'Gold Given',
      amount: `+${formatGrams(transaction.grams_scaled || 0)}`,
      status: isReversed ? 'Reversed' : modeLabel,
      tone: isReversed ? 'danger' : 'owe',
      detail: calcSummary || null,
      balanceAfter:
        transaction.balance_after_scaled !== undefined && transaction.balance_after_scaled !== null
          ? formatGrams(transaction.balance_after_scaled)
          : null,
    };
  }

  if (transaction.kind === 'GOLD_RETURNED') {
    const isReversed = transaction.status === 'REVERSED';
    return {
      title: 'Gold Returned',
      amount: `-${formatGrams(transaction.grams_scaled || 0)}`,
      status: isReversed ? 'Reversed' : 'Gram Only',
      tone: isReversed ? 'danger' : 'settled',
      detail: 'Direct gram settlement',
      balanceAfter:
        transaction.balance_after_scaled !== undefined && transaction.balance_after_scaled !== null
          ? formatGrams(transaction.balance_after_scaled)
          : null,
    };
  }

  if (transaction.kind === 'INCOME') {
    return {
      title: 'Money Received',
      amount: formatINR(transaction.amount_paise),
      status: transaction.status === 'CONVERTED' ? 'Converted' : 'Unconverted',
      tone: transaction.status === 'CONVERTED' ? 'settled' : 'owe',
      detail: transaction.payment_method ? paymentMethodLabel(transaction.payment_method) : null,
      balanceAfter: null,
    };
  }

  if (transaction.kind === 'ADVANCE') {
    const labels = {
      DEPOSIT: 'Advance Deposit',
      CONSUMPTION: 'Advance Used',
      REVERSAL: 'Advance Restored',
    };
    return {
      title: labels[transaction.status] || 'Advance',
      amount: formatINR(transaction.amount_paise),
      status:
        transaction.status === 'CONSUMPTION'
          ? 'Used'
          : transaction.status === 'REVERSAL'
            ? 'Restored'
            : 'Available',
      tone: transaction.status === 'CONSUMPTION' ? 'info' : 'owe',
      detail: transaction.payment_method ? paymentMethodLabel(transaction.payment_method) : null,
      balanceAfter: null,
    };
  }

  const isReversed = transaction.status === 'REVERSED';
  const rateText =
    transaction.rate_paise_per_gram && transaction.amount_paise
      ? `Paid ${formatINR(transaction.amount_paise)} @ ${formatINR(transaction.rate_paise_per_gram)}/g`
      : null;

  return {
    title: 'Money-to-Gram Conversion',
    amount: `-${formatGrams(transaction.grams_scaled || 0)}`,
    status: isReversed ? 'Reversed' : 'Settled',
    tone: isReversed ? 'danger' : 'settled',
    detail: rateText,
    balanceAfter:
      transaction.balance_after_scaled !== undefined && transaction.balance_after_scaled !== null
        ? formatGrams(transaction.balance_after_scaled)
        : null,
  };
}

export function TransactionCard({ transaction, onPress }) {
  const { theme } = useTheme();
  const view = describe(transaction);
  const toneColor =
    view.tone === 'settled'
      ? theme.colors.success
      : view.tone === 'danger'
        ? theme.colors.danger
        : view.tone === 'info'
          ? theme.colors.info
          : theme.colors.accent;

  const amountColor =
    transaction.kind === 'GOLD_GIVEN'
      ? theme.colors.accent
      : transaction.kind === 'GOLD_RETURNED' || transaction.kind === 'CONVERSION'
        ? view.tone === 'danger'
          ? theme.colors.danger
          : theme.colors.success
        : theme.colors.text;

  const timeLabel = transaction.created_at ? formatTimestamp(transaction.created_at).split(', ')[1] : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        borderRadius: 16,
        borderWidth: 1,
        borderColor: theme.colors.border,
        borderLeftWidth: 4,
        borderLeftColor: toneColor,
        padding: 14,
        backgroundColor: theme.colors.surface,
        gap: 6,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <Text style={{ flex: 1, fontSize: 15, fontWeight: '800', color: theme.colors.text }}>
          {view.title}
        </Text>
        <Text
          style={{
            fontSize: 15,
            fontWeight: '800',
            color: amountColor,
            fontVariant: ['tabular-nums'],
          }}
        >
          {view.amount}
        </Text>
      </View>

      {view.detail ? (
        <Text style={{ fontSize: 13, color: theme.colors.textMuted }}>{view.detail}</Text>
      ) : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <Text style={{ flex: 1, fontSize: 12, color: theme.colors.textMuted }}>
          {transaction.customer_name ? `${transaction.customer_name} · ` : ''}
          {formatDisplayDate(transaction.transaction_date)}
          {timeLabel ? ` · ${timeLabel}` : ''}
        </Text>
        <Text style={{ fontSize: 12, fontWeight: '700', color: toneColor }}>{view.status}</Text>
      </View>

      {view.balanceAfter ? (
        <View
          style={{
            paddingTop: 6,
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 12, color: theme.colors.textMuted }}>Balance after transaction</Text>
          <Text style={{ fontSize: 12, fontWeight: '800', color: theme.colors.text, fontVariant: ['tabular-nums'] }}>
            {view.balanceAfter}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
