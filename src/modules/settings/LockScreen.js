import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeProvider';
import { useSecurity } from '../../context/SecurityContext';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SecondaryButton } from '../../components/SecondaryButton';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

export function LockScreen() {
  const { theme } = useTheme();
  const { security, biometricAvailable, unlockWithPin, unlockWithBiometric } = useSecurity();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const tapDigit = (key) => {
    setError('');
    if (key === 'back') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }
    if (key && pin.length < 8) {
      setPin((prev) => `${prev}${key}`);
    }
  };

  const submit = async () => {
    if (pin.length < 4) {
      setError('Enter your 4 to 8 digit PIN.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const ok = await unlockWithPin(pin);
      if (!ok) {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <SafeAreaView
      style={{
        flex: 1,
        backgroundColor: theme.colors.background,
        padding: 24,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ alignItems: 'center', marginTop: 28, gap: 10 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 20,
            backgroundColor: theme.colors.surface,
            borderWidth: 1.5,
            borderColor: theme.colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="lock-closed" size={28} color={theme.colors.accent} />
        </View>
        <Text style={{ color: theme.colors.text, fontSize: 22, fontWeight: '800' }}>GoldLedger Locked</Text>
        <Text style={{ color: theme.colors.textMuted, fontSize: 14, textAlign: 'center' }}>
          Enter your PIN to access customer balances and records.
        </Text>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, minHeight: 24, alignItems: 'center' }}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <View
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: i < pin.length ? theme.colors.accent : 'transparent',
                borderWidth: 1.5,
                borderColor: i < pin.length ? theme.colors.accent : theme.colors.border,
              }}
            />
          ))}
        </View>

        {error ? (
          <Text style={{ color: theme.colors.danger, fontSize: 13, fontWeight: '700', marginTop: 6 }}>
            {error}
          </Text>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, paddingHorizontal: 12 }}>
        {DIGITS.map((key, idx) => {
          if (!key) {
            return <View key={`spacer-${idx}`} style={{ width: '30%', height: 60 }} />;
          }
          return (
            <Pressable
              key={key}
              onPress={() => tapDigit(key)}
              style={({ pressed }) => ({
                width: '30%',
                height: 60,
                borderRadius: 16,
                backgroundColor: theme.colors.surface,
                borderWidth: 1,
                borderColor: theme.colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: pressed ? 0.75 : 1,
              })}
            >
              {key === 'back' ? (
                <Ionicons name="backspace-outline" size={24} color={theme.colors.text} />
              ) : (
                <Text style={{ color: theme.colors.text, fontSize: 22, fontWeight: '800' }}>{key}</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={{ gap: 10 }}>
        <PrimaryButton label="Unlock" onPress={submit} loading={checking} disabled={pin.length < 4} />
        {security.biometricEnabled && biometricAvailable ? (
          <SecondaryButton label="Use fingerprint / biometrics" onPress={() => unlockWithBiometric()} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}
