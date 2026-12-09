import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';

function mapKeyboardType(inputMode, keyboardType) {
  if (keyboardType) return keyboardType;
  if (inputMode === 'decimal') return 'decimal-pad';
  if (inputMode === 'numeric') return 'number-pad';
  if (inputMode === 'tel') return 'phone-pad';
  if (inputMode === 'email') return 'email-address';
  return 'default';
}

export function CustomInput({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helper,
  multiline = false,
  inputMode,
  keyboardType,
  type,
  secureTextEntry,
  autoFocus = false,
  maxLength,
  editable = true,
}) {
  const { theme } = useTheme();
  const isPassword = Boolean(secureTextEntry || type === 'password');
  const [hidden, setHidden] = useState(isPassword);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text style={{ color: theme.colors.text, fontSize: 13, fontWeight: '700' }}>
          {label}
        </Text>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          minHeight: multiline ? 88 : 50,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: error ? theme.colors.danger : theme.colors.border,
          backgroundColor: theme.colors.surface,
          paddingHorizontal: 14,
          paddingVertical: multiline ? 12 : 0,
        }}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={theme.colors.textMuted}
          keyboardType={mapKeyboardType(inputMode, keyboardType)}
          secureTextEntry={isPassword && hidden}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          autoFocus={autoFocus}
          maxLength={maxLength}
          editable={editable}
          style={{
            flex: 1,
            color: theme.colors.text,
            fontSize: 16,
            fontWeight: '500',
            minHeight: multiline ? 64 : 48,
            paddingVertical: 0,
          }}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show text' : 'Hide text'}
            style={{ padding: 6 }}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={theme.colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={{ color: theme.colors.danger, fontSize: 13, fontWeight: '600' }}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={{ color: theme.colors.textMuted, fontSize: 12, lineHeight: 17 }}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}
