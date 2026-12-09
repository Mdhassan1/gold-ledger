import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { balancePresentation, formatGrams, formatINR } from '../utils/goldCalculations';
import { formatDisplayDate } from '../utils/dateUtils';

export function CustomerCard({ customer, onPress }) {
  const { theme } = useTheme();
  const presentation = balancePresentation(customer.gold_balance_scaled);
  const toneColor =
    presentation.tone === 'settled'
      ? theme.colors.success
      : presentation.tone === 'excess'
        ? theme.colors.info
        : theme.colors.accent;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        padding: 16,
        borderRadius: 16,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 10,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text numberOfLines={1} style={{ color: theme.colors.text, fontSize: 17, fontWeight: '800' }}>
            {customer.name}
          </Text>
          <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 13 }}>
            {customer.phone || 'No mobile number'}
            {customer.is_archived ? ' · Archived' : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          <Text
            style={{
              color: toneColor,
              fontSize: 17,
              fontWeight: '800',
              fontVariant: ['tabular-nums'],
            }}
          >
            {formatGrams(customer.gold_balance_scaled)}
          </Text>
          <Text style={{ color: toneColor, fontSize: 11, fontWeight: '700' }}>
            {presentation.shortLabel}
          </Text>
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: 8,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
          gap: 10,
        }}
      >
        <Text style={{ color: theme.colors.textMuted, fontSize: 12, fontWeight: '600' }}>
          Advance {formatINR(customer.advance_balance_paise)}
        </Text>
        <Text style={{ color: theme.colors.textMuted, fontSize: 12 }}>
          {customer.last_payment_date ? `Last paid ${formatDisplayDate(customer.last_payment_date)}` : 'No payments yet'}
        </Text>
      </View>
    </Pressable>
  );
}
