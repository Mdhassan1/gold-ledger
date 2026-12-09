import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { listCustomers } from '../services/customerService';
import { formatGrams } from '../utils/goldCalculations';

export function CustomerSelectList({ onSelect, includeArchived = false }) {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listCustomers(query, { includeArchived })
      .then((rows) => {
        if (active) setCustomers(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, includeArchived]);

  return (
    <View style={{ gap: 10 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search name or mobile"
        placeholderTextColor={theme.colors.textMuted}
        style={{
          minHeight: 46,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.background,
          paddingHorizontal: 12,
          color: theme.colors.text,
          fontSize: 15,
        }}
      />
      {loading ? (
        <ActivityIndicator color={theme.colors.accent} style={{ marginVertical: 16 }} />
      ) : customers.length === 0 ? (
        <Text style={{ color: theme.colors.textMuted, fontSize: 14, textAlign: 'center', paddingVertical: 12 }}>
          No customers found.
        </Text>
      ) : (
        <View style={{ gap: 8 }}>
          {customers.map((customer) => (
            <Pressable
              key={customer.id}
              onPress={() => onSelect(customer)}
              style={({ pressed }) => ({
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.background,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: theme.colors.text, fontSize: 15, fontWeight: '700' }}>
                  {customer.name}
                </Text>
                <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 12 }}>
                  {customer.phone || 'No mobile'}
                </Text>
              </View>
              <Text style={{ color: theme.colors.accent, fontSize: 14, fontWeight: '700' }}>
                {formatGrams(customer.gold_balance_scaled)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
