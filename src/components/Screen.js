import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { IconButton } from './IconButton';

export function Screen({
  title,
  headerTitle,
  subtitle,
  onBack,
  headerRight,
  footer,
  scrollable = true,
  children,
}) {
  const { theme } = useTheme();
  const hasHeader = Boolean(title || headerTitle || onBack || headerRight);

  return (
    <SafeAreaView
      edges={['top']}
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
      }}
    >
      {hasHeader ? (
        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
            backgroundColor: theme.colors.background,
          }}
        >
          {onBack ? (
            <IconButton
              icon={<Ionicons name="chevron-back" size={22} color={theme.colors.text} />}
              accessibilityLabel="Go back"
              onPress={onBack}
            />
          ) : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            {headerTitle ? (
              headerTitle
            ) : (
              <>
                {title ? (
                  <Text
                    numberOfLines={1}
                    style={{
                      color: theme.colors.text,
                      fontSize: 20,
                      fontWeight: '800',
                    }}
                  >
                    {title}
                  </Text>
                ) : null}
                {subtitle ? (
                  <Text numberOfLines={1} style={{ color: theme.colors.textMuted, fontSize: 13, marginTop: 2 }}>
                    {subtitle}
                  </Text>
                ) : null}
              </>
            )}
          </View>
          {headerRight}
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scrollable ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              padding: 16,
              paddingBottom: footer ? 24 : 32,
              gap: 14,
            }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, padding: 16, gap: 14 }}>{children}</View>
        )}

        {footer ? (
          <SafeAreaView
            edges={['bottom']}
            style={{
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: 14,
              borderTopWidth: 1,
              borderTopColor: theme.colors.border,
              backgroundColor: theme.colors.background,
            }}
          >
            {footer}
          </SafeAreaView>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
