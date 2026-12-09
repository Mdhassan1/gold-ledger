import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { IconButton } from './IconButton';

export function AppHeader({ title, subtitle, onSearch, right }) {
  const { theme } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        backgroundColor: theme.colors.background,
      }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          numberOfLines={1}
          style={{
            color: theme.colors.text,
            fontSize: 22,
            fontWeight: '800',
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 13, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onSearch ? (
        <IconButton
          icon={<Ionicons name="search" size={20} color={theme.colors.text} />}
          accessibilityLabel="Search customers"
          onPress={onSearch}
        />
      ) : null}
    </View>
  );
}
